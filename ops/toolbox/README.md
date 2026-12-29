# La fábrica de herramientas de los agentes

Cómo se le da una herramienta nueva a los agentes: **dónde se instala, cómo se expone, cómo se prueba y cómo
se mantiene**. Esta norma existe para que una sesión futura (una persona o un agente de código) no improvise.

> **Regla de oro:** si el resultado es un **archivo con formato** (PDF, XLSX, DOCX, MP4, PNG), va a una caja:
> determinista, repetible y auditable. Si el resultado es **criterio** (redactar, resumir, decidir), va al
> modelo. No se instala lo que el agente ya sabe hacer pensando.

---

## 1. Dónde se instala y dónde nunca

| Dónde | ¿Se instala? | Por qué |
|---|---|---|
| Contenedor de agentes.chat | **Nunca** | `read_only: true`, usuario `bun`, y se reemplaza en cada actualización |
| Servidor (Ubuntu) | **Solo el wrapper** (~4 KB) y la regla de sudo | Cada paquete en el host convierte esa VPS en un caso único e irrepetible |
| Home del agente | **Nunca** | Es por agente: se pierde, no lo ven los demás y nadie sabe que existe |
| **Imágenes de la caja** | **Sí, aquí** | Único lugar reproducible, versionable y transportable a otra VPS |

Corolario: los agentes **no** ejecutan comandos dentro del contenedor de la app. Su terminal corre en el
servidor, como su propio usuario, a través del runner. Por eso la caja vive fuera de agentes.chat.

---

## 2. Familias: cómo crece sin duplicar

Una imagen por **familia de confianza**, no una imagen por herramienta ni una imagen gigante.

| Familia | Contenido | Red | Estado |
|---|---|---|---|
| `toolbox-base` | Lo común: Python, fuentes, libpango/cairo, Pillow, utilidades de texto | ninguna | pendiente (hoy `office` trae lo suyo) |
| `office` | Documentos, datos, PDF, OCR, conversión | ninguna (`--network none`) | **en producción** (`office:1`) |
| `media` | Video, audio, transcripción (Whisper) y locución (Piper) | ninguna (`--network none`; modelos horneados) | **en producción** (`media:1`) |

**Cómo se evita la duplicación:** cada familia hace `FROM toolbox-base`. Si `media` necesita Pillow o fuentes,
ya están. Una librería que aparece en dos Dockerfiles **falla el check** salvo que esté en la lista blanca del
base. La duplicación se impide por construcción, no por disciplina.

**Cuándo se crea una familia nueva** (si no se cumple ninguno, se añade a la familia existente):

1. cambia la **política de red** (una necesita internet y la otra no puede tenerla);
2. cambia el **perfil de recursos** (GPU, o minutos de CPU frente a segundos);
3. cambia la **licencia o la confianza** del software;
4. cambia la **cadencia de cambio** hasta el punto de que reconstruir una arrastra a la otra.

---

## 3. El inventario es la fuente única de verdad

`ops/toolbox/inventory.yml` declara **toda** capacidad: qué sabe hacer, en qué imagen vive, con qué comando se
invoca, de qué paquete sale, con qué ejemplo y qué skill lo enseña.

```yaml
- capability: pdf-edit
  family: office
  command: office pdf watermark
  package: pikepdf==10.4.2
  example: "office pdf watermark contrato.pdf 'COPIA'"
  skill: office-files
  since: 2026-12
```

Nada existe si no está en el inventario. El inventario no es documentación decorativa: `check.sh` lo compara
contra el código real.

---

## 4. El check automático

```sh
ops/toolbox/check.sh
```

Verifica, sin criterio humano:

1. Cada subcomando del wrapper está en el inventario, y cada entrada del inventario existe en el wrapper.
2. Toda versión de `pip` está pinneada con `==` (sin `pandas` a secas).
3. Ningún paquete de Python aparece en dos familias (salvo la lista blanca del base).
4. Las skills mencionan **solo** comandos que existen.
5. Las imágenes llevan etiqueta (nunca `latest` en el Dockerfile base de una familia).

Se corre antes de commitear un cambio de la caja. Si falla, no se sube.

---

## 5. El contrato con el agente: comando + skill

| Artefacto | Para qué | Si falta |
|---|---|---|
| **Subcomando del wrapper** | Única puerta de entrada; el agente nunca ve binarios sueltos en su PATH | La capacidad no existe |
| **Skill** (`SKILL.md` con `name` + `description`) | El agente la ve en su prompt (`# Available skills`) y la carga cuando hace falta | La capacidad es invisible: el agente dirá que no puede |

- Un comando sin skill es invisible.
- Una skill que menciona un comando inexistente es **peor que nada**: el agente lo intenta, falla e improvisa.
- La skill se actualiza en el mismo commit que el comando.

---

## 6. El proceso cuando el cliente pide algo (30–60 min)

| Paso | Qué se hace |
|---|---|
| 1 | **Traducir a capacidad**, no a paquete: "que edite PDF" → `pdf-edit`; nunca "instalar PyMuPDF" |
| 2 | **Buscar en el inventario.** La mayoría de pedidos ya están cubiertos con otro nombre |
| 3 | Si falta: elegir familia con las cuatro preguntas de la §2 |
| 4 | Añadir: paquete pinneado → subcomando en el wrapper → entrada en el inventario → skill |
| 5 | **Definición de hecho**: prueba como usuario sin privilegios, archivo resultante **del usuario**, salida válida (`pdfinfo`, `ffprobe`, `PIL.open`), tiempo medido |
| 6 | Reconstruir, etiquetar (`office:2026.12`), publicar en el registry privado, actualizar la VPS y registrar en `CHANGELOG.md` (versión/tag) qué etiqueta corre en qué empresa |

### Prueba mínima obligatoria (no negociable)

```sh
useradd -m test-toolbox && cp prueba.xlsx /home/test-toolbox/
sudo -u test-toolbox bash -lc 'cd ~ && sudo office report prueba.xlsx --out informes'
ls -l ~test-toolbox/informes        # el archivo debe ser del usuario, no de root
userdel -r test-toolbox
```

---

## 7. Reglas de seguridad de la caja

| Regla | Cómo |
|---|---|
| Sin red por defecto | El wrapper pasa `--network none`; una familia que necesita internet lo pide **por comando**, nunca lo hereda |
| Archivos del usuario | `--user $SUDO_UID:$SUDO_GID`; el contenedor monta solo `$PWD` |
| Sin claves horneadas | Las claves se pasan en la llamada, desde el vault del agente; jamás en el `Dockerfile` |
| Sin shell de regalo | La regla de sudo permite **dos archivos**, no un intérprete |
| Sin escritura fuera del trabajo | `/tmp` en tmpfs y el resto del contenedor de solo lectura cuando se pueda |

---

## 8. Versionado y flota

- Etiqueta **inmutable**: `office:2026.12`. Un alias móvil (`office:1`) existe, pero la VPS nunca lo usa.
- Registry privado (ghcr): la segunda y la tercera VPS hacen `docker pull` (2 min) y quedan **idénticas**.
- En `ops/` una tabla de flota: empresa → VPS → etiquetas que corre → fecha de actualización.
- Actualizar es una decisión: `TOOLBOX_OFFICE_TAG` en la configuración de cada VPS.

---

## 9. Anti-patrones (prohibidos y chequeables)

1. `pip`/`apt` dentro del contenedor de agentes.chat o en el servidor.
2. Duplicar un paquete que ya trae el base.
3. Subcomando que hace `bash -c` con datos del usuario sin validar.
4. `--network` heredado o por defecto.
5. Claves dentro de una imagen.
6. Versiones sin `==`.
7. Regla de sudo que permita algo más que los wrappers.
8. Instalar una herramienta sin skill: el agente no sabrá que existe.
9. Un subcomando canónico o un `capability` en español (el alias va aparte, nunca como canónico).
10. Un `name` de skill en español: es un identificador y el agente lo carga por slug exacto.

---

## 10. Salud: uso real y poda

- Cada invocación deja **una línea** en `/var/log/toolbox.log` (comando, duración, código de salida; nunca datos
  del cliente).
- Revisión trimestral: lo que no se usó en 90 días **se quita**. Una caja que solo crece termina siendo un
  contenedor de 9 GB que nadie entiende.
- **Versión y flota**: al cambiar la caja, subir `ops/toolbox/VERSION` (y `TOOLBOX_VERSION` del wrapper, el pin en
  `inventory.yml` y la skill en el mismo commit; `check.sh` lo exige), reconstruir las VPS y correr
  `ops/toolbox/status.sh`: debe salir `status ok`. En las VPS, el agente u operador comprueba `sudo office version`.
- Cada familia tiene un `selftest` para actualizar sin miedo.

---

## 11. Qué NO va a la caja

- Lo que el modelo ya hace bien: redactar un correo, resumir un acta, decidir un criterio.
- Integraciones que ya existen como conectores MCP o Composio.
- Navegación web: los agentes ya tienen `agent-browser`.
- Un ejecutable por pedido: si dos pedidos se resuelven con el mismo comando, es **una** capacidad con dos
  ejemplos en la skill.

---

## 12. Dónde vive cada cosa

| Archivo | Rol |
|---|---|
| `ops/toolbox/README.md` | Este documento: la norma |
| `ops/toolbox/inventory.yml` | Qué hay, dónde y en qué versión |
| `ops/toolbox/check.sh` | El juez automático |
| `ops/toolbox/status.sh` | La comprobación de flota: una VPS (o todas) contra este repo (wrapper, Dockerfile, versión, OfficeCLI, pins pip, skill); sale 1 si hay deriva |
| `ops/toolbox/VERSION` | La versión de la caja (`AAAA.MM.N`); `check.sh` la compara con `TOOLBOX_VERSION` del wrapper, el pin de OfficeCLI y la skill |
| `ops/office/` | La familia `office`: `Dockerfile`, `office` (wrapper), `sudoers.d-office` |
| `ops/media/` | La familia `media`: `Dockerfile`, `media` (wrapper), `cli.py`, `sudoers.d-media`, `skill/SKILL.md` y README |
| `ops/office/skill/SKILL.md` · `ops/media/skill/SKILL.md` | Lo que ve el agente en cada destreza (`office-files`, `multimedia`) |
| `ops/new-instance.md` | Cómo se instala en una VPS nueva |

---

## 13. Idioma

La caja habla **dos idiomas a propósito**, y cada uno vive en su capa:

| Capa | Idioma | Por qué |
|---|---|---|
| Identificadores que ejecuta la máquina: subcomandos canónicos, `capability`, `name` de skill, nombres de archivo, imágenes, variables | **Inglés** (kebab-case) | Los leen código, logs, `grep` y el registry. Mezclar idiomas aquí es el "spanglish" que hay que evitar |
| Comentarios de código y configuración (Dockerfile, wrapper, sudoers) | **Inglés** | Coherencia con lo que los rodea |
| Alias de subcomandos | **Español** | La gente escribe `office informe`; el alias se mantiene y no ensucia el identificador canónico |
| Documentación (`ops/*.md`) | **Español** | La lee una persona en una sesión de trabajo |
| Contenido del producto: informes, correos, cartas | **Español** | Es lo que ve el usuario final; el agente ya responde en su idioma |
| Skill: `description` | **Bilingüe** | Es texto de búsqueda: el agente la encuentra cuando alguien pide "un informe" y cuando pide "a report" |
| Skill: cuerpo | **Español** | Lo lee el agente, que contesta en el idioma de la persona |

**Alias: cómo se hacen y hasta dónde llegan.**

| Mecanismo | ¿Sirve? |
|---|---|
| Alias de subcomando en el wrapper (`report|informe`) | **Sí**: una línea de `case`. El canónico manda, el alias acompaña |
| Palabras clave en español en la `description` de la skill | **Sí**: así el agente la descubre cuando le hablan en español |
| Alias del `name` de la skill | **No**: la plataforma carga por slug exacto; no hay traducción. Un segundo `SKILL.md` sería duplicación, prohibida aquí |

`check.sh` lo vigila: forma kebab-case en canónicos y `capability`, **palabras españolas en identificadores**
(heurística con lista), y que toda skill con cuerpo en español lleve palabras clave en español en su
`description`.
