# NEXT_SESSION — sesión actual y siguiente paso

> **Léelo primero y reescríbelo al cerrar cada sesión.** Este archivo es **volátil**: solo apunta lo hecho en la
> sesión actual y lo pendiente o sugerido para la siguiente. El histórico completo, con su tag de git, vive en
> `CHANGELOG.md`; las fases, tareas y el estado de las instancias en `ROADMAP.md`; las reglas para agentes en este
> bloque y en `ops/AGENTS.md` (§7.b documentación viva, §8 trampas). No acumules aquí el pasado.
>
> Última actualización: **2026-12-29**

## Sesión actual — 2026-12-29

- **Upstream v0.1.42**: `upstream/main` `1c8c284421` (174 commits, tags `v0.1.40`–`v0.1.42`) mergeado en `brand`
  (`f0401c70a3`) con 8 conflictos mecánicos (journal: `0549_records` queda, upstream salta 0549–0551; `db/index.ts`;
  `access.ts`; `tools/types.ts`; `es.json`/`pt-BR.ts`; `WorkspacesPages.tsx` con guard ADR B001; `bun.lock`).
  Reglas nuevas de upstream aplicadas: `plain-marks` (sin `;` ni `—` en palabras; 12 locales + en/pt-BR) y
  `rowsOf()` para `db.execute`. Gate verde; detalle en `CHANGELOG.md` › `2026.12.9`.
- **Despliegue**: imagen `ghcr.io/auracore-sas/agentes-chat:brand-f0401c7` en **Sivasa DEMO** (canario) y **GSF**:
  health 200 `0.1.42`, 517 migraciones, `records` y PITR intactos, runners del host activos.
- **Documentación normalizada**: `NEXT_SESSION.md` queda volátil (este archivo); `CHANGELOG.md` completado con los tags
  que faltaban (`2026.12.3`, `2026.12.4`, `2026.12.7`) y una sección por tag; `ROADMAP.md` con «Estado actual»,
  «Estado de las instancias» y «Fases activas»; trampas movidas a `ops/AGENTS.md` §8; regla de documentación en
  `ops/AGENTS.md` §7.b y en el bloque del fork de `AGENTS.md`. Tag `brand-2026.12.10`.

## Pendiente / siguiente sesión (por orden)

1. **(yo)** Re-medir la calidad de respuesta en DEMO con 0.1.42: A/B del ADR B008 (config actual vs estilo técnico +
   modelo fijado). Upstream cambió `auto-model.ts` y `context.ts`; las palancas (`PLAIN_WORDS_LINE`, juez) siguen
   intactas.
2. **(tú)** README principal del fork: falta que el usuario pase datos/marca; después redactar el bloque al inicio
   conservando `LICENSE`/`NOTICE`, el badge AGPL y la atribución del About.
3. **MIS (B007, proyecto aparte en el mismo VPS)**: lado MIS — `MIS_BASE_PATH=/informes`, validación de sesión contra
   `/api/auth/get-session` + `/api/app/me`, JWT firmado + anotaciones, PWA; lado ops — `docker-compose.override.yml`,
   ruta Caddy `/informes/`, respaldo en `agentes-backup.sh`, smoke. Brief en
   `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`.
4. **SIVASA**: plan de implementación enviado el 24-dic (producción 8-ene-2027) — pendientes del cliente: contratar
   VPS, DNS `agentes.sivasa.com.ec`, listados de usuarios y prioridades de automatización, correo y capacitación.
   Producto: más plantillas de informes (compras, nómina, cobranza, inventario) con un Excel de muestra; activar
   `office-files` en Caio y demás agentes; revisar los valores por defecto del informe `sales`; correo del owner
   (`admin@glix.work` no existe); publicar `privacy.glix.work` y `terms.glix.work` o quitar las variables; decidir si
   se versionan `brand.yml` + `reports/sales/`; rotar la contraseña de `no-reply@`.
5. **GSF**: revisar el modelo/workspace (hoy DeepSeek flash, redacción pobre) y crear su informe estándar (pedir un
   Excel de muestra); opcional logo/acento en Ajustes › General.
6. **RECORDS (B005)**: rejilla humana v2 (web + teléfono); afinar los «To refine» de B005, B006 (CRM) y B007 (MIS).
7. **(yo)** Semanal: `ops/update-upstream.sh --dry-run`; si hay cambios, seguir `ops/AGENTS.md` §4.b y cerrar con tag
   `brand-AAAA.MM.N`.

## Contexto mínimo (dónde está cada cosa)

- Histórico por versión y tag: `CHANGELOG.md`.
- Fases, tareas, estado actual y estado de las instancias: `ROADMAP.md`.
- Contrato operativo, receta de update/deploy y trampas: `ops/AGENTS.md` (§4, §4.b, §7.b, §8).
- Decisiones del fork (B001–B008): `docs/adr/brand/README.md`.
