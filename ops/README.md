# Cómo operamos esta copia (marca blanca + actualizaciones)

Este directorio es **nuestro**: no existe en el repositorio oficial, así que nunca produce conflictos.
Todo lo demás viene de `https://github.com/agentes-chat/agentes-chat`.

## Documentos de este directorio

| Archivo | Para qué |
|---|---|
| `AGENTS.md` | Contrato operativo para agentes (léelo antes de tocar nada) |
| `README.md` | Este manual: marca, actualizaciones, rutina |
| `new-instance.md` | **Entregar una instancia nueva en un VPS** (una empresa, una instancia): preparación, instalación en dos pasadas, marca de nivel A, backups, verificación y trampas |
| `office/` | **Herramientas de oficina para los agentes**: imagen Docker `office:1` (LibreOffice, pandoc, OCR, DuckDB, WeasyPrint, matplotlib), el comando `office`, el permiso de sudo, su skill y su documentación |
| `toolbox/` | **La fábrica**: norma para añadir herramientas a los agentes (familias, inventario, check automático, anti-patrones) |
| `reports.md` | **Informes de los agentes**: capas (máquina / skill / carpeta de informe), `brand.yml` de la empresa, qué exige reconstruir `office:1`, plantillas adaptables y entrega a una empresa nueva |
| `update-upstream.sh` | Traer cambios del repositorio oficial y fusionarlos en `brand` |

## Las dos ramas

| Rama | Qué es | Regla |
|---|---|---|
| `main` | Espejo de `upstream/main` | Solo avanza (`--ff-only`). **Nunca** se commitea aquí |
| `brand` | Nuestros cambios (marca blanca). Es lo que corre | Commits pequeños y aislados |

Remotos: `upstream` = oficial. Cuando tengamos un fork propio (GitHub/GitLab/Gitea privado):

```sh
git remote add origin git@github.com:<org>/agentes-chat.git
git push -u origin main brand
```

## Qué queda fuera del repositorio

Nada generado por la operación vive dentro del árbol de git, para que `git status` esté siempre limpio:

| Cosa | Dónde | Por qué |
|---|---|---|
| Secretos y configuración | `.env` en la raíz (ya ignorado por git) | No se versiona nunca |
| Bundle del runner | `~/agentes-local/web/runner/agentes-runner.mjs` (`WEB_DIR` en `.env`) | Es un artefacto de build |
| Backups | `~/agentes-local/backups/` | Del script de actualización |
| Datos del runner | `~/.agentes-runner/` | Token y estado del computador |

## Los tres tipos de cambio

### 1. Solo configuración (no toca código, no toca ramas)

Se edita `.env` y se reinicia. Ejemplos: apagar el feedback (`FEEDBACK_RELAY=false`), correo de soporte,
legales, `SOURCE_URL`, telemetría, `FILES_DIR`, proveedores. Lista completa en `.env.example`
(se regenera con `bun run docs:env`; no editar ese archivo a mano).

### 2. Marca blanca superficial (una rama, commits pequeños)

| Qué | Archivo | Coste de merge |
|---|---|---|
| Nombre del producto en la interfaz | **Nuevo** `packages/brand/` + **una línea** en `packages/i18n/src/load.ts` | Muy bajo (`load.ts` cambió 1 vez en 300 commits del upstream) |
| Paleta y tipografía | `packages/ui/src/styles/tokens.css` → `bun run --cwd packages/tokens tokens` | Medio (38 cambios en 300) |
| Iconos de la app | `packages/ui/src/app-icons/scenes.mjs` → `node packages/ui/scripts/app-icons.mjs` | Bajo |
| Pestaña, PWA, compartir | `apps/web/index.html`, `apps/web/public/manifest.webmanifest` | Muy bajo |
| Pantalla About (tu nombre **junto** a la atribución) | `apps/web/src/components/AboutSettings.tsx` | Muy bajo |
| Apps de escritorio / teléfono | `apps/desktop/src-tauri/tauri.conf.json`, `apps/mobile/app.config.ts` | Medio |

**Nunca**: editar `packages/i18n/src/en.ts` para la marca (195 cambios en 300 commits del upstream), ni
reformatear archivos, ni editar a mano los generados (`packages/tokens/src/generated.ts`,
`packages/ui/src/icons/source.ts`, `.env.example`).

**Obligatorio por licencia**: la pantalla About conserva
`Based on agentes.chat by AGENTESCHAT, LLC (https://agentes.chat)`. Se puede traducir y acompañar con
nuestra marca; no quitar. Y `SOURCE_URL` apunta a nuestro repositorio (AGPL §13).

### 3. Funcionalidad nueva (lo que no es "superficial")

Va en archivos nuevos siempre que se pueda (`packages/…` con nombre propio) y en un commit aparte,
para poder quitar el cambio sin deshacer la marca. Si toca lógica del servidor, se añade un ADR en
`docs/adr/` como pide el repositorio.

**Desplegar un cambio de código.** Producción corre nuestra **imagen propia** (la oficial no trae nuestros parches).
Se construye **una vez** y se reparte a todas las empresas; el directorio de empresas está en `ops/instances.yml`
(`name`, `host` = alias de `~/.ssh/config`, `domain`; nunca secretos, cada VPS tiene su `.env`).

```sh
# 1. La imagen: o la construye GitHub Actions al empujar a brand (ghcr.io/auracore-sas/agentes-chat:brand-<sha>,
#    ver .github/workflows/brand-image.yml), o en local si aún no está en el registry:
docker build -t agentes-brand:<tag> .

# 2. A las instancias (una, varias o todas): respaldo, imagen, AGENTES_IMAGE en .env, runner del host, health
ops/deploy.sh --tag agentes-brand:<tag> --only sivasa      # primero una (canario)
ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha> --all
```

`ops/deploy.sh` para en la primera que falle y deja `.env.bak-<fecha>` en la VPS para volver atrás
(`AGENTES_IMAGE` anterior + `docker compose up -d agentes`; las migraciones solo van hacia adelante: el respaldo
de `agentes-backup.sh` es el rollback de verdad). El Dockerfile está en capas: un cambio de servidor reusa la
instalación y la compilación de la web cacheadas.

**Pruebas según el tamaño del cambio.** Cambio pequeño: los tests de los archivos tocados, `bun run typecheck`,
`bun run lint` y `bun run check:boundaries` (minutos). La suite completa (`bun run ci:local` o los `bun test …`
por partes) solo al actualizar el upstream o cerrar una versión; CI la corre igual. Usar **Bun 1.4.4** (el
`packageManager` del repo): el 1.3.14 crashea workers de test con `SIGILL`.

## Actualizar

```sh
ops/update-upstream.sh --dry-run     # qué viene, cuántos archivos, migraciones, si cambia el runner
ops/update-upstream.sh --backup      # aplica: ff main, merge a marca, install, regenera, rebuild runner
ops/update-upstream.sh --full        # + boundaries, migraciones, lint, typecheck
```

Después: reiniciar el servidor (dev o contenedores) y `systemctl --user restart agentes-runner`.

Qué esperar:

- **Migraciones**: van al arrancar y **solo hacia adelante**. El rollback es restaurar el backup.
- **`bun.lock`**: si cambia, el script instala. Si falla el patch de `react-native-screens`, es la app
  del teléfono; web y servidor compilan igual.
- **Runner**: si cambió `apps/server/runner/**`, el script recompila el bundle. Si no lo hiciera, un
  servidor nuevo hablaría con un runner viejo.
- **Conflictos**: el script los lista y para. Se resuelven en los archivos de la tabla de arriba;
  los generados se regeneran.

## Rutina recomendada

| Cuándo | Qué |
|---|---|
| Semanal | `--dry-run` y leer los títulos. Si hay algo de `security`, se aplica esa semana |
| Mensual | `--backup` en staging → probar → producción → `git tag marca-YYYY.MM` |
| Urgencia | `git cherry-pick <sha>` sobre `brand` (un fix suelto no necesita los 200 commits del mes) |
| Producción | Imagen oficial fijada por tag o `@sha256` (`AGENTES_IMAGE`), nunca `latest` |

## Prueba de humo después de cada actualización

```sh
curl -s localhost:3000/api/health                       # {"status":"ok",...}
curl -s localhost:5173/api/app/auth-config | grep -o '"feedback":[a-z]*'
systemctl --user status agentes-runner | head -3
# y un mensaje a un agente: debe ejecutar en el computador y responder
```
