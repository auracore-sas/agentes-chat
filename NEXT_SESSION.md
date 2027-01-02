# NEXT_SESSION — sesión actual y siguiente paso

> **Léelo primero y reescríbelo al cerrar cada sesión.** Este archivo es **volátil**: solo apunta lo hecho en la
> sesión actual y lo pendiente o sugerido para la siguiente. El histórico completo, con su tag de git, vive en
> `CHANGELOG.md`; las fases, tareas y el estado de las instancias en `ROADMAP.md`; las reglas para agentes en este
> bloque y en `ops/AGENTS.md` (§7.b documentación viva, §8 trampas). No acumules aquí el pasado.
>
> Última actualización: **2027-01-02**

## Sesión actual — 2027-01-02 (madrugada UTC)

- **Upstream `0.1.46` en `brand`** (`upstream/main` `93bcdbf933`, 128 commits desde `0.1.44`; merge `1bdb76713c`):
  único conflicto en `apps/mobile/src/features/me/MeScreen.tsx` (upstream quitó `usePageRow` y el split de dos
  paneles); resuelto tomando su versión y reaplicando el delta del fork (sin `CLOUD_AFFILIATES_URL`, `HELP_SHOWN`,
  sin fila de Afiliados Cloud). `main` = `93bcdbf933`.
- **Gate**: boundaries/migrations/lint ok; typecheck con los mismos 4 errores preexistentes de upstream en
  `apps/server/runner/*` (idénticos a `upstream/main`); tests enfocados en verde (bad-actor 538,
  workspace-create-owner, help-menu, settings-nav, records 13, records-migration-idempotent, i18n 146, móvil me 6).
- **DEMO (sivasa) en `0.1.46`** (`ghcr.io/auracore-sas/agentes-chat:brand-1bdb767`): respaldo
  `2027-01-02T01:30:32Z`, `.env.bak-20270102T013438Z`, **531 migraciones** (+9), datos intactos (1 org · 6 agentes ·
  18 canales · 276 mensajes), `records` 5 tablas / 2 filas / 9 historial, 5 contenedores sanos, runner del host
  actualizado y activo, health 200 `0.1.46`, `feedback=false`.
- **GSF también en `0.1.46`** (misma imagen `brand-1bdb767`): el pull directo desde GHCR se colgó otra vez (IPv6 roto;
  el `/etc/hosts` IPv4 temporal ya no basta: se quedó a ~2 KB/s tras 4 GB). Se canceló y la imagen se transfirió desde
  DEMO con `ssh glix-demo 'docker save … | gzip -1' | ssh gsf 'gunzip | docker load'` (~1,27 GB, ~6 min); luego pasos
  de `deploy.sh` a mano (`.env.bak-20270102T020903Z`, `AGENTES_IMAGE`, `compose up -d agentes`, runner copiado y
  reiniciado). Respaldo `2027-01-02T01:53:30Z`. Verificado: 531 migraciones, 1 org · 3 agentes · 65 canales ·
  1.589 mensajes, `records` 5 tablas, 4 tablas nuevas, 5 contenedores sanos, runner activo, health 200 `0.1.46`,
  `feedback=false`. `/etc/hosts` restaurado idéntico y backup eliminado.
- **APK interno**: no se compiló; queda para cuando el usuario lo pida, y ya sobre `0.1.46`.
- **Novedades de producto de la versión** (para explicar al usuario/cliente): doble factor de sign-in, registros de
  acceso e inicios de sesión recientes (ADR 0353), skills con aprobación, Git por carpeta de wiki, permisos por app,
  niveles de notificación, varias sesiones de código por hilo, llamadas en CarPlay/Android Auto, arreglos de correo
  entre workspaces y del right hand.
- **Config nueva opcional**: `ACCESS_RECORDS_DAYS=180` por defecto (guarda IP/programa/inicios de sesión). Decidir
  valor para SIVASA/GSF (0 si no hay deber legal) y publicar privacidad actualizada; `COUNTRY_FROM_CLOUDFLARE=false`,
  `DATABASE_DIRECT_URL`, `DATABASE_IDLE_TIMEOUT_MS=0`.

## Pendiente / siguiente sesión (por orden)

1. **(yo, cuando lo pida el usuario)** Recompilar el **APK interno `0.1.46`** (sin servidor por defecto, Ayuda y
   Afiliados Cloud ocultos); receta en `ops/AGENTS.md` §8. Revisar antes `TERMS_URL`/`PRIVACY_URL` de DEMO
   (`terms.glix.work`/`privacy.glix.work` no responden).
2. **(tú)** Decidir `ACCESS_RECORDS_DAYS` para SIVASA y GSF (default 180) y publicar `privacy.glix.work`/`terms.glix.work`
   o quitar `PRIVACY_URL`/`TERMS_URL` del `.env` (en GSF ya están vacías; en DEMO siguen apuntando a dominios que no responden).
3. **(tú, opcional)** Limpieza de imágenes viejas/caché Docker en DEMO (~85 GB recuperables) y en GSF; conservar
   `office:1`, `media:1`, `speech` pinneada, `postgres`, `caddy`, `snapbi`/`backup`, imagen actual y anterior de
   `agentes-chat`.
4. **(yo, opcional)** Spike de **dictado con `tinyasr`** en Android; mientras tanto Gboard cubre el dictado a texto.
5. **(yo)** Re-medir calidad de respuesta en DEMO con 0.1.46: A/B del ADR B008.
6. **(tú)** README principal del fork: pasar datos/marca; conservar `LICENSE`/`NOTICE`, badge AGPL y atribución.
7. **MIS (B007, proyecto aparte en el mismo VPS)**: `MIS_BASE_PATH=/informes`, sesión contra `/api/auth/get-session` +
   `/api/app/me`, JWT firmado, PWA; `docker-compose.override.yml`, Caddy `/informes/`, respaldo y smoke. Brief en
   `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`.
8. **SIVASA**: pendientes del cliente (VPS, DNS `agentes.sivasa.com.ec`, usuarios, automatizaciones, correo y
   capacitación); producto: más plantillas de informes, activar `office-files` en Caio, valores por defecto de `sales`,
   correo del owner (`admin@glix.work` no existe), decidir si se versionan `brand.yml` + `reports/sales/`, rotar
   contraseña de `no-reply@`.
9. **GSF (producto)**: revisar modelo/workspace (hoy DeepSeek flash, redacción pobre) y crear su informe estándar
   (pedir Excel de muestra); opcional logo/acento en Ajustes › General.
10. **RECORDS (B005)**: rejilla humana v2 (web + teléfono); afinar «To refine» de B005, B006 (CRM) y B007 (MIS).
11. **(yo)** Semanal: `ops/update-upstream.sh --dry-run`; si hay cambios, seguir `ops/AGENTS.md` §4.b y cerrar con tag.

## Contexto mínimo (dónde está cada cosa)

- Histórico por versión y tag: `CHANGELOG.md`.
- Fases, tareas, estado actual y estado de las instancias: `ROADMAP.md`.
- Contrato operativo, receta de update/deploy y trampas: `ops/AGENTS.md` (§4, §4.b, §7.b, §8).
- Decisiones del fork (B001–B008): `docs/adr/brand/README.md`.
