# ROADMAP — dejar agentes.chat bien configurado

Plan de trabajo de esta copia (fork de empresa, marca blanca superficial). El contrato operativo está en
`ops/AGENTS.md`; el manual de operación, en `ops/README.md`. Este archivo es **qué falta y en qué orden**.

Leyenda: `[ ]` pendiente · `[x]` hecho · **(yo)** lo puedo hacer sin tu intervención · **(tú)** necesito una decisión o
una credencial · esfuerzo estimado en tiempo de una persona.

---

## Estado actual (2026-12-29)

- [x] **Upstream al día (v0.1.42)**: `upstream/main` `1c8c284421` mergeado en `brand` (`f0401c70a3`) y desplegado en **Sivasa DEMO** y **GSF** con `ghcr.io/auracore-sas/agentes-chat:brand-f0401c7` (health 200 0.1.42, 517 migraciones, `records` y PITR intactos, runners activos). Detalle y pendientes en `NEXT_SESSION.md`.
- [x] **RECORDS (ADR B005)**: almacén de registros tipados con 17 herramientas `records_*`, auditoría append-only, scopes y grants; desplegado en ambas instancias.
- [x] Clon limpio en `63be05b3` (10-dic 22:14), ramas `main` (espejo de `upstream/main`) y `brand` (nuestros commits).
- [x] `ops/update-upstream.sh` + `ops/README.md` + `ops/AGENTS.md` (contrato para agentes).
- [x] Instancia local: `agentes-pg` (PG 18.7 + pgvector) en `127.0.0.1:55432`, API `:3000`, web `:5173`.
- [x] **`FILES_DIR` fijado** → `platform file storage: disk` en dev.
- [x] `WEB_DIR` fuera del repo, `TELEMETRY=off`, `FEEDBACK_RELAY=false`.
- [x] Este equipo como computador de los agentes (`agentes-runner`, modo host).
- [x] **Producción (SIVASA)**: VPS Hostinger `72.60.127.131`, `https://sivasa.glix.work`, agentes.chat 0.1.29 con Caddy y
      Let's Encrypt propio; el VPS es el computador de los agentes; backups diarios **con restauración probada**.
- [x] **Marca de nivel A en producción** (sin compilar): workspace Sivasa, acento `#c07d0b`, logo, sin feedback ni
      telemetría, `PRIVACY_URL`/`TERMS_URL`/`SUPPORT_EMAIL` servidos y verificados por `/api/app/auth-config`.
- [x] **Correo saliente** por SMTP del cPanel propio: invitaciones y reseteos activos, entrega verificada.
- [x] **Caja de herramientas de los agentes** (`office:1`) y su norma (`ops/toolbox/` + `check.sh`), probada con un
      usuario sin privilegios.
- [x] **Runbook** `ops/new-instance.md` para entregar una instancia por empresa.
- [x] **Gobernanza de agentes**: solo el owner y el rol `Admin` crean/editan; `everyone` sin `create_agents` ni
      `manage_agents`; los miembros hablan con los agentes.
- [x] **Caja de oficina en producción, con informes estándar**: `office render` (HTML→PDF), `office report --dir`
      (renderizador genérico), marca de SIVASA en `/opt/office/brand` (logo, lema y acento de sivasa.com.ec) e
      informe estándar **`sales`** (6 páginas, QA ok en ~4–7 s). Skill `office-files` v3 activada en Marcus.
- [x] Cero artefactos generados dentro del repositorio: `git status` limpio.

---

## Fase 0 — Decisiones que condicionan todo (tú, esta semana)

- [ ] **Alcance**: ¿espacio de equipo con chat humano + agentes (esta herramienta) o asistentes personales (Octop)?
      Recomendación registrada: agentes.chat, porque el trabajo sobre archivos/texto compartido es el centro.
- [ ] **Licencia**: AGPL con atribución (gratis, hay que publicar modificaciones y mantener el About) **o** licencia
      comercial (`COMMERCIAL.md`). Afecta a si se puede cerrar el código y quitar la atribución.
- [ ] **SSO**: hoy solo email + contraseña (sin OIDC/SAML/SCIM). Decidir: (a) salir así al principio, (b) construir
      OIDC sobre better-auth (**2–4 semanas**), o (c) proxy de identidad delante (solo si el proxy mantiene la sesión
      de la app; verificar antes).
- [ ] **Retención**: ¿se conserva todo para siempre (auditoría) o se archiva a los 36 meses? Ver Fase 3.
- [ ] **Marca**: nombre del producto, colores (hex), logo (SVG/PNG). Sin esto no se puede empezar la Fase 2.

---

## Fase 1 — Higiene de la instancia (1 día)

- [x] Archivos fuera de Postgres (`FILES_DIR`).
- [ ] **Backups** con verificación: `pg_dump` diario no sirve a los 100 GB; para producción, físicos (WAL/pgBackRest)
      y versionado del bucket de archivos. Local, por ahora: `ops/update-upstream.sh --backup` deja el dump en
      `~/agentes-local/backups/`.
- [ ] **Restore drill** (una vez, cronometrado): restaurar el dump en una base nueva y comprobar que la app arranca.
- [ ] **Cuotas de almacenamiento** por workspace (`storageBytes`, `uploadBytesPerDay`): definir números reales para 40
      personas (p. ej. 50 GB y 2 GB/día) en vez de dejar el default.
- [ ] **Métricas**: `OPERATOR_API_TOKEN` + `OPERATOR_API_READ_TOKEN` (solo-lectura, puerto `OPERATOR_API_PORT`), para
      ver runs, coste por agente, errores y latencias sin exponer contenido.
- [ ] **Altas**: `ALLOW_SIGNUP=false` (ya) + invitaciones; definir quién es owner y quién admin.
- [ ] **Ajuste de Postgres** (cuando salga de dev): `shared_buffers` 25 % de RAM, `work_mem` 8–16 MB,
      `effective_cache_size` 50–75 %, `max_connections` ≥ `DATABASE_POOL_MAX` × procesos.

## Fase 2 — Marca blanca superficial (mañana, ~1 día)

Un solo commit (`feat(brand): …`), separado de `ops/`, para poder quitarlo sin tocar el resto.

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

- [x] **Familia `office` en producción**: LibreOffice, pandoc, poppler, qpdf, ghostscript, tesseract (spa+eng), ocrmypdf,
      ImageMagick, DuckDB, pandas/matplotlib/WeasyPrint; un comando (`office`), una skill y un permiso de sudo acotado.
- [x] **Norma**: familias por confianza, inventario como fuente única, check automático, anti-patrones y prueba como
      usuario sin privilegios.
- [x] **Renderizador de informes y marca de documentos**: `office render <html> --out <pdf>`, `office report
      <xls|xlsx> --dir <informe>` (carpetas `profile.yml`/`metrics.py`/`template.html` en `/opt/office/reports`,
      marca única en `/opt/office/brand`), QA genérico y `/opt/office` en el backup diario.
- [x] **Primer informe estándar de SIVASA (`sales`)**: resumen, venta diaria, vendedores, clientes, productos y
      marcas, conclusiones y método; probado con el export de Powerfin ERP de noviembre 2026 (~4–7 s).
- [ ] **(yo)** **Generar más plantillas de reportes de SIVASA**: compras (`purchasing`), nómina (`payroll`),
      cobranza (`collections`)… cuando haya un Excel de muestra por cada una.
- [ ] **`toolbox-base` como capa común (hoy `office` trae lo suyo; se parte cuando exista la familia `media`).
- [ ] **(yo)** Familias pendientes: `media` (ffmpeg + TTS local piper + subtítulos) y `pdf-edit` (`pikepdf` y 3–4 subcomandos).
- [ ] **(yo)** Registry privado + etiquetas inmutables (`office:2026.12`) y tabla de flota: empresa → VPS → etiqueta.
- [ ] **(tú)** Cargar la skill `office-files` en el resto de agentes (hoy solo la tiene activa **Marcus**), activar "Use skills" y una línea en sus instrucciones.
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
