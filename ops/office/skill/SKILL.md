---
name: office-files
description: Use when a task involves an Excel, CSV, Word, PowerPoint, PDF, a scanned document or asks for a managerial report (informe gerencial): the `office` command builds the file (report to PDF, HTML to PDF, SQL over a sheet, convert, OCR, merge or split PDF, export CSV, edit Word/Excel/PowerPoint documents). También para "informe gerencial", "reporte", "informe de ventas", "oficina", "acta", "factura escaneada", "unir PDF", "pasar a PDF", "HTML a PDF", "arreglar Excel", "editar Word", "editar Excel", "editar PowerPoint", "documento de Word", "presentación".
---

# Trabajo de oficina con archivos

Esta computadora tiene un comando, **`office`**, que construye el archivo en lugar de pedirte que
calcules o maquetes a mano. Es más rápido y verificable que improvisar.

Los comandos canónicos están en inglés; las palabras en español que aparecen entre paréntesis son
alias y funcionan igual (`office informe` = `office report`).

## Reglas generales

1. **Siempre `sudo` delante** y **`cd` a la carpeta del archivo** primero: el comando trabaja sobre la
   carpeta actual y deja el resultado ahí, con tu mismo dueño.
2. **Nunca sumes, promedies ni "leas" el Excel a mano** (ni con el navegador): usa el comando y cita sus
   cifras. Si necesitas un número que no da, pídelo con `sql`.
3. Si un comando falla, **copia el error tal cual** al reportar. No lo reintentes con otra ruta ni
   intentes instalar nada: no tienes permiso y no hace falta.
4. Antes de entregar, comprueba que el archivo existe y abre: `ls -l`, `office text <pdf> | head`.
5. **Un `.xls` antiguo** (Excel 97-2003, export de ERP) no se lee directo: conviértelo primero con
   `sudo office convert datos.xls --to xlsx` y trabaja sobre el `.xlsx`.
6. **Datos personales**: no imprimas correo, teléfono ni dirección de clientes en un informe salvo que
   te lo pidan expresamente.
7. **Versión de la caja**: si dudas de qué herramientas hay, corre `sudo office version`; la línea
   `toolbox=` debe decir `toolbox=2026.12.1`. Si no coincide o falta algo, repórtalo tal cual; ya hay un
   operador que sincroniza las instancias y no te toca instalar nada.

## Comandos

| Comando | Qué hace |
|---|---|
| `sudo office report <file.xlsx> --dir <informe> --out informes` (alias `informe`) | Informe estándar de la empresa en PDF (A4, KPIs, gráficos, QA) |
| `sudo office metrics <file.xlsx> --json m.json` (alias `metricas`) | Todas las métricas a JSON, para revisar antes de maquetar |
| `sudo office audit <file.xlsx>` (alias `auditar`) | Columnas, nulos, duplicados y filas descartadas |
| `sudo office sql <file.xlsx> "select … from t"` | SQL (DuckDB) sobre la primera hoja; la fila de encabezado se detecta sola |
| `sudo office csv <file.xlsx>` | Una hoja por archivo CSV |
| `sudo office convert <file> [--to pdf]` (alias `convertir`) | LibreOffice: docx/xlsx/pptx/xls → pdf (o el formato que pidas) |
| `sudo office text <file.pdf>` (alias `texto`) | Texto del PDF con su maquetación |
| `sudo office render <page.html> --out <file.pdf>` | Cualquier HTML a PDF con los estilos de la empresa (WeasyPrint) |
| `sudo office pdf merge <salida.pdf> <a.pdf> <b.pdf>` | Unir PDF |
| `sudo office pdf split <entrada.pdf> 1-3 <salida.pdf>` | Separar un rango de páginas |
| `sudo office ocr <escaneo.pdf>` | OCR español+inglés → `ocr-<nombre>.pdf` |
| `sudo office edit <verbo> <archivo> ...` (alias `editar`) | OfficeCLI: crear, leer y editar `.docx`, `.xlsx`, `.pptx` (ver más abajo) |
| `sudo office version` | Versión de la caja y sus piezas (`toolbox=2026.12.1`, `officecli=`, librerías); sirve para reportar qué hay instalado |

## Informes: dos caminos

### 1. Informe estándar de la empresa

Si el pedido coincide con uno de los informes estándar que la empresa ya tiene definidos, **no
analices ni rediseñes nada**: corre el comando y entrega.

| Informe | Cuándo usarlo | Comando |
|---|---|---|
| **Ventas** (`sales`) | Piden «el informe de ventas», «el informe gerencial de ventas», «el reporte de ventas del mes» y traen el export del ERP «REPORTE GENERAL DE VENTAS» (`.xls` o `.xlsx`) | `sudo office report <archivo.xls> --dir sales --out informes` |

El informe de ventas ya excluye las facturas CANCELADA, descarta filas idénticas duplicadas y trae:
resumen con KPIs y hallazgos, venta diaria, vendedores, top 10 clientes, top 10 productos y marcas,
y conclusiones con el método. Tarda unos segundos y trae su propio QA: si sale «QA ok», entrega el PDF
que indica la línea `PDF:` tal cual; no lo edites a mano.

(Otros perfiles de ejemplo que traiga la imagen, como `neogas`, **no se usan**.)

### 2. Pedido a medida (o una variación puntual)

Si lo que piden no es un informe estándar (otra vista, sin los KPIs, otro título, top 10 clientes, un
corte que no existe, otro origen de datos), **arma el informe tú**:

1. Analiza con `audit` y saca las cifras exactas con `sql` o `metrics`. No inventes números.
2. Lee la marca de la empresa en `/opt/office/brand/brand.yml` (colores, logo, cabecera, pie, firma):
   respeta esos colores, ese logo y esos textos; no uses colores del chat ni inventes los tuyos. Si el
   archivo no existe, pide la marca a la persona antes de entregar.
3. Escribe tu HTML (A4, tablas a ancho completo, nada de `<table>` dentro de columnas flex, números
   tabulares) y pásalo a PDF con `sudo office render informe.html --out informe.pdf`.
4. Revisa el PDF (`office text`) y entrega el archivo.

**Nunca le hables de "plantillas" a la persona**: si pide un cambio para una vez, hazlo tú y entrega el
archivo de esa respuesta. Si dice "que quede así siempre", propón guardarlo como estándar para que lo
apruebe un administrador. No toques `/opt/office` (es solo lectura para ti).

## Editar documentos Word, Excel y PowerPoint (`.docx`, `.xlsx`, `.pptx`)

`office edit` es **OfficeCLI**: trabaja sobre el documento por dentro (párrafos, estilos, celdas, tablas,
hojas, diapositivas) en vez de reescribir el archivo entero. El verbo va primero y el archivo después:
`sudo office edit <verbo> <archivo> ...`. Si dudas de una propiedad o valor, **pregunta el esquema**
antes de inventarlo: `sudo office edit help docx paragraph`, `sudo office edit help xlsx cell`…

| Verbo | Qué hace |
|---|---|
| `view`, `get`, `query` | Leer: ver el documento, un nodo por ruta, o buscar con selectores CSS-like |
| `add`, `set`, `remove`, `move`, `swap` | Modificar elementos (párrafos, tablas, celdas, filas, diapositivas…) |
| `open`, `close`, `save` | Sesión residente (opcional) para varias ediciones seguidas |
| `raw`, `raw-set`, `validate` | XML crudo, último recurso; validar el OpenXML |
| `help` | Esquema de formatos, elementos y propiedades (usa `--json` si lo prefieres) |

```sh
cd ~/documentos
sudo office edit help docx paragraph --json                                  # esquema de párrafos
sudo office edit view acta.docx                                              # ver el documento
sudo office edit get acta.docx '/body/p[1]'                                  # leer un nodo
sudo office edit set acta.docx '/body/p[1]' --prop align=center             # modificar una propiedad
sudo office edit add acta.docx /body --type paragraph                        # añadir un párrafo vacío
sudo office edit add acta.docx '/body/p[1]' --type run --prop text="Hola"   # texto (run) dentro del párrafo
sudo office edit create memo.docx                                            # crear un documento
sudo office edit save acta.docx                                              # asegurar cambios en disco
```

Reglas para este comando:

- **Nunca instales `officecli` ni ejecutes su instalador** (`curl … | bash`): la herramienta ya está en la
  caja y el agente no tiene permisos. Usa siempre `sudo office edit`.
- **El texto va en un `run`** dentro del párrafo: `add … --type paragraph` crea el párrafo y
  `add … '/body/p[N]' --type run --prop text="…"` le pone el texto (el párrafo no tiene propiedad `text`).
- El nombre del verbo y de la propiedad van en inglés (el esquema lo dice); los valores de texto van tal
  cual los pide la persona.
- Después de editar, comprueba que el archivo abre (`ls -l`, `sudo office text <pdf>` si convertiste, o
  `sudo office edit view <archivo>`).
- Para un `.docx`/`.pptx` nuevo y sencillo puedes escribir el HTML/Markdown y convertirlo; usa
  `office edit` cuando haya que tocar un documento existente o respetar su estructura interna.

## Ejemplos

```sh
cd ~/documentos
# pedido estándar: informe de ventas del mes
sudo office report ventas.xls --dir sales --out informes

# pedido a medida: analizar y armar el PDF
sudo office audit ventas.xlsx
sudo office sql ventas.xlsx "select count(*) tickets, round(sum(\"TOTAL\"),2) ingresos from t"
sudo office render informe.html --out informe.pdf
```

Decir "el informe está en `informes/Informe_….pdf`, con 199 transacciones y 3.558,58 USD" es correcto
solo si esos números salieron de un comando.
