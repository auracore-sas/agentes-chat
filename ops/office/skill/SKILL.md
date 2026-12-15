---
name: office-files
description: Use when a task involves an Excel, CSV, Word, PowerPoint, PDF, a scanned document or asks for a managerial report (informe gerencial): the `office` command builds the file (report to PDF, HTML to PDF, SQL over a sheet, convert, OCR, merge or split PDF, export CSV). También para "informe gerencial", "reporte", "informe de ventas", "oficina", "acta", "factura escaneada", "unir PDF", "pasar a PDF", "HTML a PDF", "arreglar Excel".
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
