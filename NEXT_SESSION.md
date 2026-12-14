# NEXT_SESSION — estado y siguiente paso

> **Léelo primero.** Al cerrar cada sesión se actualiza solo la sección **Ahora** y se añade una entrada fechada en
> **Sesiones** (las 5 más recientes; las viejas se borran). El plan completo está en `ROADMAP.md`; el contrato
> operativo en `ops/AGENTS.md`; el manual humano en `ops/README.md`.
>
> Última actualización: **2026-12-13**

## Ahora (lo que hay que saber sin preguntar)

- **Ramas**: `brand` = nuestros commits (aquí se trabaja) · `main` = espejo de `upstream/main` (solo `--ff-only`).
  **Árbol limpio**: lo de esta sesión está commiteado en `brand` y etiquetado **`brand-2026.12`**.
  Actualizaciones del upstream: **sin verificar esta sesión** (`ops/update-upstream.sh --dry-run`).
- **Producción SIVASA**: VPS Hostinger `72.60.127.131` (`ssh glix-demo`), **https://sivasa.glix.work**, agentes.chat
  **0.1.29** en `/opt/agentes` con Caddy + Let's Encrypt (renueva solo). El **computador de los agentes es el propio VPS**
  (`srv1292988`, modo sistema, un usuario Linux por agente). Backups diarios 03:30 UTC con restauración probada.
- **Marca de nivel A** aplicada y verificada contra `/api/app/auth-config` (workspace Sivasa, acento `#c07d0b`, logo,
  sin feedback, sin telemetría, `PRIVACY_URL`, `TERMS_URL`, `SUPPORT_EMAIL`). Ningún cambio requirió compilar.
- **Correo**: SMTP del cPanel propio (`mail.grisbi.com.ec:465`, buzón `no-reply@grisbi.com.ec`). Invitaciones y
  reseteos activos; entrega verificada a un buzón real.
- **Caja de herramientas**: imagen `office:1` (2,36 GB) + comando `/usr/local/bin/office` + regla de sudo acotada.
  Norma en `ops/toolbox/` (README + `inventory.yml` + `check.sh`), skill del agente en `ops/office/skill/SKILL.md`.
  Probada como usuario **sin privilegios**: PDF de 6 páginas en ~7 s, archivos del propio usuario.
- **Instancia dev**: contenedor `agentes-pg` (PG 18.7 + pgvector) en `127.0.0.1:55432` · API `127.0.0.1:3000` ·
  web **http://localhost:5173** (en dev, `:3000` solo sirve API).
- **Archivos dev**: `FILES_DIR=/home/pvalarezo/agentes-local/files` (storage `disk`). Los 3 adjuntos subidos **antes** del
  cambio están en Postgres: decisión pendiente (borrar o dejar).
- **Runner dev**: servicio systemd de usuario `agentes-runner`, activo, modo host.
- **Config dev**: `.env` en la raíz (ignorado por git) con `WEB_DIR` fuera del repo, `FEEDBACK_RELAY=false`,
  `TELEMETRY=off`, `HOST_COMPUTER_TOKEN`.
- **Documentos**: `ROADMAP.md` (fases 0–6) · `ops/AGENTS.md` (contrato) · `ops/README.md` (manual) ·
  `ops/new-instance.md` (entregar una instancia) · `ops/toolbox/` (la fábrica de herramientas).

## Siguiente sesión — empezar aquí

1. **Dar la caja a los agentes** (30 min): subir `ops/office/skill/SKILL.md` en Ajustes › Skills, activar el alcance
   **"Use skills"** en cada agente y añadir una línea en sus instrucciones ("para informes y archivos usa la skill
   `office-files`; no calcules cifras a mano").
2. **Correo del propietario**: la cuenta owner está registrada como `admin@glix.work`, un buzón que no existe (Exim
   responde 550). Cambiarla a un buzón real y probar un reseteo de contraseña de punta a punta.
3. **Legales**: publicar `privacy.glix.work` y `terms.glix.work` (los enlaces ya salen en el login y hoy dan error),
   o quitar las dos variables de `.env` mientras tanto.
4. **Primer pedido real de SIVASA**: seguirlo por `ops/toolbox/README.md` §6 (capacidad → familia → wrapper →
   inventario → skill → prueba → etiqueta) y cerrar con `ops/toolbox/check.sh`.
5. **Fase 2 del `ROADMAP.md`** (marca del producto) sigue esperando nombre, colores y logo del usuario.
6. Pendiente menor: rotar la contraseña del buzón `no-reply@` (quedó en el historial del chat).

## Trampas aprendidas (no repetir)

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

## Sesiones

### 2026-12-13
- **Instancia de producción**: VPS limpio de Hostinger. Instalador oficial en dos pasadas (`--network domain`, `--computer yes`,
  `--requirements none`), túnel SSH para crear el owner, HTTPS con Let's Encrypt y el propio VPS como computador de los agentes.
- **Marca de nivel A** sin compilar: nombre, acento, logo, feedback/telemetría apagados, `PRIVACY_URL`/`TERMS_URL`/`SUPPORT_EMAIL`.
  Cada cambio se aplica en ~4 s de corte.
- **Correo**: SMTP contra el cPanel propio, con el español de la URL (`%40`, `%3B`), y un bloqueo de cPHulk resuelto con el usuario.
- **Backups**: script + timer diario, y **restauración probada** sobre una base desechable.
- **Runbook** `ops/new-instance.md` (13 secciones) y **caja de herramientas** `office:1` (LibreOffice, pandoc, OCR, DuckDB,
  WeasyPrint) con wrapper + sudo acotado, probada como usuario sin privilegios.
- **Norma de la fábrica** `ops/toolbox/`: familias por confianza, inventario como fuente única, `check.sh` que verifica
  wrapper ↔ inventario, versiones pinneadas, duplicados y skills; skill del agente `office-files`.
- **Comparativa rakazo**: sin linaje con este código; Apache-2.0 frente a AGPL+CLA; multi-VPS por empresa; renombrar la app
  nativa exige APK propio y el dominio `agentes.sh` choca con TRADEMARKS.md. Conclusiones guardadas en memoria, no en el repo.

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
