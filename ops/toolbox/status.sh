#!/usr/bin/env bash
# Checks that every instance's toolbox matches this repository: each family's wrapper and Dockerfile,
# toolbox version, pinned packages, and the skills in agents.chat.
#
#   ops/toolbox/status.sh            every instance in ops/instances.yml
#   ops/toolbox/status.sh gsf        only the named instance(s)
#
# Exit code 0 = all in sync; 1 = drift (prints what differs).
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

python3 - "$@" <<'PY'
import hashlib, re, subprocess, sys

only = sys.argv[1:]

def read(path):
    return open(path, encoding="utf-8").read()

def sha(path):
    return hashlib.sha256(read(path).encode("utf-8")).hexdigest()

repo_version = read("ops/toolbox/VERSION").strip()

FAMILIES = []
for fam in ("office", "media"):
    w, d = f"ops/{fam}/{fam}", f"ops/{fam}/Dockerfile"
    if not __import__("os").path.isfile(w):
        continue
    text = re.sub(r"\\\n", " ", read(d))
    pins = {}
    for line in text.splitlines():
        if "pip install" in line:
            for tok in line.split("pip install", 1)[1].split():
                if tok.startswith("-") or tok.startswith("#"):
                    continue
                name, _, ver = tok.partition("==")
                if ver:
                    pins[name.lower()] = ver
    extra = {}
    for arg, pkg in (("OFFICECLI_VERSION", "officecli"), ("FASTER_WHISPER_VERSION", "faster-whisper"),
                     ("PIPER_TTS_VERSION", "piper-tts")):
        m = re.search(rf"^ARG {arg}=(\S+)", text, re.M)
        if m:
            extra[pkg] = m.group(1)
    FAMILIES.append({
        "family": fam, "wrapper": w, "dockerfile": d,
        "wrapper_sha": sha(w), "dockerfile_sha": sha(d),
        "pins": {**pins, **extra},
    })
if not FAMILIES:
    sys.exit("no toolbox families found in ops/")

instances = []
name = host = None
for line in read("ops/instances.yml").splitlines():
    s = line.strip()
    if s.startswith("- name:"):
        name = s.split(":", 1)[1].strip()
        host = None
    elif s.startswith("host:"):
        host = s.split(":", 1)[1].strip()
        if name:
            instances.append((name, host)); name = host = None
if name:
    instances.append((name, host))
if only:
    instances = [(n, h) for n, h in instances if n in only]
if not instances:
    sys.exit("no instances selected (see ops/instances.yml)")

REMOTE = f'''set +e
echo "wrapper.office=$(sha256sum /usr/local/bin/office 2>/dev/null | awk '{{print $1}}')"
echo "dockerfile.office=$(sha256sum /opt/office/Dockerfile 2>/dev/null | awk '{{print $1}}')"
office version 2>/dev/null | sed 's/^/office./'
echo "wrapper.media=$(sha256sum /usr/local/bin/media 2>/dev/null | awk '{{print $1}}')"
echo "dockerfile.media=$(sha256sum /opt/media/Dockerfile 2>/dev/null | awk '{{print $1}}')"
media version 2>/dev/null | sed 's/^/media./'
docker exec agentes-postgres-1 psql -U agentes -d agentes -tAc "select 'skill.office-files=' || version || '|' || (body like '%sudo office edit%') || '|' || (body like '%sudo office version%') || '|' || (body like '%toolbox={repo_version}%') from skills where name='office-files' limit 1" 2>/dev/null
docker exec agentes-postgres-1 psql -U agentes -d agentes -tAc "select 'skill.multimedia=' || version || '|' || (body like '%sudo media%') || '|' || (body like '%toolbox={repo_version}%') from skills where name='multimedia' limit 1" 2>/dev/null
'''

# Skills expected per instance: office-files everywhere; multimedia only where it was enabled (gsf, for Glix).
EXPECT_MULTIMEDIA = {"gsf"}

problems = []
rows = []
for name, host in instances:
    if host is None:
        problems.append(f"{name}: no host in ops/instances.yml")
        continue
    r = subprocess.run(["ssh", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", host, REMOTE],
                       capture_output=True, text=True)
    data = {}
    for line in r.stdout.splitlines():
        line = line.strip()
        if "=" in line:
            k, v = line.split("=", 1)
            data[k] = v.strip()
    if "wrapper.office" not in data:
        problems.append(f"{name} ({host}): cannot connect ({r.stderr.strip()[:120]})")
        rows.append((name, host, "?", "?", "?", "?", "?", "?"))
        continue
    cells = [name, host]
    fam_ok = True
    for fam in FAMILIES:
        f = fam["family"]
        wok = data.get(f"wrapper.{f}") == fam["wrapper_sha"]
        dok = data.get(f"dockerfile.{f}") == fam["dockerfile_sha"]
        if not wok:
            problems.append(f"{name}: /usr/local/bin/{f} differs from ops/{f}/{f}")
        if not dok:
            problems.append(f"{name}: /opt/{f}/Dockerfile differs from ops/{f}/Dockerfile")
        tb = data.get(f"{f}.toolbox", "?")
        if tb != repo_version:
            problems.append(f"{name}: {f} toolbox={tb} (repo expects {repo_version})")
        family_pins = {**fam["pins"]}
        bad = []
        for pkg, want in sorted(family_pins.items()):
            got = data.get(f"{f}.{pkg}")
            if got != want:
                bad.append(f"{pkg}:{got}≠{want}")
        if bad:
            problems.append(f"{name}: {f} package drift {'; '.join(bad)}")
        fam_ok = fam_ok and wok and dok and not bad and tb == repo_version
        if f == "office":
            cells += ["ok" if (wok and dok and not bad) else "DIFF", tb, data.get(f"{f}.officecli", "?")]
        else:
            cells += ["ok" if (wok and dok and not bad) else "DIFF", tb, data.get(f"{f}.faster-whisper", "?")]
    # skills
    office = data.get("skill.office-files", "")
    office_label, office_ok = "?", False
    if "|" in office:
        parts_o = office.split("|")
        v = parts_o[0]
        edit = parts_o[1] if len(parts_o) > 1 else ""
        ver = parts_o[2] if len(parts_o) > 2 else ""
        cur = parts_o[3] if len(parts_o) > 3 else ""
        office_ok = edit in ("t", "true") and ver in ("t", "true") and cur in ("t", "true")
        office_label = f"office-files v{v}" + ("" if office_ok else " (incomplete/outdated)")
    if not office_ok:
        problems.append(f"{name}: office-files skill missing/outdated ({office_label})")
    multi = data.get("skill.multimedia", "")
    multi_label, multi_ok, want_multi = "no", True, name in EXPECT_MULTIMEDIA
    if "|" in multi:
        parts_m = multi.split("|")
        v = parts_m[0]
        hasmedia = parts_m[1] if len(parts_m) > 1 else ""
        hasver = parts_m[2] if len(parts_m) > 2 else ""
        ok = hasmedia in ("t", "true") and hasver in ("t", "true")
        multi_label = f"multimedia v{v}" + ("" if ok else " (incomplete/outdated)")
        multi_ok = ok
    elif want_multi:
        multi_ok = False
    if want_multi and not multi_ok:
        problems.append(f"{name}: multimedia skill missing/outdated ({multi_label})")
    if not want_multi and "|" in multi:
        multi_label += " (extra)"
    cells += [office_label, multi_label]
    rows.append(tuple(cells))

w = max(len(r[0]) for r in rows) if rows else 8
print(f"{'instance':{w}}  {'host':12} {'office':7} {'ver':10} {'officecli':10} {'media':7} {'ver':10} {'whisper':9} skills")
for r in rows:
    print(f"{r[0]:{w}}  {str(r[1]):12} " + " ".join(str(x) for x in r[2:]))
if problems:
    print(f"\n{len(problems)} problem(s):")
    for p in problems:
        print(f"  ✗ {p}")
    print("\nto sync: copy ops/<family>/<family> and ops/<family>/Dockerfile to the VPS, rebuild its image if the")
    print("Dockerfile changed, install sudoers, and update the skill in agents.chat; see ops/toolbox/README.md.")
    sys.exit(1)
print(f"\nstatus ok — {len(rows)} instance(s) in sync with repo (toolbox {repo_version})")
PY
