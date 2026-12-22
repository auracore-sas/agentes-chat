# NEXT_SESSION — estado y siguiente paso

> **Léelo primero.** Al cerrar cada sesión se actualiza solo la sección **Ahora** y se añade una entrada fechada en
> **Sesiones** (las 5 más recientes; las viejas se borran). El plan completo está en `ROADMAP.md`; el contrato
> operativo en `ops/AGENTS.md`; el manual humano en `ops/README.md`.
>
> Última actualización: **2026-12-22**

## Ahora (lo que hay que saber sin preguntar)

- **Upstream actualizado y desplegado 2026-12-22**: `upstream/main` 5f86523703 (102 commits; el servidor sigue en
  **0.1.34**, aún sin tag 0.1.35) mergeado en `brand` (`d498dca9df`) **sin conflictos**. Se regeneraron
  `.env.example` (nuevas `APPS_MCP_CALLS_PER_10_MIN`, `SURFACES`) e iconos; `bun install` añadió
  `@sapphi-red/web-noise-suppressor@0.4.2`; 13 archivos del runner recompilados. Imagen
  **`ghcr.io/auracore-sas/agentes-chat:brand-d498dca`** desplegada en **Sivasa y GSF** (health 200, `version 0.1.34`,
  runner del host actualizado, backups previos automáticos); **6 migraciones nuevas → 465** en ambas. Datos intactos
  (Sivasa 6 agentes/18 canales/213 mensajes; GSF 2/27/586; ambos runners activos). Features del fork preservadas:
  Help oculto, `WORKSPACE_CREATE=owner`, `sudo office` (ADR 0295), ADRs 0294/0295 sin colisión. Pruebas: backend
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
  `Dockerfile` (capas del fork + `git` para wiki sync + poda de devDependencies), `command-policy.ts` (**ADR 0295**
  portado sobre la política nueva de `sudo` por `approvals_level` de upstream, para que `sudo office` de Marcus siga
  sin tarjeta), `Sidebar.tsx`/`settings-nav.test.tsx` (**ADR 0294** sobre el Sidebar reescrito). `packages/ui/src/icons/source.ts`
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
  `refused` sin `executed_at` y el comando no corre; `sudo office --help` corre **sin tarjeta** (ADR 0295) y muestra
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
- **ADR 0295 · `sudo` para los ayudantes office (2026-12-16)**: el agente Marcus en GSF no pudo usar `sudo office`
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

## Sesiones

### 2026-12-22
- **Upstream**: `upstream/main` 6581ab672a → 5f86523703 (102 commits, 77 fix / 13 feat; servidor sigue en 0.1.34)
  mergeado en `brand` (`d498dca9df`) **limpio, sin conflictos**; 1042 archivos, 6 migraciones nuevas (0479, 0480, 0481,
  0484, 0486, 0491), 13 archivos del runner, `bun.lock` con `@sapphi-red/web-noise-suppressor@0.4.2`, env nuevas
  `APPS_MCP_CALLS_PER_10_MIN` y `SURFACES`. Features del fork verificadas intactas (Help oculto, WORKSPACE_CREATE,
  sudo office, ADRs 0294/0295 sin colisión con los números de upstream).
- **Verificación**: backend 14.986 pass (13 fallos de la corrida paralela; aislados pasan salvo los 3 ambientales ya
  conocidos), web+ui 7.448 pass/8 skip (4 flaky que pasan aislados), boundaries/migrations OK, lint 12 warnings
  preexistentes, typecheck solo los 2 errores preexistentes del runner.
- **Despliegue**: imagen GHCR `brand-d498dca` publicada (verificada con header `Accept`; el 404 anterior del sondeo
  era un falso negativo) y desplegada en **Sivasa y GSF** con `ops/deploy.sh` (respaldo, pull, runner del host,
  health 200, **465 migraciones** en ambas; datos intactos). Bloqueo temporal de SSH resuelto cambiando las llaves de
  los servidores a `~/.ssh/hostinger` (Sivasa) y `~/.ssh/agentes-gsf` (GSF), acceso como `root`.
- **Pendiente**: etiquetar `brand-2026.12.4`; verificar las features nuevas de upstream en UI si el usuario quiere
  (varias superficies, T3 Code/Orca, Approvals movido a Advanced, Contact us, Gemini usage).

### 2026-12-21
- **Propuesta comercial SIVASA (solo documentos, sin código)**: pricing de AGENTES gestionado
  (`~/agentes-local/commercial/`): escalera $59/$129/**$199**/$329/$590 (+IVA), implementación
  $80/$100/$150/$200/$250, SIVASA **$179 lanzamiento** (lista $199, por debajo de su Powerfin de
  $200), anual 12×10 $1.790 y **opción conjunta Powerfin + Agentes $349 + IVA**; IA comunicada en
  **tokens** (8/40/80/140/280 M; 80 M ≈ 5.000 tareas), no en dólares; margen Empresa 44 %.
- **Documentos**: brochure de 4 páginas (HTML→PDF con Chrome y DOCX editable) + carta formal con
  la plantilla de Auracore (cabecera/pie por md5 intactos, 9,5 pt para caber en 4 páginas), en
  `~/Documents/work/sivasa/` y copia en `~/agentes-local/commercial/sivasa/`. Incluye MIS,
  Gestor de Tareas y CRM **con su estado real** (en construcción / próxima fase), app Android y
  iOS próximamente, IA sin tarjeta con factura con RUC (IVA crédito tributario y deducible), DEMO
  → servidor dedicado, y sin mención de «software libre / AGPL» en material comercial.
- **Competencia analizada** (en `pricing-agentes-chat.md`): LAKIMI (€299 por 5 usuarios, beta),
  SquadOS (R$99–142, 15k créditos), Cloud oficial y asientos ChatGPT/Claude/Copilot; conclusión:
  no cobrar por asiento (§5.2) y vender por el canal Powerfin.
- **Pendiente**: enviar el brochure/cotización a SIVASA y, si aceptan, migrar su DEMO a VPS
  dedicado; definir `OPERATOR_API_TOKEN` para facturar consumo; anexo de datos y certificado de
  restore.

### 2026-12-20
- **Upstream v0.1.34**: `upstream/main` 6581ab672a (518 commits) mergeado en `brand` (`da352cb3b0`), imagen
  `brand-da352cb` desplegada en Sivasa y GSF con `ops/deploy.sh --all` (health 200, 14 migraciones nuevas → 459,
  runners del host actualizados); conflictos en Dockerfile, command-policy (ADR 0295), Sidebar y settings-nav (ADR 0294);
  tests tocados + boundaries + lint OK (2 errores de typecheck preexistentes del runner).
- **GSF · PITR (WAL-G) activado**: bucket R2 propio, compose de upstream con `walspool`/`archive_mode`, imagen
  `agentes-chat-backup:brand-b57effe` del fork (workflow nuevo `brand-backup-image.yml`), runbook y script
  `ops/backup-pitr.{md,sh}`; `backup.sh status/verify` OK; drill de restauración en proyecto temporal aislado OK
  (restaurado hasta 03:24:03Z, counts idénticos a producción, producción intacta); Sivasa DEMO sin PITR.
- **UI verificada en GSF**: Help menu (contáctanos/correo, docs, changelog, sin feedback) y flujo de aprobaciones
  (tarjeta → aprobar ejecuta / rechazar no ejecuta; `sudo office` sin tarjeta por ADR 0295) probados por el usuario.
- **Help oculto en la marca**: `.sidebar__help{display:none}` + sin grupo Help en «Ir a» (`7b7db27bab`),
  desplegado en ambas (`brand-7b7db27`).
- **Pendientes previos de GSF cerrados**: seguidores.xlsx OK, anti-puertos en instrucciones, skill activa, ficha del
  owner actualizada; panel Contabo no se anota (cliente lo administra; SSH root con llave).
- **README del fork**: consultado si se puede personalizar bajo AGPL-3.0-only (sí, conservando LICENSE/NOTICE,
  la atribución del About y la nota de fork de agentes.chat); queda pendiente que el usuario prepare los datos/marca
  para redactar el bloque al inicio del `README.md`.

### 2026-12-16
- **Infra de despliegue**: `Dockerfile` en capas (rebuild de servidor ~5 s), `ops/deploy.sh` + `ops/instances.yml`
  (Sivasa y GSF; respaldo, `docker pull` del registry, `AGENTES_IMAGE`, runner del host, health; `ssh -n` corregido),
  `.github/workflows/brand-image.yml` (push a `brand` → GHCR `ghcr.io/auracore-sas/agentes-chat:brand-<sha7>`),
  `ops/deploy.md` (runbook), regla de pruebas en `ops/AGENTS.md`/`ops/README.md`, Bun 1.4.4 en `~/.local/bin`.
- **Upstream**: `upstream/main` 7eeb565e6f mergeado en `brand` (15.946 commits, 28 migraciones, ADRs 0296–0310);
  4 conflictos resueltos; suite completa con Bun 1.4.4 (3 fails de conformidad que también fallan en upstream limpio).
  Desplegado en Sivasa y GSF (`brand-02fca7c`).
- **Ficha local de credenciales** `~/agentes-local/ops/credentials.md` (600, fuera del repo); llaves renombradas a
  `id_ed25519_<destino>` con etiquetas; llave nueva `id_ed25519_gsf`; alias `gsf`.
- **Cliente GSF (nuevo)**: VPS Contabo Debian 13 `209.145.54.251`, `https://agentes.powerfin.xyz`; instalación en dos
  pasadas, HTTPS Let's Encrypt, `WORKSPACE_CREATE=owner`, `SOURCE_URL`, SMTP, owner `agentes@workemail.one`,
  computador = el mismo VPS, backups 03:30 UTC; en `ops/instances.yml`.
- **GSF · office y marca**: imagen `office:1`, `sudoers`, `/opt/office/brand/` (Corporación SF · Grupo Sarmiento
  Fernández · dorado `#B8912F`), skill `office-files` clonada a la biblioteca de GSF; contexto del workspace con la
  Presentación Corporativa 2026 (20 empresas, 4 sectores, 5 países, 279.436 clientes).
- **ADR 0295**: `sudo` permitido solo para `office`/`informe` (la política rechazaba todo `sudo`; Marcus no podía
  analizar Excel). Desplegado en ambas (`brand-f2c620c`).
- **Aislamiento de DMs verificado** (queja de un mensaje "de otra sesión"): todo era de la misma charla; el agente
  había lanzado una tarea de prueba de puerto web que falló y un texto de cierre flojo de DeepSeek flash.

### 2026-12-15
- **Gobernanza**: solo owner y rol `Admin` crean/editan agentes (decisión del usuario); `everyone` queda sin
  `create_agents`/`manage_agents`.
- **`WORKSPACE_CREATE=owner`** (ADR 0294, commit `496f3f1aa8` en `brand`): en self-host cualquier cuenta podía crear
  su propio espacio (y, siendo owner de él, invitar cuentas nuevas). La variable lo deja en el owner de la instalación
  (`admin@glix.work`): `/me` dice `canCreateWorkspace:false` y `POST /organizations` responde 403
  `org.create_invite_only`. Default `open` (upstream intacto). **Desplegado en Sivasa** (2026-12-15 22:27 UTC; imagen
  **`agentes-brand:2026.12.4`** desde 22:45 UTC, commit `af98df0c63`): `/opt/agentes/.env` lleva
  `AGENTES_IMAGE=agentes-brand:2026.12.4` y `WORKSPACE_CREATE=owner` (respaldos `.env.bak-20261215-2225` y `-2245`);
  la instancia ya no corre `:latest`. Con `owner` los menús de cuenta (web `Sidebar.tsx` y móvil `AddWorkspacePage`)
  también ocultan **"Agregar cuenta"** (`/login?add=true`) a quien tiene `canCreateWorkspace:false`; el registro
  sigue cerrado (`POST /api/auth/sign-up/email` → 403 `SIGNUP_CLOSED`). Rollback: `AGENTES_IMAGE` a la oficial +
  `docker compose up -d agentes`. Pasos en `ops/README.md` §3.
- **Pendiente legal**: el usuario pidió ocultar Configurações › Sobre (`/settings/about`) a todos; **no se puede**:
  NOTICE (AGPL §7(b)) exige que "Based on agentes.chat by AGENTESCHAT, LLC" sea hallable desde ajustes o menús por
  todos los usuarios, y `showsAbout = selfHosted` no tiene variable que lo oculte. Alternativas: personalizar la
  página con marca Sivasa al lado de la atribución (permitido), o licencia comercial con AGENTESCHAT. Además, al
  correr un build modificado, `SOURCE_URL` debería apuntar a nuestro repo (hoy no está definido y `/api/instance`
  anuncia el repo oficial).
- **Agente `Marcus`** (informes gerenciales) creado por el usuario; skill `office-files` creada, activada en él y
  actualizada a **v3** (dos caminos: estándar y a medida; privacidad; `.xls`; marca; nunca hablar de plantillas).
- **Informes estándar**: renderizador genérico `office report --dir` (`report.py`), `office render` (HTML→PDF),
  marca de SIVASA (`/opt/office/brand`: logo, lema y acento de sivasa.com.ec) e informe **`sales`** de 6 páginas con
  QA verde (~4–7 s con el export de Powerfin ERP de noviembre 2026). Estándares de `root` y en backup diario.
- **Normalización**: `ops/reports.md` (diseño), nombres de archivo/directorio en inglés, "Powerfin ERP" en vez de
  JasperReports; documentación del backup con `/opt/office`.
- **Norma de idioma** añadida al bloque de fork de `AGENTS.md` tras un desliz de nombre (`ops/informes.md` →
  `ops/reports.md`) y guardada en memoria.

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
