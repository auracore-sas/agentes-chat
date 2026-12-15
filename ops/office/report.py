"""Generic report renderer for the office toolbox.

    report.py --xlsx datos.xlsx --dir /opt/reports/sales --out informes

A report is a folder with:
  profile.yml    column mapping + filters + labels + sections
  metrics.py     compute(df, profile, audit, outdir) -> dict (metrics, findings, checks, figs)
  template.html  Jinja2 template rendered with c (brand+labels), m (metrics), audit
  styles.css     optional, included by the template with {% include "styles.css" %}

Brand (colours, company, logo, footer) comes from --brand (default /opt/brand/brand.yml).
QA is generic: unresolved markers, page count, per-page text, figures present, and the
checks the report's metrics return.
"""
from __future__ import annotations

import argparse
import datetime as dt
import importlib.util
import json
import os
import subprocess
import sys
import time

import pandas as pd
import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined
from weasyprint import HTML

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
         "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

BRAND_DEFAULTS = {
    "company": "Empresa", "tagline": "", "logo": None, "prepared_by": "",
    "confidential": "CONFIDENCIAL", "currency": "USD", "signature": "",
    "footer": "Fuente: {source_note}",
    "colors": {"primary": "#14213D", "secondary": "#1F3A5F", "accent": "#C07D0B",
               "ok": "#0F8B6C", "warn": "#B4472E"},
}


# ---------------------------------------------------------------- formatting
def _num(v, d=0):
    try:
        t = f"{float(v):,.{d}f}"
    except (TypeError, ValueError):
        return "—"
    return t.replace(",", "@").replace(".", ",").replace("@", ".")


def _usd(v, d=2):
    try:
        return f"$ {_num(v, d)}"
    except Exception:
        return "—"


def _pct(v, d=1):
    try:
        return f"{_num(v, d)} %"
    except Exception:
        return "—"


def _fecha(v):
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return "—"
    if isinstance(v, str):
        try:
            v = pd.to_datetime(v)
        except Exception:
            return v
    return f"{v.day:02d}/{v.month:02d}/{v.year}"


def _fecha_larga(v):
    if v is None or pd.isna(v):
        return "—"
    return f"{v.day} de {MESES[v.month - 1]} de {v.year}"


def _mes_corto(v):
    return MESES_CORTOS[v.month - 1]


def _period_label(start, end):
    if start.year == end.year and start.month == end.month:
        return f"{MESES[start.month - 1].capitalize()} {start.year}"
    return f"{_fecha(start)} – {_fecha(end)}"


# ---------------------------------------------------------------- data loading
def _as_xlsx(path):
    """.xls (Excel 97-2003) is converted with LibreOffice; .xlsx is used as is."""
    if path.lower().endswith(".xlsx"):
        return path
    out = os.path.splitext(path)[0] + ".xlsx"
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(path):
        return out
    tmp = subprocess.run(
        ["libreoffice", "--headless", "-env:UserInstallation=file:///tmp/lo",
         "--convert-to", "xlsx", "--outdir", os.path.dirname(os.path.abspath(path)) or ".", path],
        capture_output=True, text=True)
    if not os.path.exists(out):
        raise SystemExit(f"no se pudo convertir {path} a xlsx: {tmp.stderr or tmp.stdout}")
    return out


def _norm(s):
    return "".join(str(s).split()).upper()


def _find_header(raw, wanted):
    wanted_norm = {_norm(w) for w in wanted if w}
    best, best_hits = None, 0
    for i in range(min(30, len(raw))):
        row = {_norm(v) for v in raw.iloc[i].tolist() if not pd.isna(v)}
        hits = len(row & wanted_norm)
        if hits > best_hits:
            best, best_hits = i, hits
    if best is None or best_hits < 2:
        raise SystemExit("no se encontró la fila de encabezados en el Excel")
    return best


def _meta_of(raw, header_idx):
    meta = {}
    for i in range(header_idx):
        cells = raw.iloc[i].tolist()
        if len(cells) >= 2 and isinstance(cells[0], str) and cells[0].strip():
            v = cells[1]
            if isinstance(v, (int, float)) and not pd.isna(v) and 30000 < float(v) < 60000:
                v = pd.Timestamp("1899-12-30") + pd.Timedelta(days=float(v))
            meta[cells[0].strip().rstrip(":")] = v
    return meta


def _dates(series):
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_datetime(series, unit="D", origin="1899-12-30", errors="coerce")
    return pd.to_datetime(series, errors="coerce", dayfirst=True)


def load_report_data(xlsx, profile):
    cols = profile.get("columns", {})
    excel = profile.get("excel", {})
    raw = pd.read_excel(xlsx, sheet_name=excel.get("sheet", 0), header=None)
    header_idx = excel.get("header_row")
    if header_idx is None:
        header_idx = _find_header(raw, cols.values())
    headers = []
    for i, h in enumerate(raw.iloc[header_idx].tolist()):
        headers.append(f"col{i}" if pd.isna(h) else str(h).strip())
    body = raw.iloc[header_idx + 1:].copy()
    body.columns = headers
    body = body.reset_index(drop=True)
    meta = _meta_of(raw, header_idx)

    audit = {
        "source_file": os.path.basename(xlsx),
        "raw_rows": int(len(body)),
        "duplicates_dropped": 0,
        "excluded": {},
        "rows_used": 0,
    }

    if profile.get("dedupe", False):
        before = len(body)
        body = body.drop_duplicates()
        audit["duplicates_dropped"] = int(before - len(body))

    df = pd.DataFrame(index=body.index)
    missing = []
    for std, src in cols.items():
        if src in body.columns:
            df[std] = body[src]
        else:
            missing.append(src)
            df[std] = None
    if missing:
        raise SystemExit(f"faltan columnas en el Excel: {', '.join(missing)}")

    if "date" in df:
        df["date"] = _dates(df["date"])
    for c in ("quantity", "price", "discount", "discount_global", "net", "tax", "total"):
        if c in df:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    for c in ("client", "seller", "item", "brand", "category", "state", "document",
              "client_id", "city", "province", "item_code"):
        if c in df:
            df[c] = df[c].astype("string").fillna("").str.strip()

    excluded = profile.get("filters", {}).get("exclude", {})
    for std, values in excluded.items():
        if std in df and values:
            mask = df[std].isin([str(v) for v in values])
            part = df[mask]
            audit["excluded"][std] = {
                "values": list(values),
                "rows": int(len(part)),
                "invoices": int(part["document"].nunique()) if "document" in part else 0,
                "net": float(part["net"].sum()) if "net" in part else 0.0,
                "total": float(part["total"].sum()) if "total" in part else 0.0,
            }
            df = df[~mask]

    df = df.dropna(subset=["date", "net"]).copy()
    audit["rows_used"] = int(len(df))
    audit["invoices_used"] = int(df["document"].nunique()) if "document" in df else 0
    audit["meta"] = {str(k): str(v) for k, v in meta.items()}
    return df, audit


# ---------------------------------------------------------------- report folder
def _load_metrics_module(report_dir):
    path = os.path.join(report_dir, "metrics.py")
    if not os.path.exists(path):
        return None
    spec = importlib.util.spec_from_file_location("report_metrics", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _brand(brand_path, profile):
    data = dict(BRAND_DEFAULTS)
    if brand_path and os.path.exists(brand_path):
        with open(brand_path, encoding="utf-8") as fh:
            loaded = yaml.safe_load(fh) or {}
        for k, v in loaded.items():
            if k == "colors":
                data["colors"] = {**BRAND_DEFAULTS["colors"], **(v or {})}
            else:
                data[k] = v
    data["colors"] = {**BRAND_DEFAULTS["colors"], **(profile.get("colors") or {}),
                      **data.get("colors", {})}
    return data


def _labels(brand, profile, audit, period, generated):
    colors = brand["colors"]
    title = profile.get("title", "Informe")
    lines = profile.get("title_lines")
    if not lines:
        words = title.split()
        mid = max(1, len(words) // 2)
        lines = [" ".join(words[:mid]), " ".join(words[mid:])]
    source_note = f"{audit['source_file']} ({_num(audit['rows_used'])} líneas usadas)"
    footer = str(brand.get("footer") or "Fuente: {source_note}").replace("{source_note}", source_note)
    c = {
        "company": brand["company"],
        "tagline": brand.get("tagline", ""),
        "title": title,
        "title_line1": lines[0] if lines else title,
        "title_line2": lines[1] if len(lines) > 1 else "",
        "subtitle": profile.get("subtitle", ""),
        "confidential": brand.get("confidential", "CONFIDENCIAL"),
        "prepared_by": brand.get("prepared_by", ""),
        "currency": brand.get("currency", "USD"),
        "signature": brand.get("signature", ""),
        "footer": footer,
        "source_note": source_note,
        "source_file": audit["source_file"],
        "logo": brand.get("logo"),
        "period_label": period["label"],
        "generated": generated,
        **{k: colors[k] for k in ("primary", "secondary", "accent", "ok", "warn")},
    }
    return c


# ---------------------------------------------------------------- QA
def qa(pdf_path, html, m, audit, expected_pages):
    issues = []
    for marker in ("{{", "}}", "{%", "%}", "Undefined", ">nan<", "None"):
        if marker in html:
            issues.append(f"marcador sin resolver en el HTML: {marker!r}")
    if not os.path.exists(pdf_path):
        issues.append(f"no se escribió el PDF: {pdf_path}")
        return issues
    try:
        from pypdf import PdfReader
        reader = PdfReader(pdf_path)
        pages = len(reader.pages)
        if expected_pages and pages != expected_pages:
            issues.append(f"el PDF tiene {pages} páginas y el perfil declara {expected_pages} secciones")
        for i, page in enumerate(reader.pages):
            text = (page.extract_text() or "").strip()
            if len(text) < 120:
                issues.append(f"página {i + 1} casi vacía ({len(text)} caracteres)")
    except Exception as e:  # noqa: BLE001
        issues.append(f"no se pudo leer el PDF: {e}")
    import re as _re
    for src in _re.findall(r'<img[^>]+src="([^"]+)"', html):
        if src.startswith(("data:", "http://", "https://")):
            continue
        if not os.path.exists(src):
            issues.append(f"imagen referenciada en el HTML que no existe: {src}")
    for name, path in (m.get("figs") or {}).items():
        if not os.path.exists(path):
            issues.append(f"falta el gráfico {name}: {path}")
        elif os.path.getsize(path) < 4096:
            issues.append(f"gráfico demasiado pequeño {name} ({os.path.getsize(path)} B)")
    for chk in m.get("checks", []):
        if not chk.get("ok"):
            issues.append(f"cuadre fallido: {chk.get('name')} ({chk.get('detail', '')})")
    return issues


# ---------------------------------------------------------------- build
def build(xlsx, report_dir, outdir, brand_path=None, period_label=None,
          gen_date=None, quiet=False, as_json=False):
    t0 = time.perf_counter()
    outdir = os.path.abspath(outdir)
    with open(os.path.join(report_dir, "profile.yml"), encoding="utf-8") as fh:
        profile = yaml.safe_load(fh) or {}

    xlsx = _as_xlsx(xlsx)
    df, audit = load_report_data(xlsx, profile)
    if period_label:
        profile["period_label"] = period_label

    os.makedirs(outdir, exist_ok=True)
    if period_label:
        period = {"label": period_label, "start": df["date"].min(), "end": df["date"].max()}
    else:
        start, end = df["date"].min(), df["date"].max()
        period = {"label": _period_label(start, end), "start": start, "end": end}
    period["start_s"] = _fecha(period["start"])
    period["end_s"] = _fecha(period["end"])
    period["days"] = int(df["date"].dt.normalize().nunique())

    today = dt.date.today()
    generated = gen_date or f"{today.day} de {MESES[today.month - 1]} de {today.year}"
    brand = _brand(brand_path, profile)
    c = _labels(brand, profile, audit, period, generated)

    mod = _load_metrics_module(report_dir)
    if mod is None or not hasattr(mod, "compute"):
        raise SystemExit(f"el informe {report_dir} no define metrics.py con compute()")
    m = mod.compute(df, profile, audit, outdir, brand)
    m.setdefault("period", {})
    m["period"].update({k: period[k] for k in ("label", "start_s", "end_s", "days")})
    m["audit"] = audit

    env = Environment(
        loader=FileSystemLoader(report_dir),
        undefined=StrictUndefined,
        autoescape=False,
    )
    env.filters.update(num=_num, usd=_usd, pct=_pct, fecha=_fecha,
                       fecha_larga=_fecha_larga, mes_corto=_mes_corto)
    template = env.get_template("template.html")
    sections = profile.get("sections", [])
    html = template.render(c=c, m=m, audit=audit, sections=sections)
    html_path = os.path.join(outdir, "report.html")
    with open(html_path, "w", encoding="utf-8") as fh:
        fh.write(html)

    stem = profile.get("output_name", "Informe_{company}_{period}")
    name = stem.format(company=c["company"].split()[0],
                       period=str(period["label"]).replace(" ", "").replace("–", "-"))
    pdf_path = os.path.join(outdir, f"{name}.pdf")
    HTML(string=html, base_url=report_dir).write_pdf(pdf_path)

    issues = qa(pdf_path, html, m, audit, len(sections))
    t = m.get("totals", {})
    result = {
        "ok": not issues,
        "pdf": os.path.abspath(pdf_path),
        "html": os.path.abspath(html_path),
        "pages": len(sections),
        "issues": issues,
        "seconds": round(time.perf_counter() - t0, 2),
        "period": period["label"],
        "totals": {k: (round(v, 2) if isinstance(v, float) else v)
                   for k, v in t.items() if k in ("net", "tax", "total", "invoices",
                                                  "lines", "clients", "units")},
        "audit": {k: audit[k] for k in ("rows_used", "duplicates_dropped", "invoices_used")},
    }
    if as_json:
        print(json.dumps(result, ensure_ascii=False))
    elif not quiet:
        print(f"  datos + métricas + gráficos   {round(time.perf_counter() - t0, 1):5.1f}s")
        print(f"  PDF: {pdf_path}")
        if issues:
            print("  QA: se detectaron problemas")
            for i in issues:
                print(f"   - {i}")
        else:
            print(f"  QA: {len(sections)} páginas · totales · gráficos  ok")
    return result


def main(argv=None):
    p = argparse.ArgumentParser(prog="report", description="Informe estándar de la empresa")
    p.add_argument("--xlsx", required=True)
    p.add_argument("--dir", required=True, help="Carpeta del informe (profile/metrics/template)")
    p.add_argument("--out", default="informes")
    p.add_argument("--brand", default="/opt/brand/brand.yml")
    p.add_argument("--period", default=None)
    p.add_argument("--date", default=None)
    p.add_argument("--quiet", action="store_true")
    p.add_argument("--json", action="store_true")
    args = p.parse_args(argv)
    res = build(args.xlsx, args.dir, args.out, args.brand, args.period, args.date,
                args.quiet, args.json)
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
