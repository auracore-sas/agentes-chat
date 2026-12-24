# Instancia nueva en un VPS (una empresa, una instancia)

Guía probada para entregar agentes.chat a una empresa: **un VPS, una instancia, sus propios secretos**.
Todo lo de aquí se ejecutó completo en un VPS limpio (Ubuntu 26.04, 4 vCPU, 15 GiB) y se cronometró.
Tiempo total de una entrega: **35–50 minutos**, de los cuales el 80 % es descarga de imágenes y
espera de certificados.

**Placeholders** de esta guía: `<dominio>` = `agentes.empresa.com` · `<ip>` = IP del VPS ·
`<correo-soporte>` = buzón real de la empresa · `<empresa>` = nombre comercial del workspace.

> Referencia real ya en producción: la instancia de Sivasa (`sivasa.glix.work`). Esta guía se escribió
> a partir de ella; ante cualquier duda, comparar contra esa instancia.

---

## 0. Antes de tocar el servidor

| Comprobación | Cómo | Por qué |
|---|---|---|
| Registro DNS `A` → `<ip>` | `dig +short <dominio>` (sin `AAAA` si el VPS no tiene IPv6) | Let's Encrypt necesita llegar al puerto 80 |
| DNS **sin proxy** (nube gris si es Cloudflare) | Certificado final debe ser de Let's Encrypt, no de Cloudflare | Con proxy: bucle de redirección, corte a 100 MB de subida y `TRUSTED_PROXIES` |
| Puertos 80 y 443 libres | `ss -ltn` | Caddy los necesita |
| Acceso SSH como root | `ssh root@<ip>` | El computador de los agentes crea usuarios y un servicio systemd |
| Tamaño | mínimo 2 vCPU / 4 GiB / 20 GB; recomendado 4 vCPU / 8–16 GiB | Contenedores + computadores de agentes con navegador (0,6–1 GB por agente) |

Decisión previa del cliente: **correo** (`MILLIONSEND_API_KEY` + `EMAIL_FROM`, o `SMTP_URL` + `EMAIL_FROM`).
Sin correo no hay invitaciones ni reseteo de contraseña. Se puede añadir después.

---

## 1. Preparar el servidor (~2 minutos)

```sh
ssh root@<ip> 'bash -s' <<'EOS'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -y -qq -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold"
apt-get install -y -qq curl ca-certificates ufw jq git htop unattended-upgrades python3-bs4 python3-lxml
# python3-bs4 y python3-lxml: kit de parseo web para el terminal de los agentes (ruta del sistema, visible para
# todos los usuarios de agentes; sin pip en el host lo instala root una vez)

# swap: sin esto, un pico de los contenedores mata procesos por OOM
if ! swapon --show | grep -q swap; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-swap.conf && sysctl -q -p /etc/sysctl.d/99-swap.conf
fi

# firewall: solo SSH y HTTP(S)
ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null
ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable

# Docker
command -v docker >/dev/null || { curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh; }
systemctl enable --now docker >/dev/null 2>&1
docker --version; docker compose version
swapon --show; ufw status | head -6
EOS
```

Compose debe ser **2.23.1 o superior** (el `docker-compose.yml` lo exige).

---

## 2. Instalar (primera pasada, ~6–8 minutos)

El setup se ejecuta **dos veces**: la primera arranca la instancia en privado y se detiene esperando al
propietario; la segunda activa HTTPS y registra el computador de los agentes. Es a propósito: nadie debe
poder reclamar la instalación antes que su dueño.

```sh
ssh root@<ip> 'curl -fsSLo /tmp/install.sh https://agentes.chat/install &&
  sh /tmp/install.sh --yes --dir /opt/agentes \
    --network domain --domain <dominio> \
    --email skip --computer yes --requirements none --telemetry off --json < /dev/null'
```

Qué significa cada opción (y cómo cambiarla después):

| Opción | Efecto | Cambiar después |
|---|---|---|
| `--dir /opt/agentes` | Dónde vive la instancia | Mover carpeta + servicios |
| `--network domain` | HTTPS público con Caddy | Repetir el setup con `--network local` o `tailscale` |
| `--domain <dominio>` | Nombre del certificado | Editar `DOMAIN` + `PUBLIC_URL` y repetir |
| `--email skip` | Sin correo: sin invitaciones ni reset | Añadir `MILLIONSEND_API_KEY`+`EMAIL_FROM` o `SMTP_URL` y `docker compose up -d` |
| `--computer yes` | El VPS es el computador de los agentes (usuario `agentes`, servicio `agentes-runner`, `agent-browser`) | Settings › Devices, o `--computer no` |
| `--requirements none` | No instala los CLI de Claude Code y Codex | Instalarlos en `/home/agentes` e iniciar sesión con el plan del cliente |
| `--telemetry off` | No envía estadísticas a agentes.chat | `TELEMETRY=on` + `docker compose up -d` |

**Salida esperada:** `{"ok": true, "network": "domain", "stage": "owner", "url": "http://localhost:3000", …}`
y tres pasos siguientes que hay que ejecutar tal cual. Si en lugar de `stage: owner` aparece
`"ok": false`, el campo `check` y su `fix` dicen exactamente qué falta.

El setup escribe `/opt/agentes/.env` con `AGENTES_SECRET`, `POSTGRES_PASSWORD`, `DOMAIN`, `PUBLIC_URL`,
`HOST_COMPUTER_TOKEN` y `TELEMETRY` (permisos de solo el dueño).

---

## 3. Crear el propietario (lo hace una persona, ~3 minutos)

Desde el portátil de quien va a ser dueño de la instalación:

```sh
ssh -N -L 3000:localhost:3000 root@<ip>
# abrir http://localhost:3000 y registrar la cuenta: la primera es la propietaria
```

- **El puerto 3000 local debe estar libre.** Si está ocupado (otra instancia en desarrollo), liberar el
  puerto antes; no sirve usar otro puerto, porque `PUBLIC_URL` es `http://localhost:3000` hasta que la
  segunda pasada active HTTPS.
- El registro es con **correo y contraseña**: no hay proveedores sociales activos por defecto. Si la
  instancia ya tiene correo saliente configurado, el setup mandará un enlace de verificación; sin correo,
  el registro funciona sin verificar y el enlace se escribe en el log del servidor.
- Cerrar el túnel al terminar (`Ctrl-C`). Si se deja abierto en segundo plano, **matar por PID**, nunca con
  `pkill -f` usando un patrón que aparezca en el propio comando.

---

## 4. Activar HTTPS y el computador de los agentes (segunda pasada, ~2 minutos)

```sh
ssh root@<ip> 'sh /tmp/install.sh --yes --dir /opt/agentes \
  --network domain --domain <dominio> \
  --email skip --computer yes --requirements none --telemetry off --json < /dev/null'
```

Salida esperada: `"ok": true`, `"url": "https://<dominio>"`, `"ownerExists": true`, `"computer": "on"`,
`"requirements": []` y el código QR / app link para el móvil.

Ese mismo comando es el que se repite **después de cualquier cambio de `.env`** (es idempotente), o
simplemente `cd /opt/agentes && docker compose up -d`.

---

## 5. Marca de nivel A (sin compilar, ~5 minutos)

Todo lo que se puede personalizar sin construir una imagen propia. Cada cambio en `.env` se aplica con
`docker compose up -d agentes` y cuesta **~4 segundos** de corte (Caddy muestra su página de "vuelvo
enseguida").

**En la app** (Ajustes, con la cuenta propietaria):

| Ajuste | Dónde | Notas |
|---|---|---|
| Nombre del workspace | Ajustes › General | Es el nombre de la empresa |
| Color de acento | Ajustes › General | `#rrggbb`; el producto deriva la paleta clara/oscura |
| Logo | Ajustes › General › Workspace logo | JPEG/PNG/WebP hasta 2 MB, cuadrado ≥512 px; se guardan sin metadatos |

**En `/opt/agentes/.env`:**

```sh
FEEDBACK_RELAY=false                       # sin formulario de feedback hacia agentes.chat
TELEMETRY=off                              # sin estadísticas de uso
SUPPORT_EMAIL=<correo-soporte>             # a dónde escribe alguien bloqueado o suspendido
PRIVACY_URL=https://privacy.<dominio-empresa>
TERMS_URL=https://terms.<dominio-empresa>  # solo se muestra si PRIVACY_URL también está
```

Verificación pública, sin sesión (es el endpoint que alimenta la pantalla de inicio de sesión):

```sh
curl -s https://<dominio>/api/app/auth-config | tr ',' '\n' | grep -E "termsUrl|privacyUrl|supportEmail|feedback"
```

Debe devolver los cuatro valores y `"feedback":false`. **Los enlaces legales existen antes que el sitio
legal**: publicar `privacy.*` y `terms.*` cuanto antes, o quitar las variables hasta que existan.

---

## 6. Backups (una vez, ~1 minuto, luego automático)

```sh
ssh root@<ip> 'bash -s' <<'EOS'
set -euo pipefail
install -d -m 700 /opt/agentes/backups
cat > /usr/local/bin/agentes-backup.sh <<'SCRIPT'
#!/bin/bash
# Base de datos, archivos y .env (con AGENTES_SECRET: sin él no se descifran las claves guardadas).
set -euo pipefail
DIR=/opt/agentes
DEST=${BACKUP_DIR:-/opt/agentes/backups}
KEEP=${BACKUP_KEEP:-7}
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
install -d -m 700 "$DEST"
cd "$DIR"
docker compose exec -T postgres pg_dump -U agentes -d agentes -Fc > "$DEST/db-$STAMP.dump"
docker compose exec -T agentes tar czf - -C /data/files . > "$DEST/files-$STAMP.tar.gz"
# 3. Configuración y secretos
install -m 600 "$DIR/.env" "$DEST/env-$STAMP"
# 4. Caja de oficina: Dockerfile, toolkit, marca (brand/) e informes estándar (reports/)
if [ -d /opt/office ]; then
  tar czf "$DEST/office-$STAMP.tar.gz" -C /opt office
  chmod 600 "$DEST/office-$STAMP.tar.gz"
fi
chmod 600 "$DEST"/db-* "$DEST"/files-* "$DEST"/env-* 2>/dev/null || true
find "$DEST" -maxdepth 1 -type f -mtime +"$KEEP" -delete
echo "ok $(date -u +%FT%TZ) db=$(stat -c%s "$DEST/db-$STAMP.dump")B files=$(stat -c%s "$DEST/files-$STAMP.tar.gz")B"
SCRIPT
chmod 700 /usr/local/bin/agentes-backup.sh

cat > /etc/systemd/system/agentes-backup.service <<'UNIT'
[Unit]
Description=agentes.chat backup (Postgres dump + files + .env)
After=docker.service
Requires=docker.service
[Service]
Type=oneshot
ExecStart=/usr/local/bin/agentes-backup.sh
Nice=10
IOSchedulingClass=idle
UNIT

cat > /etc/systemd/system/agentes-backup.timer <<'UNIT'
[Unit]
Description=agentes.chat daily backup
[Timer]
OnCalendar=*-*-* 03:30:00 UTC
Persistent=true
RandomizedDelaySec=300
[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload && systemctl enable --now agentes-backup.timer
/usr/local/bin/agentes-backup.sh
EOS
```

**Probar la restauración** (obligatorio antes de entregar; unos segundos, sobre una base desechable):

```sh
ssh root@<ip> 'cd /opt/agentes &&
  docker compose exec -T postgres sh -c "dropdb -U agentes --if-exists agentes_restore_test && createdb -U agentes agentes_restore_test" &&
  docker compose exec -T postgres sh -c "pg_restore -U agentes -d agentes_restore_test --no-owner --no-privileges" < backups/db-*.dump &&
  docker compose exec -T postgres psql -U agentes -d agentes_restore_test -tAc "select (select count(*) from users), (select count(*) from organizations), (select count(*) from channels)" &&
  docker compose exec -T postgres dropdb -U agentes agentes_restore_test'
```

Los números deben coincidir con la instancia. Si no hay bucket de la empresa, **el backup local no es una
copia de seguridad**: se pierde con el VPS. Ofrecer S3 (perfil `backup` del compose) o copiar
`/opt/agentes/backups` fuera del servidor.

---

## 7. Herramientas de oficina para los agentes (opcional, ~10 minutos)

Lo que el agente **no** puede hacer solo: instalar librerías (no tiene root ni `pip`, y Ubuntu bloquea
`pip install` en el sistema con PEP 668). Las herramientas van en **una imagen Docker** y se invocan con
un comando. Detalle completo, comandos y mantenimiento: **`ops/office/README.md`**.

```sh
# 1. Contexto de construcción: el Dockerfile del repo + el generador de informes del operador
mkdir -p /opt/office && cd /opt/office
cp <repo>/ops/office/Dockerfile .
scp -r ~/.agents/skills/informe-gerencial ./toolkit        # desde el portátil del operador
cp <repo>/ops/office/report.py ./toolkit/bin/report.py     # renderizador de informes estándar

# 2. Imagen (2,36 GB: LibreOffice, pandoc, OCR, DuckDB, WeasyPrint, matplotlib)
docker build -t office:1 .

# 3. Comando y permiso acotado (los agentes no están en el grupo docker: eso equivale a root)
install -m 755 <repo>/ops/office/office /usr/local/bin/office
printf '#!/bin/sh\nexec /usr/local/bin/office report "$@"\n' > /usr/local/bin/informe
chmod 755 /usr/local/bin/informe
install -m 440 <repo>/ops/office/sudoers.d-office /etc/sudoers.d/office
visudo -c

# 4. Marca e informes estándar: de root y en solo lectura para los agentes (ops/reports.md)
install -d -m 755 -o root -g root /opt/office/brand /opt/office/reports
# copiar ahí brand.yml + logo y las carpetas de informe (sales/, purchasing/…); nunca en la
# carpeta compartida del runner (es group-writable por los agentes) ni en el home de un agente
```

Comandos canónicos en inglés —`report` (PDF gerencial), `metrics`, `audit`, `sql` (DuckDB sobre la hoja),
`csv`, `convert` (LibreOffice), `text`, `pdf merge|split`, `ocr` (español+inglés)— con alias en español
`informe`, `metricas`, `auditar`, `convertir`, `texto` (norma en `ops/toolbox/README.md` §13).

Prueba obligatoria antes de entregar (usuario sin privilegios, archivos que quedan **suyos**):

```sh
useradd -m test-oficina && cp prueba.xlsx /home/test-oficina/
sudo -u test-oficina bash -lc 'cd ~ && sudo office report prueba.xlsx --out informes'
ls -l ~test-oficina/informes          # el PDF debe ser del usuario, no de root
userdel -r test-oficina
```

> El fallo más común: crear el directorio de salida como root. El contenedor corre con el UID del que
> llama, pero una carpeta ya creada por root en su home lo deja sin permiso de escritura.

**Y decírselo al agente** en sus instrucciones, o improvisará con los números. La línea está en
`ops/office/README.md`.

## 8. Verificación de entrega (checklist)

| Comprobación | Comando | Esperado |
|---|---|---|
| Salud pública | `curl -s https://<dominio>/api/health` | `{"status":"ok", …,"database":"ok"}` |
| Certificado | `echo \| openssl s_client -connect <dominio>:443 -servername <dominio> 2>/dev/null \| openssl x509 -noout -issuer -dates` | emisor Let's Encrypt, fechas vigentes |
| http → https | `curl -o /dev/null -w '%{http_code} %{redirect_url}\n' http://<dominio>/` | `308 https://<dominio>/` |
| Contenedores | `cd /opt/agentes && docker compose ps` | `agentes` (healthy), `postgres` (healthy), `caddy` (up) |
| App no expuesta | `ss -ltnp \| grep 3000` | solo `127.0.0.1:3000` |
| Computador de los agentes | `systemctl is-active agentes-runner` y `docker compose exec -T postgres psql -U agentes -d agentes -tAc "select name, online from machines"` | `active` y `online = t` |
| Registro cerrado | `curl -s https://<dominio>/api/app/auth-config \| grep -o '"allowSignup":[^,]*'` | `false` o ausente (solo por invitación) |
| Sin feedback | ídem | `"feedback":false` |
| Backups | `systemctl list-timers agentes-backup.timer` | próxima ejecución programada |
| Herramientas de oficina (si se instalan) | `sudo office report prueba.xlsx --out informes` con un usuario sin privilegios | PDF de 6 páginas, propiedad del usuario |
| Firewall | `ufw status` | 22, 80, 443 |
| Disco | `df -h /` | < 80 % usado |

---

## 9. Reglas de secretos (la parte que no se puede repetir mal)

Cada instancia es un mundo. **Nunca** copiar `.env` de una empresa a otra.

| Elemento | Regla |
|---|---|
| `AGENTES_SECRET` | Único por instancia. Firma sesiones y cifra las claves de proveedores: compartirlo encadena el riesgo de todas las instancias |
| `POSTGRES_PASSWORD`, `HOST_COMPUTER_TOKEN` | Únicos por instancia (los genera el setup) |
| Dominio y certificado | Propios; Caddy los emite y renueva solo |
| Backups | Propios, y en el destino que decida esa empresa |
| Correo (`EMAIL_FROM`) | Propio del dominio de esa empresa, para no caer en spam |

Tampoco se comparte **una VPS** entre empresas: el computador de los agentes ejecuta comandos como
usuarios del sistema y ve los archivos de sus agentes. Aislamiento = máquina separada.

---

## 10. Ajustes por `docker-compose.override.yml`

Editar `docker-compose.yml` está prohibido en la práctica: **las actualizaciones lo reescriben**. Para
cualquier ajuste persistente del compose (hostnames extra, límites de memoria, un worker) usar
`/opt/agentes/docker-compose.override.yml`, que Compose fusiona solo y que las actualizaciones no tocan.

Ejemplo, un segundo proceso de trabajos cuando las rutinas se acumulan: copiar el servicio `agentes-worker`
que documenta `SELF_HOSTING.md` (misma imagen, `SERVER_ROLE=worker`, `RUN_MIGRATIONS_ON_BOOT=false`).

---

## 11. Actualizar una instancia existente

Desde la máquina que despliega (runbook completo en `ops/deploy.md`): añadir la empresa a `ops/instances.yml` si
aún no está y desplegar el tag que toque:

```sh
ops/deploy.sh --tag ghcr.io/auracore-sas/agentes-chat:brand-<sha7> --only <empresa>
```

El script respalda (`agentes-backup.sh`), baja la imagen del registry, fija `AGENTES_IMAGE` (dejando
`.env.bak-<fecha>`), actualiza el runner del host, recrea `agentes` y espera `/api/health`. Para hacerlo a mano en
una VPS concreta:

```sh
ssh root@<ip> 'cd /opt/agentes &&
  /usr/local/bin/agentes-backup.sh &&            # backup antes de nada
  docker pull ghcr.io/auracore-sas/agentes-chat:brand-<sha7> &&
  sed -i "s|^AGENTES_IMAGE=.*|AGENTES_IMAGE=ghcr.io/auracore-sas/agentes-chat:brand-<sha7>|" .env &&
  docker compose up -d agentes'                  # las migraciones corren al arrancar
```

- Las migraciones son **compatibles con el release anterior** (conviven durante el despliegue), así que no
  hay ventana de "base adelantada".
- En producción se fija `AGENTES_IMAGE` a una etiqueta inmutable de nuestro registry (nunca `latest`, nunca la
  imagen oficial `ghcr.io/agentes-chat/agentes`).
- Si algo falla: `docker compose logs -f agentes` y volver a la etiqueta anterior en `.env` (o `.env.bak-<fecha>`).

---

## 12. Trampas conocidas (todas nos pasaron)

| Síntoma | Causa | Solución |
|---|---|---|
| `Host key verification failed` | VPS recreada: host keys nuevas | Confirmar con el proveedor y `ssh-keygen -f ~/.ssh/known_hosts -R <ip>` |
| El registro dice "Invalid origin" o no guarda | Se abrió por una dirección distinta de `PUBLIC_URL` | Usar `PUBLIC_URL`, o añadir la otra a `EXTRA_TRUSTED_ORIGINS` |
| Bucle de redirecciones | Cloudflare con proxy ("Flexible") | Nube gris mientras Caddy use Let's Encrypt |
| Subidas grandes fallan de a 100 MB | Proxy intermedio (Cloudflare) | Nube gris, o plan que permita más |
| Todos los usuarios con la misma IP | Proxy delante sin `TRUSTED_PROXIES` | Listar los rangos del proxy en `.env` |
| `docker compose -f /opt/agentes/docker-compose.yml …` falla por variables vacías | Compose no leyó el `.env` (otro cwd) | `cd /opt/agentes` antes de cualquier comando |
| Se mata la propia sesión SSH | `pkill -f` con un patrón que aparece en el comando | Matar por PID: `ss -ltnpH "sport = :3000"` |
| El logo da 401 al abrirlo con curl | Es correcto: se sirve con sesión | Comprobar en la app |
| El enlace legal no lleva a ningún sitio | `privacy.*` / `terms.*` sin publicar | Publicar el sitio o quitar las variables |
| La PWA sigue con el nombre viejo | Android cachea el manifiesto al instalar | Desinstalar y reinstalar la PWA |
| El nombre de la app Android no cambia | El label está compilado en el APK | Solo cambia con una app propia (ver `ops/` y `TRADEMARKS.md`) |

---

## 13. Lo que queda pendiente por decisión del cliente

| Tema | Qué falta | Coste |
|---|---|---|
| Correo | `MILLIONSEND_API_KEY` + `EMAIL_FROM` (o `SMTP_URL`) | 10 min; sin esto no hay invitaciones ni reset |
| Modelo | Clave del proveedor en Ajustes › AI and usage (por organización) | 2 min por proveedor |
| CLI Claude Code / Codex | Instalar en `/home/agentes` e iniciar sesión con el plan del cliente | 10 min |
| Herramientas de oficina | Imagen `office:1` + `/usr/local/bin/office` + regla de sudo (`ops/office/README.md`) | 10 min + 2,36 GB |
| Voz (transcripción local) | Perfil `speech` en `COMPOSE_PROFILES`, ~1 GB y 4 GB de RAM | 15 min |
| Dominio definitivo | Apuntar el DNS y repetir el setup con el nuevo `--domain` | 10 min, sin perder datos |
| Marca dentro del producto (nombre "agentes.chat" en la interfaz) | Imagen propia con `packages/brand` (nivel B) | Build + registry, ver `ops/README.md` |

Antes de entregar, confirmar con el cliente qué correo usará para invitaciones: es lo que convierte una
instancia en un equipo.
