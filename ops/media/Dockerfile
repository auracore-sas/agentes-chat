# Caja de herramientas multimedia para los agentes (ver ops/media/README.md).
# Construir:  docker build -t media:1 .      (el directorio debe tener cli.py junto a este archivo)
# Sin red en ejecución (--network none): los modelos (Whisper small y la voz de Piper) se bajan en el build.
FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 LC_ALL=C.UTF-8 TZ=America/Guayaquil \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    HOME=/tmp HF_HUB_OFFLINE=1 HF_HOME=/opt/models/hf \
    WHISPER_MODEL=/opt/models/whisper-small \
    PIPER_MODEL=/opt/models/piper/es_ES-davefx-medium.onnx \
    PIPER_CONFIG=/opt/models/piper/es_ES-davefx-medium.onnx.json

RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      fonts-dejavu-core fonts-liberation fonts-noto-core \
      libgomp1 ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# Transcripción local (CPU) y locución: versiones fijadas (ver ops/toolbox/inventory.yml y el README).
ARG FASTER_WHISPER_VERSION=1.2.1
ARG PIPER_TTS_VERSION=1.9.2
RUN pip install --no-cache-dir \
      faster-whisper==${FASTER_WHISPER_VERSION} piper-tts==${PIPER_TTS_VERSION}

# Modelos horneados en el build (en ejecución no hay red). Versiones fijadas por revisión de Hugging Face.
# Whisper small int8 (~480 MB, default) + medium int8 (~1,5 GB, --model medium para cifras/nombres).
ARG WHISPER_REPO=Systran/faster-whisper-small
ARG WHISPER_REVISION=536b0662742c02347bc0e980a01041f333bce120
ARG WHISPER_MEDIUM_REPO=Systran/faster-whisper-medium
ARG WHISPER_MEDIUM_REVISION=08e178d48790749d25932bbc082711ddcfdfbc4f
ARG PIPER_VOICES_REVISION=97f2183611472245675bc257b5849a85ad0e853e
RUN HF_HUB_OFFLINE=0 WHISPER_REPO="${WHISPER_REPO}" WHISPER_REVISION="${WHISPER_REVISION}" \
    WHISPER_MEDIUM_REPO="${WHISPER_MEDIUM_REPO}" WHISPER_MEDIUM_REVISION="${WHISPER_MEDIUM_REVISION}" python3 - <<'PY'
import os
from huggingface_hub import snapshot_download
for repo_key, rev_key, local in (
    ("WHISPER_REPO", "WHISPER_REVISION", "/opt/models/whisper-small"),
    ("WHISPER_MEDIUM_REPO", "WHISPER_MEDIUM_REVISION", "/opt/models/whisper-medium"),
):
    snapshot_download(
        repo_id=os.environ[repo_key],
        revision=os.environ[rev_key],
        local_dir=local,
        allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.*"],
    )
PY
RUN mkdir -p /opt/models/piper \
 && curl -fsSL -o /opt/models/piper/es_ES-davefx-medium.onnx \
      "https://huggingface.co/rhasspy/piper-voices/resolve/${PIPER_VOICES_REVISION}/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx" \
 && curl -fsSL -o /opt/models/piper/es_ES-davefx-medium.onnx.json \
      "https://huggingface.co/rhasspy/piper-voices/resolve/${PIPER_VOICES_REVISION}/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx.json"

COPY cli.py /opt/media/cli.py
RUN chmod 0644 /opt/media/cli.py

WORKDIR /work
