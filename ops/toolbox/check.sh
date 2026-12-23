#!/usr/bin/env bash
# Judge of the agents' toolbox (see ops/toolbox/README.md).
#   ops/toolbox/check.sh            → verifies and exits 1 when something does not add up
# It checks: every family's wrapper ↔ inventory, language of the identifiers, pinned versions,
# packages duplicated across families, skills citing commands that do not exist, the toolbox
# version in VERSION ↔ wrappers ↔ Dockerfile pins ↔ inventory ↔ skills, and `latest` in the images.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

python3 - "$@" <<'PY'
import glob
import os
import re
import sys

try:
    import yaml
except ImportError:
    sys.exit("check: PyYAML is missing (python3 -c 'import yaml')")

KEBAB = re.compile(r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$")
# Words that betray a Spanish identifier (canonical commands and capability keys must be English).
SPANISH_IDENT = {"informe", "reporte", "archivo", "oficina", "hoja", "libro", "acta", "factura",
                 "texto", "convertir", "auditar", "metricas", "unir", "separar", "escanear",
                 "documento", "contrato", "cotizacion", "presupuesto", "ventas", "surtidor",
                 "cliente", "pago", "turno", "despacho", "fecha", "monto", "galones",
                 "recortar", "comprimir", "extraer", "transcripcion", "subtitular", "voz",
                 "miniatura", "cada", "idioma", "salida", "carpeta"}
SPANISH_HINTS = ("informe", "reporte", "archivo", "oficina", "factura", "acta", "documento",
                 "hoja", "libro", "contrato", "escaneo", "escaneado", "unir", "convertir",
                 "texto", "presupuesto", "cotización", "cotizacion", "audio", "video", "voz",
                 "transcripción", "transcripcion", "subtítulos", "subtitulos", "locución",
                 "locucion", "miniatura")
SPANISH_WORDS = re.compile(r"[áéíóúñ¿¡]|\b(para|con|del|los|las|que|por|este|esta|desde|sobre)\b",
                           re.I)
problems = []

# ---------- 1. wrappers and inventory (one wrapper per family: ops/<family>/<family>) ----------
families = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob("ops/*/Dockerfile"))
wrapper_paths = {}
for d in sorted(glob.glob("ops/*/")):
    fam = os.path.basename(d.rstrip("/"))
    w = os.path.join(d, fam)
    if os.path.isfile(w) and os.access(w, os.X_OK):
        wrapper_paths[fam] = w
for fam in families:
    if fam not in wrapper_paths:
        problems.append(f"{fam}: no executable wrapper ops/{fam}/{fam}")

canonical = {}
aliases = {}
for fam, wpath in sorted(wrapper_paths.items()):
    canonical[fam], aliases[fam] = set(), set()
    for line in open(wpath, encoding="utf-8"):
        m = re.match(r"^  ([a-z|-]+)\)", line)
        if not m:
            continue
        names = m.group(1).split("|")
        canonical[fam].add(names[0])
        aliases[fam].update(names[1:])
    for cmd in sorted(aliases[fam] & canonical[fam]):
        problems.append(f"{fam}: wrapper '{cmd}' is both a canonical command and an alias")

inventory = yaml.safe_load(open("ops/toolbox/inventory.yml", encoding="utf-8")) or []
in_inventory = {}
by_family_pkgs = {}
for entry in inventory:
    fam = str(entry.get("family", ""))
    by_family_pkgs.setdefault(fam, []).append(str(entry.get("package", "")))
    parts = str(entry.get("command", "")).split()
    if len(parts) < 2 or parts[0] not in wrapper_paths:
        problems.append(f"inventory: malformed command {entry.get('command')!r} (expected '<family> <subcommand>')")
        continue
    in_inventory.setdefault(parts[0], set()).add(parts[1])
    if parts[0] != fam:
        problems.append(f"inventory: capability {entry.get('capability')!r} says family {fam!r} but command is {parts[0]!r}")

for fam in sorted(wrapper_paths):
    declared = in_inventory.get(fam, set())
    for cmd in sorted(canonical[fam] - declared):
        problems.append(f"wrapper: '{fam} {cmd}' exists but is not in inventory.yml")
    for cmd in sorted(declared - canonical[fam]):
        problems.append(f"inventory: '{fam} {cmd}' is declared but the wrapper has no such canonical command")

# ---------- 2. language: identifiers ASCII kebab-case ----------
def spanish_identifier(name):
    return [w for w in name.split("-") if w in SPANISH_IDENT]

for fam, cmds in sorted(canonical.items()):
    for cmd in sorted(cmds):
        if not KEBAB.match(cmd):
            problems.append(f"language: {fam} subcommand {cmd!r} is not kebab-case (^[a-z][a-z0-9-]*$)")
        elif spanish_identifier(cmd):
            problems.append(f"language: {fam} subcommand {cmd!r} uses Spanish ({', '.join(spanish_identifier(cmd))}); "
                            f"name it in English and keep the Spanish name as an alias")
for entry in inventory:
    cap = str(entry.get("capability", ""))
    if not KEBAB.match(cap):
        problems.append(f"language: capability {cap!r} is not kebab-case (^[a-z][a-z0-9-]*$)")
    elif spanish_identifier(cap):
        problems.append(f"language: capability {cap!r} uses Spanish ({', '.join(spanish_identifier(cap))}); "
                        f"use the English capability name")

# ---------- 3 y 4. Dockerfiles: pins, duplicates and tags ----------
def packages_of(path):
    text = re.sub(r"\\\n", " ", open(path, encoding="utf-8").read())
    pip_pkgs = []
    for line in text.splitlines():
        if "pip install" in line:
            for token in line.split("pip install", 1)[1].split():
                if token.startswith("-") or token.startswith("#"):
                    continue
                name = token.split("==")[0]
                pip_pkgs.append(name)
                if "==" not in token:
                    problems.append(f"{path}: {token!r} without a version (use {name}==x.y.z)")
    for m in re.finditer(r"^FROM\s+(\S+)", text, re.M):
        if m.group(1).endswith(":latest"):
            problems.append(f"{path}: FROM {m.group(1)} (pin a tag)")
    return pip_pkgs

seen = {}
for fam in families:
    dpath = f"ops/{fam}/Dockerfile"
    for p in packages_of(dpath):
        seen.setdefault(p, set()).add(fam)
WHITELIST = {"pillow"}   # what every family may legitimately share
for pkg, fams in sorted(seen.items()):
    if len(fams) > 1 and pkg.lower() not in WHITELIST:
        problems.append(f"duplicated package across families: {pkg} in {', '.join(sorted(fams))} (belongs in toolbox-base)")

# ---------- 5. version: VERSION ↔ wrappers ↔ Dockerfile pins ↔ inventory ↔ skills ----------
try:
    version = open("ops/toolbox/VERSION", encoding="utf-8").read().strip()
except FileNotFoundError:
    problems.append("toolbox: ops/toolbox/VERSION is missing")
    version = ""
if version:
    for fam, wpath in sorted(wrapper_paths.items()):
        wtext = open(wpath, encoding="utf-8").read()
        if not re.search(rf"^TOOLBOX_VERSION={re.escape(version)}$", wtext, re.M):
            problems.append(f"{fam}: wrapper TOOLBOX_VERSION does not match ops/toolbox/VERSION ({version})")
    arg_pkg = {"OFFICECLI_VERSION": "officecli", "FASTER_WHISPER_VERSION": "faster-whisper",
               "PIPER_TTS_VERSION": "piper-tts"}
    for fam in families:
        dtext = open(f"ops/{fam}/Dockerfile", encoding="utf-8").read()
        for arg, pkg in arg_pkg.items():
            m = re.search(rf"^ARG {arg}=(\S+)", dtext, re.M)
            if not m:
                continue
            pin = f"{pkg}=={m.group(1)}"
            if not any(pin in p for p in by_family_pkgs.get(fam, [])):
                problems.append(f"inventory: family {fam!r} has no capability pinning {pin} (Dockerfile ARG {arg})")

# ---------- 6. skills: name, commands cited, version, bilingual description ----------
for path in sorted(glob.glob("ops/*/skill/SKILL.md")):
    fam = path.split("/")[1]
    text = open(path, encoding="utf-8").read()
    if not text.startswith("---"):
        problems.append(f"{path}: missing frontmatter (--- name/description ---)")
        continue
    name = (re.search(r"^name:\s*(\S+)", text, re.M) or [None, ""])[1]
    description = (re.search(r"^description:\s*(.+)$", text, re.M) or [None, ""])[1]
    body = text.split("---", 2)[-1]
    if not KEBAB.match(name or ""):
        problems.append(f"{path}: skill name {name!r} is not English kebab-case")
    cmds = canonical.get(fam, set()) | aliases.get(fam, set())
    for cited_fam, cited in sorted(set(re.findall(r"\b(office|media)\s+([a-z][a-z0-9-]*)", text))):
        if cited_fam == fam and cited not in cmds:
            problems.append(f"{path}: cites '{fam} {cited}', which exists neither as a command nor as an alias")
        if cited_fam != fam:
            # cross-family citations (e.g. media skill warning about office ocr) must still exist
            if cited not in (canonical.get(cited_fam, set()) | aliases.get(cited_fam, set())):
                problems.append(f"{path}: cites '{cited_fam} {cited}', which does not exist in that family")
    if SPANISH_WORDS.search(body) and not any(h in description.lower() for h in SPANISH_HINTS):
        problems.append(f"{path}: the body is in Spanish but the description has no Spanish keywords "
                        f"(the agent would not find it when a person asks in Spanish)")
    if version and f"toolbox={version}" not in text:
        problems.append(f"{path}: the skill does not name the toolbox version (toolbox={version})")

# ---------- resumen ----------
total_cmd = sum(len(c) for c in canonical.values())
total_alias = sum(len(a) for a in aliases.values())
print(f"wrapper: {total_cmd} commands (+{total_alias} aliases) · inventory: {len(inventory)} capabilities · "
      f"families: {', '.join(families) or 'none'}")
if problems:
    print(f"\n{len(problems)} problem(s):")
    for p in problems:
        print(f"  ✗ {p}")
    sys.exit(1)
print("toolbox ok")
PY
