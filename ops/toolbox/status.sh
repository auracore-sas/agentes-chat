#!/usr/bin/env bash
# Checks that every instance's office toolbox matches this repository: wrapper, Dockerfile, toolbox version,
# OfficeCLI pin, pinned Python packages and the office-files skill in agents.chat.
#
#   ops/toolbox/status.sh            every instance in ops/instances.yml
#   ops/toolbox/status.sh gsf        only the named instance(s)
#   ops/toolbox/status.sh --quiet    table only (same exit code)
#
# Exit code 0 = all in sync; 1 = drift (prints what differs).
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

QUIET=0
NAMES=()
for arg in "$@"; do
  case "$arg" in
    --quiet) QUIET=1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    -*) echo "unknown option: $arg" >&2; exit 2 ;;
    *) NAMES+=("$arg") ;;
  esac
done

python3 - "${NAMES[@]}" <<'PY'
import hashlib, re, subprocess, sys

only = sys.argv[1:]

def read(path):
    return open(path, encoding="utf-8").read()

def sha(path):
    return hashlib.sha256(read(path).encode("utf-8")).hexdigest()

repo_version = read("ops/toolbox/VERSION").strip()
expected_wrapper = sha("ops/office/office")
expected_dockerfile = sha("ops/office/Dockerfile")
dockerfile = read("ops/office/Dockerfile")

# Pins declared in the Dockerfile (pip) + OfficeCLI release.
pins = {}
for line in re.sub(r"\\\n", " ", dockerfile).splitlines():
    if "pip install" in line:
        for tok in line.split("pip install", 1)[1].split():
            if tok.startswith("-") or tok.startswith("#"):
                continue
            name, _, ver = tok.partition("==")
            if ver:
                pins[name.lower()] = ver
officecli_pin = re.search(r"^ARG OFFICECLI_VERSION=(\S+)", dockerfile, re.M)
officecli_pin = officecli_pin.group(1) if officecli_pin else ""

# Instances from ops/instances.yml (same awk-style shape as deploy.sh).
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

REMOTE = r'''set +e
echo "wrapper_sha=$(sha256sum /usr/local/bin/office 2>/dev/null | awk '{print $1}')"
echo "dockerfile_sha=$(sha256sum /opt/office/Dockerfile 2>/dev/null | awk '{print $1}')"
office version 2>/dev/null
docker exec agentes-postgres-1 psql -U agentes -d agentes -tAc "select version || '|' || (body like '%sudo office edit%') || '|' || (body like '%sudo office version%') from skills where name='office-files' limit 1" 2>/dev/null | sed 's/^/skill=/'
'''

problems = []
rows = []
for name, host in instances:
    if host is None:
        problems.append(f"{name}: no host in ops/instances.yml")
        continue
    r = subprocess.run(["ssh", "-n", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", host, REMOTE],
                       capture_output=True, text=True)
    out = r.stdout
    if r.returncode != 0 and "wrapper_sha=" not in out:
        problems.append(f"{name} ({host}): cannot connect ({r.stderr.strip()[:120]})")
        rows.append((name, host, "?", "?", "?", "?", "?", "?", "?"))
        continue
    data = {}
    for line in out.splitlines():
        line = line.strip()
        if "=" in line:
            k, v = line.split("=", 1)
            if k in ("wrapper_sha", "dockerfile_sha", "toolbox", "image", "image_id", "officecli", "skill"):
                data[k] = v.strip()
            elif re.match(r"^[a-z0-9._-]+$", k):
                data[k] = v.strip()
    wrapper_ok = data.get("wrapper_sha") == expected_wrapper
    dockerfile_ok = data.get("dockerfile_sha") == expected_dockerfile
    toolbox = data.get("toolbox", "?")
    officecli = data.get("officecli", "?")
    if not wrapper_ok:
        problems.append(f"{name}: wrapper /usr/local/bin/office differs from ops/office/office")
    if not dockerfile_ok:
        problems.append(f"{name}: /opt/office/Dockerfile differs from ops/office/Dockerfile")
    if toolbox != repo_version:
        problems.append(f"{name}: toolbox={toolbox} (repo expects {repo_version})")
    if officecli != officecli_pin:
        problems.append(f"{name}: officecli={officecli} (Dockerfile pins {officecli_pin})")
    pin_bad = []
    for pkg, want in sorted(pins.items()):
        got = data.get(pkg)
        if got != want:
            pin_bad.append(f"{pkg}:{got}≠{want}")
    if pin_bad:
        problems.append(f"{name}: package drift {'; '.join(pin_bad)}")
    skill = data.get("skill", "")
    skill_ok = False
    skill_label = "?"
    if "|" in skill:
        parts = skill.split("|")
        if len(parts) >= 3:
            ver, edit, version = parts[0], parts[1], parts[2]
            skill_ok = edit in ("t", "true") and version in ("t", "true")
            skill_label = f"v{ver} ({'edit+' if edit in ('t','true') else 'NO edit, '}{'version' if version in ('t','true') else 'NO version'})"
    if not skill_ok:
        problems.append(f"{name}: office-files skill lacks OfficeCLI/version text ({skill_label})")
    rows.append((name, host,
                 "ok" if wrapper_ok else "DIFF",
                 "ok" if dockerfile_ok else "DIFF",
                 toolbox, officecli,
                 "ok" if not pin_bad else "DIFF",
                 skill_label, data.get("image_id", "?")[:12]))

w = max(len(r[0]) for r in rows) if rows else 8
print(f"{'instance':{w}}  {'host':14} {'wrapper':8} {'docker':7} {'toolbox':11} {'officecli':10} {'pins':5} skill")
for name, host, wv, dv, tb, oc, pv, sk, img in rows:
    print(f"{name:{w}}  {str(host):14} {wv:8} {dv:7} {tb:11} {str(oc):10} {pv:5} {sk}")
if problems:
    print(f"\n{len(problems)} problem(s):")
    for p in problems:
        print(f"  ✗ {p}")
    print("\nto sync: copy ops/office/office and ops/office/Dockerfile to the VPS, rebuild office:1 if the Dockerfile")
    print("changed, and update the office-files skill in agents.chat; see ops/office/README.md.")
    sys.exit(1)
print(f"\nstatus ok — {len(rows)} instance(s) in sync with repo (toolbox {repo_version})")
PY
