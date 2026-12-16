#!/bin/sh
# Despliega UNA imagen en las instancias de ops/instances.yml (ver ops/README.md, "Desplegar un cambio de código").
#
#   ops/deploy.sh --tag <imagen:tag> --all              cada instancia del inventario, en orden
#   ops/deploy.sh --tag <imagen:tag> --only sivasa      solo esa (varias con --only a --only)
#   ops/deploy.sh --tag <imagen:tag> --only sivasa --dry-run
#   ops/deploy.sh --tag <imagen:tag> --all --no-backup
#
# Por instancia: respaldo (agentes-backup.sh), la imagen (si es local se envía por ssh; si es de un registry,
# la VPS la baja), fija AGENTES_IMAGE en /opt/agentes/.env, actualiza el bundle del runner del host si lo hay,
# recrea `agentes` y espera /api/health. Para en la primera que falle, sin tocar las siguientes.
set -eu
cd "$(dirname "$0")/.."

TAG=""
ONLY=""
ALL=0
DRY=0
BACKUP=1
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="${2:-}"; shift 2 ;;
    --only) ONLY="$ONLY ${2:-}"; shift 2 ;;
    --all) ALL=1; shift ;;
    --dry-run) DRY=1; shift ;;
    --no-backup) BACKUP=0; shift ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "opción desconocida: $1" >&2; exit 2 ;;
  esac
done
[ -n "$TAG" ] || { echo "falta --tag <imagen:tag>" >&2; exit 2; }
[ "$ALL" -eq 1 ] || [ -n "$ONLY" ] || { echo "da --all o --only <nombre>" >&2; exit 2; }

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# Una referencia con `/` viene de un registry y la VPS la baja ella misma; sin `/` es una imagen local y viaja
# por ssh (`docker save | gzip | ssh … docker load`).
case "$TAG" in
  */*) REMOTE=1 ;;
  *) REMOTE=0
     docker image inspect "$TAG" >/dev/null 2>&1 || { echo "no existe la imagen local $TAG (y no es de un registry)" >&2; exit 1; } ;;
esac

# El inventario se lee con awk (sin dependencias): una línea por instancia, "nombre host dominio".
list="${TMPDIR:-/tmp}/agentes-deploy-$$.list"
trap 'rm -f "$list"' EXIT
awk '
  /^[[:space:]]*-[[:space:]]*name:/ {
    if (n != "") print n, h, d
    n = $0; sub(/.*name:[[:space:]]*/, "", n)
    h = ""; d = ""; next
  }
  /^[[:space:]]*host:/ { h = $0; sub(/.*host:[[:space:]]*/, "", h); next }
  /^[[:space:]]*domain:/ { d = $0; sub(/.*domain:[[:space:]]*/, "", d); next }
  END { if (n != "") print n, h, d }
' ops/instances.yml | sed 's/[[:space:]]*#.*//; s/[[:space:]]*$//' > "$list"

found=$(wc -l < "$list" | tr -d ' ')
[ "$found" -gt 0 ] || { echo "ops/instances.yml no tiene instancias" >&2; exit 1; }

run=0
while read -r name host domain; do
  [ -n "$name" ] || continue
  selected=0
  [ "$ALL" -eq 1 ] && selected=1
  case " $ONLY " in *" $name "*) selected=1 ;; esac
  [ "$selected" -eq 1 ] || continue
  run=$((run + 1))

  say "$name — $host ($domain)"
  if [ "$DRY" -eq 1 ]; then
    echo "  (dry-run) respaldo=$BACKUP imagen=$TAG por=$([ "$REMOTE" -eq 1 ] && echo registry || echo ssh) → AGENTES_IMAGE en /opt/agentes/.env, up -d agentes, runner del host, espera /api/health"
    continue
  fi

  if [ "$BACKUP" -eq 1 ]; then
    out=$(ssh -n -o ConnectTimeout=15 "$host" 'test -x /usr/local/bin/agentes-backup.sh && /usr/local/bin/agentes-backup.sh' 2>&1) || {
      echo "  el respaldo falló; no se toca $name: $out" >&2
      exit 1
    }
    echo "  respaldo: $out"
  fi

  if [ "$REMOTE" -eq 1 ]; then
    echo "  bajando $TAG en la VPS…"
    ssh -n "$host" "docker pull '$TAG'" >/dev/null || { echo "  no se pudo bajar $TAG en $host" >&2; exit 1; }
  else
    echo "  enviando $TAG por ssh…"
    docker save "$TAG" | gzip -1 | ssh "$host" 'gunzip | docker load' >/dev/null || {
      echo "  no se pudo cargar $TAG en $host" >&2
      exit 1
    }
  fi

  echo "  fijando AGENTES_IMAGE y recreando agentes…"
  ssh -n "$host" "set -e
    cd /opt/agentes
    stamp=\$(date -u +%Y%m%dT%H%M%SZ)
    cp -p .env .env.bak-\$stamp
    if grep -q '^AGENTES_IMAGE=' .env; then
      sed -i 's|^AGENTES_IMAGE=.*|AGENTES_IMAGE=$TAG|' .env
    else
      echo 'AGENTES_IMAGE=$TAG' >> .env
    fi
    chmod 600 .env .env.bak-\$stamp
    docker compose up -d agentes >/dev/null
    echo \"  respaldo de .env: .env.bak-\$stamp\"
    if [ -f /opt/agentes-runner/agentes-runner.mjs ]; then
      docker compose cp agentes:/app/apps/web/dist/runner/agentes-runner.mjs /opt/agentes-runner/agentes-runner.mjs.new >/dev/null
      install -m 644 /opt/agentes-runner/agentes-runner.mjs.new /opt/agentes-runner/agentes-runner.mjs
      rm -f /opt/agentes-runner/agentes-runner.mjs.new
      systemctl restart agentes-runner
      echo '  runner del host actualizado'
    fi"

  body=""
  i=0
  while [ "$i" -lt 30 ]; do
    body=$(curl -fsS --max-time 5 "https://$domain/api/health" 2>/dev/null) && break
    body=""
    i=$((i + 1))
    sleep 2
  done
  if [ -n "$body" ]; then
    echo "  health: $body"
  else
    echo "  /api/health no respondió en $domain. Logs: ssh $host 'cd /opt/agentes && docker compose logs --tail=80 agentes'" >&2
    exit 1
  fi
done < "$list"

[ "$run" -gt 0 ] || { echo "ninguna instancia coincide con --only:$ONLY" >&2; exit 1; }
say "listo: $run instancia(s) con $TAG"
