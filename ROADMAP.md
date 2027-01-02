# ROADMAP — dejar agentes.chat bien configurado

Plan de trabajo de esta copia (fork de empresa, marca blanca superficial). El contrato operativo está en
`ops/AGENTS.md`; el manual de operación, en `ops/README.md`. Este archivo es **qué falta y en qué orden**, más el
estado actual de las instancias. El histórico de lo hecho, con su tag, está en `CHANGELOG.md`; la sesión en curso, en
`NEXT_SESSION.md`.

Leyenda: `[ ]` pendiente · `[x]` hecho · **(yo)** lo puedo hacer sin tu intervención · **(tú)** necesito una decisión o
una credencial · esfuerzo estimado en tiempo de una persona.

---

## Estado actual (2027-01-02)

- [x] **Upstream al día**: `upstream/main` `93bcdbf933` (v0.1.46, 128 commits desde 0.1.44) mergeado en `brand`
      (`1bdb76713c`); **DEMO y GSF en `0.1.46`** (`brand-1bdb767`, 531 migraciones). Histórico de cada versión y tag en
      `CHANGELOG.md`.
- [x] **RECORDS (ADR B005)**: almacén de registros tipados con 17 herramientas `records_*`, auditoría append-only,
      scopes y grants; v1 y fix v2 desplegados en ambas instancias.
- [x] **Herramientas y operación**: `ops/update-upstream.sh`, `ops/deploy.sh` + inventario, GHCR/Actions, manuales en
      `ops/` (contrato en `ops/AGENTS.md`), marca blanca de nivel A sin compilar, cajas `office`/`media` y skills.
- [x] **Instancia local**: `agentes-pg` (PG 18.7 + pgvector) en `127.0.0.1:55432`, API `:3000`, web `:5173`,
      `FILES_DIR` en disco, `WEB_DIR` fuera del repo, `TELEMETRY=off`, `FEEDBACK_RELAY=false`, runner host.
- [x] **Documentación viva**: `NEXT_SESSION.md` volátil, `CHANGELOG.md` con tags, este ROADMAP, reglas en
      `ops/AGENTS.md` (§7.b, §8). Cero artefactos generados dentro del repositorio: `git status` limpio.
- [x] **App móvil Android (marca del fork, uso interno)**: Ayuda oculta igual que en la web (botón `?` del menú, fila
      en «Vocé», búsqueda de ajustes), fila «Afiliados Cloud» oculta y build sin servidor por defecto que abre en el
      escáner QR. APK 0.1.43 (`chat.agentes.app`, firma debug local, arm64 + armv7) en `~/Downloads/agentes-interno-0.1.43.apk`,
      fuera de Google Play; receta en `ops/AGENTS.md` §8. **Pendiente recompilar el APK 0.1.46** (el usuario lo dejó
      para después de la actualización; no se construyó el 2027-01-02).

## Estado de las instancias (2027-01-02)

| Instancia | URL | Host SSH | Imagen desplegada | Datos (aprox.) | Notas |
|---|---|---|---|---|---|
| **Sivasa (DEMO)** | https://sivasa.glix.work | `glix-demo` (Hostinger) | `ghcr.io/auracore-sas/agentes-chat:brand-1bdb767` | 1 org · 6 agentes · 18 canales · 276 mensajes · `records` 5 tablas / 2 filas / 9 historial | 0.1.46, 531 migraciones, runner host activo, respaldo diario 03:30 UTC; sin PITR (DEMO); Afiliados Cloud oculto en web y móvil; **voz operativa** con servicio `speech` (Parakeet, ~1,1 s/nota); 5 contenedores sanos |
| **GSF** | https://agentes.powerfin.xyz | `gsf` (Contabo) | `ghcr.io/auracore-sas/agentes-chat:brand-1bdb767` | 1 org · 3 agentes · 65 canales · 1.589 mensajes · `records` 5 tablas | 0.1.46, 531 migraciones, runner host activo, respaldo diario + **PITR/WAL-G (R2)**; **voz operativa** con servicio `speech` (Parakeet, ~873 MB RAM); 5 contenedores sanos |

- **Sivasa**: `WORKSPACE_CREATE=owner`, `ALLOW_SIGNUP=false`, marca de nivel A (acento `#c07d0b`, logo, sin feedback ni
  telemetría, `SUPPORT_EMAIL`; `PRIVACY_URL`/`TERMS_URL` apuntan a `terms.glix.work`/`privacy.glix.work`, que no
  responden — quitar del `.env` o publicarlos), correo SMTP del cPanel propio, Help oculto; gobernanza: solo
  owner y rol `Admin` crean/editan agentes. El computador de los agentes es el propio VPS (modo sistema, un UID por
  agente). **Voz**: servicio `speech` del compose activo (`COMPOSE_PROFILES=https,speech`, `LOCAL_SPEECH_URL=http://speech:8000/v1`,
  `SPEECH_ENGINES=local`, `SPEECH_LANGUAGE_MIN=0`, imagen pinneada por digest) tras fallar el helper local con audios
  cortos en español. Plan de implementación SIVASA enviado 2026-12-24 (producción 8-ene-2027; ver «Fases activas»).
- **GSF**: `WORKSPACE_CREATE=owner`, `SOURCE_URL` al fork, SMTP del cPanel propio, contexto de Corporación SF cargado,
  marca de documentos en `/opt/office` (multi-marca `corporacion-sf`/`prontonet`/`sivasa`), skills `office-files`,
  `multimedia` (solo Glix) y `data-tracker`. **Voz**: misma configuración que DEMO con el servicio `speech` del
  compose (imagen pinneada por digest, `SPEECH_LANGUAGE_MIN=0`). Su IPv6 hacia el CDN de GitHub falla: para bajar
  imágenes usar `/etc/hosts` IPv4 temporal o transferirlas desde DEMO.
- **Caja de herramientas en ambas**: `office:1` (OfficeCLI 1.0.166), `media:1` (Whisper small+medium, piper),
  `ops/toolbox/status.sh` → `status ok`. Despliegue: `ops/deploy.sh --tag <imagen:tag> --only <empresa>` (respaldo,
  pull, `AGENTES_IMAGE`, runner del host, health) y verificación de migraciones, conteos y runner (`ops/AGENTS.md` §4.b).

## Fases activas (2026-12)

### RECORDS — ADR B005 (desplegado v1 + fix v2)
- [x] Schema `records`, motor, 17 herramientas `records_*`, auditoría, scopes/grants, export CSV, skill `data-tracker`.
- [x] Fix `records_update_field` (renombrar `name` migra la clave en todas las filas) desplegado (2026-12-27).
- [ ] **(yo)** Rejilla humana v2 (web + teléfono) para ver y editar registros sin herramienta.
- [ ] **(yo)** Afinar los «To refine» de B005 y decidir próximos verbos.

### CRM — ADR B006 (borrador)
- [ ] **(tú + yo)** Afinar el borrador (`crm_stages`, `crm_companies`, `crm_contacts`, `crm_deals`, `crm_activities`,
      verbos `crm_*`, pantallas) antes de implementar.

### MIS — ADR B007 (decidido 2026-12-27: proyecto aparte en el mismo VPS, no nativo)
- [ ] **(yo)** Lado MIS (`~/auracore-apps/auracore-mis`): `MIS_BASE_PATH=/informes`, validación de sesión contra
      `/api/auth/get-session` + `/api/app/me`, JWT firmado + anotaciones, PWA instalable.
- [ ] **(yo)** Lado ops: `docker-compose.override.yml` con el servicio `mis`, ruta Caddy `/informes/`, respaldo en
      `agentes-backup.sh`, smoke. Brief: `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`.

### Calidad de respuesta de los agentes — ADR B008 (borrador `Proposed`)
- [ ] **(yo)** A/B en DEMO sobre 0.1.46: configuración actual vs estilo técnico + modelo fijado; medir antes de tocar
      `PLAIN_WORDS_LINE`, el juez Automático, el prompt o el historial.

### Implementación SIVASA (plan enviado 2026-12-24, producción 8-ene-2027)
- [ ] **(tú/cliente)** Contratar el VPS, DNS `agentes.sivasa.com.ec`, listados de usuarios y prioridades de
      automatización, correo y capacitación (2 h a Lenin Quinche). El DEMO se desmantela 7 días tras aceptación.
- [ ] **(yo)** Más plantillas de informes (compras, nómina, cobranza, inventario) con un Excel de muestra; activar
      `office-files` en Caio y demás agentes; revisar los valores por defecto de `sales`; correo del owner
      (`admin@glix.work` no existe); publicar `privacy.glix.work`/`terms.glix.work` o quitar las variables; decidir si
      se versionan `brand.yml` + `reports/sales/`; rotar la contraseña de `no-reply@`.

### GSF (pendientes de producto)
- [ ] **(tú)** Revisar el modelo/workspace (hoy DeepSeek flash, redacción pobre) y crear su informe estándar (pedir un
      Excel de muestra); opcional logo/acento en Ajustes › General.

### Voz y app móvil
- [x] **GSF en 0.1.44 y voz aplicada** (2026-12-30): `brand-39b50f2`, 522 migraciones, servicio `speech` healthy
      (~873 MB RAM), `engines: ["local"]`, runner actualizado y activo.
- [x] **DEMO en 0.1.46** (2027-01-02): `brand-1bdb767`, 531 migraciones (+9), datos intactos, `records` 5 tablas / 2 filas
      / 9 historial, 5 contenedores sanos, runner actualizado y activo, health 200 `0.1.46`.
- [x] **GSF en 0.1.46** (2027-01-02): misma imagen `brand-1bdb767` transferida desde DEMO (`docker save | gzip -1 | ssh
      gsf 'gunzip | docker load'`) porque el pull directo se colgó con IPv6; 531 migraciones, 1 org · 3 agentes ·
      65 canales · 1.589 mensajes, `records` 5 tablas, 5 contenedores sanos, runner activo, health 200.
- [ ] **(yo, cuando lo pida el usuario)** Recompilar **APK interno 0.1.46** (con Ayuda y Afiliados Cloud ocultos y
      arranque en escáner QR); decidir antes si ocultar `TERMS_URL`/`PRIVACY_URL` o quitarlos del `.env` de DEMO.
- [ ] **(tú)** Decidir `ACCESS_RECORDS_DAYS` para SIVASA y GSF (default 180 días en 0.1.46) y publicar la privacidad
      actualizada o quitarla del `.env`.
- [ ] **(yo, opcional)** Spike de **dictado en vivo con `tinyasr`** en Android (modelo es/en/pt ~32 MB, módulo nativo
      Expo/JNI, ~3–6 días); mientras tanto dictado con Gboard y notas de voz con transcripción del servidor.
- [ ] **(tú, opcional)** Limpieza de imágenes viejas de Docker en DEMO (~85 GB recuperables; conservar `office:1`,
      `media:1`, `speech` por digest, `postgres`, `caddy`, `snap-bi`, imagen actual y anterior de `agentes-chat`).

### README del fork
- [ ] **(tú)** Pasar datos/marca; después redactar el bloque al inicio de `README.md` conservando `LICENSE`/`NOTICE`,
      badge AGPL y atribución del About.

---

## Fase 0 — Decisiones que condicionan todo (cerrada el 2026-12-15/16)

- [x] **Alcance**: espacio de equipo con chat humano + agentes (agentes.chat), por el trabajo sobre archivos y texto
      compartido.
- [x] **Licencia**: AGPL-3.0-only con atribución (`LICENSE`/`NOTICE` y el About intactos; `SOURCE_URL` al fork). La
      licencia comercial sigue disponible en `COMMERCIAL.md` si algún día se quiere cerrar el código.
- [ ] **SSO**: hoy solo email + contraseña (sin OIDC/SAML/SCIM). Decidir: (a) salir así al principio, (b) construir
      OIDC sobre better-auth (**2–4 semanas**), o (c) proxy de identidad delante (solo si el proxy mantiene la sesión
      de la app; verificar antes).
- [ ] **Retención**: ¿se conserva todo para siempre (auditoría) o se archiva a los 36 meses? Ver Fase 3.
- [x] **Marca**: resuelta a **nivel A** (por datos y env, sin compilar): nombre, logo y acento por instancia, textos,
      Help oculto (ADR B001). No se creó `packages/brand/`.

---

## Fase 1 — Higiene de la instancia (1 día)

- [x] Archivos fuera de Postgres (`FILES_DIR`).
- [x] **Backups**: diarios `agentes-backup.sh` 03:30 UTC (db + archivos + `office` + `.env`, retención 7 días) con
      restauración probada; **PITR/WAL-G sobre R2 en GSF** (desde 2026-12-20, `ops/backup-pitr.sh`), Sivasa DEMO sin
      PITR hasta que el cliente lo confirme (ver `ops/backup-pitr.md`).
- [x] **Restore drill**: restauración probada y drill PITR de GSF en proyecto temporal aislado (2026-12-23, OK).
- [ ] **Cuotas de almacenamiento** por workspace (`storageBytes`, `uploadBytesPerDay`): definir números reales para 40
      personas (p. ej. 50 GB y 2 GB/día) en vez de dejar el default.
- [ ] **Métricas**: `OPERATOR_API_TOKEN` + `OPERATOR_API_READ_TOKEN` (solo-lectura, puerto `OPERATOR_API_PORT`), para
      ver runs, coste por agente, errores y latencias sin exponer contenido.
- [x] **Altas**: `ALLOW_SIGNUP=false` + invitaciones y `WORKSPACE_CREATE=owner` (ADR B001): solo el owner fijado crea
      workspaces.
- [ ] **Ajuste de Postgres** (cuando salga de dev): `shared_buffers` 25 % de RAM, `work_mem` 8–16 MB,
      `effective_cache_size` 50–75 %, `max_connections` ≥ `DATABASE_POOL_MAX` × procesos.

## Fase 2 — Marca blanca (hecha a nivel A, sin compilar)

> **Resuelto en 2026-12-15/16**: marca de nivel A por datos y env (espacio de trabajo, logo y acento, textos,
> `SOURCE_URL`, Help oculto). No se creó `packages/brand/`. Lo de abajo queda solo por si algún día se quiere marca
> por código; para hacerlo, un solo commit (`feat(brand): …`) separado de `ops/`.

- [ ] **(yo)** `packages/brand/` (archivo nuevo): nombre, dominio, correo de soporte, color de acento.
- [ ] **(yo)** Una línea en `packages/i18n/src/load.ts` que superpone las claves visibles
      (`app.name`, `app.tabTitle`, `auth.poweredBy`…). **Nunca** editar `packages/i18n/src/en.ts`.
- [ ] **(yo)** `apps/web/index.html` (`<title>`, `apple-mobile-web-app-title`, `og:*`).
- [ ] **(yo)** `apps/web/public/manifest.webmanifest` (nombre, `short_name`, `theme_color`, `background_color`).
- [ ] **(yo)** `apps/web/src/components/AboutSettings.tsx`: nuestro nombre **junto** a
      `Based on agentes.chat by AGENTESCHAT, LLC` (la atribución no se quita, AGPL §7(b)).
- [ ] **(yo)** Paleta en `packages/ui/src/styles/tokens.css` → `bun run --cwd packages/tokens tokens`.
- [ ] **(yo)** Iconos: escena en `packages/ui/src/app-icons/scenes.mjs` → `node packages/ui/scripts/app-icons.mjs`.
- [ ] **(yo)** Imágenes de los correos (`apps/web/public/email/*.png`) si hay logo.
- [ ] **(tú)** `.env`: `SOURCE_URL=<repositorio propio>` (AGPL §13) y `EMAIL_FROM`.
- [ ] **(yo)** Verificación: `bun run typecheck`, `bun run lint`, `bun test` de lo tocado, `bun run check:boundaries`,
      y captura de la app con la marca nueva.
- [ ] **(yo)** `git tag brand-YYYY.MM` cuando esté aprobado.

## Fase 3 — Preparado para el año 3 (1–2 semanas)

- [ ] **(yo, 1–2 días)** Retención: `DETACH PARTITION` de `messages_YYYY_MM` a los 36 meses + volcado a
      archivo/S3. Hoy nada se borra (ADR 0009 lo deja como *follow-up*); si se decide conservar todo, documentarlo.
- [ ] **(yo, ~1 semana)** Miniaturas de imágenes **en la subida** (320/640 px), servidas inmutables. Es la brecha que
      más pesa en el primer render y en datos móviles.
- [ ] **(yo, ~1 semana)** Índice de contenido de archivos: rutina que lee los archivos nuevos del Drive con un modelo
      de visión y escribe `context_items` con su descripción; así "la foto del stand" se encuentra por lo que dice.
- [ ] **(yo, 2 días)** Set de evaluación de búsqueda **en español** (50 consultas reales) sobre datos sembrados:
      medir acierto y p95, y comprobar que `search_fold` resuelve acentos ("facturacion" → "facturación").
- [ ] **(yo)** Monitor de crecimiento: tamaño de `search_documents`, de cada partición, `pg_stat_statements`,
      autovacuum. Aviso cuando una partición pase de N GB.
- [ ] **(tú)** Decisión de embeddings: mantener `EMBEDDINGS_KINDS=context_item` (default, recomendado) y **no** embeber
      cada mensaje (2,2 M/año ≈ 9 GB + 15–20 GB de RAM con HNSW).

## Fase 4 — Caja de herramientas de los agentes (continuo)

La norma está en `ops/toolbox/README.md`; `ops/toolbox/inventory.yml` declara cada capacidad y `ops/toolbox/check.sh`
verifica que el inventario, el wrapper, las skills y las versiones coincidan.

- [x] **Caja `office` en producción**: `office:1` con LibreOffice, pandoc, poppler, qpdf, ghostscript, tesseract
      (spa+eng), ocrmypdf, ImageMagick, DuckDB, pandas/matplotlib/WeasyPrint; un comando (`office`), una skill y un
      permiso de sudo acotado.
- [x] **Norma**: familias por confianza, inventario como fuente única, check automático, anti-patrones y prueba como
      usuario sin privilegios (`ops/toolbox/check.sh` y `status.sh`).
- [x] **Renderizador de informes y marca de documentos**: `office render <html> --out <pdf>`, `office report
      <xls|xlsx> --dir <informe>` (carpetas `profile.yml`/`metrics.py`/`template.html` en `/opt/office/reports`,
      marca única en `/opt/office/brand`), QA genérico y `/opt/office` en el backup diario.
- [x] **Primer informe estándar de SIVASA (`sales`)**: resumen, venta diaria, vendedores, clientes, productos y
      marcas, conclusiones y método; probado con el export de Powerfin ERP de noviembre 2026 (~4–7 s).
- [x] **OfficeCLI `1.0.166` y multi-marca por datos** (ADR B004): `sudo office edit`, marcas en
      `/opt/office/brands/<slug>/` (`corporacion-sf`, `prontonet`, `sivasa`), `--brand` y mapeo por agente.
- [x] **Familia `media` en producción** (ADR B003): `media:1` con ffmpeg, faster-whisper `small`+`medium` y
      piper-tts; `sudo media`, skill `multimedia` (solo Glix en GSF), `ops/media/`.
- [ ] **(yo)** **Generar más plantillas de reportes de SIVASA**: compras (`purchasing`), nómina (`payroll`),
      cobranza (`collections`), inventario… cuando haya un Excel de muestra por cada una.
- [ ] **`toolbox-base` como capa común** (hoy `office` y `media` traen lo suyo).
- [ ] **(yo)** Familia pendiente: `pdf-edit` (`pikepdf` y 3–4 subcomandos).
- [ ] **(yo)** Registry privado + etiquetas inmutables (`office:2026.12`) y tabla de flota: empresa → VPS → etiqueta.
- [ ] **(tú)** Cargar la skill `office-files` en el resto de agentes (hoy activa solo en Marcus; en GSF Glix/Marcus),
      activar "Use skills" y una línea en sus instrucciones.
- [ ] **(tú)** Probar a Neo la marca **PRONTONET** y decidir si se crea una skill corta de reglas PRONTONET.
- [ ] **(yo)** Log de uso (`/var/log/toolbox.log`) y poda trimestral de lo que no se use.

## Fase 5 — Producción para 40 personas (2–4 semanas)

- [ ] **(yo)** Compose oficial con `AGENTES_IMAGE` fijado por tag o `@sha256` (nunca `latest`) + Postgres 18/pgvector.
- [ ] **(yo)** `FILES_DIR` en volumen dedicado o S3/R2 (+ CDN delante: el servidor ya redirige con enlace firmado).
- [ ] **(yo)** Réplicas: una `SERVER_ROLE=all` y una `SERVER_ROLE=worker` cuando los jobs esperen slot.
- [ ] **(yo)** Staging con datos ficticios + prueba de humo antes de cada actualización.
- [ ] **(tú)** Presupuestos mensuales por agente y avisos al dueño; tope por workspace.
- [ ] **(tú)** Computadores de los agentes: VMs dedicadas con `--system` (un UID por agente), nunca laptops de trabajo.
- [ ] **(yo)** Plan de actualización: semanal `--dry-run`, mensual `--backup`, tag propio por release.
- [ ] **(tú)** SSO según la decisión de la Fase 0 (si aplica, entra al plan como proyecto aparte).

## Fase 6 — Operación continua

- [ ] Semanal: `ops/update-upstream.sh --dry-run` (y aplicar si hay `security`).
- [ ] Mensual: `--backup` → staging → producción → `git tag brand-YYYY.MM`.
- [ ] Trimestral: restore drill + revisión de tamaño de base y archivos.
- [ ] Leer los ADR nuevos del upstream (`docs/adr/`) antes de cada actualización grande.

---

## Criterios de aceptación (los números que decidirán)

| Qué | Objetivo |
|---|---|
| p95 del timeline (canal con 10.000 mensajes) | < 400 ms |
| p95 de abrir una imagen de hace 8 meses | < 800 ms (servida inmutable; segunda vez ~0) |
| Búsqueda en español (50 consultas) | ≥ 80 % acierto en el top 5, p95 < 1,5 s |
| Tamaño de la base a 3 años | < 15 GB **sin** archivos (archivos en disco/S3) |
| Uso de RAM del servidor | < 2 GB con 40 personas y 5–10 runs concurrentes |
| Restore | < 1 hora, verificado |
| Informe gerencial desde un Excel (caja `office`) | < 10 s, medido: 4–7 s (estándar `sales`) |
| Alta de una capacidad nueva en la caja | < 1 hora, con prueba y entrada en el inventario |

## Riesgos conocidos y su mitigación

| Riesgo | Mitigación |
|---|---|
| Adjuntos en Postgres (el fallo de Nextcloud) | `FILES_DIR`/S3 desde el día 1 (hecho en dev) |
| Sin SSO | Decisión en Fase 0; OIDC como proyecto propio |
| Sin miniaturas | Fase 3, en la subida (no al servir) |
| Retención no implementada | Fase 3, `DETACH PARTITION` + archivo |
| Un proceso = un hilo | Réplicas + `SERVER_ROLE=worker`; nada de CPU pesada en el proceso de la API |
| Upstream muy activo (276 commits en 43 h) | `main` espejo + `brand` con pocos commits; actualizar con el script, nunca a mano |
| AGPL | Atribución en About + `SOURCE_URL` propio; licencia comercial si se quiere cerrar |
| Caja de herramientas que engorda sin uso | Log de uso + poda trimestral (`ops/toolbox/README.md` §10) |
| Herramienta instalada sin skill | El agente no la ve: `check.sh` exige comando *y* skill |

## Lo que NO se hará

- Reescribir en Go/Rust (el cuello es la base y los archivos, no el runtime; 12–24 meses de coste).
- Editar `packages/i18n/src/en.ts` para la marca.
- Reescribir archivos generados a mano (`generated.ts`, `icons/source.ts`, `.env.example`).
- Actualizar sin backup, o con `latest` en producción.
- Quitar la atribución del About (AGPL §7(b)).
