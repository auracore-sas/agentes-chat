---
name: multimedia
description: Use when a task involves audio or video (crear un video educativo con imágenes y voz, recortar, comprimir o convertir audio/video, extraer audio, transcribir una reunión o entrevista a texto/SRT, subtitular, locución en español, miniatura o fotogramas): the `media` command builds and edits its audio and video files (media video slideshow, media audio cut|compress, media transcribe, media voice, media subtitles, media thumbnail). También para "video educativo", "recortar audio", "comprimir video", "transcripción", "subtítulos", "locución", "voz", "miniatura", "audio a mp3", "sacar el audio".
---

# Audio y video con la caja `media`

Esta computadora tiene un comando, **`media`**, para trabajar audio y video sin instalar nada. Usa
**solo `sudo media …`**: los programas (ffmpeg, transcripción, voz) viven en su caja, sin red; en el
host no están y no tienes permisos de instalar. Trabaja siempre dentro de la carpeta del archivo
(`cd` primero): `media` lee y escribe en el directorio actual y los archivos quedan con tu dueño.

Los comandos canónicos están en inglés; las palabras en español entre paréntesis son alias y funcionan
igual (`media audio recortar` = `media audio cut`, `media video de-imagenes` = `media video slideshow`).

## Reglas generales

1. **Siempre `sudo` delante** y `cd` a la carpeta del archivo antes de llamar.
2. **Mira antes de tocar**: `sudo media info <archivo>` da duración, resolución y códecs.
3. Todo sale en el mismo directorio; **conserva los originales**: los nombres por defecto agregan
   sufijos (`-corte`, `-comprimido`, `-miniatura`, `-subtitulos`), o usa `--out`.
4. Si un comando falla, **copia el error tal cual** al reportar. No reintentes con rutas absolutas ni
   intentes instalar nada.
5. **Versión de la caja**: `sudo media version` debe decir `toolbox=2026.12.5` (imprime también
   ffmpeg, whisper y piper). Si no coincide, repórtalo tal cual.
6. **Datos personales**: no transcribas ni publiques grabaciones privadas sin permiso de quien pide.

## Comandos

| Comando | Qué hace |
|---|---|
| `sudo media info <archivo> [--json]` | Duración, resolución, códecs y tamaño |
| `sudo media audio cut <in> --from 00:12 --to 00:35 [--out salida]` (alias `audio recortar`, flags `--de/--a`) | Corta un tramo exacto (re-codifica) |
| `sudo media audio compress <in> [--bitrate 96k] [--mono] [--out]` (alias `audio comprimir`) | Comprime una grabación de voz a MP3 |
| `sudo media extract-audio <video> [--format mp3\|wav] [--out]` (alias `extraer-audio`) | Saca la pista de audio de un video |
| `sudo media video slideshow <img...> --audio voz.mp3 [--seconds N] [--fit-audio] [--width 1280 --height 720] [--out video.mp4]` (alias `video de-imagenes`, `--por-imagen`, `--ajustar-audio`, `--ancho`, `--alto`) | Video a partir de imágenes (diapositivas) y una pista de audio; **con `--audio` y sin `--seconds`, reparte la duración del audio entre las imágenes** |
| `sudo media video compress <in> [--height 720] [--max-mb 10] [--crf 23] [--out]` (alias `video comprimir`, `--altura`) | Baja resolución o fija un techo de tamaño |
| `sudo media transcribe <audio\|video> [--language es] [--model small\|medium] [--contexto "texto guía"] [--text-out F] [--srt-out F]` (alias `transcripcion`, `--idioma`, `--modelo`, `--initial-prompt`) | Voz a texto: deja `nombre.txt` y `nombre.srt` (o los nombres que des con `--text-out`/`--srt-out`); avisa por stderr si hay que revisar cifras |
| `sudo media subtitles <video> --srt <archivo.srt> [--soft] [--out]` (alias `subtitular`) | Pega subtítulos (quemados por defecto; `--soft` como pista) |
| `sudo media voice "texto" --out voz.wav [--mp3]` (alias `voz`) | Locución en español con Piper |
| `sudo media thumbnail <video> [--at 00:03] [--out]` (alias `miniatura`, `--en`) | Un fotograma como JPG |
| `sudo media frames <video> [--every 30s] [--dir]` (alias `--cada`) | Fotogramas cada N segundos para revisar el video |
| `sudo media version` | Versión de la caja (`toolbox=2026.12.5`) y de sus piezas |

## Recetas

**Video educativo con diapositivas y voz**
```sh
sudo media voice "Hola, esta es la lección uno." --out voz1.mp3
sudo media info voz1.mp3                      # mira cuánto dura la voz
sudo media video slideshow p1.png p2.png p3.png --audio voz1.mp3 --out leccion.mp4
```
(Un archivo de audio grabado también sirve en `--audio`.)

**Duración y voz**: si pasas `--audio` y **no** pasas `--seconds`, cada imagen dura lo que corresponde para
cubrir el audio completo (la duración del audio se reparte entre las imágenes): ni voz cortada ni cola muda.
Si pasas `--seconds`, el video dura imágenes × `--seconds`; si la voz es más larga, la última imagen se extiende
hasta el final de la voz. Usa `sudo media info` para saber cuánto dura la voz antes de elegir.

**Recortar, comprimir y extraer**
```sh
sudo media audio cut entrevista.mp3 --from 01:20 --to 03:05
sudo media audio compress grabacion.wav --bitrate 96k --mono
sudo media extract-audio clase.mp4 --format mp3
```

**Bajar el peso de un video o sacar miniatura**
```sh
sudo media video compress clase.mp4 --height 720          # o --max-mb 10
sudo media thumbnail clase.mp4 --at 00:03
sudo media frames clase.mp4 --every 30s --dir fotos
```

**Transcribir y subtitular**
```sh
sudo media transcribe reunion.mp4 --language es           # deja reunion.txt y reunion.srt
sudo media transcribe reunion.mp4 --language es --contexto "Año 2026; cifras en números"
sudo media subtitles clase.mp4 --srt clase.srt --out clase-sub.mp4
```

## Límites

- La transcripción es voz a texto local (Whisper): la música o el ruido fuerte salen mal. **Revisa los números y
  años antes de entregar**: con `small`, un monto como «cuarenta y ocho mil setecientos» puede salir mal. La
  salida avisa por stderr que se revisen cifras.
- Modelos horneados: **`small` (por defecto, rápido)** y **`medium`** (más preciso en cifras, montos y nombres;
  más lento: piensa 2–3× `small`). Para un audio donde importan números o nombres usa `--model medium`; si sabes
  qué cifras vienen, `--contexto "Presupuesto: 48.700 dólares; año 2026"` ayuda mucho incluso con `small`. Otro
  modelo responde que no está horneado. Un audio de 10 min tarda ~2–4 min con `small` y más con `medium` según
  la CPU de la instancia.
- Para un `.xls/.docx/.pdf` o un informe usa `sudo office …` (skill `office-files`); el OCR sigue allá.
- No hay generación de imágenes ni de video con IA en esta caja; eso se evalúa aparte con el administrador.
- Si `sudo media` dice que la imagen no existe, avisa al administrador: no instales nada.
