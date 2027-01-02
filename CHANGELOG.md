# Changelog

Cambios de **esta copia** (fork de empresa): operación, marca y caja de herramientas de los agentes. Los cambios
del producto que vienen del repositorio oficial no se repiten aquí: están en su historial y en
`ops/update-upstream.sh`.

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones con el esquema
`AAAA.MM` de la rama `brand` (`git tag brand-AAAA.MM`). Cada sección corresponde al **tag de git**
`brand-AAAA.MM.N` anotado en su encabezado (el tag apunta al commit de cierre de esa versión); el estado actual de
las instancias y las fases están en `ROADMAP.md`, y la sesión en curso en `NEXT_SESSION.md`.

## [2027.01.2] - 2027-01-02 · tag `brand-2027.01.2`

### Operación
- **GSF desplegado en `0.1.46`** (`ghcr.io/auracore-sas/agentes-chat:brand-1bdb767`): respaldo `2027-01-02T01:53:30Z`
  (db 38 MB · files 171 KB), `.env.bak-20270102T020903Z`, **531 migraciones** (+9), datos intactos (1 org · 3 agentes ·
  65 canales · 1.589 mensajes), `records` 5 tablas, 4 tablas nuevas presentes, 5 contenedores sanos, runner del host
  actualizado y activo, health 200 `0.1.46`, root 200, sin errores en logs, `feedback=false`.
- **El pull directo desde GHCR volvió a fallar en GSF**: con el `/etc/hosts` IPv4 temporal (que sí resolvía, `v6=000`,
  `v4=401`) la descarga se quedó colgada a ~2 KB/s tras 4 GB, sin error ni conexión activa. Se canceló y se usó la
  alternativa probada: imagen transferida desde DEMO con `ssh glix-demo 'docker save … | gzip -1' | ssh gsf 'gunzip |
  docker load'` (~1,27 GB comprimidos, ~6 min, firma `Loaded image: …`). Después, los pasos equivalentes a
  `ops/deploy.sh` se aplicaron a mano por ssh: `AGENTES_IMAGE` en `.env`, `docker compose up -d agentes`, copia del
  runner al host y `systemctl restart agentes-runner`. `/etc/hosts` restaurado idéntico al original y backup eliminado.
- **Ambas instancias en `0.1.46`**: DEMO con `brand-1bdb767` y GSF con la misma imagen.

## [2027.01.1] - 2027-01-02 · tag `brand-2027.01.1`

### Operación
- **Upstream `0.1.46` en `brand`**: `upstream/main` `93bcdbf933` (128 commits desde `0f1799c967`, versiones 0.1.45 y
  0.1.46, `ios-v0.1.42`, `desktop-v0.9.30/31`) mergeado en `1bdb76713c`. `main` espeja `93bcdbf933`.
- **Fixture del fork**: 9 migraciones aditivas nuevas (0568 `access_records`, 0569 `two_factors`, 0576, 0578–0583);
  ninguna env nueva obligatoria (`DATABASE_DIRECT_URL`, `DATABASE_IDLE_TIMEOUT_MS`, `ACCESS_RECORDS_DAYS=180`,
  `COUNTRY_FROM_CLOUDFLARE=false`, todas opcionales con default); `bun.lock` cambió (2 paquetes); sin cambios de
  upstream en `Dockerfile`/compose (son nuestros).
- **Conflicto único**: `apps/mobile/src/features/me/MeScreen.tsx`. Upstream quitó `usePageRow` y el split de dos
  paneles; se tomó su versión y se reaplicó el delta del fork (sin `CLOUD_AFFILIATES_URL`, `HELP_SHOWN` en la fila de
  Ayuda, sin la fila de Afiliados Cloud).
- **Gate**: `check:boundaries` ok, `check:migrations` ok, `lint` ok (solo warnings), `typecheck` con los **mismos 4
  errores preexistentes de upstream** en `apps/server/runner/{chrome-install,cli-copies,maestri-wire}.ts` (idénticos a
  `upstream/main`); tests enfocados en verde: `bad-actor` (538), `workspace-create-owner` (engine 2 + server 2),
  `help-menu` (8), `settings-nav` (22), `records` (13), `records-migration-idempotent` (1), `i18n` (146), móvil `me` (6).
- **DEMO (sivasa) desplegado en `0.1.46`** (`ghcr.io/auracore-sas/agentes-chat:brand-1bdb767`): respaldo
  `2027-01-02T01:30:32Z` (db 5,9 MB · files 2,6 MB · office 70 KB), `.env.bak-20270102T013438Z`, **531 migraciones**
  (+9), datos intactos (1 org · 6 agentes · 18 canales · 276 mensajes), `records` 5 tablas / 2 filas / 9 historial,
  5 contenedores sanos (`agentes`, `speech`, `postgres`, `caddy`, `snapbi`), runner del host actualizado y activo,
  health 200 `0.1.46`, `feedback=false` en `auth-config`.
- **GSF** se actualizó a `0.1.46` en la sesión del mismo día (ver `[2027.01.2]`). El pendiente de subir GSF queda cerrado.

### Decisiones y notas
- **Doble factor y registros de acceso (ADR 0353)**: llegan activados; `ACCESS_RECORDS_DAYS=180` por defecto guarda IP,
  programa e inicios de sesión. Decidir el valor para SIVASA y GSF (0 si no hay deber legal) y publicar la política de
  privacidad que upstream actualizó en el mismo cambio.
- **APK interno**: sigue pendiente y se compilará sobre `0.1.46` (no se construyó en esta sesión).

## [2026.12.15] - 2026-12-30 · tag `brand-2026.12.15`

### Operación
- **GSF desplegado en `0.1.44`** (`ghcr.io/auracore-sas/agentes-chat:brand-39b50f2`): respaldo
  `2026-12-30T22:16:31Z`, `.env.bak-20261230T221633Z`, **522 migraciones**, datos intactos (3 agentes · 65 canales ·
  1.553 mensajes), `records` 5 tablas / 0 filas, runner del host actualizado (`runner-actualizado`) y activo, health
  200 `0.1.44`. La imagen se transfirió desde DEMO (`docker save | ssh gsf docker load`) porque el `docker pull` fallaba
  por IPv6 roto hacia el CDN de GitHub en GSF.
- **Voz configurada también en GSF** (solo configuración, `.env.bak-20261230T222019Z`): misma receta que DEMO
  (`COMPOSE_PROFILES=https,backup,speech`, `AGENTES_SPEECH_IMAGE=ghcr.io/agentes-chat/speech@sha256:1790611809…c712`,
  `SPEECH_LANGUAGE_MIN=0`, `SPEECH_ENGINES=local`, `LOCAL_SPEECH_URL=http://speech:8000/v1`). El servicio `speech`
  (imagen 2,21 GB) arrancó healthy con modelos cargados en 6,3 s (~873 MB RAM); la app reporta
  `voice messages engines: ["local"]`. GSF queda con 5 contenedores sanos (`agentes`, `speech`, `postgres`, `caddy`,
  `backup`).
- **Trampa de red en GSF**: su IPv6 hacia `ghcr.io`/`pkg-containers.githubusercontent.com` se corta a mitad de
  descarga (`connection reset by peer`; `curl -6` falla). Solución temporal: añadir las IPs IPv4 de `ghcr.io` y
  `pkg-containers.githubusercontent.com` en `/etc/hosts` durante el `docker pull` y restaurar después; alternativa
  probada: transferir la imagen desde DEMO con `docker save | ssh gsf 'docker load'` (sin `-n` en el receptor).

## [2026.12.14] - 2026-12-30 · tag `brand-2026.12.14`

### Voz (reconocimiento de voz) en DEMO
- **Diagnóstico**: el helper local descargable (`agentes-speech`, Rust/sherpa-onnx) que estaba en marcha en DEMO fallaba con
  audios cortos en español: Whisper tiny adivinaba `ta`/`tl` (tamil/tagalo) y el helper respondía `422 unsupported_language`,
  dejando las notas de voz con `noWords: true` («(voice message: the words could not be made out)»); además descarga los
  modelos tras 600 s de inactividad, por lo que la primera nota tras una pausa tardaba 32–40 s.
- **Corrección solo de configuración en DEMO (sin tocar código)**: se cambió al **servicio `speech` del compose** (Parakeet
  TDT 0.6B v3 siempre cargado) pinneando la imagen oficial
  `ghcr.io/agentes-chat/speech@sha256:1790611809403caf8a9ea3887241f19fad1b8aa22a30e9b2519ad7065cc3c712` y poniendo en
  `.env` (respaldo `.env.bak-20261230T210805Z`): `COMPOSE_PROFILES=https,speech`, `LOCAL_SPEECH_URL=http://speech:8000/v1`,
  `SPEECH_ENGINES=local`, `SPEECH_LANGUAGE_MIN=0`; se borraron los archivos del helper viejo en `/data/speech` y se
  recreó `agentes`. Verificado: `agentes-speech-1` healthy (~948 MB RAM), app `voice messages engines: ["local"]`, health
  200 `0.1.44`, y los dos audios de prueba transcritos en **~1,1 s** («Hola clics» / «Hola Glitz.»). El audio no sale del
  VPS; para GSF queda pendiente aplicar la misma configuración.
- **Arquitectura**: la voz es un modelo **ASR** (Parakeet 0.6B int8 + Whisper tiny solo para detectar idioma) local, no un
  LLM; el LLM del agente solo responde al texto ya transcrito. Notas de voz funcionan igual en web y móvil; el APK no
  cambia. `SPEECH_LANGUAGE_MIN=0` es ideal para español/inglés; para idiomas fuera de Europa añadir motor de respaldo.
- **Evaluación de `tinyasr`** (`dkaraush/tinyasr`, Apache-2.0, Rust/C API, modelos INT4 de ~30–38 MB, español en
  `en-es-it-pt` ~32 MB, ~120 MB RAM, sin AAR/JNI listo): candidato para **dictado en vivo en el APK Android** (módulo
  nativo Expo + JNI/cargo-ndk + AudioRecord PCM 16 kHz) o transcripción en el teléfono; estimado 3–6 días de spike.
  Hoy no hay dictado dentro del campo: se usa el micrófono de Gboard o la nota de voz.

### Operación
- **Estado Docker de DEMO**: 5 contenedores corriendo y sanos (`agentes-agentes-1`, `agentes-speech-1`,
  `agentes-postgres-1`, `agentes-caddy-1`, `agentes-snapbi-1`), 27 imágenes (~108 GB, ~85 GB recuperables) y ~11 GB de
  caché de build. `office:1` (2,38 GB) y `media:1` (5,5 GB) son cajas **bajo demanda** (`docker run --rm` vía wrappers
  `sudo office`/`sudo media`), no servicios: no aparecen en `docker ps` y se conservan. Limpieza de imágenes viejas
  ofrecida y pendiente de aprobación.

## [2026.12.13] - 2026-12-30 · tag `brand-2026.12.13`

### Marca blanca
- **Enlace «Afiliados» de agentes.chat Cloud oculto también en la web**: el ítem que upstream agregó al menú de cuenta
  (`Sidebar.tsx`, `AccountMenu`) para dueños de servidores self-hosted ya no se pinta (`39b50f27bc`); los tests de
  menú (`referrals`, `profile-menu`, `sidebar-personal`, `plan-limits`) y el de móvil (`referrals.test.tsx`) ahora
  verifican que la fila no aparece. La lógica `showsCloudAffiliates`/`offersCloudAffiliates` y el `/refer` propio del
  servidor quedan intactos.
- **Desplegado en DEMO (Sivasa)**: `ghcr.io/auracore-sas/agentes-chat:brand-39b50f2` → health 200 `0.1.44`,
  522 migraciones, datos intactos (6 agentes · 18 canales · 260 mensajes), `records` 5 tablas, runner activo;
  respaldo `.env.bak-20261230T140704Z`. **GSF sigue en 0.1.42** (`brand-f0401c7`).

## [2026.12.12] - 2026-12-30 · tag `brand-2026.12.12`

### Operación
- **Upstream v0.1.44**: `upstream/main` `0f1799c967` (116 commits, tags `v0.1.43`/`v0.1.44`, Android 0.1.44, iOS 0.1.41, extensión 0.3.1)
  mergeado en `brand` (`aa6e6a60d3`). 5 migraciones nuevas reales (`0562_cli_releases_agents`,
  `0563_server_calls`, `0564_department_budget`, `0565_agent_mail_signature`, `0567_connection_resources`), 21 archivos
  del runner, `bun.lock` con React Native `0.88.2`; variables nuevas opcionales `CONNECTOR_REVIEW_USER_IDS`,
  `AGENT_MAIL_SIGNATURE_ORGS`, `CALLS_SERVICE_URL`. Conflictos esperados solo en `MeScreen.tsx` y `logic.ts`,
  resueltos conservando `HELP_SHOWN` y la lógica de afiliados de upstream; en la marca se **oculta la nueva fila
  «Afiliados» del programa Cloud** (enlace a agentees.chat) y se mantiene la Ayuda oculta. `chore`: imports del test
  `records-migration-idempotent` reordenados (`9ef0914a9d`).
- **Gate**: `boundaries`, `migrations` y `lint` OK (tras borrar artefactos `android/build` de la compilación del APK,
  que Biome escanea aunque git los ignore); tests enfocados en verde (RECORDS, i18n 142, workspace-create, help-menu,
  settings-nav, móvil help/menu/me/blank/server-choice/app-id/native-build). `typecheck` solo reporta 4 errores
  preexistentes de upstream en `apps/server/runner/{chrome-install,cli-copies,maestri-wire}.ts`, idénticos a
  `upstream/main`.
- **Despliegue DEMO (Sivasa)**: imagen `ghcr.io/auracore-sas/agentes-chat:brand-9ef0914` en `sivasa.glix.work`:
  respaldo `2026-12-30T13:51:40Z`, health 200 `0.1.44`, **522 migraciones**, datos intactos (6 agentes · 18 canales ·
  260 mensajes), `records` con 5 tablas / 2 filas / 9 de historial, runner del host actualizado y activo, CSS
  `sidebar__help` presente (Ayuda oculta). **GSF queda en 0.1.42** (`brand-f0401c7`) hasta aprobar el resto.
- **Observación DEMO**: su `.env` tiene `TERMS_URL=https://terms.glix.work` y `PRIVACY_URL=https://privacy.glix.work`,
  que no responden (código 000); en un APK que apunte a DEMO los enlaces de políticas del alta/inicio saldrían desde
  la configuración del servidor salvo quitarlos del `.env`, publicarlos o ocultarlos en código.

## [2026.12.11] - 2026-12-29 · tag `brand-2026.12.11`

### App móvil (Android, uso interno)
- **Ayuda oculta en la marca del fork**, igual que en la web: fuera el botón `?` del pie del menú (`MenuFoot.tsx`), la
  fila «Ayuda» en «Vocé» (`MeScreen.tsx`) y las entradas «Contáctanos» / «Enviar comentarios» de la búsqueda de ajustes.
  Interruptor `HELP_SHOWN = false` en `src/features/me/logic.ts` para revertir. Las páginas de políticas
  (`TERMS_URL`/`PRIVACY_URL`), el formulario de comentarios y el chat de soporte ya no aparecen por la configuración
  del servidor (`FEEDBACK_RELAY=false`, sin `SUPPORT_CHAT_*`), el mismo mecanismo que en la web.
- **Build sin servidor por defecto** (`EXPO_PUBLIC_API_URL=""`): `blankServer: true` en `extra`, sin enlaces
  universales/App Links a ningún sitio (`unpaired.invalid` solo como marcador que ningún parser rechaza) y la primera
  pantalla es el escáner QR (`/scan`) para elegir el servidor con el código de «Abrir no celular» de la web. Hasta
  escanear no se llama a ningún servidor; luego queda guardado en el teléfono como cualquier servidor elegido.
- **APK interno compilado** (fuera de Google Play): `chat.agentes.app` `0.1.43` (versionCode 1), release firmado con
  la llave debug local, `arm64-v8a` + `armeabi-v7a`, 152 MB, sha256
  `90953343b2842d1c2d6b6103efbbc4363ed47c9c555c4f944ebe73a5fb28b79f`; copia en
  `~/Downloads/agentes-interno-0.1.43.apk` (ignorado por git; el proyecto nativo generado vive en `apps/mobile/android/`).
- **Receta y trampa**: requiere **JDK 17 completo** (`sudo apt-get install openjdk-17-jdk-headless`; el `java-17` previo
  era solo JRE y Gradle falló en `javaCompiler`), `JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64`, SDK de Android y
  ~25 min de build; detalle en `ops/AGENTS.md` §8.

## [2026.12.10] - 2026-12-29 · tag `brand-2026.12.10`

### Documentación
- **`NEXT_SESSION.md` pasa a ser volátil**: solo apunta lo hecho en la sesión actual y lo pendiente/sugerido para la
  siguiente; se reescribe al cerrar cada sesión. El histórico de sesiones y el estado acumulado salen de ahí: van al
  `CHANGELOG.md` (con su tag) y al `ROADMAP.md` (fases y tareas).
- **`CHANGELOG.md` completo**: se añaden las secciones que faltaban de los tags `brand-2026.12.3`, `brand-2026.12.4`
  y `brand-2026.12.7`, y cada versión lleva su tag de git en el encabezado.
- **`ROADMAP.md` al día**: «Estado actual», nuevo «Estado de las instancias» (Sivasa DEMO y GSF) y «Fases activas»
  con RECORDS/B005, CRM/B006, MIS/B007 (aparte), calidad de respuesta/B008 y la implementación de SIVASA; casillas
  de las fases 0/1/2/4 puestas al día.
- **Reglas para agentes**: `ops/AGENTS.md` gana §7.b (qué va en cada documento y cómo no chocar con upstream) y §8
  (trampas aprendidas, movidas desde `NEXT_SESSION.md`); el bloque del fork de `AGENTS.md` apunta a la regla de los
  cuatro documentos.

## [2026.12.9] - 2026-12-29 · tag `brand-2026.12.9`

### Operación
- **Upstream v0.1.42**: `upstream/main` `1c8c284421` (174 commits, tags `v0.1.40`–`v0.1.42`) mergeado en `brand` (`f0401c70a3`): 8 conflictos mecánicos (`_journal.json` con `0549_records` + 0552–0561 sin renumerar, `packages/db/src/index.ts`, `access.ts`, `tools/types.ts`, i18n `es`/`pt-BR`, `WorkspacesPages.tsx` con el guard ADR B001, `bun.lock`); 8 migraciones nuevas (0552–0561); sin variables de entorno nuevas; features del fork (RECORDS, `WORKSPACE_CREATE`, `SUDO_HELPERS`, Help oculto) verificadas intactas.
- **Imagen y despliegue**: `ghcr.io/auracore-sas/agentes-chat:brand-f0401c7` construida por `brand-image` y desplegada con `ops/deploy.sh` en **Sivasa DEMO** y **GSF**: health 200 `0.1.42` (`database: ok`), **517 migraciones**, datos y `records` intactos, runners del host activos, WAL-G/PITR de GSF sin tocar, respaldos previos (`2026-12-29T03:08:11Z` y `03:29:52Z`).

### Corregido
- **i18n de RECORDS**: las descripciones de `records_update` y `records_create_table` dejan de usar `;` y `—` (regla `plain-marks` nueva de upstream) en los 12 locales, `en.ts`, `pt-BR.ts` y zh-Hans (`；`).
- **Test de `0549_records`**: `records-migration-idempotent.test.ts` lee las filas con `rowsOf()` porque `db.execute` pasó a devolver `unknown`.

## [2026.12.8] - 2026-12-27 · tag `brand-2026.12.8`

### Corregido
- **RECORDS (ADR B005)**: `records_update_field` al cambiar `name` de un campo ahora migra la clave en `records.rows.data` de todas las filas de la tabla (también las borradas lógicamente) dentro de la misma transacción, dejando el conteo en el historial (`renamed`) y rechazando el nombre anterior como campo desconocido; `label` sigue siendo el cambio solo de texto.

### Operación
- **GitHub Actions del fork reactivado**: los workflows del fork estaban desactivados por GitHub (*«Workflows are not currently being run on this fork due to the scale of GitHub Actions usage»*, visible en la página del workflow); `auracore-sas` los reactivó el 2026-12-27, así que `brand-image` vuelve a publicar `ghcr.io/auracore-sas/agentes-chat:brand-<sha7>` al empujar a `brand`.
- **Contextos de workspace**: GSF reemplazó la regla «base operativa con lectura y escritura» por la de RECORDS (`records_*`, skill `data-tracker`) y Sivasa recibió el bloque completo (búsqueda web/extracción de datos + RECORDS), que no tenía.

### Decidido
- **MIS fuera del núcleo**: después de medir el churn de upstream y el coste de mantenimiento, MIS queda como **proyecto aparte instalado en el mismo VPS** (mismo compose, `/informes` vía Caddy, sesión de agentes.chat, conector MCP custom con JWT firmado, PWA); ADR B007 marcado como rechazado como nativo y brief para su mantenedor en `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md` (fuera de ambos repos).
- **Calidad de respuesta de los agentes (ADR B008, borrador `Proposed`)**: revisión del loop con evidencia de GSF; pendiente el A/B en DEMO (estilo técnico + modelo fijado) antes de tocar prompt o modelo.

## [2026.12.7] - 2026-12-26 · tag `brand-2026.12.7`

### Operación
- **Upstream v0.1.39**: `upstream/main` `194988ee0e` (501 commits; servidor 0.1.34 → **0.1.39**) mergeado en `brand`
  (`a94c77662d` + `f11090ddfd`); conflictos resueltos en `Dockerfile` (etapas nuevas de fuentes + capas del fork),
  `CommandMenu.tsx` (Help sigue oculto; se agrega `calls`), `gateway.ts` (`unaskedAtNever` con `PolicyTool`,
  conservando `alwaysAsks`), `run-policy.ts` (`records` + `meetings`) y `types.ts` (`approvalId` duplicado).
- **Migración `0549_records`**: nuestro `0513_records` chocaba con `0513_handoff_call` → renumerada a
  **`0549_records.sql`** (idx 549, snapshot y journal con drizzle-kit), idempotente (`IF NOT EXISTS`,
  `CREATE OR REPLACE FUNCTION`, trigger en `DO $$`) y con test `packages/db/test/records-migration-idempotent.test.ts`.
- **Despliegue**: imagen `agentes-brand:0.1.39-f11090d` en **Sivasa DEMO** y **GSF** tras borrar en cada BD la fila 477
  de `drizzle.__drizzle_migrations` (el guard compara por posición): 509 migraciones, health 0.1.39, datos y `records`
  intactos, runners del host actualizados y activos, WAL-G/PITR de GSF intacto. Nota de seguridad: el log de arranque
  imprime `S3_ACCESS_KEY_ID` sin enmascarar (upstream enmascara `*_SECRET/KEY/TOKEN`, no `*_ID`); reportable a upstream.

## [2026.12.6] - 2026-12-24 · tag `brand-2026.12.6`

### Añadido
- **RECORDS (ADR B005, v1)**: almacén de registros tipados en el schema Postgres `records` (`tables`, `fields`, `rows`,
  `history`, `grants`), migración **`0513_records.sql`** con trigger append-only en `records.history`. Motor en
  `packages/engine/src/records/` con validación de nombres ASCII `snake_case` derivados del label en el idioma del
  workspace, tipos (`text`, `long_text`, `number`, `date`, `boolean`, `select`, `multi_select`, `reference`,
  `attachment`), `required`/`unique`, opciones, máquina de estados en `select` con aristas `sensitive`, referencias con
  grant de lectura y auditoría con agente + run + persona detrás + aprobador. Permisos en dos capas: scopes
  `records:read|write|admin` (en `agent_scopes`) y grants por tabla/agente (`records.grants`, con nivel, otorgante,
  expiración y revocación). Borrado/restauración lógicos y archivado sin hard delete; export CSV a Drive.
- **17 herramientas `records_*`** en el Tool Gateway (listar/describir/consultar/leer/historial/exportar, insertar,
  actualizar, borrar/restaurar, crear/editar/archivar tablas y campos, conceder/revocar accesos), cargadas por demanda
  en el grupo «Records». Aprobación humana obligatoria para esquema, grants, borrar/restaurar y transiciones sensibles
  (`ToolDefinition.alwaysAsks` y `sensitiveInput`, `ToolContext.approvalId`).
- **Skill `data-tracker`** (`docs/skills/data-tracker/SKILL.md`) con el árbol de decisión (respuesta puntual / sistema
  conectado / tablero / records / office / wiki), reglas de idioma y de trabajo con registros.
- **i18n del área Registros**: etiqueta «Registros» y textos de nivel en el control de acceso (12 locales), orden e
  icono de tabla en `packages/client`/web.
- **ADR del fork en `docs/adr/brand/`**: B001–B007 con índice; `docs/adr/` queda idéntico a upstream. B005 pasa a
  **Accepted — implementado v1** (la grilla humana queda para v2).

### Corregido
- Las referencias internas a los ADR del fork citan `B00N` (antes 0294/0295/0329/0330/0331) en `ops/`, schema,
  `command-policy`, tests y `.env.example`.

## [2026.12.5] - 2026-12-23 · tag `brand-2026.12.5`

### Añadido
- **OfficeCLI `1.0.166` en la caja `office:1`** (`office-document-edit` en el inventario): `sudo office edit <verbo>`
  crea, lee y edita `.docx`, `.xlsx` y `.pptx` (OfficeCLI, Apache-2.0) sin instalar nada en el host ni en el home de
  los agentes; binario pinneado con `SHA256SUMS` en el build y `OFFICECLI_NO_AUTO_RESIDENT=1` para que cada
  invocación en contenedor `--rm` escriba a disco. Skill `office-files` actualizada en la repo y en Sivasa (v6) y
  GSF (v7) con la sección de comandos y ejemplos.
- **Verificación de versión de la caja**: fuente única `ops/toolbox/VERSION` (`2026.12.2`), comando
  **`sudo office version`** (imprime `toolbox=`, `image_id=`, `officecli=` y las versiones de las librerías pip),
  comprobaciones en `ops/toolbox/check.sh` (VERSION ↔ wrapper ↔ pin de OfficeCLI ↔ inventario ↔ skill) y
  **`ops/toolbox/status.sh`**, que compara todas las VPS de `ops/instances.yml` contra el repo (wrapper, Dockerfile,
  versión, OfficeCLI, pins pip y skill `office-files`) y sale con código 1 si hay deriva.


- **Caja multimedia `media:1`** (`ops/media/`, familia `media` del toolbox): `ffmpeg/ffprobe`, **faster-whisper 1.2.1**
  (Whisper `small` int8, CPU) y **piper-tts 1.9.2** (voz `es_ES-davefx-medium`), sin red en ejecución y modelos
  horneados en el build (revisiones de Hugging Face fijadas); wrapper `sudo media` con límites por VPS
  (`/etc/default/agentes-media`), `/tmp` 2 GB y `--user` del agente; CLI (`ops/media/cli.py`) con `info`, `audio
  cut|compress`, `extract-audio`, `video slideshow|compress`, `transcribe`, `subtitles`, `voice`, `thumbnail`, `frames`,
  `version` y alias en español; `sudoers.d-media`, política `sudo` ampliada (ADR B003) y skill **`multimedia`**
  instalada en GSF solo para Glix. Desplegada en GSF y Sivasa (imagen 2.55 GB). `media version` y `status.sh` en
  `2026.12.2` (verificado en las 2 instancias).
- **Arreglos en `office`**: `sudo office ocr` acepta imágenes (`--image-dpi 150` por defecto) y devuelve 0 si el PDF
  salió válido pese al aviso de `pikepdf` (código 15); `sudo office edit view <archivo>` usa el modo `text` si no se
  indica otro. Skill `office-files` reconciliada con las correcciones de Glix (`view` con modo, `set` sobre el `run`,
  aviso `w:charset` heredado) y propagada a Sivasa y GSF.
- **`ffmpeg`/`ffprobe` en el host** (paquete `apt` en GSF y Sivasa, excepción documentada en ADR B003) para que
  la herramienta interna `review_media` funcione.

- **Ajustes `media`/`office` (2026-12-23, toolbox `2026.12.3`)**: `media video slideshow` con `--audio` y sin
  `--seconds` reparte la duración del audio entre las imágenes (nuevo `--fit-audio/--ajustar-audio`); con `--seconds`
  explícito más corto que la voz, la última imagen se extiende (no se corta la voz). `media transcribe` acepta
  `--model` (solo `small` horneado; otro responde claro) y `--contexto/--initial-prompt`, y avisa por stderr que se
  revisen cifras/años. `office ocr` amplía ×2 las imágenes chicas antes del OCR y ya no imprime el traceback cosmético
  de `pikepdf`; `office edit validate` muestra los 4 errores heredados `w:charset` como **aviso** con código 0.
  Skills: `office-files` v8 (GSF)/v7 (Sivasa), `multimedia` v3 (solo Glix en GSF); `status.sh` y `check.sh` en
  `2026.12.3`.

- **Caja `media` con Whisper `medium` (2026-12-23, toolbox `2026.12.4`)**: se hornea también
  `Systran/faster-whisper-medium` (revisión fijada, ≈1,5 GB) además de `small` (por defecto); `media transcribe
  --model medium` disponible para audios con cifras/montos/nombres (más lento, ≈2–3× `small`), `large-v3` fuera por
  ahora. La skill `multimedia` v4 (solo Glix) documenta `medium`, `--text-out/--srt-out` y cuándo usar cada modelo;
  `media version` informa `whisper_models=small,medium`. Imagen `media:1` en ambas VPS (≈5,5 GB en disco);
  `office-files` v9 (GSF)/v8 (Sivasa) con la mención de versión `2026.12.4`; `status ok`.

- **Multi-marca en `office` (2026-12-23, toolbox `2026.12.5`)**: marcas como datos en `/opt/office/brands/<slug>/`
  (`brand.yml` + `logo.png`, sin reconstruir la imagen), `/opt/office/default.brand` por instancia y
  `/opt/office/agents/<usuario>.brand` como marca por defecto de un agente (sin bloqueo); `--brand <slug>` en
  `office report` y `office render` y comandos `office brand list|show` (sin Docker). Primera empresa nueva:
  **PRONTONET/NEONET** (desde neonet.ec; azul #0D1B4B/#223483, naranja #FF9F1C, logo claro) para **Neo**
  (`ag-77f5a242` → `prontonet`); Marcus y Glix quedan con Corporación SF por defecto (Glix puede elegir cualquier
  marca). Instrucciones de Neo y Marcus actualizadas; `office-files` v10/v9 y `multimedia` v5; ADR B004.

## [2026.12.4] - 2026-12-21 · tag `brand-2026.12.4`

### Operación
- **Upstream**: `upstream/main` `6581ab672a` (v0.1.34) → `5f86523703` (102 commits; el servidor sigue en 0.1.34)
  mergeado en `brand` (`d498dca9df`) limpio; 6 migraciones nuevas (465 en ambas instancias), 13 archivos del runner,
  `bun.lock` con `@sapphi-red/web-noise-suppressor@0.4.2`, env nuevas `APPS_MCP_CALLS_PER_10_MIN` y `SURFACES`.
- **Despliegue**: imagen GHCR `brand-d498dca` en Sivasa y GSF con `ops/deploy.sh` (respaldo, pull, runner del host,
  health 200, 465 migraciones, datos intactos); características del fork (Help oculto, `WORKSPACE_CREATE`, `sudo
  office`, ADRs B001/B002) verificadas.
- **Acceso SSH**: tras un bloqueo temporal, las llaves de los servidores pasan a `~/.ssh/hostinger` (Sivasa) y
  `~/.ssh/agentes-gsf` (GSF), entrando como `root`.

## [2026.12.3] - 2026-12-16 · tag `brand-2026.12.3`

### Añadido
- **`WORKSPACE_CREATE=owner`** (ADR B001): solo el owner fijado de la instalación crea workspaces; en web y teléfono
  se ocultan «Adicionar workspace» y «Adicionar otra cuenta» a los miembros; desplegado en Sivasa.
- **Imagen por capas, GHCR y `ops/deploy.sh`**: `Dockerfile` por capas (manifiestos con `COPY --parents`, build web
  cacheado), `.github/workflows/brand-image.yml` publica `ghcr.io/auracore-sas/agentes-chat:brand-<sha7>` y
  `brand-latest`, y `ops/deploy.sh` con inventario `ops/instances.yml` (respaldo, imagen, `AGENTES_IMAGE`, runner del
  host, health) estrenado en Sivasa.
- **Producción GSF**: `https://agentes.powerfin.xyz` en VPS Contabo (alias `gsf`), alta en `ops/instances.yml`,
  `WORKSPACE_CREATE=owner`, `SOURCE_URL` al fork, computador en el propio VPS, caja `office:1` y skill `office-files`
  adaptada a GSF, marca y contexto de Corporación SF (Presentación Corporativa 2026) y multi-marca después.
- **ADR B002 (antes 0295)**: `sudo` permitido solo para los ayudantes `office`/`informe` en la política de comandos;
  `ops/deploy.sh` corregido con `ssh -n` para que `--all` no se comiera la línea siguiente del inventario.

## [2026.12.2] - 2026-12-15 · tag `brand-2026.12.2`

### Añadido
- **`office render <html> --out <pdf>`** (`html-to-pdf` en el inventario): cualquier HTML a PDF con WeasyPrint, sin
  reconstruir la imagen; es la puerta de los informes a medida.
- **Renderizador genérico de informes** `office report <archivo.xls|xlsx> --dir <informe>` (`/opt/toolkit/bin/report.py`,
  fuente en `ops/office/report.py`): un informe es una carpeta con `profile.yml`, `metrics.py`, `template.html` y
  `styles.css`; los `.xls` se convierten solos con LibreOffice; QA genérico (marcadores sin resolver, páginas =
  secciones, texto mínimo por página, cada imagen existe, figuras > 4 KB y los cuadres que devuelve `metrics.py`).
- **Marca de documentos por empresa**: `/opt/office/brand/brand.yml` + logo (de `root`, solo lectura para los agentes,
  montada en `/opt/brand`), con los datos de `sivasa.com.ec`: lema «Energía sin límites», logo blanco oficial, acento
  `#DD892D`, razón social.
- **Primer informe estándar de SIVASA (`sales`)**: `/opt/office/reports/sales/` (perfil + métricas + plantilla +
  estilos, de `root`, montados en `/opt/reports`). Seis páginas: resumen con KPIs y hallazgos, venta diaria,
  vendedores, top 10 clientes, top 10 productos y marcas, conclusiones y método. Excluye `ESTADO = CANCELADA`,
  descarta las filas idénticas duplicadas del export, usa venta neta (`SUBTOTAL`) como métrica principal y «Total
  facturado» (`TOTAL`) como KPI, no imprime RUC/correo/teléfono/dirección. Probado con el export de noviembre 2026:
  161 facturas, $ 504.167,36 netos, **QA ok en ~4–7 s**.
- **`ops/reports.md`**: diseño de los informes (capas máquina/skill/carpeta, marca del documento vs marca de la app,
  dueño/permisos/respaldo de los estándares, los dos caminos —estándar y a medida—, entrega a una empresa nueva).
- Backup diario ampliado: `/opt/office` (Dockerfile, toolkit, marca e informes) va en `office-<STAMP>.tar.gz`.
- Gobernanza de agentes: solo el owner y el rol `Admin` crean/editan agentes; el rol `everyone` sigue sin
  `create_agents` ni `manage_agents` y los miembros conservan `talk_to_agents`, `dm_agents` y `view_all_agents`.

### Cambiado
- Skill **`office-files` v3**: dos caminos (informe estándar con `office report --dir`; pedido a medida con
  `audit`/`sql`/`metrics` + `office render` respetando la marca), conversión de `.xls`, regla de privacidad, lista de
  informes estándar (`sales`) con sus palabras disparadoras, y la regla de no hablarle de plantillas al usuario.
- El wrapper `office` monta `/opt/office/brand` y `/opt/office/reports` en solo lectura y resuelve `--dir <informe>`
  (carpeta estándar o carpeta del agente).
- `ops/new-instance.md` y `ops/office/README.md`: copian `report.py` al toolkit, crean `/opt/office/{brand,reports}`
  de `root` y documentan el nuevo backup y los comandos.
- `AGENTS.md` (bloque de fork): la norma de idioma —archivos, directorios e identificadores en inglés kebab-case—
  queda también a la vista en el archivo que se carga al iniciar sesión.

### Corregido
- `office report --out <ruta relativa>` dejaba los gráficos fuera del PDF (rutas de las figuras no resolubles): el
  directorio de salida pasa a absoluto y el QA comprueba que cada `<img>` referenciado exista.
- `local` usado fuera de una función en el wrapper (el nuevo subcomando `render` fallaba).

### Añadido (sesión anterior, pendiente de publicar)
- **Caja de herramientas de los agentes** (`office:1`): imagen Docker con LibreOffice headless, pandoc, poppler,
  qpdf, ghostscript, tesseract (español e inglés), ocrmypdf, ImageMagick y Python (pandas, numpy, openpyxl,
  matplotlib, jinja2, PyYAML, WeasyPrint, python-docx, python-pptx, pypdf, pdfplumber, DuckDB, Pillow).
- Comando **`office`** (`/usr/local/bin/office`) con subcomandos canónicos en inglés `report`, `metrics`, `audit`,
  `sql`, `csv`, `convert`, `text`, `pdf merge|split`, `ocr` y alias en español (`informe`, `metricas`, `auditar`,
  `convertir`, `texto`); corre con el UID de quien llama, sin red y montando solo el
  directorio actual. Permiso de sudo acotado a dos archivos.
- **Norma de la fábrica** `ops/toolbox/`: familias por confianza, inventario como fuente única, anti-patrones,
  proceso de alta en seis pasos, `check.sh` que verifica wrapper ↔ inventario, versiones pinneadas, duplicados
  entre familias y skills que citan comandos inexistentes.
- Skill **`office-files`** (`ops/office/skill/SKILL.md`), con descripción bilingüe, para que el agente descubra la
  caja tanto si le piden "a report" como "un informe".
- **Runbook `ops/new-instance.md`**: preparar un VPS, instalación en dos pasadas, marca de nivel A, backups,
  verificación de entrega y trece trampas con su solución.
- Backups de la instancia de producción: `pg_dump` + archivos + `.env`, retención 7 días, timer diario 03:30 UTC,
  con **restauración probada** sobre una base desechable.

### Cambiado
- **Idioma de la caja**: identificadores (subcomandos, `capability`, nombre de skill, imágenes, archivos) en inglés
  kebab-case; español en los alias, en la descripción bilingüe de la skill, en la documentación y en el producto.
  `check.sh` lo verifica con dos reglas nuevas (palabras españolas en identificadores; descripción con palabras clave
  en español cuando el cuerpo está en español).
- La instancia de SIVASA pasa a **producción en un VPS propio** (Hostinger, `sivasa.glix.work`) con Caddy y
  Let's Encrypt, y el propio servidor como computador de los agentes.
- `ops/AGENTS.md` y `ops/README.md` incorporan la norma de la caja de herramientas como paso obligatorio antes de
  instalar cualquier librería para los agentes.
- `ROADMAP.md`: nueva Fase 4 (caja de herramientas) y fases de producción renumeradas; criterios de aceptación y
  riesgos actualizados con la caja.

### Corregido
- El generador de informes producía afirmaciones falsas con un archivo de **un solo día** ("se cayó la venta" con
  0,0 % de variación, "el domingo es el mejor día" comparándose consigo mismo, "riesgo operativo del mes", y un
  impacto de "$0,00"). Ahora detecta el caso (`single_day`), sustituye la página de dinámica diaria por el perfil
  horario con su gráfico, y declara el alcance del informe.

## [2026.12] - 2026-12-11 · tag `brand-2026.12`
- Estructura de operación del fork: ramas `main` (espejo, solo `--ff-only`) y `brand`; `ops/update-upstream.sh`
  con `--dry-run` y `--backup`; `ops/README.md`, `ops/AGENTS.md` y `ROADMAP.md`.
- Instancia de desarrollo con `FILES_DIR` en disco, feedback y telemetría apagados, runner como computador host.
- Investigación para el año 3: búsqueda y particiones de `messages`, retención, miniaturas y adjuntos, rendimiento
  medido, y comparativas con alternativas del mercado.
