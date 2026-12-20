# Backups continuos (PITR) con WAL-G — activación por instancia

Cómo pasar una instancia del respaldo diario local (`/usr/local/bin/agentes-backup.sh`) al respaldo continuo
del `docker-compose.yml` oficial (`BACKUP_MODE=pitr`, WAL-G, restauración a cualquier momento). Complementa
`ops/README.md` y `ops/new-instance.md`.

**Léelo antes de**: activar PITR en una instancia, restaurar a un momento concreto, o dar de alta un cliente
nuevo (todas las instancias nuevas deben nacer con PITR).

## Qué hace y por qué

- Postgres archiva cada segmento WAL en el volumen `walspool` (`archive_mode=on` + `basic_archive`,
  `archive_timeout=60`).
- El servicio `backup` (perfil `backup`, imagen `ghcr.io/agentes-chat/backup`) empuja los WAL al bucket
  S3-compatible (`pitr/`) y toma una base backup diaria a las `BACKUP_BASE_HOUR` UTC (03 por defecto), sin
  locks. Retención: las bases de `BACKUP_RETENTION_DAYS` días (7) más una y los WAL que necesitan.
- Restauras la base como estaba en **cualquier momento** de la ventana (no solo al corte diario), con
  `backup.sh restore`.
- Es **opt-in** en el compose (v0.1.34): `BACKUP_MODE` por defecto es `dump`; PITR exige
  `BACKUP_MODE=pitr` y `POSTGRES_ARCHIVE_MODE=on` juntos, con el perfil `backup` activo y bucket configurado.
  Con archiving encendido y sin consumidor, el spool llena el disco.

## Requisitos

1. **TLS y perfil**: `COMPOSE_PROFILES` en `/opt/agentes/.env` lleva `backup` (p. ej. `https,backup`).
2. **Bucket S3-compatible privado por cliente y por instancia** (Cloudflare R2, Backblaze B2, Wasabi, AWS S3,
   MinIO…). La clave S3 necesita leer, escribir y borrar en ese bucket.
   - En R2: `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com` (región `auto`).
   - Fuera de R2: pon `S3_PROVIDER` con el nombre de rclone (`AWS`, `Minio`, `Other`…) y `S3_REGION` si aplica.
3. Archivo **local** con las claves, `600`, fuera del repo (nunca pegar secretos en chats/tickets):
   `~/agentes-local/ops/backup-s3-<instancia>.env`:

```sh
S3_ENDPOINT=https://...
S3_REGION=auto
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_BACKUP_BUCKET=agentes-backups-<cliente>
# opcionales:
# S3_PROVIDER=Other
# BACKUP_BASE_HOUR=3
# BACKUP_RETENTION_DAYS=7
# BACKUP_DISK_RATE_LIMIT=120
# BACKUP_PGP_PUBLIC_KEY='-----BEGIN PGP PUBLIC KEY BLOCK-----\n...\n-----END PGP PUBLIC KEY BLOCK-----'
# AGENTES_BACKUP_IMAGE=ghcr.io/agentes-chat/backup:latest
```

4. Opcional recomendado: **cifrado** con clave pública OpenPGP (`BACKUP_PGP_PUBLIC_KEY`), manteniendo la
   privada **fuera** del servidor y del bucket. Sin la privada no se puede restaurar. Procedimiento de
   generación en `SELF_HOSTING.md` §Backups.
5. **Imagen de backup con PITR**: la oficial `ghcr.io/agentes-chat/backup:latest` puede ir por detrás del
   código (el 2026-12-20 no traía PITR/WAL-G). Usar la imagen del fork publicada por
   `.github/workflows/brand-backup-image.yml`:
   `AGENTES_BACKUP_IMAGE=ghcr.io/auracore-sas/agentes-chat-backup:brand-<sha7>` en el archivo
   `--s3-env` (o en `/opt/agentes/.env`). El script verifica que la imagen tenga `BACKUP_MODE=pitr`
   antes de recrear Postgres.

## Activación (script)

```sh
ops/backup-pitr.sh --only sivasa --s3-env ~/agentes-local/ops/backup-s3-sivasa.env --dry-run
ops/backup-pitr.sh --only sivasa --s3-env ~/agentes-local/ops/backup-s3-sivasa.env
```

Qué hace por instancia:

1. Respaldo previo con `/usr/local/bin/agentes-backup.sh` (aborta si falla).
2. Respalda `.env` y `docker-compose.yml` con marca `-<stamp>`.
3. Copia el `docker-compose.yml` del repo (el que trae `walspool`, `archive_mode`, `basic_archive` y el
   servicio `backup` con montaje `pgdata:ro`).
4. Fusiona en `/opt/agentes/.env`: `COMPOSE_PROFILES` (+`backup`), `BACKUP_MODE=pitr`,
   `POSTGRES_ARCHIVE_MODE=on` y las claves permitidas del archivo S3.
5. `docker compose pull backup && docker compose up -d`: **recrea el contenedor de Postgres una vez**
   (entrypoint/command nuevos; el volumen `pgdata` no se toca) → unos segundos de corte. Levanta `backup`.
6. Espera `/api/health` y muestra `docker compose ps`, `archive_mode` y `backup.sh status`.

`--dry-run` muestra lo que haría sin tocar nada. `--no-backup` salta el respaldo previo (no recomendado).

## Verificación

```sh
ssh <host> 'cd /opt/agentes
  docker compose ps
  docker compose exec backup backup.sh status    # última base, último WAL subido, errores, tamaño del spool
  docker compose exec backup backup.sh list      # bases en el bucket
  docker compose exec backup backup.sh verify    # WAL-G: sin huecos en el WAL del bucket
  docker compose logs --tail=40 backup'
```

Señales de salud: `archive_mode=on`, `spool_size` no crece sin parar (si crece, los uploads fallan y los WAL
esperan en disco), `status` con fecha reciente de base y WAL.

## Restauración a un momento (drill de vez en cuando)

Con todo parado (`docker compose stop`), la base se restaura hasta un instante UTC:

```sh
docker compose run --rm backup restore --latest
docker compose run --rm backup restore --time 2026-12-20T14:05:00Z
docker compose run --rm backup restore --name <restore-point>
```

El restore mueve los archivos actuales del `pgdata` a `before-restore-<time>` en el mismo volumen, trae la
base más reciente anterior al objetivo y reproduce WAL hasta el objetivo; requiere `BACKUP_PGDATA_MODE=rw`
el tiempo del restore. Detalle completo en `SELF_HOSTING.md` §Backups. Hacer un drill sobre una base
desechable antes de confiar en él (como se hizo con el script anterior).

## Qué pasa con el script systemd local

Se puede conservar `/usr/local/bin/agentes-backup.sh` (timer diario) para archivos, `.env` y `/opt/office`
—lo que el servicio `backup` no cubre—. Si se conserva, ajustar el script para que no duplique el `pg_dump`
o dejarlo (los dumps son pequeños y baratos). Lo importante es que la base tenga PITR + copia externa.

## Drill de restauración sin tocar producción

Para comprobar el respaldo sin parar la instancia, se restaura a un proyecto Docker temporal y aislado (volúmenes
`pitrdrill_*`, sin tocar `agentes_pgdata`). Probado en GSF el 2026-12-20.

```sh
# En la VPS, como root
mkdir -p /root/pitr-drill && cd /root/pitr-drill
cp /opt/agentes/docker-compose.yml .
grep -E '^(S3_ENDPOINT|S3_REGION|S3_PROVIDER|S3_ACCESS_KEY_ID|S3_SECRET_ACCESS_KEY|S3_BACKUP_BUCKET|AGENTES_BACKUP_IMAGE)=' /opt/agentes/.env > .env
cat >> .env <<'EOF'
POSTGRES_PASSWORD=drillpass
BACKUP_MODE=pitr
BACKUP_RETENTION_DAYS=7
BACKUP_PGDATA_MODE=ro
COMPOSE_PROFILES=backup
EOF
chmod 600 .env

# Inicializar el volumen temporal y pararlo (como en un servidor nuevo)
docker compose -p pitrdrill up -d --wait postgres
docker compose -p pitrdrill stop postgres

# Restaurar desde el bucket a ese volumen temporal
BACKUP_PGDATA_MODE=rw docker compose -p pitrdrill run --rm --no-deps -T backup restore --latest

# Arrancar el postgres temporal y comprobar
docker compose -p pitrdrill up -d --wait postgres
echo "select (select count(*) from organizations), (select count(*) from users), (select count(*) from agents), (select count(*) from channels), (select count(*) from messages), (select count(*) from skills), (select count(*) from routines), (select count(*) from drizzle.__drizzle_migrations);" \
  | docker compose -p pitrdrill exec -T postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB -At'

# Limpiar SOLO lo temporal
docker compose -p pitrdrill down -v --remove-orphans
rm -rf /root/pitr-drill
```

Resultado del drill en GSF (2026-12-20): base `base_00000001000000000000001F` + WAL hasta `03:24:03Z`; el
restaurado coincidió con producción: 1 org, 5 usuarios, 2 agentes, 25 canales, 398 mensajes, 2 skills, 1 rutina,
459 migraciones. Producción siguió healthy y con su spool vacío.

## Rollback

```sh
ssh <host> 'cd /opt/agentes
  cp -p .env.bak-<stamp> .env
  cp -p docker-compose.yml.bak-<stamp> docker-compose.yml
  docker compose up -d'
```

Luego `docker compose stop backup` si el perfil `backup` quedara activo en `COMPOSE_PROFILES`. Las migraciones
ya aplicadas no se revierten; el `pgdata` es el mismo volumen.

## Instancias existentes y futuros clientes

- **GSF**: activado 2026-12-20 (bucket R2 `agentes-backups-gsf`; `AGENTES_BACKUP_IMAGE` a la imagen del
  fork; `backup.sh status` con `last_base_backup` y `last_wal_pushed`, spool vacío).
- **Sivasa**: instancia DEMO; no se activa PITR hasta que el cliente confirme (si se activa, crear su bucket
  propio y seguir este mismo runbook).
- **Cliente nuevo**: en `ops/new-instance.md` y en el alta, crear su bucket S3 privado desde el inicio y
  activar PITR antes de entregar; el backup diario local queda como respaldo complementario.
