# NEXT_SESSION — sesión actual y siguiente paso

> **Léelo primero y reescríbelo al cerrar cada sesión.** Este archivo es **volátil**: solo apunta lo hecho en la
> sesión actual y lo pendiente o sugerido para la siguiente. El histórico completo, con su tag de git, vive en
> `CHANGELOG.md`; las fases, tareas y el estado de las instancias en `ROADMAP.md`; las reglas para agentes en este
> bloque y en `ops/AGENTS.md` (§7.b documentación viva, §8 trampas). No acumules aquí el pasado.
>
> Última actualización: **2026-12-30**

## Sesión actual — 2026-12-30

- **Upstream v0.1.44 aplicado en `brand`** (`0f1799c967`, 116 commits): 5 migraciones nuevas (0562–0565, 0567), 21
  archivos del runner, React Native 0.88.2, variables opcionales nuevas. Conflictos esperados en `MeScreen.tsx` y
  `logic.ts` resueltos conservando `HELP_SHOWN` y la lógica de afiliados; en la marca se ocultó la nueva fila
  «Afiliados» del programa Cloud. Gate OK salvo 4 errores de `typecheck` preexistentes de upstream en archivos del
  runner (`runner/{chrome-install,cli-copies,maestri-wire}.ts`, idénticos a `upstream/main`). Test
  `records-migration-idempotent` reordenado para lint (`9ef0914a9d`).
- **Desplegado solo en DEMO (Sivasa)**: `brand-39b50f2` → health 200 `0.1.44`, **522 migraciones**, datos intactos
  (6 agentes · 18 canales · 260 mensajes), `records` 5 tablas / 2 filas / 9 historial, runner del host actualizado y
  activo, Ayuda oculta verificada en el CSS (`sidebar__help`). Respaldos `2026-12-30T13:51:40Z` y
  `.env.bak-20261230T140704Z`.
- **Enlace «Afiliados» del programa Cloud oculto en web y móvil** (`39b50f27bc`): en web se quitó del menú de cuenta
  (`Sidebar.tsx`) y se actualizaron sus tests; en móvil ya se había ocultado la fila en el merge. El `/refer` propio del
  servidor y `showsCloudAffiliates` siguen intactos.
- **GSF sin tocar**: sigue en `0.1.42` (`brand-f0401c7`), pendiente de aprobación para desplegar `brand-39b50f2`.
- **Android/Build móvil en pausa** (pedido del usuario): el APK 0.1.44 se recompila después. Se borraron
  `apps/mobile/android` y `apps/mobile/modules/*/android/build` (generados por la compilación anterior) porque Biome
  los escanea y rompía `lint`; son regenerables con `expo prebuild`. JDK 17 ya instalado.
- **Observación DEMO**: `.env` tiene `TERMS_URL=https://terms.glix.work` y `PRIVACY_URL=https://privacy.glix.work`,
  que no responden (código 000); hoy el servidor los envía a las apps (web/móvil) y en el APK apuntando a DEMO
  saldrían los enlaces de políticas. Decidir: quitarlos del `.env` de DEMO/GSF, publicarlos, u ocultarlos por código
  en móvil si se quiere marca blanca total.

## Pendiente / siguiente sesión (por orden)

1. **(tú + yo)** Validar DEMO 0.1.44 (ya revisada) y desplegar **GSF** con
   `ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-39b50f2 --only gsf` (respaldo + migraciones 517→522 +
   runner + health; mismo chequeo de datos y `records`).
2. **(yo, cuando lo pidas)** Recompilar el **APK interno 0.1.44**: `EXPO_PUBLIC_API_URL="" APP_VARIANT=production
   APP_PLATFORM=android APP_ID=chat.agentes.app` en prebuild y Gradle con JDK 17 (receta y trampas en `ops/AGENTS.md`
   §8; solo `arm64-v8a` para ir más rápido; luego borrar `apps/mobile/android` y `modules/*/android/build` para que
   pase `lint`). Revisar antes si ocultar los términos/privacidad en código o quitar `TERMS_URL`/`PRIVACY_URL` de DEMO.
3. **(yo)** Re-medir la calidad de respuesta en DEMO con 0.1.44: A/B del ADR B008 (config actual vs estilo técnico +
   modelo fijado).
4. **(tú)** README principal del fork: falta que el usuario pase datos/marca; después redactar el bloque al inicio
   conservando `LICENSE`/`NOTICE`, el badge AGPL y la atribución del About.
5. **MIS (B007, proyecto aparte en el mismo VPS)**: lado MIS — `MIS_BASE_PATH=/informes`, validación de sesión contra
   `/api/auth/get-session` + `/api/app/me`, JWT firmado + anotaciones, PWA; lado ops — `docker-compose.override.yml`,
   ruta Caddy `/informes/`, respaldo en `agentes-backup.sh`, smoke. Brief en
   `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`.
6. **SIVASA**: plan de implementación enviado el 24-dic (producción 8-ene-2027) — pendientes del cliente: contratar
   VPS, DNS `agentes.sivasa.com.ec`, listados de usuarios y prioridades de automatización, correo y capacitación.
   Producto: más plantillas de informes (compras, nómina, cobranza, inventario) con un Excel de muestra; activar
   `office-files` en Caio y demás agentes; revisar los valores por defecto del informe `sales`; correo del owner
   (`admin@glix.work` no existe); publicar `privacy.glix.work`/`terms.glix.work` o quitar las variables; decidir si
   se versionan `brand.yml` + `reports/sales/`; rotar la contraseña de `no-reply@`.
7. **GSF**: revisar el modelo/workspace (hoy DeepSeek flash, redacción pobre) y crear su informe estándar (pedir un
   Excel de muestra); opcional logo/acento en Ajustes › General.
8. **RECORDS (B005)**: rejilla humana v2 (web + teléfono); afinar los «To refine» de B005, B006 (CRM) y B007 (MIS).
9. **(yo)** Semanal: `ops/update-upstream.sh --dry-run`; si hay cambios, seguir `ops/AGENTS.md` §4.b y cerrar con tag
   `brand-AAAA.MM.N`.

## Contexto mínimo (dónde está cada cosa)

- Histórico por versión y tag: `CHANGELOG.md`.
- Fases, tareas, estado actual y estado de las instancias: `ROADMAP.md`.
- Contrato operativo, receta de update/deploy y trampas: `ops/AGENTS.md` (§4, §4.b, §7.b, §8).
- Decisiones del fork (B001–B008): `docs/adr/brand/README.md`.
