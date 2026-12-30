# NEXT_SESSION — sesión actual y siguiente paso

> **Léelo primero y reescríbelo al cerrar cada sesión.** Este archivo es **volátil**: solo apunta lo hecho en la
> sesión actual y lo pendiente o sugerido para la siguiente. El histórico completo, con su tag de git, vive en
> `CHANGELOG.md`; las fases, tareas y el estado de las instancias en `ROADMAP.md`; las reglas para agentes en este
> bloque y en `ops/AGENTS.md` (§7.b documentación viva, §8 trampas). No acumules aquí el pasado.
>
> Última actualización: **2026-12-30**

## Sesión actual — 2026-12-30 (noche)

- **Upstream v0.1.44 en `brand`** (`0f1799c967`): conflictos en `MeScreen.tsx`/`logic.ts` resueltos; Ayuda y Afiliados
  Cloud ocultos en web y móvil; gate OK salvo 4 errores de typecheck preexistentes de upstream en `apps/server/runner/*`.
- **DEMO y GSF en `0.1.44`** (`ghcr.io/auracore-sas/agentes-chat:brand-39b50f2`):
  - DEMO: 522 migraciones, 6 agentes · 18 canales · 260 mensajes, `records` 5 tablas, runner activo.
  - GSF: respaldo `2026-12-30T22:16:31Z`, `.env.bak-20261230T221633Z`, **522 migraciones**, 3 agentes · 65 canales ·
    1.553 mensajes, `records` 5 tablas / 0 filas, runner actualizado y activo, health 200 `0.1.44`.
- **Voz operativa en ambas instancias** (solo configuración, sin código ni APK nuevo): servicio `speech` del compose con
  Parakeet (imagen pinneada `ghcr.io/agentes-chat/speech@sha256:1790611809…c712`, ~1 s por nota). En GSF:
  `.env.bak-20261230T222019Z`, `speech` healthy (~873 MB RAM), app `engines: ["local"]`, 5 contenedores sanos.
  En DEMO: `.env.bak-20261230T210805Z`, `speech` healthy (~948 MB RAM).
- **Trampa GSF**: IPv6 roto hacia el CDN de GitHub; se resolvió con `/etc/hosts` IPv4 temporal para el `docker pull`
  (restaurado) y transfiriendo `brand-39b50f2` desde DEMO con `docker save | ssh gsf 'docker load'`. Documentado en
  `ops/AGENTS.md` §8.
- **Estado DEMO**: 5 contenedores sanos (`agentes`, `speech`, `postgres`, `caddy`, `snapbi`), 27 imágenes (~108 GB,
  ~85 GB recuperables), ~11 GB build cache. `office:1` (2,38 GB) y `media:1` (5,5 GB) son cajas bajo demanda
  (`sudo office`/`sudo media` → `docker run --rm`), no servicios; se conservan.
- **Evaluación de `tinyasr`**: candidato para dictado en vivo en el APK Android (Apache-2.0, Rust, modelo es/en/pt
  ~32 MB, ~120 MB RAM, sin AAR/JNI listo; estimado 3–6 días de spike). Hoy no hay dictado en el campo: Gboard cubre
  dictado y las notas de voz se transcriben en el servidor (web y móvil).
- **Pendiente Android**: recompilar APK interno 0.1.44 (cuando el usuario lo pida); JDK 17 instalado; borrar
  `apps/mobile/android` y `modules/*/android/build` tras compilar para que pase Biome. Revisar `TERMS_URL`/`PRIVACY_URL`
  de DEMO (`terms.glix.work`/`privacy.glix.work` no responden) antes de usar el APK contra DEMO.

## Pendiente / siguiente sesión (por orden)

1. **(yo, cuando lo pida el usuario)** Recompilar el **APK interno 0.1.44** (sin servidor por defecto, Ayuda y
   Afiliados Cloud ocultos); receta en `ops/AGENTS.md` §8. Revisar antes lo de `TERMS_URL`/`PRIVACY_URL` de DEMO.
2. **(tú, opcional)** Limpieza de imágenes viejas/caché Docker en DEMO (~85 GB recuperables) y en GSF (muchas imágenes
   viejas de `agentes-chat`/`agentes-brand`); conservar `office:1`, `media:1`, `speech` pinneada, `postgres`, `caddy`,
   `snapbi`/`backup`, imagen actual y anterior de `agentes-chat`.
3. **(yo, opcional)** Spike de **dictado con `tinyasr`** en Android; mientras tanto Gboard cubre el dictado a texto.
4. **(yo)** Re-medir calidad de respuesta en DEMO con 0.1.44: A/B del ADR B008.
5. **(tú)** README principal del fork: pasar datos/marca; conservar `LICENSE`/`NOTICE`, badge AGPL y atribución.
6. **MIS (B007, proyecto aparte en el mismo VPS)**: `MIS_BASE_PATH=/informes`, sesión contra `/api/auth/get-session` +
   `/api/app/me`, JWT firmado, PWA; `docker-compose.override.yml`, Caddy `/informes/`, respaldo y smoke. Brief en
   `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`.
7. **SIVASA**: pendientes del cliente (VPS, DNS `agentes.sivasa.com.ec`, usuarios, automatizaciones, correo y
   capacitación); producto: más plantillas de informes, activar `office-files` en Caio, valores por defecto de `sales`,
   correo del owner (`admin@glix.work` no existe), publicar `privacy.glix.work`/`terms.glix.work` o quitar variables,
   decidir si se versionan `brand.yml` + `reports/sales/`, rotar contraseña de `no-reply@`.
8. **GSF (producto)**: revisar modelo/workspace (hoy DeepSeek flash, redacción pobre) y crear su informe estándar (pedir
   Excel de muestra); opcional logo/acento en Ajustes › General.
9. **RECORDS (B005)**: rejilla humana v2 (web + teléfono); afinar «To refine» de B005, B006 (CRM) y B007 (MIS).
10. **(yo)** Semanal: `ops/update-upstream.sh --dry-run`; si hay cambios, seguir `ops/AGENTS.md` §4.b y cerrar con tag.

## Contexto mínimo (dónde está cada cosa)

- Histórico por versión y tag: `CHANGELOG.md`.
- Fases, tareas, estado actual y estado de las instancias: `ROADMAP.md`.
- Contrato operativo, receta de update/deploy y trampas: `ops/AGENTS.md` (§4, §4.b, §7.b, §8).
- Decisiones del fork (B001–B008): `docs/adr/brand/README.md`.
