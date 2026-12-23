# Caja multimedia (`media:1`) — audio y video para los agentes

Segunda caja de herramientas, hermana de `office` (`ops/office/README.md`). Imagen Docker efímera,
**sin red en ejecución**, con los modelos horneados en el build; se invoca con **un comando**: `media`,
a través de `sudo`.

| Área | Herramientas |
|---|---|
| Audio/video | **ffmpeg / ffprobe** (libx264, aac, libmp3lame, drawtext, concat), fuentes DejaVu/Liberation/Noto |
| Transcripción | **faster-whisper 1.2.1** (modelos `small` por defecto y `medium` opcional, int8 CPU) |
| Locución | **piper-tts 1.9.2** (voz `es_ES-davefx-medium`) |

Modelos horneados en el build (revisión de Hugging Face fijada en el `Dockerfile`):
`Systran/faster-whisper-small` (≈480 MB, por defecto) y `Systran/faster-whisper-medium` (≈1,5 GB, `--model medium`), y voz Piper `es_ES-davefx-medium` (≈60 MB). Imagen resultado: ≈5,5 GB en disco (≈2 GB de modelos).

## Los comandos que ve el agente

```sh
sudo media info <archivo> [--json]
sudo media audio cut <in> --from 00:12 --to 00:35 [--out]      (alias: audio recortar; --de/--a)
sudo media audio compress <in> [--bitrate 96k] [--mono] [--out] (alias: audio comprimir)
sudo media extract-audio <video> [--format mp3|wav] [--out]     (alias: extraer-audio)
sudo media video slideshow <img...> --audio voz.mp3 [--seconds N] [--fit-audio] [--width 1280 --height 720] [--out]
                                                                (alias: video de-imagenes; --por-imagen/--ajustar-audio/--ancho/--alto)
sudo media video compress <in> [--height 720] [--max-mb 10] [--crf 23] [--out]  (alias: video comprimir)
sudo media transcribe <audio|video> [--language es] [--model small] [--contexto "…"]  (alias: transcripcion)
sudo media subtitles <video> --srt <file.srt> [--soft] [--out]  (alias: subtitular)
sudo media voice "texto" --out voz.wav [--mp3]                  (alias: voz)
sudo media thumbnail <video> [--at 00:03] [--out]               (alias: miniatura; --en)
sudo media frames <video> [--every 30s] [--dir]                 (alias: --cada)
sudo media version
```

Detalles que importan:

- **`sudo` obligatorio**: el usuario del agente no está en el grupo docker. La regla de sudo permite
  solo `/usr/local/bin/media` (`ops/media/sudoers.d-media`), no un shell.
- **Archivos del agente**: el contenedor corre con `--user $SUDO_UID:$SUDO_GID`; lo que escribe queda
  de su dueño.
- **Trabaja en `$PWD`** (montado en `/work`); las rutas absolutas y las que salen de `/work` se
  rechazan. Los originales no se tocan: las salidas por defecto llevan sufijo (`-corte`,
  `-comprimido`, `-miniatura`, `-subtitulos`) o `--out`.
- **Límites por VPS**: `--cpus`/`--memory` se leen de `/etc/default/agentes-media` si existe
  (`MEDIA_CPUS=4 MEDIA_MEMORY=4g` en GSF; por defecto 2 CPU / 4 GB en Sivasa), `/tmp` en tmpfs de 2 GB.
- **Sin red**: `--network none` y `HF_HUB_OFFLINE=1`; no se descarga nada en ejecución.
- **OCR sigue en `office`** (`sudo office ocr`, ver `office-files`), no en esta caja.

## Instalación en una VPS

```sh
mkdir -p /opt/media && cd /opt/media
# desde el repo: Dockerfile, cli.py (y README.md)
docker build -t media:1 .
install -m 755 <repo>/ops/media/media /usr/local/bin/media
install -m 440 <repo>/ops/media/sudoers.d-media /etc/sudoers.d/media && visudo -c
# opcional por VPS:
printf 'MEDIA_CPUS=4\nMEDIA_MEMORY=4g\n' > /etc/default/agentes-media
```

Prueba mínima como usuario sin privilegios (en una carpeta cualquiera):

```sh
sudo media version
sudo media voice "Hola, esta es la lección uno." --out voz.mp3
sudo media info voz.mp3
sudo media transcribe voz.mp3
```

## Permisos y `command-policy` del fork

El fork (`packages/adapters/src/command-policy.ts`, ADR 0295) permite `sudo` solo para los ayudantes
de la caja: `office`, `informe` y **`media`**. Cualquier otro `sudo` sigue rechazado.

## Mantenimiento

| Tarea | Cómo |
|---|---|
| Actualizar versiones | Subir `FASTER_WHISPER_VERSION` / `PIPER_TTS_VERSION` en el `Dockerfile`, actualizar `package` en `ops/toolbox/inventory.yml`, subir `ops/toolbox/VERSION`, reconstruir y correr `ops/toolbox/status.sh` |
| Añadir un subcomando | Un comando nuevo en `ops/media/cli.py`, su `case`/documentación en el wrapper si es de nivel superior, entrada en el inventario y en la skill |
| Ver qué quedó instalado | `sudo media version` en la VPS; `ops/toolbox/status.sh` desde el repo |
| Espacio | La imagen ocupa ≈5,5 GB en disco (≈2 GB de modelos con `small` + `medium`); ver `docker images media:1` |

**No** instalar ffmpeg ni Python en el host para esta caja (solo el wrapper y el sudoers). La excepción
conocida es `ffmpeg`/`ffprobe` en el host que necesita la herramienta interna `review_media` de
agentes.chat: se instala con `apt` el paquete `ffmpeg` (ADR 0329), documentado aparte del wrapper.
