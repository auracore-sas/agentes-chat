# B004. Multi-brand report identity in the `office` box (brands as data, per-agent default, no rebuild)

- Status: Accepted (fork `brand`)
- Date: 2026-12-23
- Formerly: ADR 0330 (moved here with the fork's ADRs)
- Code: `ops/office/office` (brand resolution, `--brand`, `office brand list|show`), `ops/office/README.md`,
  `ops/office/skill/SKILL.md`, `ops/toolbox/inventory.yml`
- Related: ADR B002 (office `sudo` wrapper), `ops/reports.md`

## Context

A corporate group shares one `office:1` instance across several companies (GSF: Corporación SF and PRONTONET for
the Neo agent). Until now the box had a single brand folder `/opt/office/brand` mounted read-only for every agent,
so every report on the instance used the same colours and logo. Copying brand data into each agent's instructions
drifts, and rebuilding the image per company would couple data with a Docker build.

Brand data is not code: keeping it outside the image means adding a company must not require `docker build`, and an
agent that writes a quick report without the box must still be able to read the brand.

## Decision

1. **Brands are host data**: `/opt/office/brands/<slug>/{brand.yml,logo.png}` (root-owned, world-readable, read-only
   for agents). Adding a company is copying two files; the image is untouched. `/opt/office/brand` is kept as legacy
   fallback; `/opt/office/default.brand` names the instance default slug (`corporacion-sf` on GSF, `sivasa` on
   Sivasa).
2. **Per-agent default without strict locking**: `/opt/office/agents/<linux-user>.brand` (one slug) sets an agent's
   default brand (`ag-77f5a242.brand` = `prontonet` for Neo; Marcus falls back to the instance default). `--brand
   <slug>` on `office report` and `office render` overrides it; agents are never blocked from another brand (Glix is
   general and can pick any).
3. **The box exposes the brand**: the wrapper mounts the selected brand folder at `/opt/brand` inside the container
   (so `report.py` and custom HTML use `/opt/brand/brand.yml` and `/opt/brand/logo.png`). New `office brand list`
   and `office brand show [slug]` commands read the files on the host **without Docker** and print the active slug,
   paths and `brand.yml`.
4. **Agent knowledge points to the mechanism, not copied colours**: the generic `office-files` skill and the agents'
   instructions name their slug/path; when a report is written without the box, the agent reads
   `/opt/office/brands/<slug>/brand.yml` and uses its `logo.png` directly from the host.
5. **No per-company skill fork**: `office-files` stays generic; company rules (confidentiality, signature, recipient)
   live in the agent's instructions or a short company rule skill. Company data never enters the public repository.

## Consequences

- Adding a company or changing its colours/logo is a data change on the VPS, no image rebuild and no deploy.
- Reports from Neo use NEONET/PRONTONET (blue `#0D1B4B`/`#223483`, orange `#FF9F1C`, light logo on dark); Marcus and
  Glix default to Corporación SF; Glix can still pass `--brand`.
- The box cannot enforce visual style on free-form HTML; standard reports (`office report --dir`) apply the chosen
  `brand.yml` automatically.
