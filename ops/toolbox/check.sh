#!/usr/bin/env bash
# Judge of the agents' toolbox (see ops/toolbox/README.md).
#   ops/toolbox/check.sh            → verifies and exits 1 when something does not add up
# It checks: wrapper ↔ inventory, language of the identifiers, pinned versions, packages duplicated
# across families, skills citing commands that do not exist, and `latest` in the images.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

python3 - "$@" <<'PY'
import glob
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
                 "cliente", "pago", "turno", "despacho", "fecha", "monto", "galones"}
SPANISH_HINTS = ("informe", "reporte", "archivo", "oficina", "factura", "acta", "documento",
                 "hoja", "libro", "contrato", "escaneo", "escaneado", "unir", "convertir",
                 "texto", "presupuesto", "cotización", "cotizacion")
SPANISH_WORDS = re.compile(r"[áéíóúñ¿¡]|\b(para|con|del|los|las|que|por|este|esta|desde|sobre)\b",
                           re.I)
problems = []

# ---------- 1. wrapper ↔ inventario (el primer nombre del case es el canónico) ----------
wrapper = open("ops/office/office", encoding="utf-8").read()
canonical, aliases = set(), set()
for line in wrapper.splitlines():
    m = re.match(r"^  ([a-z|-]+)\)", line)
    if not m:
        continue
    names = m.group(1).split("|")
    canonical.add(names[0])
    aliases.update(names[1:])

inventory = yaml.safe_load(open("ops/toolbox/inventory.yml", encoding="utf-8")) or []
in_inventory = set()
for entry in inventory:
    parts = str(entry.get("command", "")).split()
    if len(parts) < 2 or parts[0] != "office":
        problems.append(f"inventory: malformed command {entry.get('command')!r} (expected 'office <subcommand>')")
        continue
    in_inventory.add(parts[1])

for cmd in sorted(canonical - in_inventory):
    problems.append(f"wrapper: 'office {cmd}' exists but is not in inventory.yml")
for cmd in sorted(in_inventory - canonical):
    problems.append(f"inventory: 'office {cmd}' is declared but the wrapper has no such canonical command")
for cmd in sorted(aliases & canonical):
    problems.append(f"wrapper: '{cmd}' is both a canonical command and an alias")

# ---------- 1.b versión de la caja: VERSION ↔ wrapper ↔ Dockerfile ↔ inventario ↔ skill ----------
try:
    version = open("ops/toolbox/VERSION", encoding="utf-8").read().strip()
except FileNotFoundError:
    problems.append("toolbox: ops/toolbox/VERSION is missing")
    version = ""
if version:
    if not re.search(rf"^TOOLBOX_VERSION={re.escape(version)}$", wrapper, re.M):
        problems.append(f"wrapper: TOOLBOX_VERSION does not match ops/toolbox/VERSION ({version})")
    df_office = open("ops/office/Dockerfile", encoding="utf-8").read()
    pin = re.search(r"^ARG OFFICECLI_VERSION=(\S+)", df_office, re.M)
    if not pin:
        problems.append("ops/office/Dockerfile: ARG OFFICECLI_VERSION is missing")
    elif not any(f"officecli=={pin.group(1)}" in str(e.get("package", "")) for e in inventory):
        problems.append(f"inventory: no capability pins officecli=={pin.group(1)} (Dockerfile)")
    skill_text = open("ops/office/skill/SKILL.md", encoding="utf-8").read()
    if f"toolbox={version}" not in skill_text:
        problems.append(f"skill: ops/office/skill/SKILL.md does not name the toolbox version (toolbox={version})")

# ---------- 2. idioma: identificadores ASCII kebab-case ----------
def spanish_identifier(name):
    return [w for w in name.split("-") if w in SPANISH_IDENT]

for cmd in sorted(canonical):
    if not KEBAB.match(cmd):
        problems.append(f"language: subcommand {cmd!r} is not kebab-case (^[a-z][a-z0-9-]*$)")
    elif spanish_identifier(cmd):
        problems.append(f"language: subcommand {cmd!r} uses Spanish ({', '.join(spanish_identifier(cmd))}); "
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

families = []
for d in sorted(glob.glob("ops/*/Dockerfile")):
    families.append((d.split("/")[1], packages_of(d)))

seen = {}
for family, pkgs in families:
    for p in pkgs:
        seen.setdefault(p, set()).add(family)
WHITELIST = {"pillow"}   # what every family may legitimately share
for pkg, fams in sorted(seen.items()):
    if len(fams) > 1 and pkg.lower() not in WHITELIST:
        problems.append(f"duplicated package across families: {pkg} in {', '.join(sorted(fams))} (belongs in toolbox-base)")

# ---------- 5. skills: nombre, comandos citados y descripción bilingüe ----------
for path in sorted(glob.glob("ops/*/skill/SKILL.md")):
    text = open(path, encoding="utf-8").read()
    if not text.startswith("---"):
        problems.append(f"{path}: missing frontmatter (--- name/description ---)")
        continue
    name = (re.search(r"^name:\s*(\S+)", text, re.M) or [None, ""])[1]
    description = (re.search(r"^description:\s*(.+)$", text, re.M) or [None, ""])[1]
    body = text.split("---", 2)[-1]
    if not KEBAB.match(name or ""):
        problems.append(f"{path}: skill name {name!r} is not English kebab-case")
    for cited in set(re.findall(r"office\s+([a-z]+)", text)):
        if cited not in canonical and cited not in aliases:
            problems.append(f"{path}: cites 'office {cited}', which exists neither as a command nor as an alias")
    if SPANISH_WORDS.search(body) and not any(h in description.lower() for h in SPANISH_HINTS):
        problems.append(f"{path}: the body is in Spanish but the description has no Spanish keywords "
                        f"(the agent would not find it when a person asks in Spanish)")

# ---------- resumen ----------
print(f"wrapper: {len(canonical)} commands (+{len(aliases)} aliases) · inventory: {len(in_inventory)} capabilities · "
      f"families: {', '.join(f for f, _ in families) or 'none'}")
if problems:
    print(f"\n{len(problems)} problem(s):")
    for p in problems:
        print(f"  ✗ {p}")
    sys.exit(1)
print("toolbox ok")
PY
