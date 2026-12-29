# NEXT_SESSION — sesión actual y siguiente paso

> **Léelo primero y reescríbelo al cerrar cada sesión.** Este archivo es **volátil**: solo apunta lo hecho en la
> sesión actual y lo pendiente o sugerido para la siguiente. El histórico completo, con su tag de git, vive en
> `CHANGELOG.md`; las fases, tareas y el estado de las instancias en `ROADMAP.md`; las reglas para agentes en este
> bloque y en `ops/AGENTS.md` (§7.b documentación viva, §8 trampas). No acumules aquí el pasado.
>
> Última actualización: **2026-12-29**

## Sesión actual — 2026-12-29 (tarde)

- **App móvil Android de uso interno (marca del fork)**:
  - Ayuda oculta igual que la web: botón `?` del pie del menú (`MenuFoot.tsx`), fila «Ayuda» en «Vocé»
    (`MeScreen.tsx`) y entradas «Contáctanos» / «Enviar comentarios» de la búsqueda de ajustes
    (`settings-search.ts`), con interruptor `HELP_SHOWN = false` en `apps/mobile/src/features/me/logic.ts`.
    Políticas y comentarios ya estaban apagados por `.env` del servidor, como en la web.
  - Build **sin servidor por defecto** (`EXPO_PUBLIC_API_URL=""`): `blankServer` en `extra`, sin enlaces https, arranque
    en el escáner QR (`/scan`) para escanear el código de «Abrir no celular»; luego el servidor se guarda en el
    teléfono (`BLANK_SERVER` en `src/config.ts`, `unpairedServer` en `src/lib/server.ts`,
    `src/lib/server-choice.ts` + `app/+native-intent.tsx` + `app/_layout.tsx`).
  - **APK interno compilado** (no Play): `chat.agentes.app` 0.1.43 (code 1), firma debug local, arm64-v8a +
    armeabi-v7a, 152 MB, sha256 `90953343b2842d1c2d6b6103efbbc4363ed47c9c555c4f944ebe73a5fb28b79f` en
    `~/Downloads/agentes-interno-0.1.43.apk`. Commits `16fa571555`, `bbd562984d` + cierre; receta en `ops/AGENTS.md` §8
    (requiere `openjdk-17-jdk-headless`, ya instalado).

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
