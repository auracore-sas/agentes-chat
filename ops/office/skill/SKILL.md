---
name: office-files
description: Use when a task involves an Excel, CSV, Word, PowerPoint, PDF or a scanned document, or asks for a managerial report: the `office` command builds the file (managerial report to PDF, SQL over a sheet, convert to PDF, OCR, merge or split PDF, export CSV). También para "informe gerencial", "reporte", "oficina", "acta", "factura escaneada", "unir PDF", "pasar a PDF".
---

# Trabajo de oficina con archivos

Esta computadora tiene un comando, **`office`**, que construye el archivo en lugar de pedirte que
calcules o maquetes a mano. Es más rápido y verificable que improvisar.

Los comandos canónicos están en inglés; las palabras en español que aparecen entre paréntesis son
alias y funcionan igual (`office informe` = `office report`).

## Reglas

1. **Siempre `sudo` delante** y **`cd` a la carpeta del archivo** primero: el comando trabaja sobre la
   carpeta actual y deja el resultado ahí, con tu mismo dueño.
2. **Nunca sumes, promedies ni "leas" el Excel a mano** (ni con el navegador): usa el comando y cita sus
   cifras. Si necesitas un número que no da, pídelo con `sql`.
3. Si un comando falla, **copia el error tal cual** al reportar. No lo reintentes con otra ruta ni
   intentes instalar nada: no tienes permiso y no hace falta.
4. Antes de entregar, comprueba que el archivo existe y abre: `ls -l`, `office text <pdf> | head`.

## Comandos

| Comando | Qué hace |
|---|---|
| `sudo office report <file.xlsx> --out informes` (alias `informe`) | Informe gerencial en PDF (A4, KPIs, gráficos, QA) |
| `sudo office metrics <file.xlsx> --json m.json` (alias `metricas`) | Todas las métricas a JSON, para revisar antes de maquetar |
| `sudo office audit <file.xlsx>` (alias `auditar`) | Columnas, nulos, duplicados y filas descartadas |
| `sudo office sql <file.xlsx> "select … from t"` | SQL (DuckDB) sobre la primera hoja; la fila de encabezado se detecta sola |
| `sudo office csv <file.xlsx>` | Una hoja por archivo CSV |
| `sudo office convert <file> [--to pdf]` (alias `convertir`) | LibreOffice: docx/xlsx/pptx → pdf (o el formato que pidas) |
| `sudo office text <file.pdf>` (alias `texto`) | Texto del PDF con su maquetación |
| `sudo office pdf merge <salida.pdf> <a.pdf> <b.pdf>` | Unir PDF |
| `sudo office pdf split <entrada.pdf> 1-3 <salida.pdf>` | Separar un rango de páginas |
| `sudo office ocr <escaneo.pdf>` | OCR español+inglés → `ocr-<nombre>.pdf` |

El perfil por defecto es `neogas` (el formato de ventas por ticket). Para otro origen de datos pide el
perfil correcto antes de generar.

## Ejemplo completo

```sh
cd ~/documentos
sudo office audit ventas.xlsx
sudo office sql ventas.xlsx "select count(*) tickets, round(sum(Monto),2) ingresos from t"
sudo office report ventas.xlsx --out informes
ls -l informes/
```

Decir "el informe está en `informes/Informe_….pdf`, con 199 transacciones y 3.558,58 USD" es correcto
solo si esos números salieron del comando.
