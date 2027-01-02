# AGENTS.md — cómo operar esta copia

Este repositorio es un **fork de empresa** de `agentes-chat/agentes-chat` para uso interno (≈40 personas) y con
**marca blanca superficial**. Léelo antes de tocar nada. **Antes de cualquier tarea, abre `NEXT_SESSION.md`** (sesión
actual y siguiente paso; es volátil y se reescribe al cerrar cada sesión; el histórico con tags está en
`CHANGELOG.md`). El manual humano está en `ops/README.md`; este
archivo es el contrato operativo para agentes. El plan de trabajo (qué falta y en qué orden): **`ROADMAP.md`**.
**Entregar una instancia nueva en un VPS** (una empresa, una instancia): **`ops/new-instance.md`**.
**Añadir una herramienta o librería para los agentes**: antes de tocar nada, lee **`ops/toolbox/README.md`** (la norma)
y después corre **`ops/toolbox/check.sh`** (el juez). Nunca en el contenedor de agentes.chat ni en el servidor.
**Informes de los agentes** (PDF gerenciales, plantillas, marca del documento): **`ops/reports.md`** (capas
máquina/skill/carpeta de informe, qué exige reconstruir `office:1` y qué no, cómo se entrega a otra empresa).

**Idioma** (`ops/toolbox/README.md` §13): los identificadores que ejecuta la máquina —subcomandos, `capability`,
`name` de skill, nombres de archivo, imágenes— van **en inglés kebab-case**; el español va en los **alias** del wrapper,
en la `description` de la skill (bilingüe), en la documentación y en lo que ve el usuario final. Nada de spanglish.

## 1. Las dos ramas (regla dura)

| Rama | Qué es | Regla |
|---|---|---|
| `main` | Espejo de `upstream/main` | **Solo** avanza con `git merge --ff-only`. Nunca se commitea aquí |
| `brand` | Nuestros cambios (marca, ops) | Es la rama de trabajo. Commits pequeños y aislados |

- `upstream` = repositorio oficial. Si existe un fork propio, será `origin`.
- **Nunca** trabajes en `main`. **Nunca** hagas `git reset --hard` sobre `brand` sin una copia.
- Antes de empezar: `git branch --show-current` debe decir `brand`.

## 2. La instancia que corre en este equipo (desarrollo)

| Pieza | Detalle |
|---|---|
| Postgres | contenedor `agentes-pg` (imagen `pgvector/pgvector:0.8.7-pg18`), `127.0.0.1:55432`, base `agentes`, volumen `agentes-pgdata` |
| Servidor | `bun run dev` → API/WebSocket en `127.0.0.1:3000` (las migraciones corren al arrancar) |
| Web | Vite en **http://localhost:5173** (en dev, `:3000` solo sirve API) |
| Configuración | `.env` en la raíz (ignorado por git, `chmod 600`). `WEB_DIR=/home/pvalarezo/agentes-local/web` |
| Runner (computador de los agentes) | servicio systemd de usuario `agentes-runner`, token en `~/.agentes/host-computer-token` |
| Logs | `/tmp/agentes-dev.log`, `journalctl --user -u agentes-runner -f` |

Arrancar y parar **sin matar la propia shell**: nunca `pkill -f` con un patrón que aparezca en tu propio comando
(mata la sesión). Usa el PID del puerto:

```sh
docker start agentes-pg && bun run dev                      # arrancar
for p in 3000 5173; do pid=$(ss -ltnpH "sport = :$p" | grep -o 'pid=[0-9]*' | cut -d= -f2 | head -1); [ -n "$pid" ] && kill "$pid"; done
```

## 3. Cómo se cambia cada cosa

| Tipo | Dónde | Rama |
|---|---|---|
| Configuración (feedback, soporte, legales, telemetría, correo, proveedores) | `.env` (plantilla y descripciones en `.env.example`, que **se genera** con `bun run docs:env`) | ninguna |
| Marca superficial: nombre del producto | **archivo nuevo** `packages/brand/` + **una línea** en `packages/i18n/src/load.ts` | `brand` |
| Paleta / tipografía | `packages/ui/src/styles/tokens.css` → `bun run --cwd packages/tokens tokens` | `brand` |
| Iconos de las apps | `packages/ui/src/app-icons/scenes.mjs` → `node packages/ui/scripts/app-icons.mjs` | `brand` |
| Pestaña, PWA, previsualización social | `apps/web/index.html`, `apps/web/public/manifest.webmanifest` | `brand` |
| Pantalla About | `apps/web/src/components/AboutSettings.tsx` | `brand` |
| Apps de escritorio / teléfono | `apps/desktop/src-tauri/tauri.conf.json`, `apps/mobile/app.config.ts` | `brand` |
| Cualquier otra cosa | Archivos **nuevos** con nombre propio, commit aparte; ADR en `docs/adr/` si cambia el servidor | `brand` |

**Prohibido**:

1. Editar `packages/i18n/src/en.ts` para la marca (195 cambios del upstream en 300 commits → conflicto garantizado).
   El nombre se superpone en tiempo de carga desde `packages/brand/`.
2. Editar a mano archivos generados: `packages/tokens/src/generated.ts`, `packages/ui/src/icons/source.ts`,
   `.env.example`. Se regeneran con sus comandos.
3. Reformatear archivos ajenos (`bun run format` sobre todo el árbol) dentro de un commit de marca.
4. Quitar o esconder la atribución del About: `Based on agentes.chat by AGENTESCHAT, LLC (https://agentes.chat)`
   (NOTICE, AGPL §7(b)). Sí se puede traducir y acompañar con nuestra marca.
5. Commitear `.env`, tokens (`HOST_COMPUTER_TOKEN`, `AGENTES_SECRET`) o el bundle del runner.
6. Usar `latest` en producción: fijar `AGENTES_IMAGE` por tag o `@sha256`.

## 3.b Desplegar y probar

El runbook completo está en **`ops/deploy.md`** (construir, desplegar, verificar, rollback, añadir una empresa).
En corto:

- **Una imagen, muchas empresas**: se construye una vez (GitHub Actions al empujar a `brand` la publica en GHCR:
  `.github/workflows/brand-image.yml`; o `docker build` en local) y se reparte con `ops/deploy.sh --tag <imagen:tag>`
  sobre el inventario `ops/instances.yml` (`name`, `host` = alias SSH, `domain`; nunca secretos). Canario con
  `--only <empresa>` antes de `--all`. El script respalda, fija `AGENTES_IMAGE`, actualiza el runner del host y espera
  `/api/health`. El `Dockerfile` está en capas: un cambio de servidor reconstruye en segundos. Nunca se construye en
  la VPS ni se clona el repo allí.
- **Pruebas según el tamaño**: cambio pequeño = los tests de los archivos tocados, `bun run typecheck`, `bun run lint` y
  `bun run check:boundaries`; la suite completa se corre en CI (o de a un shard con `nice`; ver §5.b). Usar
  **Bun 1.4.4** (`packageManager` del repo): el 1.3.14 crashea workers de test con `SIGILL`.
## 4. Actualizar desde el repositorio oficial

```sh
ops/update-upstream.sh --dry-run     # qué viene: commits, archivos, migraciones, si cambia el runner
ops/update-upstream.sh --backup      # aplica: ff main → merge a marca → install → regenera → recompila runner
ops/update-upstream.sh --full        # + boundaries, migraciones, lint, typecheck
```

Qué hace y qué esperar:

- **Migraciones**: van al arrancar y **solo hacia adelante**. El rollback es restaurar el backup (`--backup` lo deja
  en `~/agentes-local/backups/`).
- **`bun.lock`** cambiado ⇒ instala. Si `bun install` falla en el patch de `react-native-screens`, es la app Expo:
  web y servidor compilan igual.
- **`apps/server/runner/**`** cambiado ⇒ el script **recompila** `$WEB_DIR/runner/agentes-runner.mjs`. Sin eso, un
  servidor nuevo habla con un runner viejo.
- **Conflictos**: el script para y lista los archivos. Se resuelven en la tabla del punto 3; los generados se
  regeneran. Tras resolver: `git add -A && git commit` y volver a lanzar el script.
- Después de actualizar: reiniciar servidor y `systemctl --user restart agentes-runner`.

## 4.b Receta: actualizar upstream y desplegar (paso a paso)

Cada hito va en **trabajo desacoplado + monitor corto** (§5.b); si un hito pasa ~2 min de lo esperado, avisar al
usuario con el tail del log. Plantilla del monitor:

```sh
rm -f /tmp/job.log /tmp/job.exit
setsid sh -c 'cd /home/pvalarezo/auracore-apps/agentes-chat; <COMANDO> > /tmp/job.log 2>&1; echo $? > /tmp/job.exit' \
  </dev/null >/dev/null 2>&1 &
for i in $(seq 1 18); do [ -f /tmp/job.exit ] && break; sleep 3; done   # llamada de ≤60 s
[ -f /tmp/job.exit ] && echo "TERMINADO exit=$(cat /tmp/job.exit)" || echo CORRIENDO; tail -20 /tmp/job.log
```

**0 · Preflight (≈10 s)**
```sh
git branch --show-current                        # debe decir brand
git status --short                               # debe salir vacío
ops/update-upstream.sh --dry-run                 # commits, archivos, migraciones, runner, bun.lock
git merge-tree --write-tree --name-only brand upstream/main   # exit 0 = merge limpio
ssh -n -o BatchMode=yes glix-demo whoami         # Sivasa (llave ~/.ssh/hostinger)
ssh -n -o BatchMode=yes gsf whoami               # GSF   (llave ~/.ssh/agentes-gsf)
```

**1 · Actualizar (≈10 s + instalación)**
```sh
ops/update-upstream.sh            # o --backup si el Postgres local corre y hay pg_dump
bun run docs:env                  # regenera .env.example; revisar variables nuevas
node_modules/.bin/biome check --write packages/ui/src/icons/source.ts   # iconos regenerados, formateados
git status --short                # debe quedar vacío (la regeneración coincide con lo formateado)
```
Si hay conflictos, resolver según la tabla del punto 3, `git add -A && git commit` y repetir el script. Verificar que
siguen las features del fork: Help oculto (`CommandMenu.tsx` sin `useHelpItems` y `.sidebar__help` en `layout.css`),
`WORKSPACE_CREATE` en `schema.ts`, `SUDO_HELPERS` en `command-policy.ts` y ADRs `B001`/`B002`.

**Conflictos vistos en 0.1.42 y 0.1.46** — esperables en cada update que toque esas zonas:

| `apps/mobile/src/features/me/MeScreen.tsx` (0.1.46) | ocultar Ayuda y Afiliados Cloud | upstream quitó `usePageRow`/el split de dos paneles y usa un `row` de módulo: tomar su versión y reaplicar el delta (`showsAbout` sin `CLOUD_AFFILIATES_URL`, import `HELP_SHOWN`, `{HELP_SHOWN ? … : null}`, quitar la fila `offersCloudAffiliates` y el `useOrg` de `Rest`) |

| Archivo | Nuestro | Resolución |
|---|---|---|
| `packages/db/migrations/meta/_journal.json` | `0549_records` | queda donde está (upstream **saltó 0549–0551**); unir 0552–0561 por `idx` |
| `packages/db/src/index.ts` | exporta tipos de `schema/records` | conservar ambos exports |
| `packages/engine/src/access.ts` | grupos `records:read/write/admin` | conservar ambos (`vault_make_server_key` + records) |
| `packages/engine/src/tools/types.ts` | `alwaysAsks`, `sensitiveInput` | conservar ambos (`left()` + nuestros campos) |
| `packages/i18n/src/locales/es.json`, `pt-BR.ts` | claves de records | conservar ambos lados; revisar `bun test packages/i18n/test` |
| `apps/mobile/.../WorkspacesPages.tsx` | guard ADR B001 | envolver la fila `addAccount` con `me?.user.canCreateWorkspace !== false` |
| `bun.lock` | — | tomar el de upstream y `bun install --frozen-lockfile` |

Reglas nuevas de upstream que costaron un gate: **`plain-marks`** (las palabras no llevan `;` ni `—`; también el
`；` de zh-Hans — corregir textos propios en los 12 locales antes del gate) y **`db.execute` devuelve `unknown`**
(leer filas con `rowsOf<T>()` de `@agenteschat/db`, no con `.rows as …`). `bun run lint` también revisa cachés
ignorados (`.atl/.skill-registry.cache.json`): si aparece un error de formato ahí, formatearlo o borrarlo. Antes de
renumerar una migración, comprobar en `_journal.json` de upstream qué `idx` quedaron libres.

**2 · Gate rápido (≈10 min, nunca la suite completa en paralelo: §5.b)**
```sh
bun run check:boundaries && bun run check:migrations && bun run lint && bun run typecheck
bun test packages/adapters/test/bad-actor.test.ts packages/engine/test/workspace-create-owner.test.ts \
  apps/server/test/workspace-create-owner.test.ts apps/web/test/help-menu.test.tsx apps/web/test/settings-nav.test.tsx
```
Errores de `typecheck` solo cuentan si están en archivos **distintos** a `upstream/main`
(`git diff --quiet HEAD upstream/main -- <archivo>`); los preexistentes de upstream se documentan y siguen.

**3 · Imagen (≈7 min en GitHub Actions)**
```sh
git push origin brand              # dispara brand-image.yml → ghcr.io/auracore-sas/agentes-chat:brand-<sha7>
```
Sondear el tag cada 15 s con el header `Accept` correcto (§5.b); retornar apenas dé 200. Si `gh` no tiene sesión, no
sondear a ciegas: pedir al usuario ver Actions o que haga `gh auth login`; alternativa verificada el 2026-12-29: token
anónimo `https://ghcr.io/token?scope=repository:auracore-sas/agentes-chat:pull&service=ghcr.io` + `Accept` del
manifiesto (404 hasta que termina el build, ~5 min, luego 200).

**4 · Canario (≈3–4 min por instancia: pull de ~5,3 GB en la VPS)**
```sh
ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha7> --only sivasa
```
Verificar antes de seguir: `curl -s https://sivasa.glix.work/api/health`, migraciones aplicadas
(`ssh -n glix-demo "docker exec agentes-postgres-1 psql -U agentes -d agentes -tAc 'select count(*) from drizzle.__drizzle_migrations'"`),
conteos de agentes/canales/mensajes y `ssh -n glix-demo systemctl is-active agentes-runner`.

**5 · Resto de instancias (≈3–4 min cada una)**
```sh
ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha7> --all
```
Mismas verificaciones por instancia (health, migraciones, datos, runner activo). El script respalda antes de cada una
y para en la primera que falle. Rollback: `AGENTES_IMAGE` al tag anterior en `/opt/agentes/.env` + reinstaurar el
respaldo si la migración lo exige (ver `ops/deploy.md`).

**6 · Cierre**
Actualizar los cuatro documentos (§7 y §7.b): `NEXT_SESSION.md` (se reescribe: sesión actual + pendiente), `CHANGELOG.md`
(sección de la versión con su tag), `ROADMAP.md` (casillas, estado y fases) y `ops/AGENTS.md` (reglas o trampas nuevas);
commit de docs, etiquetar `brand-AAAA.MM.N` (tag ligero sobre el commit de cierre, como los anteriores) y
`git push origin brand brand-AAAA.MM.N`.

## 5. Verificación antes de decir "terminado"

```sh
curl -s localhost:3000/api/health                    # {"status":"ok","database":"ok"}
curl -s -o /dev/null -w '%{http_code}\n' localhost:5173
curl -s localhost:5173/api/app/auth-config | grep -o '"feedback":[a-z]*'
systemctl --user is-active agentes-runner
git status --short                                   # debe salir vacío
```

Y si el cambio toca ejecución de agentes: un mensaje a un agente en un canal y comprobar que el run ejecuta en el
computador (`journalctl --user -u agentes-runner`).

Para cambios de código del propio producto: `bun test <archivo tocado>`, `bun run typecheck`, `bun run lint`,
`bun run check:boundaries`. Un cambio de UI necesita su gemelo en la app del teléfono.

## 5.b Trabajos largos: monitoreo y recursos (lección 2026-12-22/23)

Dos incidentes en las actualizaciones de upstream: una suite local mal lanzada tardó más de una hora y otra tumbó el
computador del usuario. Reglas para no repetirlo:

- **La suite completa NO es un paso local en paralelo.** Son ~15.000 tests de backend y ~7.400 de web+ui; el trabajo
total equivale a los 6 shards de CI en 6 runners. En esta máquina (8 cores, 15 GB) correrla en paralelo con el resto
colapsó el equipo. Gate local = tests enfocados (fork + archivos solapados con upstream) + `boundaries` + `migrations`
+ `lint` + `typecheck` (≈10 min). La suite completa se deja a **GitHub Actions** (`workflow_dispatch` de `ci.yml` sobre
`brand`, requiere `gh auth login` del usuario) o, si es imprescindible local, **un shard a la vez** con `nice -n 10` y
`--parallel=1`, sin otra tarea pesada encima y avisando al usuario.
- **Nada de `sleep` largos ni trabajos colgados de la sesión:** lanzar con
  `setsid sh -c 'cmd > /tmp/x.log 2>&1; echo $? > /tmp/x.exit' </dev/null >/dev/null 2>&1 &` y monitorear con un bucle
  corto (`for i in $(seq 1 N); do [ -f /tmp/x.exit ] && break; sleep 3; done`) en llamadas de ≤60–90 s que muestran
  tail del log. Retornar en cuanto exista `.exit`; si un paso tarda más de ~2 min sobre lo esperado, avisar al usuario
  con el estado y el tail, no seguir esperando en silencio.
- **Preflight antes de desplegar:** `git status` limpio en `brand`, `ssh -o BatchMode=yes <host> whoami` para **cada**
  instancia de `ops/instances.yml` (llaves actuales: `~/.ssh/hostinger` para Sivasa/`glix-demo` y
  `~/.ssh/agentes-gsf` para GSF, entrando como `root`). Así el deploy no falla a mitad.
- **Imagen en GHCR:** comprobar el tag con el header `Accept` de manifests
  (`application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json,
  application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json`); sin él GHCR
  devuelve **404 falso** aunque el tag exista. `ops/update-upstream.sh` y el build de `brand-image.yml` tardan ~10 s y
  ~7 min respectivamente; el pull de la imagen en la VPS ~3–4 min (5,3 GB). Si `gh` no tiene sesión, pedir acceso al
  usuario de inmediato en vez de sondear a ciegas.

## 6. Limitaciones conocidas de este equipo

- `bun install` reporta **2 paquetes fallidos**: el patch de `react-native-screens` (solo app Expo). No impide
  compilar web ni servidor.
- Disco muy ajustado (~14 GB libres). Evita builds completos innecesarios y `node_modules` duplicados.
- `/opt/agentes` (103 MB) es un resto del instalador oficial; se borra con `sudo rm -rf /opt/agentes`.
- El runner corre como el usuario del sistema, **no** en sandbox: `folders allow` es una guía, no un muro. Para
  producción, `--system` (un UID por agente) en una máquina o VM dedicada.

## 7. Convenciones

- **Cierre de sesión (regla de los cuatro documentos)**: al cerrar cada sesión se actualizan **en conjunto**:
  1. **`NEXT_SESSION.md` — volátil**: se **reescribe** para dejar solo lo hecho en la sesión actual y lo pendiente o
     sugerido para la siguiente. No acumula historia (si algo es pasado, va al CHANGELOG; si es tarea, al ROADMAP).
  2. **`CHANGELOG.md` — histórico**: cada cambio relevante en la versión que le toca (`AAAA.MM.N`), con su **tag de
     git** (`brand-AAAA.MM.N`) anotado en el encabezado de la sección; los cambios que vienen del upstream no se
     repiten (están en su historial y en `ops/update-upstream.sh`).
  3. **`ROADMAP.md` — fases y tareas**: casillas puestas al día, «Estado actual» y «Fases activas» con lo hecho y lo
     pendiente; es donde viven los pendientes de producto y las fases de trabajo, no en NEXT_SESSION.
  4. **`ops/AGENTS.md` (y el bloque del fork en `AGENTS.md`) — reglas**: toda regla, restricción o trampa nueva se
     anota aquí el mismo día que se aprende.
  Regla de forma: `NEXT_SESSION.md`, `CHANGELOG.md` y `ROADMAP.md` **son solo del fork** (upstream no los tiene), así
  que nunca chocan en un merge; `AGENTS.md` y `CLAUDE.md` **son de upstream** — en `AGENTS.md` solo se toca el bloque
  del fork del final (si choca al actualizar: se conserva el del upstream y se vuelve a pegar el bloque); el contrato
  operativo propio va siempre en `ops/AGENTS.md`, que también es solo del fork.
- **Nombres en inglés**: archivos, directorios, ramas, variables y comandos (`ops/update-upstream.sh`, rama `brand`).
  El contenido de la documentación y los comentarios puede ir en español.
- Commits en Conventional Commits con scope, cortos: `chore(ops): …`, `feat(brand): …`, `fix(web): …`.
- Un commit = un cambio. Los cambios de marca van separados de los de funcionalidad, para poder quitarlos sin
  deshacer la marca.

## 7.b Documentación viva: qué va en cada archivo

- `NEXT_SESSION.md`: volátil — sesión actual y pendiente/sugerido para la siguiente; se reescribe cada cierre.
- `CHANGELOG.md`: histórico de lo hecho por el fork, una versión por tag `brand-AAAA.MM.N`.
- `ROADMAP.md`: fases, tareas, estado de las instancias y criterios de aceptación.
- `AGENTS.md` (bloque del fork al final) y este archivo: reglas que los agentes deben cumplir.
- `docs/adr/brand/`: decisiones del fork (B001–B008) con su índice en `README.md`.
- `ops/README.md`, `ops/reports.md`, `ops/new-instance.md`, `ops/deploy.md`: manuales de operación.

## 8. Trampas aprendidas (no repetir)

- **No** uses `pkill -f` con un patrón que aparezca en tu propio comando: mata la sesión. Mata por PID:
  `pid=$(ss -ltnpH "sport = :3000" | grep -o 'pid=[0-9]*' | cut -d= -f2); kill $pid`.
- **SMTP con cPanel**: un login fallido (535) hace que cPHulk/CSF **bloquee la IP de la VPS**; dejan de responder 465 y
  587 (ni el banner). Desbloquear y **blanquear** `72.60.127.131` en el WHM antes de reintentar, y no reintentar en bucle.
- **Carpeta de salida creada por root** en el home de un agente ⇒ `PermissionError: 'figs'`. El contenedor corre con el
  UID de quien llama; nunca pre-crear carpetas como root en el home del agente.
- `docker compose -f /opt/agentes/docker-compose.yml …` desde otro directorio **no lee el `.env`**: hacer `cd /opt/agentes`.
- `agentes-runner status` dice `Not connected` en modo host: **falso negativo** (el token está en un archivo, no en
  `config.json`). La verdad está en `machines.online` o en Settings › Devices.
- `bun install --frozen-lockfile` reporta 2 paquetes fallidos (patch de `react-native-screens`, solo la app Expo).
  Web y servidor compilan igual.
- Si se borra el directorio de trabajo de la sesión, `bash` deja de funcionar: recrea la ruta con un archivo
  (`write`) antes de seguir.
- Disco al ~98 % en el portátil: evitar builds completos innecesarios. Queda `/opt/agentes` (103 MB): `sudo rm -rf /opt/agentes`.
- El upstream se mueve rápido (276 commits en 43 h): nunca actualizar a mano; usar `ops/update-upstream.sh --backup`.
- `/app` dentro del contenedor `agentes` es **solo lectura**: scripts ad-hoc van en `/tmp` y se ejecutan con `docker
  compose exec -T agentes bun /tmp/x.ts` (imports absolutos `/app/packages/...`). Para subir una skill: `saveSkill` +
  `setAgentSkills` del engine (no INSERT a mano).
- La imagen `office:1` **no trae `xlrd`**: un `.xls` viejo se convierte con `office convert` o lo hace ya `report.py`
  (LibreOffice dentro del contenedor). Si se edita el toolkit, rebuild de `office:1` en `/opt/office` (capas cacheadas:
  0,5 s).
- `office report --out` debe ser **absoluto** (o el `outdir` se hace absoluto en `report.py`): con ruta relativa los
  `<img>` no resuelven y el PDF sale sin figuras. El QA genérico ya comprueba cada `<img>`.
- En `report.py`, el contexto Jinja no puede usar claves que choquen con métodos de `dict` (`items`, `values`, `keys`):
  la métrica de productos se llama `top_items`.
- Los estándares (`brand/`, `reports/`) son de `root` (0644/0755) y se montan `:ro`; nunca en la carpeta compartida
  del runner (`/srv/agentes/shared-…`, group-writable por los agentes) ni en el home de un agente.
- **Palabras sin `;` ni `—`** (test `plain-marks` de i18n, nuevo en 0.1.42): aplica a `en.ts`, `pt-BR.ts` y los 12 locales (`locales.test.ts` revisa cada idioma); en chino el `；` de ancho completo también cuenta. Textos nuevos (descripciones de tools, etiquetas) van con frases cortas separadas por punto.
- `db.execute` devuelve `unknown` desde 0.1.42: leer las filas con `rowsOf<T>(resultado)` (exportado de `@agenteschat/db`), no con `.rows as …`.
- `bun run lint` recorre también cachés ignorados (`.atl/.skill-registry.cache.json` que crean otras herramientas): ahí un JSON minificado rompe el lint con 1 error; formatearlo (`biome check --write .atl/…`) o borrarlo, no viene del repo.
- **GHCR sin `gh` autenticado**: sondear el manifiesto con token anónimo (`https://ghcr.io/token?scope=repository:auracore-sas/agentes-chat:pull&service=ghcr.io`) y `Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json` cada 20 s; da 404 hasta que termina el build (~5 min) y luego 200.
- Al conflicto de `WorkspacesPages.tsx` (mobile): reaplicar el guard de **ADR B001** (`me?.user.canCreateWorkspace !== false`) envolviendo la fila `addAccount`; upstream la compactó en una `GroupedRow` de una línea y le quitó el `sub`.
- Antes de renumerar migraciones mirar `_journal.json` de upstream (`grep -o '"idx": 54[0-9]' …`): en 0.1.42 saltó 0549–0551 y nuestro `0549_records` quedó en su lugar sin tocar; el guard de migraciones compara por `created_at`.
- El merge puede conflictuar donde las hunks parecían disjuntas (`es.json`/`pt-BR.ts` añadían claves en la misma línea): resolver conservando ambos lados y volver a pasar `bun test packages/i18n/test` (141 tests) y `bun test packages/engine/test/records.test.ts`.
- **Voz en DEMO (notas de voz)**: el helper local descargable de *Ajustes › Voz* (`agentes-speech` Rust) falla con audios cortos en español (Whisper tiny adivina `ta`/`tl` → `422 unsupported_language` → `noWords`) y descarga el modelo tras 600 s de inactividad (carga en frío de 8–30 s). La configuración operativa que funciona en DEMO es el servicio `speech` del compose con la imagen oficial pinneada por digest, `COMPOSE_PROFILES=https,speech`, `LOCAL_SPEECH_URL=http://speech:8000/v1`, `SPEECH_ENGINES=local` y `SPEECH_LANGUAGE_MIN=0` (Parakeet TDT 0.6B int8 siempre cargado, ~1 s por nota, ~950 MB RAM); borrar antes `/data/speech/*` para que no arranque el helper viejo y recrear `agentes`. El audio no sale del VPS. Es ASR, no LLM: el LLM del agente solo responde al texto ya transcrito. Aplicado en DEMO y GSF (2026-12-30).
- **GSF y Docker pull (IPv6 roto)**: en GSF la IPv6 hacia `ghcr.io` y `pkg-containers.githubusercontent.com` corta a mitad de descarga (`connection reset by peer`; `curl -6` falla). El `/etc/hosts` IPv4 temporal (guardar copia, añadir las IPv4 de `getent ahostsv4`, `docker pull`, restaurar) funcionó el 2026-12-30 pero **el 2027-01-02 se quedó colgado a ~2 KB/s tras 4 GB** sin error ni conexión activa: si el `rx_bytes` de `eth0` no sube, cancelar **por PID** (no `pkill -f`, que mata la propia sesión) y usar directamente la transferencia desde DEMO: `ssh glix-demo 'docker save <imagen> | gzip -1' | ssh gsf 'gunzip | docker load'` (sin `-n` en el receptor, que descarta stdin; ~1,27 GB comprimidos, ~6 min a ~4 MB/s, termina con `Loaded image: …`). Después aplicar a mano los pasos de `deploy.sh`: `AGENTES_IMAGE` en `/opt/agentes/.env` (copia `.env.bak-<stamp>`), `cd /opt/agentes && docker compose up -d agentes`, copiar el runner del contenedor a `/opt/agentes-runner/agentes-runner.mjs` y `systemctl restart agentes-runner`. Comprobar `docker compose up` sin `pull_policy: always` (no la tiene) para que use la imagen local.
- **`office:1` y `media:1` son cajas bajo demanda**: no son servicios ni deben quedarse como contenedores residentes; los wrappers `sudo office` / `sudo media` hacen `docker run --rm` por trabajo. Dejarlas “encendidas” sin un daemon que precargue modelos no mejora latencia; un servicio caliente solo tendría sentido para `media` (Whisper en RAM) si el uso crece. En limpiezas de Docker **no se borran** `office:1`, `media:1`, la imagen `speech` pinneada, `postgres`, `caddy`, `snap-bi`, ni la imagen actual y la anterior de `agentes-chat` (rollback). DEMO tenía 27 imágenes (~108 GB, ~85 GB recuperables) y ~11 GB de build cache.
- **`ops/update-upstream.sh` se detiene en conflicto**: tras resolver y commitear el merge, volver a lanzarlo dice «nothing to do» (count=0) y **se salta** install/regenerar/runner. Hacerlo a mano: `bun install --frozen-lockfile`, `bun run docs:env`, `bun run --cwd packages/tokens tokens`, `bun run --cwd packages/ui icons` + `biome check --write packages/ui/src/icons/source.ts`, y `bun build apps/server/runner/main.ts --target=node --banner '#!/usr/bin/env node' --outfile "$WEB_DIR/runner/agentes-runner.mjs"`.
- **`biome check .` escanea directorios nativos ignorados por git**: después de compilar el APK falla el lint con cientos de errores en `apps/mobile/android/**` y `apps/mobile/modules/*/android/build/**`; borrarlos (`rm -rf apps/mobile/android apps/mobile/modules/*/android/build apps/mobile/modules/*/android/.cxx`, son regenerables por `expo prebuild`) y repetir el gate.
- **Errores de typecheck de upstream (0.1.44 y 0.1.46)**: `apps/server/runner/{chrome-install,cli-copies,maestri-wire}.ts` fallan `typecheck` (4 errores) y son idénticos a `upstream/main` (`git diff --quiet HEAD upstream/main -- <archivo>`); documentarlos y seguir, no son del fork.
- El contador `migrations` del `ops/update-upstream.sh --dry-run` compara `brand` contra `upstream/main`, así que **cuenta también nuestro `0549_records`** (dice 10 cuando las nuevas de upstream son 9). Las reales salen de `git diff --name-only main upstream/main -- 'packages/db/migrations/*.sql'`.
- **Fila «Afiliados» Cloud en móvil**: upstream la añadió en `MeScreen.tsx`/`logic.ts` (Android, enlace a `agentes.chat`); en la marca se deja la lógica (`offersCloudAffiliates`) pero la fila no se pinta (comentario Fork en `MeScreen.tsx`). Reaplicar si un merge futuro la reintroduce.
- **Imagen de `brand` en GHCR**: ahora tarda ~10–11 min; si no hay `gh` autenticado, mirar el estado del run con la API pública (`https://api.github.com/repos/auracore-sas/agentes-chat/actions/runs`) y sondear el manifiesto con el token anónimo de GHCR y los headers `Accept`; `brand-latest` puede apuntar a una imagen anterior, esperar al tag `brand-<sha7>`.
- **APK interno de Android (fuera de Google Play, sin servidor por defecto)**: el build se hace local, no por Actions:
  `cd apps/mobile && EXPO_PUBLIC_API_URL="" APP_VARIANT=production APP_PLATFORM=android APP_ID=chat.agentes.app ./node_modules/.bin/expo prebuild --platform android --clean --no-install`, luego en `apps/mobile/android`
  `JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 ANDROID_HOME=$HOME/Android/Sdk EXPO_PUBLIC_API_URL="" APP_VARIANT=production APP_PLATFORM=android APP_ID=chat.agentes.app ./gradlew --no-daemon --max-workers=2 "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g" "-Pkotlin.daemon.jvmargs=-Xmx2g" "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a" assembleRelease`
  (≈25 min; sin keystore firma con la llave debug local; el APK queda en `app/build/outputs/apk/release/app-release.apk` y
  NO se versiona). El `EXPO_PUBLIC_API_URL=""` activa el modo sin servidor (`blankServer` en `extra`, arranque en `/scan`) y
  quita los intent filters https. **Necesita JDK 17 con `javac`** (`sudo apt-get install openjdk-17-jdk-headless`; el JRE
  `java-17-openjdk-amd64` que había fallaba en `javaCompiler`). Gradle descarga su wrapper 9.4.1 y el SDK instala solo la
  plataforma 37; con 15 GB de RAM conviene `--max-workers=2` y las dos arquitecturas a la vez (≈152 MB de APK).
