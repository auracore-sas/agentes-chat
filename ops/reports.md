# Informes de los agentes: máquina, carpetas de informe y marca

Cómo se generan los informes (PDF gerenciales) de los agentes, qué es de cada empresa y qué no se
recompila nunca. Complementa `ops/office/README.md` (la caja) y `ops/toolbox/README.md` (la norma).

**Léelo antes de**: añadir un tipo de informe, cambiar la plantilla o la marca de los PDF, o entregar
una instancia a una empresa nueva.

## 1. Las tres capas

| Capa | Qué es | Dónde vive | Quién la cambia |
|---|---|---|---|
| **Maquinaria** | Librerías y binarios: WeasyPrint, pandas, matplotlib, Jinja2, DuckDB, LibreOffice, poppler, qpdf, OCR | Imagen Docker `office:1` en el VPS (contexto de build `/opt/office`) | El operador (ops). Solo se **reconstruye** si falta una librería o cambia el código del renderizador |
| **Receta / renderizador** | El comando `office report` y demás (`office convert`, `sql`, `audit`, `ocr`, `pdf`…) | Wrapper `/usr/local/bin/office` (fuente `ops/office/office`) + `/opt/toolkit` dentro de la imagen | El operador |
| **Destreza** | Manual que le dice al agente cuándo y cómo usar la maquinaria | **Dentro de agentes.chat**: tabla `skills`, enlazada por agente en `agent_skills` | Admin **o el propio agente** (`create_skill` / `update_skill`); revisable y reversible por un admin |

**Regla**: una skill es texto; la maquinaria son binarios. La skill `office-files` es **genérica y
reutilizable** en cualquier empresa: no se bifurca. Lo de cada empresa son **datos** (§3).

## 2. La marca de la app no es la marca del informe

| Marca | Dónde se configura | Qué afecta |
|---|---|---|
| **De la app** (nombre del workspace, logo, acento, enlaces legales) | Nivel A del runbook (`ops/new-instance.md` §5), vía env/DB; verificado con `/api/app/auth-config` | Chat, login, correos |
| **Del documento** (colores, encabezado, pie, logo, firma) | `brand.yml` y la plantilla del informe (§3) | Los PDF que generan los agentes |

La atribución **"Based on agentes.chat by AGENTESCHAT, LLC"** del About de la app **no se quita**
(AGPL §7(b)). Añadir una firma "Generado con agentes.chat" en el pie del PDF es opcional y se decide en
la plantilla.

## 3. Carpetas de informe (implementado, sin reconstruir la imagen)

`office report` pasa a ser un **renderizador por carpeta**: lee los archivos del informe desde la
carpeta montada en `/work` (la del agente) o desde la carpeta de estándares montada **read-only** en el
contenedor (`/opt/reports`, `/opt/brand`).

```text
/opt/office/                       ← del administrador (root), NO del agente
  brand/
    brand.yml                      ← por empresa (una vez): ver §4
    logo.png
  reports/                         ← un directorio por informe estándar
    sales/
      profile.yml                  ← mapeo de columnas del Excel + secciones + parámetros
      template.html                ← diseño del PDF (Jinja + CSS); hereda la marca
      metrics.py                   ← opcional: cálculos propios del informe
    purchasing/
      …
```

Lo que **no** cambia: la maquinaria y el renderizador (imagen + wrapper). Añadir un informe nuevo
(compras, nómina, cobranza) es crear una carpeta de archivos de texto.

**Contrato del renderizador**:

```sh
sudo office report <archivo.xlsx> --dir <informe> --out <carpeta-salida>
```

- `--dir sales` busca el informe estándar en `/opt/office/reports/sales/` y lo monta read-only en
  `/opt/reports/sales`; si se pasa una ruta con `profile.yml` (`./sales-kpi/`), usa esa carpeta del
  agente. Sin `--dir` sigue el generador viejo (`--profile`, ejemplo `neogas`).
- El renderizador es `/opt/toolkit/bin/report.py` (en la imagen `office:1`): `profile.yml` +
  `metrics.py` (`compute(df, profile, audit, outdir, brand)`) + `template.html` (+ `styles.css`
  incluido). `.xls` se convierte solo a `.xlsx` con LibreOffice dentro del contenedor.
- El contenedor es `--rm`: se lanza en cada run y **lee siempre los archivos actuales**. No hay caché
  de plantilla.
- QA genérico al final: marcadores sin resolver, nº de páginas = `len(sections)`, texto mínimo por
  página, cada `<img>` existe, cada gráfico > 4 KB, y los cuadres que devuelve `metrics.py`
  (`checks`). Si el QA falla, el comando sale con código 1 y lista los problemas.

### Varias empresas en una instancia (marcas por slug)

La marca por defecto de la instancia está en `/opt/office/brand` (legado) o `/opt/office/default.brand` (slug).
Las marcas por empresa viven en `/opt/office/brands/<slug>/{brand.yml,logo.png}` (datos, root, solo lectura): añadir
una empresa es copiar dos archivos, **sin reconstruir la imagen**. Un agente puede tener marca por defecto en
`/opt/office/agents/<usuario-linux>.brand` (no bloquea: `--brand <slug>` manda en `office report` y `office render`).
`sudo office brand list|show [slug]` (sin Docker) muestra las marcas y la activa; si el agente hace un informe rápido
sin la caja, lee el mismo `brand.yml` y `logo.png` desde el host (ADR B004).

### Dueño, permisos y respaldo de los estándares

Los estándares (`brand/`, `reports/`) son **configuración de la empresa**, no material de trabajo:

| Regla | Valor |
|---|---|
| Dueño | **`root:root`** (el administrador); nunca un agente ni el runner |
| Permisos | dirs `0755`, files `0644`; el wrapper los monta `:ro` en el contenedor |
| Quién los cambia | Solo el administrador (SSH/`ops/`); los agentes los **leen**, no los escriben |
| Dónde NO van | En la carpeta compartida del runner (`/srv/agentes/shared-<id>`, es group-writable por todos los agentes) ni en la carpeta del agente (`ag-<id>`, es suya y la puede reescribir) |
| Respaldo | `/opt/office` entra en el backup diario (`/usr/local/bin/agentes-backup.sh`, copia `office-$STAMP.tar.gz`), y opcionalmente en git en `ops/` |
| Borradores y a medida | Carpeta del agente (`/home/ag-<id>/…`, dueño `ag-<id>`) o artefacto del Drive: descartables |

**Si se borran**: `sudo office report` falla con un error claro ("informe estándar no encontrado") y el
agente lo reporta sin romper nada más; se restaura de `office-$STAMP.tar.gz` del backup (o de git).

**Drive no es la fuente en caliente**: el renderizador no lee Drive; un artefacto borrado en Drive es
borrado lógico (`deleted_at`, con `artifact_versions` y blobs en `FILES_DIR`, que sí está en el backup)
y los agentes no tienen herramienta de borrado, pero cualquier persona con permiso de edición puede
cambiar un archivo. Drive sirve como tablero de edición si un paso de publicación lo copia a
`/opt/office`; los estándares que se leen en caliente viven en `/opt/office`.

### Qué exige reconstruir `office:1` y qué no

| Qué cambia | ¿`docker build`? |
|---|---|
| `template.html`, `styles.css` | **No** |
| `profile.yml`, `metrics.py`, `brand.yml`, logo | **No** |
| Skill (`office-files`, reglas de la empresa) | **No** (vive en agentes.chat) |
| Código del renderizador (`/opt/toolkit/bin`, `lib/`) | Sí, una vez al cambiarlo |
| Librería o binario nuevo (p. ej. `xlrd` para `.xls` antiguos) | Sí (capas apt/pip cacheadas) |

Nota: hoy (antes de generalizar el renderizador) plantilla, estilos y perfiles están dentro de la
imagen (`COPY toolkit /opt/toolkit`), así que editarlos exige rebuild. Mientras tanto, la alternativa
sin rebuild es montar `/opt/office/toolkit:/opt/toolkit:ro` en el wrapper.

**`.xls` antiguo**: la imagen no trae `xlrd`; un Excel 97-2003 (export de Powerfin ERP) se
convierte antes: `sudo office convert datos.xls --to xlsx` (verificado) y después se trabaja sobre el
`.xlsx`.

## 4. `brand.yml` (por empresa)

```yaml
company: "SIVASA"
legal_name: "SERVICIOS INDUSTRIALES VALLEJO ARAUJO S.A."
tagline: "Energía sin límites"               # lema de https://sivasa.com.ec/
logo: "logo.png"                              # en /opt/office/brand (blanco, para el masthead oscuro)
colors: { primary: "#14213D", secondary: "#1F3A5F", accent: "#DD892D", ok: "#0F8B6C", warn: "#B4472E" }
prepared_by: "Gerencia General"
confidential: "CONFIDENCIAL"
currency: "USD"
footer: "Fuente: {source_note}"
signature: ""                                 # p. ej. "Generado con agentes.chat"; "" = sin firma
```

De SIVASA: logo y lema tomados de `https://sivasa.com.ec/` (2026-12-15); el acento del documento es el
naranja del sitio (`#DD892D`); la app mantiene su propio acento (`#C07D0B`).

Regla: **un solo `brand.yml` por empresa**; los perfiles de informe lo heredan. Cambiar logo o colores
se hace una vez y aplica a todos los informes de esa empresa.

El agente **usa** la marca; no la inventa ni la cambia sin pedirlo. El admin la aprueba. (El color y
avatar del agente en el chat, `agents.appearance`, es otra cosa: solo su cara en la conversación.)

## 5. Dos caminos: informe estándar (rápido) o el agente lo arma (a medida)

`office report` existe para **ahorrar**: el informe estándar de la empresa ya está definido (perfil +
plantilla) y el agente no razona ni vuelve a analizar el Excel de cero — corre el comando y entrega en
segundos, con un coste fijo de tokens. No es una plantilla que se toca en cada pedido. Es un **producto
cerrado**, como un formato oficial de la empresa.

### Camino 1 — Pedido estándar → `office report`

El usuario pide un informe que la empresa ya tiene definido ("el informe de ventas de noviembre", "el
reporte mensual de X"). La skill describe qué informes estándar existen y con qué palabras se piden.
El agente lança el comando y entrega el PDF (con sus cifras y QA); no analiza el Excel por su cuenta.

```sh
sudo office report datos.xlsx --dir sales --out informes
```

### Camino 2 — Pedido a medida (o cambio puntual) → lo hace el agente

Si lo que piden no es el estándar (otra vista, sin los KPIs, otro título, top 10 clientes, un corte
que no existe), **el agente no parchea la plantilla estándar**: usa sus capacidades para analizar el
Excel (`office audit`, `office sql`, `office metrics`) y arma el informe él mismo, y lo entrega como
un archivo de esa respuesta (PDF con `office render`, o artefacto del Drive).

```sh
sudo office audit datos.xlsx                       # qué hay
sudo office sql datos.xlsx "select … from t"      # las cifras que pidió
# escribe su HTML y lo pasa a PDF con los estilos de la empresa
sudo office render informe.html --out informe.pdf
```

**Formalidades de la empresa** (qué sigue aunque sea a medida): los colores, el logo, el tipo de letra,
la cabecera/pie (confidencial, página X de Y, fuente), el idioma y los textos legales salen de la
marca de la empresa (`brand.yml`, §4), que el agente lee antes de componer y que puede estar también
resumida en sus instrucciones y en la skill. El agente la respeta; no la inventa ni usa colores del
chat. La privacidad (no imprimir correo/teléfono/dirección de clientes) va en las reglas de la empresa.

### Reglas que van en la skill (texto que lee el agente)

- ¿El pedido coincide con un informe estándar de la lista? → **`office report` y listo**; no analices
  el Excel de nuevo ni replantees el diseño.
- Si no coincide (o pide un cambio para una vez): **arma el informe tú**, con las cifras calculadas
  por `office`, los estilos/marca de la empresa (`brand.yml`) y `office render`.
- Una variación puntual **no** modifica el estándar ni el `brand.yml`; es un archivo de esa respuesta.
- Si el usuario dice "que quede así siempre": propone actualizar el estándar (`update_skill` / archivo
  versionado) y el admin lo aprueba.
- Corre el QA también en el camino a medida (cifras, páginas huérfanas, marcadores sin resolver): si
  falla, corrige el contenido, no el CSS global.

**Gobernanza**: el agente propone o edita (skills y archivos tienen versión; los cambios de skill
hechos por un agente quedan como propuesta revisable y reversible en Skills). El admin aprueba lo que
pasa a estándar. Los usuarios finales piden; no editan plantillas.

## 6. Empresa nueva: qué se hace y qué no

1. Instanciar y aplicar la marca de la app con `ops/new-instance.md` (§5) y la caja de oficina (§7).
2. Subir la skill **`office-files` genérica** (la misma para todas las empresas; no se edita).
3. Crear el **`brand.yml`** de la empresa (textos, colores, logo, firma) — datos, no código.
4. Crear las **carpetas de informe** que pida (ventas, compras, nómina…).
5. Opcional: una skill corta de reglas de la empresa (confidencialidad, no imprimir correos/teléfonos
   de clientes, quién firma, a dónde se entrega).
6. Gobernanza de agentes: el rol `everyone` **no** lleva `create_agents` ni `manage_agents` si la
   empresa quiere que solo un administrador cree agentes (`ops/AGENTS.md`).

Nunca: bifurcar `office-files`, meter datos de la empresa en la imagen, ni recompilar por un informe.

## 7. Dónde queda "acordado" para no perderlo

| Sitio | Qué guarda |
|---|---|
| `ops/reports.md` (este archivo) | El diseño: capas, carpetas, marca, reglas de rebuild, gobernanza |
| `ops/office/README.md` | La caja: qué hay dentro, comandos, instalación, mantenimiento |
| `ops/toolbox/README.md` + `inventory.yml` | La norma y el inventario de capacidades; `check.sh` verifica wrapper ↔ inventario |
| `ops/new-instance.md` | El runbook de instancia nueva (§7: caja de oficina) |
| `ops/AGENTS.md` | El contrato; apunta a este archivo |
| `NEXT_SESSION.md` | Sesión actual y siguiente paso (volátil; el histórico con tags en `CHANGELOG.md`, las fases en `ROADMAP.md`) |
| Memoria de Engram (proyecto `agentes-chat`) | Observaciones por tema: `agentes-chat/crear-agente-informes-gerenciales`, `agentes-chat/informes-marca-por-empresa`, `agentes-chat/sales-xls-formato` |
| La propia instancia | Skill `office-files`, `brand.yml` y carpetas de informe (datos del workspace) |

## 8. Que no choque con las mejoras del agente (upstream)

- Todo lo nuestro vive en `ops/` (rama `brand`) y en **datos** de la instancia (skills, Drive,
  carpetas, `brand.yml`), no en el código del upstream. `ops/update-upstream.sh` los conserva.
- La maquinaria es una imagen Docker aparte, en el VPS: las versiones de agentes.chat no la tocan.
- Lo único que toca código upstream es la marca de nivel A (env + tokens), con su procedimiento.
- Si el upstream estrena su propio generador de informes/PDF, se evalúa y, si conviene, se retira la
  maquinaria: las skills y los perfiles sobreviven porque son datos.
- Los cambios de plantilla hechos por un agente pasan por el mismo circuito revisable que sus skills:
  un admin puede verlos y revertirlos.

## 9. Estado de la implementación (2026-12-15)

Hecho:

- [x] `office render <html> --out <pdf>` en el wrapper (WeasyPrint de la imagen, sin rebuild).
- [x] Renderizador genérico `office report <xlsx> --dir <informe> [--out DIR] [--period L] [--date D]
      [--json]` → `/opt/toolkit/bin/report.py`; wrapper monta `/opt/office/brand` en `/opt/brand` y
      `/opt/office/reports` en `/opt/reports` (solo lectura). `.xls` → `.xlsx` automático.
- [x] Marca de SIVASA: `/opt/office/brand/brand.yml` + `logo.png` (root, 0644) — datos del sitio
      sivasa.com.ec: lema «Energía sin límites», logo blanco oficial, acento `#DD892D`, razón social.
- [x] Informe estándar **`sales`**: `/opt/office/reports/sales/{profile.yml,metrics.py,template.html,
      styles.css}` — 6 páginas (resumen, venta diaria, vendedores, clientes, productos/marcas,
      conclusiones y método). Decisiones tomadas por defecto: excluir `ESTADO = CANCELADA`; descartar
      las filas idénticas duplicadas del export; métrica principal = venta neta (`SUBTOTAL`, sin IVA) y
      KPI «Total facturado» = `TOTAL` (con IVA); top 10 clientes/ítems; no imprimir RUC/correo/
      teléfono/dirección. Probado con el export de noviembre 2026: 161 facturas, $ 504.167,36 netos,
      QA ok.
- [x] Skill `office-files` **v3** en la instancia: lista el informe estándar `sales` con su comando y
      palabras que lo piden.
- [x] `/opt/office` en el backup diario (`office-<STAMP>.tar.gz`).

Pendiente:

- [ ] Revisar con el usuario los valores por defecto del informe `sales` (canceladas, duplicados, neto
      vs total, secciones) y ajustar si quiere otros.
- [ ] Decidir si quieren firma en el pie (`signature` en `brand.yml`).
- [ ] Añadir `xlrd` a la imagen (hoy el `.xls` se convierte con LibreOffice, funciona).
- [ ] Nómina y compras: cuando haya un Excel de muestra. Nómina es un modelo de informe distinto
      (una fila por empleado con conceptos de ingresos y descuentos), y es sensible: canal y Drive
      restringidos.
- [ ] Copia de `brand.yml` + `reports/` en el repo si el usuario quiere versionarlos en git.
