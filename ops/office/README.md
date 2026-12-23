# Herramientas de oficina en el VPS (Docker + `office`)

El agente no instala nada y no tiene root. Todo lo que necesita para el trabajo de oficina vive en
**una imagen Docker** y se invoca con **un comando**: `office`.

Probado en la instancia de Sivasa: informe de 6 páginas desde un Excel en **7 s**, ejecutado por un
usuario sin privilegios, con los archivos resultantes suyos (no de root).

---

## Qué hay dentro de la imagen (`office:1`, 2,36 GB)

| Área | Herramientas |
|---|---|
| Informes y PDF | `weasyprint`, `jinja2`, `matplotlib` + el generador de informes gerenciales (`/opt/toolkit`), `pypdf`, `pdfplumber` |
| Office | **LibreOffice** headless (Writer, Calc, Impress), **pandoc**, **OfficeCLI** (`1.0.166`, edición fina de `.docx/.xlsx/.pptx`), `python-docx`, `python-pptx`, `openpyxl`, `xlsxwriter` |
| Datos | `pandas`, `numpy`, **DuckDB** (SQL sobre Excel/CSV), `convert` a CSV por hoja |
| PDF | `qpdf` (unir, separar, rotar), `ghostscript` (comprimir), `poppler-utils` (texto, imágenes, metadatos) |
| Escaneos | `ocrmypdf` + `tesseract` con **español** e inglés, `unpaper` |
| Imágenes | ImageMagick (`convert`, `montage`) |
| Tipografías | Lato, DejaVu, Liberation, Noto (Latin y CJK) |
| Zona horaria / idioma | `America/Guayaquil`, `es_EC.UTF-8`, decimales con coma |

Sin red en ejecución (`--network none`): ninguna herramienta puede llamar a internet desde ahí.

---

## Los comandos que ve el agente

```sh
sudo office report   <archivo.xls|xlsx> --dir <informe> [--out DIR]  # informe estándar de la empresa (alias: informe)
sudo office report   <archivo.xlsx> --out DIR [--profile nombre]    # generador de ejemplo (neogas; no usar)
sudo office metrics  <archivo.xlsx> [--json salida.json]             # métricas a JSON            (alias: metricas)
sudo office audit    <archivo.xlsx>                                   # columnas, nulos, duplicados (alias: auditar)
sudo office sql      <archivo.xlsx> "select ... from t"               # SQL sobre la primera hoja
sudo office csv      <archivo.xlsx>                                   # una hoja por CSV
sudo office convert  <archivo...> [--to pdf|xlsx|csv|docx]            # LibreOffice                (alias: convertir)
sudo office text     <archivo.pdf>                                    # texto con maquetación      (alias: texto)
sudo office render   <pagina.html> [--out salida.pdf] [--brand slug]  # cualquier HTML a PDF (WeasyPrint)
sudo office brand list | show [slug]                                  # marcas y marca por defecto del usuario
sudo office pdf merge <salida.pdf> <pdfs...>                          # unir
sudo office pdf split <entrada.pdf> 1-3 <salida.pdf>                  # separar
sudo office ocr      <archivo.pdf|imagen> [--image-dpi N]            # OCR español+inglés → ocr-<nombre>.pdf
sudo office edit     <verbo> <archivo> ...                            # OfficeCLI: .docx/.xlsx/.pptx (alias: editar)
sudo office version                                                       # versión de la caja, OfficeCLI y librerías
```

Los nombres canónicos son en inglés (norma en `ops/toolbox/README.md` §13); los alias en español hacen lo mismo
y se mantienen para quien los escribe de memoria.

Detalles que importan:

- **`sudo` es obligatorio**: el usuario del agente no está en el grupo `docker` (estarlo equivale a ser
  root). La regla de sudo permite **solo** estos dos archivos (`/usr/local/bin/office`,
  `/usr/local/bin/informe`), no un shell.
- **Los archivos quedan del agente**: el contenedor corre con el UID/GID de quien llama
  (`SUDO_UID`/`SUDO_GID`), no como root. Un archivo creado por root en su carpeta es un problema real:
  pasó en las pruebas y dejó el directorio inservible.
- **Trabaja sobre el directorio actual**: monta `$PWD` en `/work`. El agente debe hacer `cd` a la
  carpeta del archivo antes de llamar.
- El perfil por defecto es `neogas` (ejemplo de una gasolinera: no usar en producción); para otro origen de
  datos se pasa `--profile` con el nombre de un archivo en `/opt/toolkit/profiles/`. Los informes
  estándar de la empresa y la marca de los documentos van en `/opt/office/brand/` y `/opt/office/reports/`
  (de root, solo lectura para los agentes): ver `ops/reports.md`.

---

## Instalación en un VPS nuevo (una vez, 6–8 min)

```sh
# 1. La herramienta de informes (no está en este repositorio: vive con los skills del operador)
mkdir -p /opt/office && cd /opt/office
scp -r ~/.agents/skills/informe-gerencial ./toolkit      # desde el portátil del operador
cp <repo>/ops/office/report.py ./toolkit/bin/report.py   # renderizador de informes estándar
cp <repo>/ops/office/Dockerfile ./Dockerfile

# 2. Imagen
docker build -t office:1 .

# 3. El comando y la regla de sudo
install -m 755 <repo>/ops/office/office /usr/local/bin/office
printf '#!/bin/sh\nexec /usr/local/bin/office report "$@"\n' > /usr/local/bin/informe
chmod 755 /usr/local/bin/informe
install -m 440 <repo>/ops/office/sudoers.d-office /etc/sudoers.d/office
visudo -c      # debe decir "parsed OK"

# 4. Prueba con un usuario sin privilegios
useradd -m test-oficina && cp prueba.xlsx /home/test-oficina/
sudo -u test-oficina bash -lc 'cd ~ && sudo office report prueba.xlsx --out informes'
ls -l ~test-oficina/informes      # el PDF debe ser del usuario, no de root
userdel -r test-oficina
```

---

## Decirle al agente que existe

Sin esta línea en sus instrucciones, el agente improvisa: suma montos a mano o "lee" el Excel con el
navegador, y ahí aparecen cifras mal calculadas. Pegar en las instrucciones del agente:

```
Para informes y trabajo de oficina con archivos usa el comando `office` (ya instalado; también
acepta los nombres en español: `informe`, `convertir`, `texto`, `metricas`, `auditar`):
  sudo office report archivo.xlsx --out informes    → PDF gerencial verificado
  sudo office sql archivo.xlsx "select ... from t"  → consultas sobre la primera hoja
  sudo office convert archivo.docx                  → PDF
  sudo office ocr escaneo.pdf                       → PDF con texto buscable
Trabaja siempre dentro de la carpeta del archivo (cd primero). No calcules totales a mano ni
inventes cifras: si el comando falla, reporta el error tal cual.
```

---

## Marcas por empresa (datos, sin reconstruir la imagen)

Las marcas viven en `/opt/office/brands/<slug>/` (`brand.yml` + `logo.png`, root, solo lectura); **no
están dentro de la imagen**, así que añadir una empresa es copiar dos archivos, sin `docker build`.

- `/opt/office/default.brand` (texto, un slug): marca por defecto de la instancia (p. ej. `corporacion-sf`
  en GSF, `sivasa` en Sivasa).
- `/opt/office/agents/<usuario-linux>.brand` (texto, un slug): marca por defecto de un agente (p. ej.
  `ag-77f5a242.brand` = `prontonet` para Neo). **No bloquea**: `--brand <slug>` en `report`/`render` manda.
- `/opt/office/brand` se conserva por compatibilidad (respaldo si no hay `default.brand`).
- `sudo office brand list` / `sudo office brand show [slug]` leen estos archivos **sin Docker**; el agente
  puede ver colores, razón social y ruta del logo aunque haga un informe rápido sin usar la caja, porque
  `/opt/office/brands/<slug>/{brand.yml,logo.png}` también es legible desde el host.

## Mantenimiento

| Tarea | Cómo |
|---|---|
| Añadir una librería de Python | Añadirla al `pip install` del `Dockerfile` y `docker build -t office:1 .` |
| Actualizar OfficeCLI | Subir `OFFICECLI_VERSION` en el `Dockerfile` (asset `officecli-linux-x64` + `SHA256SUMS`), actualizar `package` en `ops/toolbox/inventory.yml` y reconstruir; nunca se instala desde la skill (`curl \| bash` prohibido) |
| Añadir un comando | Un `case` nuevo en `ops/office/office` (validar los argumentos, nunca pasar `docker` suelto) |
| Actualizar el generador de informes | Recopiar `toolkit/` y reconstruir |
| Ver qué quedó instalado | `sudo office version` (versión y librerías) o `docker run --rm office:1 bash -c 'command -v libreoffice pandoc qpdf ocrmypdf'` |
| OCR desde imagen | `sudo office ocr foto.png` amplía ×2 las imágenes pequeñas, usa `--image-dpi 150` por defecto y devuelve 0 si el PDF quedó válido (el aviso de `pikepdf` ya no se muestra) |
| Ver si las VPS están al día | Desde el repo: `ops/toolbox/status.sh` (compara wrapper, Dockerfile, versión, OfficeCLI, pins y skill contra las instancias) |
| Espacio | La imagen ocupa 2,36 GB; con la de agentes, el VPS queda al 9 % de 193 GB |

**No** instalar nada de esto en el host: el VPS corre agentes.chat y su Postgres, y las dependencias de
sistema de WeasyPrint/LibreOffice son justo lo que se rompe en cada actualización de Ubuntu.
