# NEXT_SESSION — estado y siguiente paso

> **Léelo primero.** Al cerrar cada sesión se actualiza solo la sección **Ahora** y se añade una entrada fechada en
> **Sesiones** (las 5 más recientes; las viejas se borran). El plan completo está en `ROADMAP.md`; el contrato
> operativo en `ops/AGENTS.md`; el manual humano en `ops/README.md`.
>
> Última actualización: **2026-12-11**

## Ahora (lo que hay que saber sin preguntar)

- **Ramas**: `brand` = nuestros commits (aquí se trabaja) · `main` = espejo de `upstream/main` (solo `--ff-only`).
  `git status` limpio. Actualizaciones pendientes del upstream: **0** (`ops/update-upstream.sh --dry-run`).
- **Instancia dev**: contenedor `agentes-pg` (PG 18.7 + pgvector) en `127.0.0.1:55432` · API `127.0.0.1:3000` ·
  web **http://localhost:5173** (en dev, `:3000` solo sirve API).
- **Archivos**: `FILES_DIR=/home/pvalarezo/agentes-local/files` (storage `disk`). Los 3 adjuntos subidos **antes** del
  cambio están en Postgres: decisión pendiente (borrar o dejar).
- **Runner** (computador de los agentes): servicio systemd de usuario `agentes-runner`, activo, modo host.
- **Config**: `.env` en la raíz (ignorado por git) con `WEB_DIR` fuera del repo, `FEEDBACK_RELAY=false`, `TELEMETRY=off`,
  `HOST_COMPUTER_TOKEN` (también en `~/.agentes/host-computer-token`).
- **Documentos**: `ROADMAP.md` (fases 0–5) · `ops/AGENTS.md` (contrato para agentes) · `ops/README.md` (manual).

## Siguiente sesión — empezar aquí

1. **Fase 2 del `ROADMAP.md`: marca blanca superficial.** Falta del usuario: **nombre del producto, colores (hex) y
   logo (opcional)**. Sin eso no se puede empezar.
2. Un **solo commit** `feat(brand): …` (separado de `ops/`), con: `packages/brand/` + una línea en
   `packages/i18n/src/load.ts`, `apps/web/index.html`, `manifest.webmanifest`, About (con la atribución intacta),
   `tokens.css` + `bun run --cwd packages/tokens tokens`, iconos e imágenes de correo. Al aprobar: `git tag brand-YYYY.MM`.
3. Si sobra tiempo: **Fase 3** (retención de particiones, miniaturas en la subida, índice de contenido de archivos,
   set de evaluación de búsqueda en español).

## Trampas aprendidas (no repetir)

- **No** uses `pkill -f` con un patrón que aparezca en tu propio comando: mata la sesión. Mata por PID:
  `pid=$(ss -ltnpH "sport = :3000" | grep -o 'pid=[0-9]*' | cut -d= -f2); kill $pid`.
- `agentes-runner status` dice `Not connected` en modo host: **falso negativo** (el token está en un archivo, no en
  `config.json`). La verdad está en `machines.online` o en Settings › Devices.
- `bun install --frozen-lockfile` reporta 2 paquetes fallidos (patch de `react-native-screens`, solo la app Expo).
  Web y servidor compilan igual.
- Si se borra el directorio de trabajo de la sesión, `bash` deja de funcionar: recrea la ruta con un archivo
  (`write`) antes de seguir.
- Disco al ~98 %: evitar builds completos innecesarios. Queda `/opt/agentes` (103 MB): `sudo rm -rf /opt/agentes`.
- El upstream se mueve rápido (276 commits en 43 h): nunca actualizar a mano; usar `ops/update-upstream.sh --backup`.

## Sesiones

### 2026-12-11
- **Reset completo**: borrados el clon anterior, la base, el runner y los restos del instalador oficial (contenedores,
  volúmenes, redes e imagen de 2,9 GB). Clon nuevo en `63be05b3` (10-dic 22:14).
- **Estructura de operación**: `upstream` / `main` espejo / `brand`; `ops/update-upstream.sh` (fusiona, instala si cambia
  el lockfile, regenera tokens e iconos y **recompila el runner**), `ops/README.md`, `ops/AGENTS.md`, `ROADMAP.md`.
- **Instancia**: `FILES_DIR` a disco, feedback y telemetría apagados, runner reinstalado como computador host.
- **Investigación** (para decidir): búsqueda y particiones de `messages`, retención, adjuntos/miniaturas, rendimiento
  medido, año 3; comparativas con alook, orbit, QM, Trina AX, TaroBird, AstrBot y Octop.

### 2026-12-10
- Instancia local levantada desde cero, runner conectado, prueba real de un agente (DeepSeek) ejecutando código en la
  laptop; instalador oficial abortado por el puerto 3000 y limpiado por completo.
