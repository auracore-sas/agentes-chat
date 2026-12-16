# Construir y desplegar

Runbook del código de `brand` a las instancias (una empresa por VPS, ver `ops/new-instance.md`).
**Una imagen se construye una vez y se reparte a todas**; lo que vive en cada VPS es su configuración y sus
secretos (`/opt/agentes/.env`), nunca el código ni el toolchain.

## Lo que hace falta en la máquina que despliega

| Pieza | Detalle |
|---|---|
| Repo local | rama `brand`, árbol limpio; `origin` = `git@github.com-auracore-sas:auracore-sas/agentes-chat.git` (alias SSH con la llave `~/.ssh/id_ed25519_github_auracore-sas`; **no** usar `github.com`, que autentica como otra cuenta) |
| Docker | con buildkit (probado Docker 28); el `Dockerfile` usa `# syntax=docker/dockerfile:1.7-labs` (`COPY --parents`) |
| Bun | **1.4.4** (`packageManager` del repo), p. ej. en `~/.local/bin/bun`; el 1.3.14 crashea workers de test (`SIGILL`) |
| SSH | un alias por instancia en `~/.ssh/config` (p. ej. `glix-demo`) con acceso root |
| Inventario | `ops/instances.yml` (`name`, `host`, `domain`; sin secretos) |

## 1. Construir la imagen

**Automático (recomendado).** Empujar `brand` dispara `.github/workflows/brand-image.yml` (gratis: repo público,
runners estándar y caché `gha`) y publica en GHCR:

- `ghcr.io/auracore-sas/agentes-chat:brand-<sha7>` — **la que se fija en producción** (inmutable)
- `ghcr.io/auracore-sas/agentes-chat:brand-latest` — comodidad para mirar; no se usa en producción

```sh
git push origin brand          # dispara el build; seguir en github.com/auracore-sas/agentes-chat/actions
```

El primer build en frío tarda ~7 min; con caché, un cambio de servidor reusa la instalación y la compilación de
la web. El paquete GHCR queda **público** (cualquier VPS hace `docker pull` sin credenciales). Si se pone privado:
`docker login ghcr.io` en cada VPS con un token de solo lectura (`read:packages`) o `GHCR_TOKEN` para `deploy.sh`.

**En local** (si no se quiere esperar a Actions, o para probar antes de empujar):

```sh
docker build -t agentes-brand:<tag> .
```

El `Dockerfile` está en capas: manifiestos → `bun install` → web (`apps/web`, `apps/browser-extension`,
`packages`) → resto (servidor, runner). Un cambio **solo de servidor** reconstruye en **~5 s**; uno de web rehace
la compilación de Vite (~2–3 min).

## 2. Desplegar

```sh
ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha7> --only sivasa   # canario: primero una
ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha7> --all           # el resto del inventario
```

| Opción | Qué hace |
|---|---|
| `--tag <imagen:tag>` | la imagen a desplegar. Con `/` (registry) la VPS hace `docker pull`; sin `/` (local) viaja por `docker save \| gzip \| ssh … docker load` |
| `--only <empresa>` | solo esa (repetible: `--only sivasa --only cliente-b`) |
| `--all` | todas las de `ops/instances.yml`, en orden, parando en la primera que falle |
| `--dry-run` | dice qué haría, sin tocar nada |
| `--no-backup` | se salta el respaldo previo (no recomendado) |

Por cada instancia, en este orden:

1. **Respaldo** con `/usr/local/bin/agentes-backup.sh` (base `pg_dump` + archivos + `.env` + office en
   `/opt/agentes/backups`, retención 7 días). Si falla, no se toca la instancia y el script para.
2. **La imagen**: `docker pull` en la VPS (registry) o `docker load` (local).
3. **`AGENTES_IMAGE=<tag>`** en `/opt/agentes/.env`, dejando `.env.bak-<fecha>` al lado, y
   `docker compose up -d agentes`. **Las migraciones corren al arrancar** (solo hacia adelante).
4. **Runner del host**, si existe `/opt/agentes-runner/agentes-runner.mjs`: copia el bundle del contenedor nuevo
   y hace `systemctl restart agentes-runner` (reconecta con el mismo token).
5. **Verificación**: espera hasta 60 s a `https://<domain>/api/health` y muestra la respuesta.

Tiempos medidos (Sivasa, 2026-12-16): primer despliegue con pull completo de 3,5 GB, **197 s**; los siguientes
con solo capas cambiadas, bastante menos (el build local de servidor es 5 s).

## 3. Comprobar a mano (si hace falta)

```sh
curl -s https://<dominio>/api/health                    # {"status":"ok",...}
curl -s https://<dominio>/api/instance                  # version y sourceUrl
ssh <host> 'cd /opt/agentes && docker compose ps --format "{{.Name}} {{.Status}} {{.Image}}" | head -2'
ssh <host> 'systemctl is-active agentes-runner'
ssh <host> 'cd /opt/agentes && docker compose logs --tail=80 agentes'
```

## 4. Volver atrás

- **Solo la imagen** (el código nuevo falla pero la base está bien): en la VPS,
  `cp .env.bak-<fecha> .env && docker compose up -d agentes` (o fijar `AGENTES_IMAGE` a la etiqueta anterior).
- **Con la base**: las migraciones no se deshacen. Restaurar el `db-<fecha>.dump` que dejó el respaldo
  (ver `ops/new-instance.md` y `ops/README.md`, "Backups").

## 5. Añadir una empresa / VPS

1. Provisionar la instancia con `ops/new-instance.md` (instalador oficial en dos pasadas, HTTPS, backups,
   correo, marca de nivel A).
2. Añadir su bloque a `ops/instances.yml` (`name`, `host` = alias SSH, `domain`).
3. Primer despliegue con nuestra imagen: `ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha7> --only <empresa>`.
4. En su `.env`, lo que es de cada empresa: `AGENTES_SECRET`, `PUBLIC_URL`, correo, marca de nivel A, `SOURCE_URL`
   (`https://github.com/auracore-sas/agentes-chat`), `WORKSPACE_CREATE=owner` (si es una empresa, un solo espacio).

## 6. Lo que no se hace

- **Construir la imagen en la VPS** ni clonar el repo allí: la VPS solo baja capas del registry.
- **Usar `latest` en producción**: fijar `AGENTES_IMAGE` por etiqueta inmutable (`brand-<sha7>`).
- **Commitear secretos** ni `.env`; el inventario no lleva secretos.
- **Empujar a `origin` desde otra cuenta SSH**: el remoto usa el alias `github.com-auracore-sas`.
- **Correr la suite completa para un cambio pequeño**: tests tocados + `bun run typecheck` + `bun run lint` +
  `bun run check:boundaries`; la suite completa solo al actualizar upstream o cerrar versión.
