# Changelog

Cambios de **esta copia** (fork de empresa): operación, marca y caja de herramientas de los agentes. Los cambios
del producto que vienen del repositorio oficial no se repiten aquí: están en su historial y en
`ops/update-upstream.sh`.

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones con el esquema
`AAAA.MM` de la rama `brand` (`git tag brand-AAAA.MM`).

## [Sin publicar]

### Añadido
- **Caja de herramientas de los agentes** (`office:1`): imagen Docker con LibreOffice headless, pandoc, poppler,
  qpdf, ghostscript, tesseract (español e inglés), ocrmypdf, ImageMagick y Python (pandas, numpy, openpyxl,
  matplotlib, jinja2, PyYAML, WeasyPrint, python-docx, python-pptx, pypdf, pdfplumber, DuckDB, Pillow).
- Comando **`office`** (`/usr/local/bin/office`) con subcomandos canónicos en inglés `report`, `metrics`, `audit`,
  `sql`, `csv`, `convert`, `text`, `pdf merge|split`, `ocr` y alias en español (`informe`, `metricas`, `auditar`,
  `convertir`, `texto`); corre con el UID de quien llama, sin red y montando solo el
  directorio actual. Permiso de sudo acotado a dos archivos.
- **Norma de la fábrica** `ops/toolbox/`: familias por confianza, inventario como fuente única, anti-patrones,
  proceso de alta en seis pasos, `check.sh` que verifica wrapper ↔ inventario, versiones pinneadas, duplicados
  entre familias y skills que citan comandos inexistentes.
- Skill **`office-files`** (`ops/office/skill/SKILL.md`), con descripción bilingüe, para que el agente descubra la
  caja tanto si le piden "a report" como "un informe".
- **Runbook `ops/new-instance.md`**: preparar un VPS, instalación en dos pasadas, marca de nivel A, backups,
  verificación de entrega y trece trampas con su solución.
- Backups de la instancia de producción: `pg_dump` + archivos + `.env`, retención 7 días, timer diario 03:30 UTC,
  con **restauración probada** sobre una base desechable.

### Cambiado
- **Idioma de la caja**: identificadores (subcomandos, `capability`, nombre de skill, imágenes, archivos) en inglés
  kebab-case; español en los alias, en la descripción bilingüe de la skill, en la documentación y en el producto.
  `check.sh` lo verifica con dos reglas nuevas (palabras españolas en identificadores; descripción con palabras clave
  en español cuando el cuerpo está en español).
- La instancia de SIVASA pasa a **producción en un VPS propio** (Hostinger, `sivasa.glix.work`) con Caddy y
  Let's Encrypt, y el propio servidor como computador de los agentes.
- `ops/AGENTS.md` y `ops/README.md` incorporan la norma de la caja de herramientas como paso obligatorio antes de
  instalar cualquier librería para los agentes.
- `ROADMAP.md`: nueva Fase 4 (caja de herramientas) y fases de producción renumeradas; criterios de aceptación y
  riesgos actualizados con la caja.

### Corregido
- El generador de informes producía afirmaciones falsas con un archivo de **un solo día** ("se cayó la venta" con
  0,0 % de variación, "el domingo es el mejor día" comparándose consigo mismo, "riesgo operativo del mes", y un
  impacto de "$0,00"). Ahora detecta el caso (`single_day`), sustituye la página de dinámica diaria por el perfil
  horario con su gráfico, y declara el alcance del informe.

## [2026.12] - 2026-12-11
- Estructura de operación del fork: ramas `main` (espejo, solo `--ff-only`) y `brand`; `ops/update-upstream.sh`
  con `--dry-run` y `--backup`; `ops/README.md`, `ops/AGENTS.md` y `ROADMAP.md`.
- Instancia de desarrollo con `FILES_DIR` en disco, feedback y telemetría apagados, runner como computador host.
- Investigación para el año 3: búsqueda y particiones de `messages`, retención, miniaturas y adjuntos, rendimiento
  medido, y comparativas con alternativas del mercado.
