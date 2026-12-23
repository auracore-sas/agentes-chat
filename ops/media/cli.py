#!/usr/bin/env python3
"""media — multimedia toolbox CLI (runs inside the media:1 container, see ops/media/README.md).

Canonical subcommands are English; the Spanish names are aliases. No network: models are baked in.
Inputs and outputs live under /work (the agent's current folder). Temp files stay in /tmp.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

WORK = Path("/work").resolve()
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "/opt/models/whisper-small")
PIPER_MODEL = os.environ.get("PIPER_MODEL", "/opt/models/piper/es_ES-davefx-medium.onnx")
PIPER_CONFIG = os.environ.get("PIPER_CONFIG", PIPER_MODEL + ".json")


class MediaError(Exception):
    pass


def fail(message, code=1):
    print(f"media: {message}", file=sys.stderr)
    sys.exit(code)


def safe_in(path: str) -> Path:
    if not path:
        raise MediaError("falta el archivo de entrada")
    p = Path(path)
    if p.is_absolute():
        raise MediaError(f"ruta absoluta no permitida: {path} (usa una ruta relativa a la carpeta actual)")
    q = (WORK / p).resolve()
    if q != WORK and WORK not in q.parents:
        raise MediaError(f"ruta fuera de la carpeta de trabajo: {path}")
    if not q.is_file():
        raise MediaError(f"no existe el archivo: {path}")
    return q


def safe_out(path: str) -> Path:
    p = Path(path)
    if p.is_absolute():
        raise MediaError(f"ruta absoluta no permitida: {path}")
    q = (WORK / p).resolve()
    if q != WORK and WORK not in q.parents:
        raise MediaError(f"ruta fuera de la carpeta de trabajo: {path}")
    q.parent.mkdir(parents=True, exist_ok=True)
    return q


def rel(path: Path) -> str:
    try:
        return str(path.relative_to(WORK))
    except ValueError:
        return str(path)


def parse_time(value: str) -> float:
    s = str(value).strip()
    if re.fullmatch(r"\d+(\.\d+)?", s):
        return float(s)
    parts = s.split(":")
    if not all(re.fullmatch(r"\d+(\.\d+)?", p) for p in parts) or len(parts) > 3:
        raise MediaError(f"tiempo inválido: {value} (usa segundos o mm:ss o hh:mm:ss)")
    total = 0.0
    for p in parts:
        total = total * 60 + float(p)
    return total


def parse_duration(value: str) -> float:
    s = str(value).strip().lower()
    if s.endswith("ms"):
        return float(s[:-2]) / 1000
    if s.endswith("s"):
        return float(s[:-1])
    if s.endswith("m"):
        return float(s[:-1]) * 60
    return float(s)


def run(cmd, stdin_text=None):
    p = subprocess.run(cmd, input=stdin_text, text=True, capture_output=True)
    if p.returncode != 0:
        detail = (p.stderr or p.stdout or "").strip().splitlines()[-6:]
        raise MediaError("falló el comando: " + " ".join(str(c) for c in cmd[:3]) + ("\n" + "\n".join(detail) if detail else ""))
    return p.stdout


def probe(path: Path) -> dict:
    out = run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)])
    return json.loads(out)


def duration_of(info: dict) -> float:
    try:
        return float(info.get("format", {}).get("duration") or 0)
    except (TypeError, ValueError):
        return 0.0


def codec_args(ext: str, bitrate: str = "128k") -> list:
    ext = ext.lower().lstrip(".")
    if ext == "mp3":
        return ["-c:a", "libmp3lame", "-b:a", bitrate]
    if ext == "wav":
        return ["-c:a", "pcm_s16le"]
    if ext in ("m4a", "aac"):
        return ["-c:a", "aac", "-b:a", bitrate]
    if ext == "ogg":
        return ["-c:a", "libvorbis", "-b:a", bitrate]
    if ext == "flac":
        return ["-c:a", "flac"]
    return ["-c:a", "aac", "-b:a", bitrate]


def srt_time(seconds: float) -> str:
    ms = int(round(max(0.0, seconds) * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


# ── commands ─────────────────────────────────────────────────────────────────

def cmd_info(args):
    path = safe_in(args.file)
    info = probe(path)
    if args.json:
        print(json.dumps(info, indent=2, ensure_ascii=False))
        return
    dur = duration_of(info)
    size = path.stat().st_size
    print(f"archivo: {rel(path)}")
    print(f"duración: {dur:.1f} s")
    print(f"tamaño: {size / 1024 / 1024:.2f} MB ({size} bytes)")
    for s in info.get("streams", []):
        kind = s.get("codec_type")
        if kind == "video":
            print(f"video: {s.get('codec_name')} {s.get('width')}x{s.get('height')} {s.get('r_frame_rate')} fps")
        elif kind == "audio":
            print(f"audio: {s.get('codec_name')} {s.get('sample_rate')} Hz {s.get('channels')} canal(es)")
    if not any(s.get("codec_type") == "video" for s in info.get("streams", [])):
        print("video: (sin pista de video)")


def cmd_audio_cut(args):
    src = safe_in(args.file)
    start, end = parse_time(args.start), parse_time(args.end)
    if end <= start:
        raise MediaError("--to/--a debe ser mayor que --from/--de")
    out = safe_out(args.out or f"{src.stem}-corte{src.suffix or '.mp3'}")
    if out == src:
        raise MediaError("la salida no puede pisar la entrada")
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(src), *codec_args(out.suffix), str(out)])
    print(rel(out))


def cmd_audio_compress(args):
    src = safe_in(args.file)
    out = safe_out(args.out or f"{src.stem}-comprimido.mp3")
    if out == src:
        raise MediaError("la salida no puede pisar la entrada")
    extra = ["-ac", "1"] if args.mono else []
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vn", "-c:a", "libmp3lame", "-b:a", args.bitrate, *extra, str(out)])
    print(rel(out))


def cmd_extract_audio(args):
    src = safe_in(args.file)
    fmt = args.format.lower().lstrip(".")
    if fmt not in ("mp3", "wav", "m4a", "aac", "ogg", "flac"):
        raise MediaError("--format/--formato debe ser mp3, wav, m4a, aac, ogg o flac")
    out = safe_out(args.out or f"{src.stem}.{fmt}")
    if out == src:
        raise MediaError("la salida no puede pisar la entrada")
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vn", *codec_args(fmt), str(out)])
    print(rel(out))


def cmd_video_slideshow(args):
    if args.dir:
        folder = safe_in_dir(args.dir)
        imgs = sorted([p for p in folder.iterdir() if p.suffix.lower() in (".png", ".jpg", ".jpeg", ".bmp", ".webp")])
    else:
        imgs = [safe_in(img) for img in args.images]
    if not imgs:
        raise MediaError("no hay imágenes (pasa imágenes o --dir <carpeta>)")
    audio = safe_in(args.audio) if args.audio else None
    if args.fit_audio and not audio:
        raise MediaError("--fit-audio/--ajustar-audio necesita --audio")
    sec_arg = parse_duration(args.seconds) if args.seconds is not None else None
    if sec_arg is not None and sec_arg <= 0:
        raise MediaError("--seconds/--por-imagen debe ser > 0")
    audio_dur = duration_of(probe(audio)) if audio else 0.0
    n = len(imgs)
    if audio and audio_dur > 0 and (args.fit_audio or sec_arg is None):
        # Reparte la duración real del audio entre las imágenes: ni voz cortada ni cola muda.
        durations = [audio_dur / n] * n
        total = audio_dur
    else:
        base = sec_arg if sec_arg is not None else 5.0
        durations = [base] * n
        total = base * n
        if audio and audio_dur > total:
            # Con --seconds explícito más corto que la voz, la última imagen cubre el resto.
            durations[-1] += audio_dur - total
            total = audio_dur
    if any(d <= 0.02 for d in durations):
        raise MediaError("duración por imagen demasiado corta")
    out = safe_out(args.out or "video.mp4")
    w, h = args.width, args.height
    cmd = ["ffmpeg", "-y", "-v", "error"]
    for img, dur in zip(imgs, durations):
        cmd += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(img)]
    if audio:
        cmd += ["-i", str(audio)]
    parts = []
    for i in range(n):
        parts.append(
            f"[{i}:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1[v{i}]"
        )
    labels = "".join(f"[v{i}]" for i in range(n))
    parts.append(f"{labels}concat=n={n}:v=1:a=0[v]")
    cmd += ["-filter_complex", ";".join(parts), "-map", "[v]"]
    if audio:
        cmd += ["-map", f"{n}:a", "-c:a", "aac", "-b:a", "128k"]
    else:
        cmd += ["-an"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p", "-r", "30", "-t", f"{total:.3f}", str(out)]
    run(cmd)
    print(rel(out))

def safe_in_dir(path: str) -> Path:
    p = Path(path)
    if p.is_absolute():
        raise MediaError(f"ruta absoluta no permitida: {path}")
    q = (WORK / p).resolve()
    if q != WORK and WORK not in q.parents:
        raise MediaError(f"ruta fuera de la carpeta de trabajo: {path}")
    if not q.is_dir():
        raise MediaError(f"no existe la carpeta: {path}")
    return q


def cmd_video_compress(args):
    src = safe_in(args.file)
    out = safe_out(args.out or f"{src.stem}-comprimido.mp4")
    if out == src:
        raise MediaError("la salida no puede pisar la entrada")
    info = probe(src)
    dur = duration_of(info)
    vf = f"scale=-2:{args.height}" if args.height else None
    if args.max_mb:
        if dur <= 0:
            raise MediaError("no se pudo leer la duración del video para --max-mb")
        kbps = max(100.0, args.max_mb * 8192.0 / dur - 96.0)
        passlog = "/tmp/ffmpeg2pass"
        base = ["-vf", vf] if vf else []
        common = [*base, "-c:v", "libx264", "-preset", "medium", "-b:v", f"{kbps:.0f}k", "-passlogfile", passlog, "-c:a", "aac", "-b:a", "96k"]
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), *common, "-pass", "1", "-an", "-f", "mp4", "/dev/null"])
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), *common, "-pass", "2", str(out)])
    else:
        cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(src)]
        if vf:
            cmd += ["-vf", vf]
        cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", str(args.crf), "-c:a", "aac", "-b:a", "96k", str(out)]
        run(cmd)
    print(rel(out))


def cmd_transcribe(args):
    src = safe_in(args.file)
    language = (args.language or "es").strip().lower()
    if language in ("auto", "", "none"):
        language = None
    model_name = (args.model or "small").strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]*", model_name):
        raise MediaError(f"modelo inválido: {model_name}")
    model_path = Path("/opt/models") / f"whisper-{model_name}"
    if not model_path.is_dir():
        baked = sorted(p.name.removeprefix("whisper-") for p in Path("/opt/models").glob("whisper-*") if p.is_dir())
        raise MediaError(f"el modelo '{model_name}' no está horneado en esta caja (disponibles: {', '.join(baked) or 'ninguno'})")
    import numpy as np
    from faster_whisper import WhisperModel

    # Decode with our pinned ffmpeg to mono 16 kHz PCM: avoids PyAV version drift in faster-whisper's decode_audio.
    raw = "/tmp/whisper-audio.raw"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", raw])
    audio = np.fromfile(raw, dtype=np.int16).astype(np.float32) / 32768.0
    model = WhisperModel(str(model_path), device="cpu", compute_type="int8")
    prompt = (args.initial_prompt or "").strip() or None
    segments, info = model.transcribe(audio, language=language, vad_filter=True, word_timestamps=True, initial_prompt=prompt)
    txt_lines, srt_lines = [], []
    for i, seg in enumerate(segments, 1):
        text = (seg.text or "").strip()
        txt_lines.append(text)
        srt_lines += [str(i), f"{srt_time(seg.start)} --> {srt_time(seg.end)}", text, ""]
    txt = safe_out(args.text_out or f"{src.stem}.txt")
    srt = safe_out(args.srt_out or f"{src.stem}.srt")
    txt.write_text("\n".join(txt_lines) + "\n", encoding="utf-8")
    srt.write_text("\n".join(srt_lines), encoding="utf-8")
    print(rel(txt))
    print(rel(srt))
    print("media: aviso: revisa números y años en la transcripción: el modelo puede cambiar cifras dichas en palabras.", file=sys.stderr)

def cmd_subtitles(args):
    src = safe_in(args.file)
    srt = safe_in(args.srt)
    out = safe_out(args.out or f"{src.stem}-subtitulos.mp4")
    if out == src:
        raise MediaError("la salida no puede pisar la entrada")
    if args.soft:
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-i", str(srt), "-c", "copy", "-c:s", "mov_text", str(out)])
    else:
        # ffmpeg's subtitles filter reads the .srt from /work (cwd).
        flt = f"subtitles=filename={srt.name if srt.parent == src.parent else rel(srt)}"
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vf", flt, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "copy", str(out)])
    print(rel(out))


def cmd_voice(args):
    text = (args.text or "").strip()
    if not text:
        raise MediaError("falta el texto de la locución")
    model = Path(args.voice or PIPER_MODEL)
    cfg = Path(str(model) + ".json") if not args.config else Path(args.config)
    if not model.is_file():
        raise MediaError(f"no existe la voz: {model}")
    out = safe_out(args.out or ("voz.mp3" if args.mp3 else "voz.wav"))
    want_mp3 = args.mp3 or out.suffix.lower() == ".mp3"
    wav_out = Path("/tmp/voz.wav") if want_mp3 else out
    piper = shutil.which("piper") or shutil.which("piper-tts")
    if not piper:
        raise MediaError("no se encontró el motor de voz (piper)")
    cmd = [piper, "--model", str(model), "--output_file", str(wav_out)]
    if cfg.is_file():
        cmd += ["--config", str(cfg)]
    run(cmd, stdin_text=text + "\n")
    if want_mp3:
        run(["ffmpeg", "-y", "-v", "error", "-i", str(wav_out), "-c:a", "libmp3lame", "-b:a", "128k", str(out)])
    print(rel(out))


def cmd_thumbnail(args):
    src = safe_in(args.file)
    at = parse_time(args.at)
    dur = duration_of(probe(src))
    if dur and (at <= 0 or at >= dur):
        at = dur / 2
    out = safe_out(args.out or f"{src.stem}-miniatura.jpg")
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{at:.3f}", "-i", str(src), "-frames:v", "1", "-q:v", "2", str(out)])
    print(rel(out))


def cmd_frames(args):
    src = safe_in(args.file)
    every = parse_duration(args.every)
    if every <= 0:
        raise MediaError("--every/--cada debe ser > 0")
    folder = safe_out(args.dir or f"frames-{src.stem}")
    if folder.suffix:
        folder = folder.parent / folder.name
    folder.mkdir(parents=True, exist_ok=True)
    pattern = folder / "frame-%04d.jpg"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vf", f"fps=1/{every}", "-q:v", "3", str(pattern)])
    made = sorted(folder.glob("frame-*.jpg"))
    print(f"{rel(folder)} ({len(made)} fotograma(s))")


# ── parser ───────────────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog="media",
        description="Caja multimedia: audio, video, transcripción y locución (sin red).",
        epilog="Subcomandos: info, audio cut|compress, extract-audio, video slideshow|compress, transcribe, subtitles, voice, thumbnail, frames, version. Alias en español: audio recortar|comprimir, extraer-audio, video de-imagenes|comprimir, transcripcion, subtitular, voz, miniatura, las-imagenes.",
    )
    sub = p.add_subparsers(dest="cmd", required=True)

    q = sub.add_parser("info", help="duración, resolución y códecs")
    q.add_argument("file")
    q.add_argument("--json", action="store_true")
    q.set_defaults(fn=cmd_info)

    a = sub.add_parser("audio", help="audio cut|compress (alias recortar|comprimir)")
    asub = a.add_subparsers(dest="acmd", required=True)
    q = asub.add_parser("cut", aliases=["recortar", "trim"], help="corta un tramo")
    q.add_argument("file")
    q.add_argument("--from", "--de", dest="start", required=True)
    q.add_argument("--to", "--a", dest="end", required=True)
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_audio_cut)
    q = asub.add_parser("compress", aliases=["comprimir"], help="comprime audio a mp3")
    q.add_argument("file")
    q.add_argument("--bitrate", default="96k")
    q.add_argument("--mono", action="store_true")
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_audio_compress)

    q = sub.add_parser("extract-audio", aliases=["extraer-audio"], help="saca la pista de audio de un video")
    q.add_argument("file")
    q.add_argument("--format", "--formato", default="mp3")
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_extract_audio)

    v = sub.add_parser("video", help="video slideshow|compress (alias de-imagenes|comprimir)")
    vsub = v.add_subparsers(dest="vcmd", required=True)
    q = vsub.add_parser("slideshow", aliases=["de-imagenes", "las-imagenes", "slides"], help="video a partir de imágenes")
    q.add_argument("images", nargs="*")
    q.add_argument("--dir", "--carpeta", dest="dir")
    q.add_argument("--audio")
    q.add_argument("--seconds", "--por-imagen", dest="seconds", default=None,
                   help="duración de cada imagen; si se omite con --audio, se reparte la duración del audio")
    q.add_argument("--fit-audio", "--ajustar-audio", dest="fit_audio", action="store_true",
                   help="reparte la duración del audio entre las imágenes (por defecto con --audio)")
    q.add_argument("--width", "--ancho", dest="width", type=int, default=1280)
    q.add_argument("--height", "--alto", "--altura", dest="height", type=int, default=720)
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_video_slideshow)
    q = vsub.add_parser("compress", aliases=["comprimir"], help="comprime o reduce resolución de un video")
    q.add_argument("file")
    q.add_argument("--height", "--altura", dest="height", type=int)
    q.add_argument("--max-mb", dest="max_mb", type=float)
    q.add_argument("--crf", type=int, default=23)
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_video_compress)

    q = sub.add_parser("transcribe", aliases=["transcripcion"], help="voz a texto (txt y srt)")
    q.add_argument("file")
    q.add_argument("--language", "--idioma", default="es")
    q.add_argument("--model", "--modelo", default="small", help="modelo horneado: small (por defecto) o medium")
    q.add_argument("--initial-prompt", "--contexto", dest="initial_prompt", default=None,
                   help="texto guía para el modelo (mejora cifras, nombres y años)")
    q.add_argument("--text-out", dest="text_out")
    q.add_argument("--srt-out", dest="srt_out")
    q.set_defaults(fn=cmd_transcribe)

    q = sub.add_parser("subtitles", aliases=["subtitular"], help="pega subtítulos a un video")
    q.add_argument("file")
    q.add_argument("--srt", required=True)
    q.add_argument("--soft", "--pista", "--no-quemar", dest="soft", action="store_true", help="pista mov_text en vez de quemar")
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_subtitles)

    q = sub.add_parser("voice", aliases=["voz"], help="locución desde texto (piper, español)")
    q.add_argument("text")
    q.add_argument("--out", "-o")
    q.add_argument("--voice", "--voz", dest="voice")
    q.add_argument("--config")
    q.add_argument("--mp3", "--salida-mp3", dest="mp3", action="store_true")
    q.set_defaults(fn=cmd_voice)

    q = sub.add_parser("thumbnail", aliases=["miniatura"], help="un fotograma como imagen")
    q.add_argument("file")
    q.add_argument("--at", "--en", dest="at", default="00:03")
    q.add_argument("--out", "-o")
    q.set_defaults(fn=cmd_thumbnail)

    q = sub.add_parser("frames", help="fotogramas cada N segundos para revisar un video")
    q.add_argument("file")
    q.add_argument("--every", "--cada", dest="every", default="30s")
    q.add_argument("--dir")
    q.set_defaults(fn=cmd_frames)

    return p


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        args.fn(args)
    except MediaError as e:
        fail(str(e))
    except KeyboardInterrupt:
        fail("interrumpido", 130)


if __name__ == "__main__":
    main()
