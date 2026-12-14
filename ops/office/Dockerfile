# Caja de herramientas de oficina para los agentes (ver ops/office/README.md).
# Construir:  docker build -t office:1 .      (el directorio `toolkit/` debe estar junto a este archivo)
---
FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 LC_ALL=C.UTF-8 TZ=America/Guayaquil

# Sistema: ofimática, conversión, PDF, OCR, imágenes y las librerías que exige WeasyPrint.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libreoffice-writer libreoffice-calc libreoffice-impress libreoffice-java-common \
      pandoc poppler-utils qpdf ghostscript unpaper \
      tesseract-ocr tesseract-ocr-spa tesseract-ocr-eng \
      imagemagick \
      libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b libcairo2 libgdk-pixbuf-2.0-0 \
      libffi8 fontconfig \
      fonts-lato fonts-dejavu-core fonts-liberation2 fonts-noto-core fonts-noto-cjk \
      locales ca-certificates curl \
 && sed -i 's/^# *es_EC.UTF-8/es_EC.UTF-8/' /etc/locale.gen && locale-gen \
 && rm -rf /var/lib/apt/lists/*

# Python: datos, informes, Word/PowerPoint y PDF.
RUN pip install --no-cache-dir \
      pandas==2.3.3 numpy==2.2.6 openpyxl==3.1.5 xlsxwriter==3.2.9 \
      matplotlib==3.10.9 jinja2==3.1.6 PyYAML==6.0.3 weasyprint==70.0 \
      python-docx==1.2.0 python-pptx==1.0.2 pypdf==6.1.3 pdfplumber==0.11.7 \
      duckdb==1.4.2 Pillow==12.3.0 ocrmypdf==16.10.2 tabulate==0.9.0

# El generador de informes gerenciales (skill `informe-gerencial` del operador).
COPY toolkit /opt/toolkit
# Los agentes son usuarios distintos: la herramienta debe poder leerse con cualquier UID.
RUN chmod -R a+rX /opt/toolkit && find /opt/toolkit -name __pycache__ -prune -exec rm -rf {} +

ENV PYTHONDONTWRITEBYTECODE=1
WORKDIR /work
