# NEXT_SESSION — estado y siguiente paso

> **Léelo primero.** Al cerrar cada sesión se actualiza solo la sección **Ahora** y se añade una entrada fechada en
> **Sesiones** (las 5 más recientes; las viejas se borran). El plan completo está en `ROADMAP.md`; el contrato
> operativo en `ops/AGENTS.md`; el manual humano en `ops/README.md`.
>
> Última actualización: **2026-12-29**

## Ahora (lo que hay que saber sin preguntar)

- **Upstream v0.1.42 en `brand` y desplegado en Sivasa DEMO y GSF (2026-12-29)**: `upstream/main` `1c8c284421` (174 commits; servidor 0.1.39 → **0.1.42**; tags `v0.1.40`–`v0.1.42`) mergeado en `brand` en un commit (`f0401c70a3`) con **8 conflictos mecánicos**: `_journal.json` (`0549_records` se queda: upstream **salta 0549–0551**, no hay que renumerar), `packages/db/src/index.ts` (tipos de records + `together`/`plan-once`), `access.ts` (`vault_make_server_key` + `records:*`), `tools/types.ts` (`left()` + `alwaysAsks`/`sensitiveInput`), `es.json`/`pt-BR.ts` (records + vault), `WorkspacesPages.tsx` (guard ADR B001 reaplicado sobre las filas compactas de upstream), `bun.lock` (de upstream; `bun install --frozen-lockfile` OK). **Reglas nuevas de upstream que obligaron cambios**: test `plain-marks` (las palabras no llevan `;` ni `—`: reescritas `records_update`/`records_create_table` en 12 locales + `en.ts`/`pt-BR.ts`, incluido `；` de zh-Hans) y `db.execute` ahora devuelve `unknown` (`records-migration-idempotent.test.ts` usa `rowsOf()`). **Gate**: boundaries/migrations OK; lint exit 0 (11 warnings; el 1 error era `.atl/.skill-registry.cache.json`, caché local ignorado que biome no formateaba); typecheck solo los 4 errores preexistentes **idénticos a upstream** (`runner/chrome-install.ts`, `cli-copies.ts`, `maestri-wire.ts`); tests bad-actor 538, records 13, idempotencia 1, workspace-create 2+2, early-access 12, help-menu 8, settings-nav 22, mobile workspaces 19, i18n 141, text-pin-ratchet 2 — todos verdes. **Imagen** `ghcr.io/auracore-sas/agentes-chat:brand-f0401c7` (Actions, tag GHCR a los ~5 min) desplegada con `ops/deploy.sh`: canario **Sivasa DEMO** y luego **GSF**; verificado en ambas: health **200 `0.1.42` `database: ok`**, **517 migraciones** (509 + 0552…0561), datos (Sivasa 6 agentes/18 canales/238 mensajes; GSF 3/57/1.375), `records` 5 tablas + trigger, runner del host activo, sin `error`/`fatal` en logs, WAL-G/PITR intacto en GSF. **Pendiente**: re-medir la calidad de respuesta (ADR B008) con 0.1.42: upstream tocó `auto-model.ts` (nuevo eje `acts`/página, `playsFirst`) y `context.ts` (+31 líneas), sin cambiar `agent-style.ts` (`PLAIN_WORDS_LINE`) ni la versión del juez.
- **MIS · Sistema de Información Gerencial (2026-12-27, decidido: proyecto aparte en el mismo VPS)**: idea revisada y documentada como addendum de `docs/adr/brand/B007-mis.md`; el prototipo `~/auracore-apps/auracore-mis` está en v0.8 (67 tests, Python stdlib, estado JSON/JSONL, sin git) con portal, catálogo, links por empresa, requeridos, refresco data-only con QA, preview reusable y flujo chat-first. **Opción A (nativo en el fork)**: ~8–11 días de build y en cada actualización de upstream conflictos probables en `_journal.json` (31/501 commits), i18n (117/501 en `en.ts`), `gateway.ts` (35), `tools/types.ts` (16), `run-policy.ts` (15), `client/api/queries.ts` (44), `types.ts` (57), `server/engine.ts` (23) → +2–4 h por update y riesgo en código sensible. **Opción B (PWA aparte + un solo login)**: portal en el mismo origen bajo `/informes/` vía Caddy (override de compose, `ops/new-instance.md` §10), sesión validada contra `GET /api/auth/get-session` (`server/auth.ts` 0 cambios en 501 commits), agentes publican por **MCP custom por URL** (ADR 0016 addendum; niveles read/write/approval → tarjeta de aprobación nativa) con `MCP_CALLER_IDENTITY` (ADR 0181) firmando org/agent/run/user, skill `mis` en BD, PWA instalable, lectores externos por link secreto; build ~4.5–6.5 días y **0 archivos de agentes.chat** en cada update (smoke 10–15 min). **Decidido 2026-12-27**: MIS queda como **proyecto aparte** (no nativo), instalado en el **mismo VPS y mismo compose** que la instancia: servicio `mis` + ruta Caddy `/informes/` vía `docker-compose.override.yml`, sesión de agentes.chat validada contra `/api/auth/get-session` + `/api/app/me`, registro MCP custom con `MCP_CALLER_IDENTITY` firmado y niveles `approval`, PWA, respaldo en `agentes-backup.sh`. Brief con los puntos de vista para el agente mantenedor de MIS en `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md` (independiente de ambos proyectos). Pendiente del lado MIS: base path `MIS_BASE_PATH=/informes`, validación de sesión, JWT firmado + anotaciones, PWA; del lado ops: override + Caddy + backup + smoke.
- **Revisión del desempeño del loop de agentes (2026-12-27) → ADR B008 (borrador, `Proposed`)**: mismas preguntas a Pi y a Glix con el mismo LLM (`deepseek-flash`); Pi responde mejor y la causa no es la mecánica del loop (llamadas paralelas, 1M de ventana, caché de prompt, resultados de tool hasta 50k chars, 100 hops, reanudación tras aprobaciones: todo medido sano en los runs). Lo que degrada es la política de comportamiento: **(1)** estilo de respuesta `simple` por defecto (los 7 miembros de GSF tienen `organization_members.agent_style = NULL`; `PLAIN_WORDS_LINE` manda «una o dos frases», sin rutas/código/JSON, «como un colega por WhatsApp, no un informe», sin encabezados) y el estilo `technical` solo añade una línea por-turno que **no** quita esa brevedad; **(2)** Automático (`model=auto`, `brain_effort=auto` en Glix/Marcus/Neo): un juez `jev-1.16.0` elige tier/effort por run y puede caer a `small/low` (DM de saludo: `tier=small, effort=low (100%)`); en DeepSeek `output_config.effort` mapea low→low, medium→high, high→high y con modelo fijado el API brain no manda effort → default **high**; **(3)** prompt de sistema de 68–70k chars (~17k tokens: `# How you work` 24k, rol 11k, `# What you can do` 10k, notebook/workspace/memoria ~11k, skills 1.7k, resumen 1.6k); **(4)** historial capado a 30 mensajes (`AGENT_CONTEXT_MESSAGES`) + `period_summary · unverified` (una llamada `summary` de 5.8k in/1.8k out compactó el run 01:04 y se reanudó 3 min después); **(5)** 4–5 llamadas de router por run (`auto_model`, `agent_status+ask_kind+tool_groups`, `ask_check`, `follow_through` + 1 `deepseek-flash`: 24 llamadas = 18 agente + 5 router + 1 summary). **Palancas**: (i) sin código: decir «puedes ser técnico» / Ajustes → Cuenta → estilo técnico y fijar modelo de Glix/Marcus a `deepseek-flash` (effort high por defecto) o `deepseek-v4-pro`; (ii) fork (medir antes con A/B en DEMO): estilo técnico por defecto o suavizar `PLAIN_WORDS_LINE`, subir `AUTO_SMALL_P` o prohibir `small`, subir `AGENT_CONTEXT_MESSAGES`, recortar `HOW_YOU_WORK` y evaluar desactivar `ask_check`/`follow_through`. Detalle y evidencia en `docs/adr/brand/B008-agent-answer-quality.md`. **2026-12-29**: v0.1.42 cambió `auto-model.ts` y `context.ts` (ver bullet de upstream arriba); las palancas siguen intactas → re-medir el A/B antes de tocar código.
- **Upstream v0.1.39 en `brand` y desplegado en Sivasa DEMO y GSF (2026-12-27, superado por v0.1.42 el 2026-12-29)**: `upstream/main` `194988ee0e` (501 commits; servidor 0.1.34 → **0.1.39**; tags hasta `v0.1.39`) mergeado sin rama intermedia (`a94c77662d` + `f11090ddfd`). Conflictos resueltos: `Dockerfile` (etapas nuevas `fonts-build`/`fonts`/`compiled`/`base` + nuestras capas de manifiestos y build web, con `--mount=type=bind,from=compiled,target=/compiled,rw` y `# syntax=docker/dockerfile:1.7-labs`), `CommandMenu.tsx` (Help sigue oculto; se agrega `calls`), `gateway.ts` (`unaskedAtNever` con `PolicyTool` + `mailFed`/`strangerMail`, conservando `alwaysAsks`; `asApproved()` con `approvalId` siempre), `run-policy.ts` (`InternalArea` = `records` + `meetings`), `types.ts` (upstream ya declaraba `approvalId`: se eliminó el duplicado). **Migración renumerada**: nuestro `0513_records` chocaba con `0513_handoff_call` de upstream → **`0549_records.sql`** (idx 549, snapshot `0549_snapshot.json`, generado con `packages/db/node_modules/.bin/drizzle-kit generate`, porque `bun run db:generate` falla sin `bunx` en PATH) e **idempotente** (`IF NOT EXISTS`, FKs inline, `CREATE OR REPLACE FUNCTION`, trigger en `DO $$ IF NOT EXISTS (pg_trigger)`; `check:migrations` marca `DROP` como inseguro) con test `packages/db/test/records-migration-idempotent.test.ts`. Gate: boundaries/migrations OK, lint 12 warnings exit 0, typecheck solo los 4 errores preexistentes del runner (archivos idénticos a upstream), 584 tests + records + idempotencia en verde. **Imagen local `agentes-brand:0.1.39-f11090d`** (Actions `brand-image` sigue sin dispararse; el paso `fonts` de upstream funcionó en local, 212 s) desplegada con `ops/deploy.sh --only sivasa`: **antes** se borró en la BD de DEMO la fila de `drizzle.__drizzle_migrations` con `created_at=1798129615873` (id 477), porque el guard compara por posición; resultado: **509 migraciones**, health 200 `version 0.1.39`, datos 6 agentes/18 canales/236 mensajes, `records` con 2 tablas/2 filas y trigger, runner del host actualizado y activo; respaldos previos en `/opt/agentes/backups`. **GSF**: mismo paso previo (respaldo, borrar la fila 477 `0513_records` → 476) y `ops/deploy.sh --tag agentes-brand:0.1.39-f11090d --only gsf`; verificado: health 200 `0.1.39`, **509 migraciones**, datos 3 agentes/32 canales/1157 mensajes, `records` con 0 tablas y trigger presente, runner del host actualizado y activo, WAL-G/PITR intacto (backup 03:00 UTC, 8 retenidos). **Nota de seguridad**: el log de arranque imprime `S3_ACCESS_KEY_ID` sin enmascarar (upstream enmascara `*_SECRET/KEY/TOKEN`, no `*_ID`); reportable a upstream. TAG `brand-2026.12.7`.
- **B005 RECORDS implementado y desplegado en Sivasa DEMO y GSF (2026-12-24)**: commit `b3c7f367ea` (`feat(records)`): schema `records` (`tables`, `fields`, `rows`, `history`, `grants`), migración **`0513_records.sql`** (renumerada a `0549_records` el 2026-12-27) con trigger append-only, motor en `packages/engine/src/records/` (validación de nombres/tipos/required/unique/options/transiciones sensibles/referencias, permisos scope+grant por tabla con expiración/revocación, auditoría con agente+run+persona+aprobador, delete/restore lógicos, export CSV a Drive), 17 herramientas `records_*` (`records:read|write|admin`) integradas al Tool Gateway (`sensitiveInput`/`alwaysAsks`, `approvalId` en `ToolContext`), traducciones en 12 locales y skill `docs/skills/data-tracker/SKILL.md`. Tests `packages/engine/test/records.test.ts` (12) + access/tool-loading/approvals/bad-actor/i18n/locales en verde; boundaries/migrations OK; typecheck solo los 4 errores preexistentes del runner idénticos a upstream. **Desplegado en Sivasa DEMO y GSF** con la imagen `agentes-brand:i18n-2d5dae8` (fix i18n `2d5dae8b5d`: etiqueta «Registros» en el control de acceso, commit incluido): health 200, **477 migraciones**, schema `records` + trigger, runners activos; Sivasa respaldo `.env.bak-20261224T183403Z`, GSF respaldo previo y PITR arriba (datos GSF intactos: 3 agentes/31 canales/1143 mensajes). En **Sivasa DEMO**: skill `data-tracker` (v5) activa en Glix y Marcus; scopes `records:*` en Marcus (Glix es `right_hand`; usaría su página de acceso); tabla demo `demanda_demo`; Glix creó en uso real la tabla `inventario_tecnologico` (10 campos: tipo_de_equipo select laptop/mouse/impresora/teclado/celular/tablet, marca, modelo, numero_de_serie, codigo_de_activo, fecha_de_compra, ubicacion_ciudad_oficina, persona_asignada, estado con transiciones y default en_uso, notas; luego se agregó `empresa` select cresafe/grisbi/moviliza), con aprobaciones de permisos y `records_create_table` aprobadas, grant admin de Glix y primer registro (laptop Lenovo de Jessica Salamea, Quito, 2026-10-12, serie 65487534546465, activo L20260058, en_uso). En **GSF**: skill `data-tracker` v1 activa en Glix y Marcus; scopes `records:*` solo en Marcus; 0 tablas de registros. **GSF**: eliminada la skill `share-report-as-dashboard` (soft delete auditado); recordar crear una skill similar cuando el MIS esté operando. **Pendiente técnico detectado**: **corregido 2026-12-27**: renombrar `name` ahora migra la clave en `records.rows.data` de todas las filas de la tabla en la misma transacción (también las borradas lógicamente, así el restore conserva el valor), deja el conteo en el historial (`renamed: {from, to, rows}`) y el antiguo nombre pasa a ser campo desconocido; `label` sigue siendo el cambio de texto. Test en `packages/engine/test/records.test.ts`; **desplegado en Sivasa DEMO y GSF (2026-12-27)** con la imagen `agentes-brand:records-fix-7281146` (509 migraciones sin cambios, fix presente en el contenedor, runners activos); grilla humana v2; afinar/implementar B006 CRM y B007 MIS.
- **Plan de implementación SIVASA enviado (2026-12-24, fuera del repo)**: `~/agentes-local/commercial/sivasa/implementation-plan-sivasa-20261224.{md,docx,pdf}` y copia en `~/Documents/work/sivasa/`; 10 días hábiles desde el 24-dic sin 25-dic ni 1-ene → **producción vie 8-ene-2027**; VPS dedicado 12 vCPU/48 GB/400 GB contratado por AURACORE (el plan solo dice «VPS»); espacio limpio sin migrar DEMO con MinIO; dominio `agentes.sivasa.com.ec` (registro A de SIVASA + enlace desde su web); correo `no-reply@mail.auracore.ec` con nombre «SIVASA · Agentes» y reply-to `gerencia@auracore.ec`; propietario `admin@auracore.ec`; Lenin Quinche con rol personalizado **Supervisor** (no administrador); capacitación 2 h solo Lenin (tono receptivo, soporte incluido en la mensualidad); firma Patricio Valarezo / `gerencia@auracore.ec`. Pendiente: contratar VPS, DNS, listados de usuarios y prioridades de automatización de SIVASA, correo y capacitación; el DEMO se desmantela 7 días tras aceptación.
- **Despliegue local de imágenes (2026-12-24)**: GitHub Actions `brand-image` no disparó runs para los pushes posteriores a `0a50021882` (la API de runs no mostró runs nuevos); las imágenes `agentes-brand:records-02bbf9b` y `agentes-brand:i18n-2d5dae8` se construyeron en local y se desplegaron con `ops/deploy.sh --tag <local> --only <empresa>` (transferencia ssh de 5,6 GB). Para evitar el fallo de red del paso `fonts` del Dockerfile, se usó un Dockerfile temporal reutilizando `/app/fonts` de la imagen anterior (`FROM <imagen> AS fonts`); no tocar el Dockerfile del repo por esto. **Resuelto 2026-12-27**: GitHub había desactivado los workflows del fork (*«Workflows are not currently being run on this fork due to the scale of GitHub Actions usage»*); `auracore-sas` los reactivó el 2026-12-27. Si vuelve a pasar, alternativa: espejar `brand` en un repo que no sea fork.
- **Informe de Glix — partes A y B web aplicadas (2026-12-23)**: `python3-bs4 python3-lxml` instalados como root en **GSF** (bs4 4.13.4 / lxml 5.4.0) y **Sivasa** (bs4 4.14.3 / lxml 6.0.2), verificados con `python3 -c "import bs4, lxml"`; agregados a `ops/new-instance.md` paso 1 para futuras instancias. El **bloque de contexto del grupo** queda solo de búsqueda web y extracción de datos (sin la línea de control de datos/RECORDS, que espera a que B005 exista; texto listo para que Glix/mantenedor lo cargue en el contexto del grupo). Firecrawl/Scrapfly/Puppeteer no se instalan (solo si un caso lo exige). El docx de Glix está en `~/Downloads/…informe-v1.docx` y copia en `~/agentes-local/files/`. **Hecho 2026-12-27**: en GSF se reemplazó la regla «base operativa con lectura y escritura» por la de RECORDS (`records_*`, skill `data-tracker`) en `organizations.context`, y se añadió el bloque completo (búsqueda web + RECORDS) al contexto de Sivasa, que no lo tenía.
- **ADR del fork movidos a `docs/adr/brand/` (commit `48dd4eecf8`, 2026-12-24)**: `docs/adr/` queda idéntico a upstream, así que una actualización del repo oficial no colisiona archivos ni numeración. Las decisiones del fork se citan como **ADR B001–B008** y viven en `docs/adr/brand/` con su índice (`B001` era 0294, `B002` 0295, `B003` 0329, `B004` 0330, `B005` 0331, más borradores B006 CRM y B007 MIS); cada archivo dice su número anterior. Citas actualizadas en `ops/`, `NEXT_SESSION.md`, `CHANGELOG.md`, `schema.ts` (y `.env.example` regenerado con `bun run docs:env`), comentarios de código y tests del fork. **Ojo**: `packages/engine/src/routine-inbound.ts` y `docs/adr/0181-mcp-caller-identity.md` citan un ADR 0294 de upstream (sistema retirado, archivo borrado allá) — no tocarlos.
- **ADR B005 (RECORDS)**: **Accepted — implementado v1** (ver bullet de RECORDS arriba); grilla humana (web+teléfono) y demás exclusiones quedan para v2.
- **ADR B006 (borrador de CRM nativo, a afinar)**: CRM en el núcleo con esquema fijo en `public` (`crm_stages`, `crm_companies`, `crm_contacts`, `crm_deals`, `crm_activities`), verbos `crm_*` con scopes `crm:read`/`crm:write`, pipeline/lista/ficha con gemela en teléfono, bitácora con agente+run+persona+aprobador, archivar con aprobación. **No** se monta sobre RECORDS (nota añadida en B005); **no** es bandeja de WhatsApp. Estado Proposed con sección "To refine": afinar campos, etapas, visibilidad por dueño, duplicados, pantallas y export antes de codificar. Tareas/Proyectos ya los cubre el tablero (no se adopta kaneo; wacrm/Fabula descartado por segundo VPS; ambos MIT).
- **ADR B007 (rechazado como capacidad nativa; MIS queda como proyecto aparte desde 2026-12-27)**: el análisis, la opción nativa y la comparación A/B medidas quedan en el ADR (`docs/adr/brand/B007-mis.md` + addendum) y el brief para el mantenedor de MIS en `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`; el contrato de operación será `ops/mis.md` cuando MIS implemente base path, sesión, JWT firmado y PWA. Texto original del borrador: informes gerenciales como capacidad del núcleo, **capa de publicación curada** sobre primitivas existentes (aprobaciones del gateway, roles/audiencias, HTML aislado, links públicos, `office`, Postgres); tabla propia en `public` (`mis_publications`, `mis_versions`, `mis_companies`, `mis_sections`, `mis_portal`, `mis_requirements`, `mis_share_links`, `mis_events`); ciclo `draft` (`mis_publish`, vista previa BORRADOR) → `approved/published` (`mis_release` sensible, versiones inmutables, se conserva la anterior), refresh data-only con QA y frescura, catálogo empresa→sección, informes requeridos con vencimiento, lectores miembros por rol y externos por link secreto, verbos `mis_*` con scopes `mis:read|write|publish`; skill `mis`. **No** es el servicio Python `auracore-mis` (queda como referencia del modelo), **no** se monta sobre RECORDS y **no** es Paneles (dashboards ADR 0135: widgets vivos para miembros, sin aprobación/versiones/catálogo/requeridos). Estado Proposed con sección "To refine".
- **Multi-marca office para GSF (2026-12-23, toolbox `2026.12.5`)**: marcas como datos en `/opt/office/brands/<slug>/` (sin rebuild): `corporacion-sf` (GSF default), `prontonet` (NEONET, de neonet.ec: #0D1B4B/#223483/#FF9F1C, logo claro para fondo oscuro) y `sivasa` (Sivasa default). Mapeo por agente `/opt/office/agents/<usuario>.brand` (Neo `ag-77f5a242` → `prontonet`; Marcus y Glix default corporacion-sf; sin bloqueo, `--brand` manda). Nuevos `office brand list|show` (sin Docker) y `--brand` en `report`/`render`. Instrucciones de Neo y Marcus apuntan a su slug y a leer `brand.yml` aunque no usen la caja; skills `office-files` v10 GSF / v9 Sivasa, `multimedia` v5. Probado `brand show` (default y override), `render --brand prontonet` con logo. ADR B004. Pendiente: prueba de Neo con PRONTONET y decidir si se crea skill corta de reglas PRONTONET.
- **`media` con Whisper `medium` (2026-12-23, toolbox `2026.12.4`)**: `media:1` ahora hornea `small` (defecto) y `medium` (`--model medium`, ≈1,5 GB extra, imagen ≈5,5 GB en disco); `large-v3` fuera. Skill `multimedia` v4 (solo Glix) documenta `medium`, `--text-out/--srt-out` y límites; `office-files` v9 GSF / v8 Sivasa (solo bump de versión). Probado `medium` en GSF y Sivasa (2–3× más lento que `small`; las cifras mejoran pero no son garantía: en una prueba `48.700` salió «40 y 8.700», así que siguen el aviso y `--contexto`). `status ok` en las 2 instancias con **2026.12.4**. Pendiente de Glix: repetir prueba de `office ocr`/`validate` con las cajas `2026.12.3+` (sus puntos 1–3 de la sección 5 ya están implementados).
- **Ajustes post-prueba de Glix (2026-12-23, toolbox `2026.12.3`)**: slideshow de `media` ahora se ajusta a la duración del audio por defecto (`--audio` sin `--seconds` o `--fit-audio`); `transcribe` con `--model` (solo `small` horneado) y `--contexto`, con aviso de cifras por stderr; `office ocr` reescala ×2 imágenes chicas y silencia el traceback de `pikepdf`; `office edit validate` convierte los 4 errores heredados `w:charset` en aviso con RC 0. Skills: `office-files` v8 (GSF)/v7 (Sivasa), `multimedia` v3 (solo Glix); `status ok` en las 2 instancias con **2026.12.3**. Probado slippshow 5,3 s=audio 5,3 s, OCR chico español legible, validate aviso RC 0.
- **Caja multimedia `media:1` y arreglos `office` (2026-12-23)**: nueva familia `media` en GSF y Sivasa (ffmpeg 7.1.6,
  faster-whisper 1.2.1 + Whisper `small` en CPU, piper-tts 1.9.2 voz `es_ES-davefx-medium`, sin red); wrapper
  `sudo media` (límites por `/etc/default/agentes-media`: GSF 4 CPU/4 GB, Sivasa 2/4), `sudoers.d-media`, política
  `sudo` ampliada en `command-policy.ts` (ADR B003) y capacidades `media-*` en el inventario;
  skill `multimedia` v1 **solo para Glix en GSF** (no en Sivasa). `office ocr` ya acepta PNG/JPG (`--image-dpi 150`) y
  devuelve 0 si el PDF salió válido; `office edit view <archivo>` usa `text` por defecto; `office-files` reconciliada con
  las correcciones de Glix (Sivasa v6, GSF v7). `ffmpeg/ffprobe` apt en ambos hosts para `review_media`.
  `ops/toolbox/VERSION=2026.12.2`; `check.sh` ahora multicomponente y `status.sh` verifica office+media+skills:
  **`status ok — 2 instance(s) in sync with repo (toolbox 2026.12.2)`**. Tests: `bad-actor` 538/538; `boundaries ok`.
  Pendiente: probar `review_media` real con un video y que Glix use `sudo media …`; actualizaciones mayores de pip
  siguen sin aplicar.
- **Caja office con OfficeCLI (2026-12-23)**: `office:1` reconstruida en Sivasa y GSF con **OfficeCLI 1.0.166**
  (pinneado + `SHA256SUMS` en el `Dockerfile`, `sudo office edit <verbo>` en el wrapper, `OFFICECLI_NO_AUTO_RESIDENT=1`
  para flush en contenedor `--rm`); capability `office-document-edit` en `ops/toolbox/inventory.yml`; skill
  `office-files` actualizada en repo y en las instancias (Sivasa v5, GSF v4) conservando sus textos propios; probado
  como usuario agente (crear `.docx`, párrafo+run, validar, convertir a PDF, dueño correcto). Prueba: `sudo office edit
  --version`. **Verificación de versión**: fuente única `ops/toolbox/VERSION` (`2026.12.1`), comando `sudo office
  version` (agentes), `check.sh` valida VERSION↔wrapper↔pin OfficeCLI↔inventario↔skill y **`ops/toolbox/status.sh`**
  compara las VPS contra el repo (sale 1 si hay deriva); verificado `status ok` en Sivasa y GSF. **Revisión de
  versiones (solo informe, sin aplicar)**: 11 de 16 paquetes pip tienen versión nueva
  (mayores: pandas 3.1.2, duckdb 2.0.1, Pillow 13.0.0, pypdf 7.4.2, ocrmypdf 17.15.1; menores: numpy 2.5.5,
  matplotlib 3.11.2, xlsxwriter 3.3.7, PyYAML 6.0.5, pdfplumber 0.11.11, tabulate 0.10.0); imagen base
  `python:3.12-slim` sin pin de digest; apt en Debian trixie (LibreOffice 26.8.3.1, pandoc 3.1.11.1, qpdf 12.2.0,
  tesseract 5.5.0, ghostscript 10.05.1). Decidir si se actualizan (requieren pruebas) o se dejan como están.
- **Pruebas de UI pendientes (usuario, 2026-12-24)**: el usuario iba a probar en la app las novedades de
  `brand-764c493` (subida de archivos/lista de nombres, «No leídos ↓» e hilos, Storage por agente, agentes autónomos
  sin tope de turnos, modelos Opus/Sonnet 5.6, llamadas, dispositivos/browsers, delegación Orca/T3) y confirmar los
  invariantes del fork (Help oculto, `WORKSPACE_CREATE=owner`, `sudo office` sin tarjeta). Si reporta algo, revisar
  logs/tests del archivo correspondiente antes de tocar código.
- **Upstream actualizado y desplegado 2026-12-23**: `upstream/main` 5f86523703 → 5000128fc9 (171 commits; servidor sigue
  en **0.1.34**) mergeado en `brand` (`764c493d8b`) **sin conflictos**; `bun.lock` sin cambios; 11 migraciones nuevas
  (0492–0512 → **476** en ambas); 54 archivos del runner recompilados; env nuevas `CLI_CHANNEL`, `CLI_RELEASES`,
  `CONNECTOR_META_ADS_APPROVED`, `MAX_FILE_MB`, `MODEL_FEEDS`, `SHUTDOWN_RUN_DRAIN_MS`. Imagen
  **`ghcr.io/auracore-sas/agentes-chat:brand-764c493`** desplegada en **Sivasa y GSF** (health 200, `version 0.1.34`,
  runner del host actualizado, backups previos; datos: Sivasa 6/18/221, GSF 2/28/690). Gate local: boundaries/migrations
  OK, lint 5 warnings, typecheck solo errores en archivos idénticos a `upstream/main`, 568 tests enfocados 0 fail.
  **Proceso**: la suite local completa se omitió porque en paralelo tumbó el computador del usuario; reglas nuevas en
  `ops/AGENTS.md` §5.b (trabajos largos desacoplados + monitor, suite completa solo en CI, preflight SSH).
- **Upstream actualizado y desplegado 2026-12-22**: `upstream/main` 5f86523703 (102 commits; el servidor sigue en
  **0.1.34**, aún sin tag 0.1.35) mergeado en `brand` (`d498dca9df`) **sin conflictos**. Se regeneraron
  `.env.example` (nuevas `APPS_MCP_CALLS_PER_10_MIN`, `SURFACES`) e iconos; `bun install` añadió
  `@sapphi-red/web-noise-suppressor@0.4.2`; 13 archivos del runner recompilados. Imagen
  **`ghcr.io/auracore-sas/agentes-chat:brand-d498dca`** desplegada en **Sivasa y GSF** (health 200, `version 0.1.34`,
  runner del host actualizado, backups previos automáticos); **6 migraciones nuevas → 465** en ambas. Datos intactos
  (Sivasa 6 agentes/18 canales/213 mensajes; GSF 2/27/586; ambos runners activos). Features del fork preservadas:
  Help oculto, `WORKSPACE_CREATE=owner`, `sudo office` (ADR B002), ADRs B001/B002 sin colisión. Pruebas: backend
  14.986 pass (3 fallos ambientales conocidos: `co-authors`, `supervisor`/DOCKER_HOST, `tasks`/stub codex), web+ui
  7.448 pass + 4 flaky que pasan aislados; `lint` 12 warnings preexistentes; `typecheck` solo los 2 errores
  preexistentes del runner; `check:boundaries` y `check:migrations` OK. Las llaves SSH de las VPS son ahora
  `~/.ssh/hostinger` (Sivasa, alias `glix-demo`) y `~/.ssh/agentes-gsf` (GSF), entrando como `root`.
- **Comercial SIVASA (2026-12-21, sin cambios de código)**: propuesta de arrendamiento de AGENTES
  (agentes.chat gestionado, VPS dedicado por cliente) documentada FUERA del repo en
  `~/agentes-local/commercial/` (`pricing-agentes-chat.md`, `cotizacion-cliente.md`,
  `guion-vendedor.md`, `gerente-sivasa-veredicto.md` y `sivasa/` con brochure PDF/DOCX/HTML +
  carta formal DOCX/PDF). Precios vigentes: Semilla $59 (piloto), Inicio $129, **Empresa $199**,
  Empresa Plus $329, Corporativo $590 (+IVA 15 %); implementación $80/$100/$150/$200/$250;
  SIVASA $179 lanzamiento (lista $199, menos que su Powerfin ERP de $200) con anual 12×10 $1.790
  y opción conjunta Powerfin+Agentes $349; IA comunicada en tokens (8/40/80/140/280 M);
  **MIS = en construcción · próximo a implementar; Gestor de Tareas y CRM = próxima fase**.
- **Ramas**: `brand` = nuestros commits (aquí se trabaja) · `main` = espejo de `upstream/main` (solo `--ff-only`).
- **Ramas**: `brand` = nuestros commits (aquí se trabaja) · `main` = espejo de `upstream/main` (solo `--ff-only`).
  **Árbol limpio**: lo de esta sesión está commiteado en `brand` y etiquetado **`brand-2026.12.3`**.
- **GitHub**: `origin` = `git@github.com-auracore-sas:auracore-sas/agentes-chat.git` (alias SSH con llave
  `~/.ssh/id_ed25519_github_auracore-sas`; NO usar `github.com` que autentica como `grisbi-ia`), fork público de
  `agentes-chat/agentes-chat`. `brand` empujada; `main` del fork sigue a upstream (local puede ir detrás). Push a `brand`
  ⇒ `.github/workflows/brand-image.yml` construye y publica **`ghcr.io/auracore-sas/agentes-chat:brand-<sha7>`** y
  `brand-latest` (público, gratis, ~7 min en frío). `SOURCE_URL` en Sivasa apunta al fork (AGPL §13).
- **Despliegue**: `ops/instances.yml` (empresas: `name/host/domain`) + `ops/deploy.sh --tag <imagen:tag> --only <empresa>`
  (luego `--all`): respaldo, imagen (registry = `docker pull` en la VPS; local = `docker save|ssh|load`), `AGENTES_IMAGE`,
  runner del host, health. Estrenado en Sivasa con el tag de GHCR en **197 s** (primer pull de 3,5 GB; después deltas).
  `Dockerfile` en capas: cambio de servidor reconstruye en **5 s** (`COPY --parents`, requiere syntax 1.7-labs).
  Tests de cambio pequeño: tests tocados + typecheck + lint + boundaries (suite completa solo al actualizar upstream).
- **Upstream actualizado y desplegado 2026-12-20**: `upstream/main` 6581ab672a (**v0.1.34**, 518 commits) mergeado en
  `brand` (commit **`da352cb3b0`**), imagen **`ghcr.io/auracore-sas/agentes-chat:brand-da352cb`** en **Sivasa y GSF**
  (health 200, versión 0.1.34, runners del host actualizados, backups previos automáticos). Conflictos resueltos:
  `Dockerfile` (capas del fork + `git` para wiki sync + poda de devDependencies), `command-policy.ts` (**ADR B002**
  portado sobre la política nueva de `sudo` por `approvals_level` de upstream, para que `sudo office` de Marcus siga
  sin tarjeta), `Sidebar.tsx`/`settings-nav.test.tsx` (**ADR B001** sobre el Sidebar reescrito). `packages/ui/src/icons/source.ts`
  regenerado y formateado; `.env.example` regenerado. 14 migraciones nuevas aplicadas (459 en `drizzle.__drizzle_migrations`).
  Tests con Bun 1.4.4: `bad-actor` 530/530 (incluye `sudo office`), engine (98/98), web sidebar/settings/help/perfil
  (33/33 y 84/84); `check:boundaries` OK; `lint` OK (12 warnings preexistentes); `typecheck` falla solo en 2 errores
  preexistentes de `apps/server/runner/{chrome-for-testing,cli-copies}.ts` (archivos sin cambios vs upstream).
  Verificado `sudo -u ag-… sudo -n /usr/local/bin/office --help` en ambas VPS; datos intactos (Sivasa 6 agentes/16 canales/
  188 mensajes; GSF 2 agentes/25 canales/398 mensajes/1 rutina). Help menu nuevo: sin “Send feedback” porque
  `FEEDBACK_RELAY=false` y no hay `FEEDBACK_EMAIL`; “Contact us” usa `SUPPORT_EMAIL` (definido en ambas). Sivasa no
  sincronizó `docker-compose.yml` (DEMO, sin PITR); GSF sí (ver siguiente bullet).
- **Help menu y aprobaciones verificados en UI (GSF, 2026-12-20)**: el botón «?» abre Contáctanos
  (`mailto:agentes@workemail.one`), Centro de ayuda (`https://agentes.chat/es/docs`), Novedades
  (`https://agentes.chat/es/changelog`) y **no** muestra “Enviar comentarios”. Flujo de aprobaciones en DM real con
  Marcus: `sudo true` por `run_code` → tarjeta «Run bash code», **Aprobar** ejecuta (`approved`, ejecutado y falla en
  la contraseña de sudo porque el sudoers solo permite `office`/`informe`); **Rechazar** («Ahora no») deja la fila
  `refused` sin `executed_at` y el comando no corre; `sudo office --help` corre **sin tarjeta** (ADR B002) y muestra
  el usage (exit 1 por usage). Confirmado en BD (`approved|7`, `refused|1`).
- **GSF · pendientes previos cerrados (2026-12-20)**: reintento de Marcus con `seguidores.xlsx` verificado en la
  conversación (leyó el archivo y entregó el PDF comparativo y el cuadro); instrucción anti-puertos presente en las
  instrucciones de Marcus (la rutina activa de GSF es «Correos que piden respuesta» de glix, sin rutina de puertos);
  `office-files` activa en Marcus; ficha local actualizada con la contraseña nueva del owner (nota vieja borrada) y
  sin `PENDIENTE`; panel Contabo no se anota porque lo administra el cliente y el acceso es SSH root con llave
  (verificado `ssh gsf whoami` → root).
- **Help oculto en la marca (2026-12-20)**: a pedido del usuario se oculta el botón «?» (CSS
  `.sidebar__help{display:none}` en `apps/web/src/layout.css`) y el grupo Help de «Ir a» (`CommandMenu.tsx` ya no usa
  `useHelpItems`); About/atribución AGPL intactos. Commit `7b7db27bab`; imagen `brand-7b7db27` desplegada en Sivasa y
  GSF (health 200). App móvil/escritorio sin tocar (si se usan, aún muestran Help).
- **GSF · backups continuos PITR activados (2026-12-20)**: bucket Cloudflare R2 `agentes-backups-gsf` (claves
  locales en `~/agentes-local/ops/backup-s3-gsf.env`, 600), `POSTGRES_ARCHIVE_MODE=on`, `BACKUP_MODE=pitr`,
  `COMPOSE_PROFILES=https,backup`, `AGENTES_BACKUP_IMAGE=ghcr.io/auracore-sas/agentes-chat-backup:brand-b57effe`
  (la `ghcr.io/agentes-chat/backup:latest` oficial no traía PITR el 2026-12-20; `.github/workflows/brand-backup-image.yml`
  publica la imagen del fork en cada push a `brand`). Base `base_00000001000000000000001F` y WAL subiendo;
  `backup.sh status/verify` OK, spool vacío. Runbook y script: `ops/backup-pitr.md`, `ops/backup-pitr.sh`
  (`--only gsf --s3-env …`; valida que la imagen soporte PITR antes de recrear Postgres). Sivasa (DEMO) no se tocó.
  **Drill de restauración OK (2026-12-20 03:25 UTC)**: restaurado en proyecto Docker temporal aislado (`pitrdrill`)
  desde R2 hasta el último WAL (03:24:03Z): 1 org, 5 usuarios, 2 agentes, 25 canales, 398 mensajes, 2 skills,
  1 rutina, 459 migraciones (idéntico a producción); producción intacta y healthy. Procedimiento en `ops/backup-pitr.md`.
- **Bun 1.4.4** estable en `~/.local/bin/bun` (el 1.3.14 de reflex crashea workers con `SIGILL`).
  **Actualizado y desplegado 2026-12-16** (`upstream/main` 7eeb565e6f mergeado en `brand`, 15.946 commits): conflictos
  resueltos en `config/schema.ts` (conviven `WORKSPACE_CREATE` y `SESSION_IDLE_DAYS`), `Sidebar.tsx` (gating sobre el
  ítem nuevo de upstream), `docs/adr/README.md` y `.env.example` regenerado; `main` ya está en 7eeb565e6f. Tests con
  **Bun 1.4.4** (`/tmp/bun144`; el local 1.3.14 crashea workers): engine/config/db/adapters 10.289 pass y 3 fail (sólo
  la conformidad 9b, que **también falla en upstream/main limpio**); resto de paquetes 4.297/0; server 3.553 pass y 12
  fail ambientales/prexistentes (DOCKER_HOST en `supervisor`, codex stub en `tasks`, `install.test` por bun en PATH,
  `co-authors`, `native.test` por `.env` local; `questions` flaky en paralelo); web+ui 7.053/0. **En Sivasa**: imagen
  **`agentes-brand:2026.12.5`** (respaldo `.env.bak-20261216-0557` y backup `db-20261216T055101Z`), 28 migraciones
  aplicadas (445), runner del host actualizado a 0.13.0 y reconectado, health 200, 6 agentes / 12 canales / 112
  mensajes intactos.
- **ADR B002 · `sudo` para los ayudantes office (2026-12-16)**: el agente Marcus en GSF no pudo usar `sudo office`
  porque `badActorReason` (política de comandos) rechaza todo `sudo` («more rights than the agent's own user has»);
  el sudoers ya estaba bien. Fix en el fork: `packages/adapters/src/command-policy.ts` permite `sudo` **solo** cuando
  el programa es `office`/`informe` (`/usr/local/bin/...`), sin `-u/-i/-s/-E`; todo lo demás sigue rechazado. Tests en
  `bad-actor.test.ts`; imagen `brand-f2c620c` desplegada en Sivasa y GSF (runners del host actualizados 20:42/20:43).
  Bug extra corregido en `ops/deploy.sh`: `ssh -n` en el bucle (el ssh se comía la línea siguiente de
  `ops/instances.yml` y `--all` solo desplegaba la primera). Commit `1ec8493465`.
- **GSF · marca y contexto actualizados (2026-12-16, Presentación Corporativa 2026)**: `/opt/office/brand/brand.yml`
  → `company: "Corporación SF"`, `legal_name: "Grupo Sarmiento Fernández"`, lema "Un mismo modo de hacer negocios.",
  `primary #262626`, `secondary #8C6A1C`, `accent #B8912F` (dorado de la presentación), logo crema (mismo cubo).
  Render de prueba OK. **Contexto del workspace GSF cargado** en `organizations.context` (reemplazó el anterior de 355
  caracteres que había puesto el usuario): Corporación SF · Grupo Sarmiento Fernández, matriz Ecuador, líderes Juan Diego
  Sarmiento y Marcela Fernández, 20 empresas, 4 sectores (Comercial 10, Financiero 6, Servicios 6, Social 1), 5 países
  (Ecuador, Perú, Panamá, EE. UU., España), 279.436 clientes, marcas por sector y visión 2026-2027. Copias en
  `~/agentes-local/ops/gsf/`. Fuente: `~/Downloads/Corporacion_SF_Presentacion_Corporativa.pptx`.
- **GSF · skill `office-files` (2026-12-16)**: clonada de SIVASA (v3 viva, `01a27783-…`) a la biblioteca del equipo
  de GSF (`e35f1e54-42cd-4229-bcf8-8033d9621b73`, versión 1, `default_for_new_agents=false`, sin dueño personal) con
  el texto **adaptado a GSF**: sin la sección del informe `sales` de SIVASA (en GSF `/opt/office/reports/` está
  vacío; el comando `--dir <informe>` dirá los disponibles), `sudo office text` en todas partes y ejemplos genéricos.
  Creada en BD directa porque el owner cambió su contraseña (la sesión API con la de la ficha ya no sirve: actualizar
  la contraseña owner en la ficha cuando se sepa). Al crear **Marcus** en GSF: activarle esta skill y añadir la línea
  "para informes y archivos usa la skill office-files". Falta: `brand.yml`+logo y un informe estándar en
  `/opt/office/reports/` si GSF lo quiere.
- **GSF · herramientas office (2026-12-16)**: imagen `office:1` (2,36 GB) construida en la VPS `gsf`,
  `/usr/local/bin/office` + alias `informe` + `sudoers.d-office` (parsed OK), `/opt/office/{brand,reports}` creados de
  root 755 (brand y logo los pone el usuario). Prueba con usuario sin privilegios OK (PDF 312 KB propio del usuario;
  perfil de ejemplo neogas). Falta: `brand.yml`+logo de GSF, una carpeta de informe estándar para GSF en
  `/opt/office/reports/` (la `sales` de Sivasa es específica de SIVASA), y al crear el agente Marcus subir la skill
  `ops/office/skill/SKILL.md` y añadir la línea de instrucciones. Fix `5d8ca2798c`: `ops/office/Dockerfile` tenía una
  línea `---` que rompía `docker build`.
- **Producción GSF (nuevo cliente, 2026-12-16)**: **https://agentes.powerfin.xyz** en VPS Contabo `209.145.54.251`
  (alias `gsf`), Debian 13, 12 vCPU, 47 GiB, hostname `gsf`. Instancia `agentes.chat` lista: owner
  `agentes@workemail.one` (workspace **GSF** creado), imagen `ghcr.io/auracore-sas/agentes-chat:brand-02fca7c`,
  `WORKSPACE_CREATE=owner`, `SOURCE_URL` al fork, SMTP cPanel `no-reply@grisbi.com.ec`, computador = el mismo VPS
  (`gsf` online, runner 0.13.0), backups diarios 03:30 UTC (timer `agentes-backup.timer`, restauración probada),
  SSH solo llave. En `ops/instances.yml` como `gsf`. Ficha local: `~/agentes-local/ops/credentials.md`.
  Panel Contabo: lo administra el cliente; no se anota (acceso por SSH root con llave). Ficha local: contraseña del
  owner actualizada (2026-12-20). Falta del cliente: claves de IA, logo/acento del workspace e invitar gente.
- **Producción SIVASA**: VPS Hostinger `72.60.127.131` (`ssh glix-demo`), **https://sivasa.glix.work**, agentes.chat
  **0.1.29** en `/opt/agentes` con Caddy + Let's Encrypt (renueva solo). El **computador de los agentes es el propio VPS**
  (`srv1292988`, modo sistema, un usuario Linux por agente). Backups diarios 03:30 UTC con restauración probada.
- **Marca de nivel A** aplicada y verificada contra `/api/app/auth-config` (workspace Sivasa, acento `#c07d0b`, logo,
  sin feedback, sin telemetría, `PRIVACY_URL`, `TERMS_URL`, `SUPPORT_EMAIL`). Ningún cambio requirió compilar.
- **Correo**: SMTP del cPanel propio (`mail.grisbi.com.ec:465`, buzón `no-reply@grisbi.com.ec`). Invitaciones y
  reseteos activos; entrega verificada a un buzón real.
- **Gobernanza**: solo el owner (`admin@glix.work`) y el rol `Admin` crean/editan agentes; `everyone` sin
  `create_agents` ni `manage_agents`; los miembros hablan con los agentes (`talk_to_agents`, `dm_agents`,
  `view_all_agents`). No activar "Crear agentes" en "Todos".
- **Caja de herramientas + informes estándar**: imagen `office:1` + `/usr/local/bin/office` + sudo acotado. `office
  render <html> --out <pdf>` (HTML→PDF) y `office report <xls|xlsx> --dir <informe>` con renderizador genérico
  (`/opt/toolkit/bin/report.py`, fuente `ops/office/report.py`). Marca de SIVASA en `/opt/office/brand/` (`brand.yml` +
  `logo.png`, root 0644; lema «Energía sin límites», logo y acento `#DD892D` de sivasa.com.ec). Informe estándar
  **`sales`** en `/opt/office/reports/sales/` (6 páginas, QA ok, ~4–7 s). Todo `/opt/office` va en el backup diario
  (`office-<STAMP>.tar.gz`).
- **Skill `office-files` v3** en la instancia, activada **solo en Marcus** (dos caminos: `sales` estándar y a medida).
- **Documentos**: `ops/reports.md` (informes: capas, marca, dueño, dos caminos) · `ops/AGENTS.md` (contrato) ·
  `ops/README.md` (manual) · `ops/new-instance.md` (entregar una instancia) · `ops/toolbox/` (la fábrica).
- **Instancia dev**: contenedor `agentes-pg` (PG 18.7 + pgvector) en `127.0.0.1:55432` · API `127.0.0.1:3000` ·
  web **http://localhost:5173** (en dev, `:3000` solo sirve API). `.env` en la raíz (ignorado) con `WEB_DIR` fuera del
  repo, `FEEDBACK_RELAY=false`, `TELEMETRY=off`, `HOST_COMPUTER_TOKEN`; runner dev como servicio systemd de usuario.

## Siguiente sesión — empezar aquí

**Hecho 2026-12-29**: upstream **v0.1.42** mergeado en `brand` (`f0401c70a3`) y desplegado en **Sivasa DEMO** y **GSF** con la imagen `brand-f0401c7` (health 0.1.42, 517 migraciones, records y PITR intactos). Queda re-medir B008 en DEMO antes de tocar prompt o modelo.

**README principal del fork (pendiente del usuario):**
- El usuario prepara los datos/marca. Luego redactar un bloque al inicio de `README.md` con la info propia
  (nombre del fork/empresa, contacto, enlaces a `ops/`), **conservando** `LICENSE`/`NOTICE`, el badge AGPL y la
  atribución «Based on agentes.chat by AGENTESCHAT, LLC» en el About. Nada de datos personales/credenciales
  (repo público, `check:boundaries`); puede pedir resolver conflicto en el próximo `ops/update-upstream.sh`.

**GSF (cliente nuevo, https://agentes.powerfin.xyz):**

- **Cerrado 2026-12-20**: reintento de Marcus con `seguidores.xlsx` OK (lo leyó y entregó PDF/cuadro el 16-dic);
  instrucción «no levantar servidores web ni probar puertos en el equipo; para publicar tableros ofrecer las
  opciones de la tarjeta» ya está en las instrucciones de Marcus; skill `office-files` activada en Marcus;
  contraseña nueva del owner de GSF anotada en la ficha local; panel Contabo lo administra el cliente (no se anota:
  el acceso es por SSH `root` con llave `id_ed25519_gsf`).
- **Pendiente real de GSF**: revisar el modelo del agente/workspace (hoy DeepSeek flash: redacción pobre) y crear el
  informe estándar de GSF (pedir un Excel de muestra y `/opt/office/reports/<nombre>/`; hoy está vacío). Opcional:
  logo/acento de la app en Ajustes › General.

1. **Generar más plantillas de reportes de SIVASA** (lo primero): pedir al usuario un Excel de muestra de cada
   informe y crear su carpeta en `/opt/office/reports/<nombre>/` (`profile.yml`, `metrics.py`, `template.html`,
   `styles.css`), probar con su QA verde y añadirlo a la skill `office-files` (v4) con sus palabras disparadoras.
   Candidatos: **compras** (`purchasing`), **nómina** (`payroll`, sensible: canal/Drive restringidos), **cobranza**
   (`collections`), inventario.
2. **Resto de agentes con la skill**: activar `office-files` en Caio y demás agentes que hagan informes (el "right
   hand" Lodi no tiene scope `skills:read`). Añadir una línea en las instrucciones: "para informes y archivos usa la
   skill `office-files`".
3. **Revisar los valores por defecto del informe `sales` con el usuario**: excluir `CANCELADA`, descartar duplicados
   idénticos, métrica principal `SUBTOTAL` vs `TOTAL`, secciones, firma en el pie (`signature` vacío hoy).
4. **Correo del propietario**: la cuenta owner está registrada como `admin@glix.work`, un buzón que no existe (Exim
   responde 550). Cambiarla a un buzón real y probar un reseteo de contraseña de punta a punta.
5. **Legales**: publicar `privacy.glix.work` y `terms.glix.work` (los enlaces ya salen en el login y hoy dan error),
   o quitar las dos variables de `.env` mientras tanto.
6. **Decidir si se versionan en git** `brand.yml` + `reports/sales/` (hoy viven solo en el VPS y en el backup) y si
   quieren la firma en el pie.
7. Pendiente menor: rotar la contraseña del buzón `no-reply@` (quedó en el historial del chat).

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

## Sesiones

### 2026-12-29
- **Upstream v0.1.42**: 174 commits (`1c8c284421`, tags `v0.1.40`–`v0.1.42`) mergeados en `brand` (`f0401c70a3`); 8 conflictos mecánicos resueltos (journal con `0549_records` + 0552–0561, `db/index.ts`, `access.ts`, `types.ts`, `es.json`/`pt-BR.ts`, `WorkspacesPages.tsx` con el guard B001, `bun.lock`). Reglas nuevas: `plain-marks` (sin `;`/`—` en palabras; 13 locales de records corregidos) y `rowsOf()` para `db.execute`. Gate: boundaries/migrations OK, lint exit 0 (11 warnings), typecheck solo los 4 errores preexistentes idénticos a upstream, 538 `bad-actor` + records 13 + idempotencia + workspace-create 2+2 + early-access 12 + help-menu 8 + settings-nav 22 + mobile workspaces 19 + i18n 141 + text-pin-ratchet 2 en verde.
- **Despliegue**: imagen **`ghcr.io/auracore-sas/agentes-chat:brand-f0401c7`** (Actions, tag GHCR a los ~5 min) con `ops/deploy.sh`: canario **Sivasa DEMO** (respaldo 03:08Z, health 200 0.1.42, 517 migraciones, 6/18/238, records 5 tablas + trigger, runner activo) y **GSF** (respaldo 03:29Z db 32 MB, health 200 0.1.42, 517 migraciones, 3/57/1.375, records intacto, runner activo, WAL-G/PITR intacto, sin errores en logs).
- **Docs**: `NEXT_SESSION.md` (Ahora, trampas, esta entrada), `ROADMAP.md`, `CHANGELOG.md`, `docs/adr/brand/B008` y `ops/AGENTS.md` §4.b actualizados con lo aprendido.
- **Pendiente**: re-medir B008 en DEMO con 0.1.42 (`auto-model.ts` + `context.ts` cambiaron; palancas `PLAIN_WORDS_LINE` y juez sin cambios).
- **TAG**: `brand-2026.12.9`.

### 2026-12-27
- **Upstream v0.1.39**: 501 commits (`194988ee0e`) mergeados en `brand` (`a94c77662d` + `f11090ddfd`); 2 conflictos de fork + choque de migraciones. `0513_records` → **`0549_records`** idempotente (snapshot/journal con drizzle-kit) + test de re-aplicación. Imagen local `agentes-brand:0.1.39-f11090d` desplegada en **Sivasa DEMO** y **GSF** tras borrar la fila 477 de `drizzle.__drizzle_migrations` en cada BD (509 migraciones, health 0.1.39, datos y records intactos, runners activos). Smoke: HTTP público, `/mcp` 401 correcto, trigger de `records`, y run real de Glix (`done`, ~2 s, deepseek-flash).
- **RECORDS v2 · fix `records_update_field`**: renombrar `name` ahora migra la clave en `records.rows.data` en todas las filas (incluidas las borradas) en la misma transacción, con `renamed` en el historial y el nombre viejo rechazado; skill `data-tracker` actualizada; 13/13 tests + gate OK; desplegado en DEMO y GSF con `agentes-brand:records-fix-7281146` (commit `72811461a2`).
- **GitHub Actions**: causa del silencio desde 12-23 = workflows del fork desactivados por GitHub por escala de uso (banner en la página del workflow); el usuario los reactivó y el push `c177ea839b` disparó `brand image` + `brand backup image`: build **OK** (~12 min), `ghcr.io/auracore-sas/agentes-chat:brand-c177ea8` + `brand-latest` publicados (HTTP 200); el push siguiente disparó de nuevo. Deploys futuros pueden ir por registry sin transferir 5,6 GB por ssh.
- **Revisión del loop de agentes** → borrador **ADR B008** (`Proposed`) con evidencia de GSF y las 5 palancas (estilo `simple` por defecto, juez Automático que puede bajar a `small/low`, prompt de 68–70k chars, historial de 30 mensajes + `period_summary`, 4–5 llamadas de router por run). Pendiente A/B en DEMO.
- **MIS**: revisión de la idea (portal de publicación gerencial sobre HTML/JSON que autoría el agente), comparación medida A (nativo: ~8–11 días y ~14 archivos de alto churn) vs B (aparte PWA en el mismo VPS: ~4.5–6.5 días y 0 archivos de agentes.chat) y **decisión B**; addendum en `docs/adr/brand/B007-mis.md`, B007 marcado como rechazado como nativo, brief independiente para el mantenedor en `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`; pendiente lado MIS (base path `/informes`, sesión, JWT firmado + anotaciones, PWA) y lado ops (override de compose + Caddy + backup + smoke).
- **Contextos**: GSF reemplazó la regla «base operativa con lectura y escritura» por RECORDS; Sivasa recibió el bloque completo (búsqueda web + RECORDS).
- **TAG**: `brand-2026.12.8`.

### 2026-12-24
- **Comercial SIVASA**: SIVASA aceptó la propuesta del 21-dic; se redactó y envió el plan de implementación (detalle en «Ahora»).
- **ADR**: B001–B007 reorganizados en `docs/adr/brand/` (commit `48dd4eecf8`).
- **B005 RECORDS**: implementado (migración 0513, motor, 17 herramientas, scopes, auditoría, skill `data-tracker`), probado y desplegado en Sivasa DEMO y GSF con imagen local `agentes-brand:i18n-2d5dae8`; fix i18n de la etiqueta «Registros» (commit `2d5dae8b5d`). Glix creó en Sivasa DEMO la tabla `inventario_tecnologico` y registró el primer equipo (laptop de Jessica Salamea). En GSF se activó `data-tracker` en Glix y Marcus, scopes en Marcus, y se eliminó `share-report-as-dashboard`. Estado y pendientes en «Ahora».
- **TAG**: `brand-2026.12.6`.

### 2026-12-23
- **Diseño de la caja de datos / CRM / MIS (ADR B005, B006, B007) y ADR del fork reorganizados**: `docs/adr/` quedó idéntico a upstream; las decisiones del fork viven en `docs/adr/brand/` como **ADR B001–B007** (antes 0294/0295/0329/0330/0331; índice en `brand/README.md`, línea `Formerly:` en cada uno). Upstream ya cita un ADR 0294 propio (`routine-inbound.ts`, `docs/adr/0181`) que no se toca. **B005 (RECORDS, Proposed)**: registros tipados del workspace en schema `records` del Postgres existente (5 tablas, `org_id`, esquema como dato sin DDL del agente, JSONB validado, estados = `select` con `options`+`transitions` sensibles, scopes `records:read|write|admin` + `records.grants` por tabla/agente con expiración y varios agentes, auditoría append-only con agente+run+`on_behalf_of`+aprobador, borrado lógico/archivado, verbos `records_*` con topes, export CSV → `office`, skill `data-tracker`; idioma = identificador ASCII snake_case en el idioma del workspace y etiqueta libre con tildes, un idioma por workspace). **B006 (CRM nativo, Proposed, borrador a afinar)**: tablas fijas en `public` (`crm_stages`, `crm_companies`, `crm_contacts`, `crm_deals`, `crm_activities`), verbos `crm_*` con `crm:read|write`, pantallas web+teléfono, no sobre records; descartados 2.º VPS con kaneo (duplica el tablero) y wacrm/Fabula (otro servicio), e inbox WhatsApp en v1. **B007 (MIS nativo, Proposed, borrador a afinar)**: capa de publicación gerencial sobre primitivas del producto (aprobaciones, roles/audiencias, HTML aislado, links públicos, `office`, Postgres), `mis_publications/versions/companies/sections/portal/requirements/share_links/events`, borrador (`mis_publish`) → publicado con aprobación (`mis_release`, versiones inmutables y la anterior se conserva), catálogo empresa→sección, requeridos con vencimiento, refresh data-only con QA/frescura, lectores miembros por rol y externos por link secreto; **no** el servicio Python `auracore-mis`, **no** sobre records, **no** Paneles (dashboards ADR 0135). **Hallazgo de la prueba de Glix**: los links públicos de Drive sirven HTML como adjunto a propósito (`DIRECT_MEDIA` solo imágenes/audio/video; `artifacts.ts` "HTML is never served inline"; el visor no previsualiza HTML ni PDF, sí Office/tablas/documentos); MIS nativo es la superficie que lo sirve inline bajo la política aislada (`isolated-page.ts`), anotado en B007; workaround de hoy: `.docx/.xlsx/.pptx`/documento vivo. **Informe de Glix (caja de datos y web)**: aplicadas partes A y B web — `python3-bs4 python3-lxml` instalados en GSF y Sivasa y agregados a `ops/new-instance.md`; bloque de contexto solo de búsqueda web/extracción de datos, sin RECORDS; pendiente afinar los "To refine" de B005/B006/B007 y arrancar migración+motor de RECORDS. `check:boundaries` OK; árbol de trabajo sin commitear.
- **Whisper `medium` horneado (2026.12.4)**: `ops/media/Dockerfile` descarga `Systran/faster-whisper-medium` (rev `08e178d4…`) junto a `small`; wrapper `media version` muestra `whisper_models=small,medium`; skill `multimedia` v4 en GSF; `office-files` v9/v8; rebuild de `media:1` en GSF y Sivasa; `status ok` en 2026.12.4. Prueba medium: funciona; cifras no siempre exactas (avisar y usar `--contexto`).
- **Ajustes pedidos tras la prueba de Glix**: implementados en `ops/media/cli.py` (slideshow fit-audio por defecto, `--model/--contexto` y aviso de cifras, miniatura robusta) y `ops/office/office` (OCR imágenes chicas ×2 + sin traceback, `validate` con aviso w:charset RC 0); skills actualizadas a `office-files` v8 (GSF)/v7 (Sivasa) y `multimedia` v3 (Glix); `VERSION=2026.12.3`; wrappers y `cli.py` desplegados en ambas VPS y `status ok`.
- **Caja `media` + arreglos office + reconciliación de skills**: creada la familia `media` (`ops/media/`), desplegada en GSF y Sivasa (imagen 2.55 GB, pruebas de aceptación OK como usuario agente), alta de skill `multimedia` en GSF solo para Glix; `office ocr` sobre imágenes y código 0 si hay PDF, `office edit view` con modo por defecto; skill `office-files` v6 (Sivasa)/v7 (GSF) con las correcciones de Glix; `ffmpeg` apt en ambos hosts para `review_media`; `check.sh`/`status.sh` multicomponente y versión `2026.12.2`; ADR B003. Commit y push a `brand`.
- **OfficeCLI en la caja**: binario `1.0.166` (Apache-2.0, release pinneado y checksum verificado en el build) dentro
  de `office:1`; wrapper `sudo office edit|editar <verbo>`; inventario con `office-document-edit`; README de la caja
  y skill `ops/office/skill/SKILL.md` actualizados; `ops/toolbox/check.sh` OK. Imagen reconstruida en Sivasa y GSF
  (2.38 GB), probada con usuarios agente (crear/editar `.docx`, validar, convertir a PDF; archivos del agente). No se
  instaló nada en el host ni en homes de agentes. Skill `office-files` subida a v4 (Sivasa) y v3 (GSF) conservando
  sus personalizaciones (auditada y con snapshot de Undo).
- **Verificación de versión de la caja**: `ops/toolbox/VERSION=2026.12.1` + `TOOLBOX_VERSION` en el wrapper +
  comando `sudo office version` (toolbox, image_id, officecli, pip) + `ops/toolbox/check.sh` comparando
  VERSION↔wrapper↔`ARG OFFICECLI_VERSION`↔inventario↔skill + `ops/toolbox/status.sh` para la flota (wrapper, Dockerfile,
  versión, OfficeCLI, pins, skill; exit 1 si hay deriva). Instalado en Sivasa y GSF y verificado:
  `status ok — 2 instance(s) in sync with repo (toolbox 2026.12.1)`.
- **Revisión de versiones (pendiente de decisión)**: 11/16 paquetes pip con versión nueva (ver bullet en «Ahora»);
  todas las versiones actuales de la imagen documentadas; no se aplicó ninguna actualización para no romper `report.py`
  sin pruebas.
- **Documentación del proceso**: `ops/AGENTS.md` §4.b (receta paso a paso actualizar+desplegar con plantilla de monitor
  `setsid`+log+`.exit` y verificaciones por hito) y §5.b (recursos/monitoreo/preflight/GHCR `Accept`); puntero en el
  bloque del fork de `AGENTS.md`. Commit `c14f0ad240`.
- **Pendiente**: pruebas manuales de UI por el usuario de las novedades de `brand-764c493` (lista entregada en la
  sesión: archivos hasta 10 GB y lista de nombres, «No leídos ↓»/hilos, Storage, agentes autónomos, Claude 5.6, llamadas,
  dispositivos/browsers, Orca/T3) y confirmación de invariantes del fork.
- **Upstream**: `upstream/main` 5f86523703 → 5000128fc9 (171 commits, 37 feat / 81 fix; servidor 0.1.34) mergeado en
  `brand` (`764c493d8b`) limpio; 11 migraciones (476 en ambas); 54 archivos del runner; `bun.lock` igual; 6 env nuevas.
  Merge-tree limpio y features del fork intactas (Help oculto, WORKSPACE_CREATE, sudo office, ADRs B001/B002).
- **Incidente de recursos**: corrí la suite completa de backend en 6 shards (3 a la vez × 2 workers) en paralelo con el
  resto y consumió toda la RAM/CPU de la laptop del usuario (tuvo que apagarla a la fuerza). Lección documentada en
  `ops/AGENTS.md` §5.b: gate local con tests enfocados + checks; suite completa solo en GitHub Actions o de a un shard
  con `nice`; trabajos largos desacoplados con `setsid` + log + `.exit` y monitor de 3–5 s en llamadas de ≤90 s.
- **Despliegue**: imagen `brand-764c493` (publicada sola mientras la laptop estaba apagada; sondeo GHCR con header
  `Accept`), canario Sivasa (~4 min por pull de 5,27 GB) y GSF (~4 min), health 200, 476 migraciones, runners activos,
  datos intactos. `NEXT_SESSION.md` y `ops/AGENTS.md` §5.b actualizados; tag `brand-2026.12.5`.

### 2026-12-22
- **Upstream**: `upstream/main` 6581ab672a → 5f86523703 (102 commits, 77 fix / 13 feat; servidor sigue en 0.1.34)
  mergeado en `brand` (`d498dca9df`) **limpio, sin conflictos**; 1042 archivos, 6 migraciones nuevas (0479, 0480, 0481,
  0484, 0486, 0491), 13 archivos del runner, `bun.lock` con `@sapphi-red/web-noise-suppressor@0.4.2`, env nuevas
  `APPS_MCP_CALLS_PER_10_MIN` y `SURFACES`. Features del fork verificadas intactas (Help oculto, WORKSPACE_CREATE,
  sudo office, ADRs B001/B002 sin colisión con los números de upstream).
- **Verificación**: backend 14.986 pass (13 fallos de la corrida paralela; aislados pasan salvo los 3 ambientales ya
  conocidos), web+ui 7.448 pass/8 skip (4 flaky que pasan aislados), boundaries/migrations OK, lint 12 warnings
  preexistentes, typecheck solo los 2 errores preexistentes del runner.
- **Despliegue**: imagen GHCR `brand-d498dca` publicada (verificada con header `Accept`; el 404 anterior del sondeo
  era un falso negativo) y desplegada en **Sivasa y GSF** con `ops/deploy.sh` (respaldo, pull, runner del host,
  health 200, **465 migraciones** en ambas; datos intactos). Bloqueo temporal de SSH resuelto cambiando las llaves de
  los servidores a `~/.ssh/hostinger` (Sivasa) y `~/.ssh/agentes-gsf` (GSF), acceso como `root`.
- **Pendiente**: etiquetar `brand-2026.12.4`; verificar las features nuevas de upstream en UI si el usuario quiere
  (varias superficies, T3 Code/Orca, Approvals movido a Advanced, Contact us, Gemini usage).
