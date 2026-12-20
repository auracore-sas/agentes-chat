#!/bin/sh
# Activa backups continuos (PITR, WAL-G) del compose de upstream en una instancia de ops/instances.yml.
# Ver el runbook: ops/backup-pitr.md.
#
#   ops/backup-pitr.sh --only sivasa --s3-env ~/agentes-local/ops/backup-s3-sivasa.env
#   ops/backup-pitr.sh --only gsf --s3-env ~/agentes-local/ops/backup-s3-gsf.env --dry-run
#
# Por instancia: respaldo previo (agentes-backup.sh), copia el docker-compose.yml del repo (respalda el actual),
# fusiona en /opt/agentes/.env las claves S3_* del archivo indicado + BACKUP_MODE=pitr + POSTGRES_ARCHIVE_MODE=on
# (+ backup en COMPOSE_PROFILES), y levanta `docker compose up -d` (recrea Postgres una vez). El archivo --s3-env
# es LOCAL, 600, fuera del repo; nunca se imprime su contenido.
set -eu
cd "$(dirname "$0")/.."

ONLY=""
S3ENV=""
DRY=0
BACKUP=1
while [ $# -gt 0 ]; do
  case "$1" in
    --only) ONLY="${2:-}"; shift 2 ;;
    --s3-env) S3ENV="${2:-}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --no-backup) BACKUP=0; shift ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "opción desconocida: $1" >&2; exit 2 ;;
  esac
done
[ -n "$ONLY" ] || { echo "falta --only <instancia>" >&2; exit 2; }
[ -n "$S3ENV" ] || { echo "falta --s3-env <archivo>" >&2; exit 2; }
[ -f "$S3ENV" ] || { echo "no existe $S3ENV" >&2; exit 1; }
[ -f docker-compose.yml ] || { echo "no está docker-compose.yml en la raíz del repo" >&2; exit 1; }

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

host=$(awk -v want="$ONLY" '
  /^[[:space:]]*-[[:space:]]*name:/ { n=$0; sub(/.*name:[[:space:]]*/, "", n); next }
  /^[[:space:]]*host:/ { h=$0; sub(/.*host:[[:space:]]*/, "", h); if (n == want) print h }
' ops/instances.yml | sed 's/[[:space:]]*#.*//; s/[[:space:]]*$//')
domain=$(awk -v want="$ONLY" '
  /^[[:space:]]*-[[:space:]]*name:/ { n=$0; sub(/.*name:[[:space:]]*/, "", n); next }
  /^[[:space:]]*domain:/ { d=$0; sub(/.*domain:[[:space:]]*/, "", d); if (n == want) print d }
' ops/instances.yml | sed 's/[[:space:]]*#.*//; s/[[:space:]]*$//')
[ -n "$host" ] || { echo "instancia no encontrada en ops/instances.yml: $ONLY" >&2; exit 1; }

# Solo se aceptan claves conocidas del backup service (sin inyectar variables arbitrarias en .env).
ALLOWED=" S3_ENDPOINT S3_REGION S3_PROVIDER S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY S3_BACKUP_BUCKET BACKUP_BASE_HOUR BACKUP_RETENTION_DAYS BACKUP_DISK_RATE_LIMIT BACKUP_PGP_PUBLIC_KEY BACKUP_AGE_RECIPIENT AGENTES_BACKUP_IMAGE BACKUP_PART_SIZE BACKUP_HOURS "
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
awk -v allowed="$ALLOWED" '
  /^[[:space:]]*(#|$)/ { next }
  {
    i = index($0, "=")
    if (i == 0) { print "línea inválida en " FILENAME ": " $0 > "/dev/stderr"; bad = 1; next }
    k = substr($0, 1, i - 1)
    if (index(allowed, " " k " ") == 0) { print "clave no permitida en " FILENAME ": " k > "/dev/stderr"; bad = 1; next }
    print
  }
  END { exit bad }
' "$S3ENV" > "$tmp"
for k in S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY S3_BACKUP_BUCKET; do
  grep -q "^$k=." "$tmp" || { echo "falta $k en $S3ENV" >&2; exit 1; }
done

perms=$(stat -c '%a' "$S3ENV" 2>/dev/null || stat -f '%Lp' "$S3ENV" 2>/dev/null || echo "")
[ "$perms" = "600" ] || echo "aviso: $S3ENV tiene permisos ${perms:-?}; debería ser 600" >&2

say "$ONLY — $host ($domain)"
profiles=$(ssh -n "$host" "cd /opt/agentes && sed -n 's/^COMPOSE_PROFILES=//p' .env | tail -1")
case ",$profiles," in
  *,backup,*) ;;
  *) if [ -n "$profiles" ]; then profiles="$profiles,backup"; else profiles="backup"; fi ;;
esac
keys=$(sed -n 's/=.*//p' "$tmp" | sort -u | tr '\n' ' ')
keys="COMPOSE_PROFILES BACKUP_MODE POSTGRES_ARCHIVE_MODE $keys"

if [ "$DRY" -eq 1 ]; then
  echo "  (dry-run) COMPOSE_PROFILES=$profiles"
  echo "  (dry-run) claves a fusionar en /opt/agentes/.env: $(printf '%s\n' $keys | tr '\n' ' ')"
  echo "  (dry-run) copiaría docker-compose.yml del repo, respaldaría .env y compose, recrearía Postgres una vez y"
  echo "  (dry-run) levantaría el servicio backup (requiere el bucket S3 indicado en $S3ENV)."
  exit 0
fi

if [ "$BACKUP" -eq 1 ]; then
  say "respaldo previo"
  out=$(ssh -n -o ConnectTimeout=15 "$host" 'test -x /usr/local/bin/agentes-backup.sh && /usr/local/bin/agentes-backup.sh' 2>&1) || {
    echo "  el respaldo previo falló; no se toca $ONLY: $out" >&2
    exit 1
  }
  echo "  $out"
fi

stamp=$(date -u +%Y%m%dT%H%M%SZ)
say "respaldando .env y docker-compose.yml actuales (.bak-$stamp)"
ssh -n "$host" "set -eu; cd /opt/agentes; cp -p .env .env.bak-$stamp; cp -p docker-compose.yml docker-compose.yml.bak-$stamp; chmod 600 .env.bak-$stamp"

say "copiando docker-compose.yml del repo (con walspool + archive_mode + backup service)"
cat docker-compose.yml | ssh "$host" "set -eu; cd /opt/agentes; cat > docker-compose.yml.new; mv docker-compose.yml.new docker-compose.yml; chmod 644 docker-compose.yml"

say "fusionando variables de backup en /opt/agentes/.env"
{
  printf 'COMPOSE_PROFILES=%s\n' "$profiles"
  printf 'BACKUP_MODE=pitr\n'
  printf 'POSTGRES_ARCHIVE_MODE=on\n'
  cat "$tmp"
} | ssh "$host" "set -eu
  cd /opt/agentes
  for k in $keys; do
    grep -v \"^\$k=\" .env > .env.tmp || true
    mv .env.tmp .env
  done
  cat >> .env
  chmod 600 .env"

say "bajando imagen de backup y verificando que soporta PITR"
ssh -n "$host" "set -eu; cd /opt/agentes; docker compose pull backup
  if ! docker compose run --rm --no-deps --entrypoint sh backup -c 'grep -q BACKUP_MODE=pitr /usr/local/bin/backup.sh'; then
    echo 'la imagen de backup no soporta PITR: fija AGENTES_BACKUP_IMAGE=ghcr.io/auracore-sas/agentes-chat-backup:brand-<sha7> (o similar) en el archivo --s3-env y reintenta; no se tocó Postgres' >&2
    exit 1
  fi"

say "levantando (recrea Postgres una vez, unos segundos de corte)"
ssh -n "$host" "set -eu; cd /opt/agentes; docker compose up -d"

say "esperando /api/health"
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
  echo "  /api/health no respondió en $domain. Logs: ssh $host 'cd /opt/agentes && docker compose logs --tail=80 agentes backup'" >&2
  exit 1
fi

say "estado"
ssh -n "$host" "cd /opt/agentes
  docker compose ps --format '{{.Service}} {{.Status}}' 2>/dev/null | head -10 || true
  echo -n 'archive_mode: '
  docker compose exec -T postgres sh -c 'psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc \"show archive_mode;\"' 2>/dev/null || echo '?'
  sleep 5
  echo 'backup status:'
  docker compose exec -T backup backup.sh status 2>&1 | head -20 || true"

say "listo: $ONLY con PITR. Rollback: restaurar .env.bak-$stamp y docker-compose.yml.bak-$stamp, docker compose up -d"
