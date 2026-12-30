# NEXT_SESSION — sesión actual y siguiente paso

> **Léelo primero y reescríbelo al cerrar cada sesión.** Este archivo es **volátil**: solo apunta lo hecho en la
> sesión actual y lo pendiente o sugerido para la siguiente. El histórico completo, con su tag de git, vive en
> `CHANGELOG.md`; las fases, tareas y el estado de las instancias en `ROADMAP.md`; las reglas para agentes en este
> bloque y en `ops/AGENTS.md` (§7.b documentación viva, §8 trampas). No acumules aquí el pasado.
>
> Última actualización: **2026-12-30**

## Sesión actual — 2026-12-30 (tarde)

- **Upstream v0.1.44 aplicado en `brand`** (`0f1799c967`, 116 commits; 5 migraciones nuevas 0562–0565, 0567): conflictos
  en `MeScreen.tsx`/`logic.ts` resueltos conservando `HELP_SHOWN` y ocultando la fila «Afiliados» Cloud; gate OK salvo 4
  errores de typecheck preexistentes de upstream en `apps/server/runner/*`.
- **DEMO (Sivasa) en `0.1.44`**, imagen `ghcr.io/auracore-sas/agentes-chat:brand-39b50f2`: 522 migraciones, datos
  intactos (6 agentes · 18 canales · 260 mensajes), `records` 5 tablas, runner activo, Ayuda y Afiliados Cloud ocultos
  en web y móvil. **GSF sigue en `0.1.42`** (`brand-f0401c7`), pendiente desplegar `brand-39b50f2`.
- **Voz arreglada en DEMO (solo configuración, sin código ni APK nuevo)**: se detectó que el helper local
  (`agentes-speech`) devolvía `noWords` con audios cortos en español (Whisper tiny adivinaba `ta`/`tl`) y tardaba
  32–40 s por carga en frío. Se pasó al **servicio `speech` del compose** con imagen
  `ghcr.io/agentes-chat/speech@sha256:1790611809403caf8a9ea3887241f19fad1b8aa22a30e9b2519ad7065cc3c712`, y en `.env`
  (respaldo `.env.bak-20261230T210805Z`): `COMPOSE_PROFILES=https,speech`, `LOCAL_SPEECH_URL=http://speech:8000/v1`,
  `SPEECH_ENGINES=local`, `SPEECH_LANGUAGE_MIN=0`; se limpió `/data/speech` y se recreó `agentes`. Verificado ~1,1 s por
  nota y ~948 MB RAM; el audio no sale del VPS. Es ASR (Parakeet 0.6B int8 + Whisper tiny para idioma), no LLM.
- **Docker en DEMO**: 5 contenedores sanos (`agentes`, `speech`, `postgres`, `caddy`, `snapbi`), 27 imágenes (~108 GB,
  ~85 GB recuperables), ~11 GB de caché de build. `office:1` (2,38 GB) y `media:1` (5,5 GB) son cajas **bajo demanda**
  (`sudo office`/`sudo media` → `docker run --rm`), no servicios: se conservan. Limpieza de imágenes viejas ofrecida,
  pendiente de aprobación.
- **Evaluación de `tinyasr`** (`dkaraush/tinyasr`, Apache-2.0, Rust, modelos INT4 ~30–38 MB, español en
  `en-es-it-pt` ~32 MB, ~120 MB RAM): candidato para **dictado en vivo en el APK Android** (módulo nativo Expo/JNI,
  AudioRecord PCM 16 kHz; estimado 3–6 días de spike). Hoy no hay dictado en el campo: se usa el micrófono de Gboard;
  las notas de voz ya se transcriben en el servidor en web y móvil.
- **Android/Build móvil en pausa** (pedido del usuario): el APK 0.1.44 se recompila después. JDK 17 instalado; borrar
  `apps/mobile/android` y `apps/mobile/modules/*/android/build` tras compilar para que pase Biome.
- **Observación DEMO**: `.env` tiene `TERMS_URL=https://terms.glix.work` y `PRIVACY_URL=https://privacy.glix.work`, que
  no responden; decidir quitarlos, publicarlos u ocultarlos en código antes de usar el APK contra DEMO.

## Pendiente / siguiente sesión (por orden)

1. **(tú + yo)** Desplegar **GSF** con `ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-39b50f2 --only gsf`
   (respaldo + 517→522 migraciones + runner + health) y aplicarle la **misma configuración de voz** de DEMO (pull de la
   imagen `speech` por digest, `COMPOSE_PROFILES=https,speech`, `LOCAL_SPEECH_URL=http://speech:8000/v1`,
   `SPEECH_ENGINES=local`, `SPEECH_LANGUAGE_MIN=0`; quitar helper local si existe).
2. **(yo, cuando lo pidas)** Recompilar el **APK interno 0.1.44** (sin servidor por defecto, Ayuda y Afiliados Cloud
   ocultos); receta en `ops/AGENTS.md` §8. Revisar antes lo de `TERMS_URL`/`PRIVACY_URL`.
3. **(tú, opcional)** Limpieza de imágenes viejas/caché en DEMO (~85 GB recuperables); conservar `office:1`, `media:1`,
   `speech`, `postgres`, `caddy`, `snap-bi`, `brand-39b50f2` y `brand-9ef0914` (rollback).
4. **(yo, opcional)** Spike de **dictado con `tinyasr`** en Android; mientras tanto Gboard cubre el dictado a texto en el
   compositor.
5. **(yo)** Re-medir la calidad de respuesta en DEMO con 0.1.44: A/B del ADR B008 (config actual vs estilo técnico +
   modelo fijado).
6. **(tú)** README principal del fork: pasar datos/marca; conservar `LICENSE`/`NOTICE`, badge AGPL y atribución del About.
7. **MIS (B007, proyecto aparte en el mismo VPS)**: `MIS_BASE_PATH=/informes`, sesión contra `/api/auth/get-session` +
   `/api/app/me`, JWT firmado, PWA; `docker-compose.override.yml`, Caddy `/informes/`, respaldo y smoke. Brief en
   `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`.
8. **SIVASA**: pendientes del cliente (VPS, DNS `agentes.sivasa.com.ec`, usuarios, automatizaciones, correo y
   capacitación); producto: más plantillas de informes, activar `office-files` en Caio, valores por defecto de `sales`,
   correo del owner (`admin@glix.work` no existe), publicar `privacy.glix.work`/`terms.glix.work` o quitar las variables,
   decidir si se versionan `brand.yml` + `reports/sales/`, rotar contraseña de `no-reply@`.
9. **GSF (producto)**: revisar modelo/workspace (hoy DeepSeek flash, redacción pobre) y crear su informe estándar (pedir
   Excel de muestra); opcional logo/acento en Ajustes › General.
10. **RECORDS (B005)**: rejilla humana v2 (web + teléfono); afinar «To refine» de B005, B006 (CRM) y B007 (MIS).
11. **(yo)** Semanal: `ops/update-upstream.sh --dry-run`; si hay cambios, seguir `ops/AGENTS.md` §4.b y cerrar con tag.

## Contexto mínimo (dónde está cada cosa)

- Histórico por versión y tag: `CHANGELOG.md`.
- Fases, tareas, estado actual y estado de las instancias: `ROADMAP.md`.
- Contrato operativo, receta de update/deploy y trampas: `ops/AGENTS.md` (§4, §4.b, §7.b, §8).
- Decisiones del fork (B001–B008): `docs/adr/brand/README.md`.
