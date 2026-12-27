# Fork architecture decisions

Decisions of the `brand` fork that are not upstream's: they assume this deployment (a dedicated VPS per
organization, the fork's toolbox and brand) or change behaviour upstream does not take. `docs/adr/` stays
identical to upstream, so an update from the official repository never collides with these files or reuses their
numbers.

- Cite them as **ADR B001**, **ADR B002**… (never a plain number: upstream's numbering keeps counting on its own).
- Numbered in the order they were moved here; each file says the number it had before.
- A decision that *is* for upstream is written as an upstream ADR in `docs/adr/` and proposed there, not here.

| # | Decision |
| --- | --- |
| [B001](B001-workspace-creation-owner-only.md) | Who may create a workspace: `WORKSPACE_CREATE=owner` keeps it to the installation's pinned owner on any server (formerly 0294) |
| [B002](B002-sudo-for-office-helpers.md) | `sudo` for the office helpers only (`office`, `informe`) (formerly 0295) |
| [B003](B003-media-toolbox.md) | The `media` toolbox family (`media:1`: ffmpeg, faster-whisper, piper es; `sudo media` wrapper in the policy; `multimedia` skill) and the host `ffmpeg`/`ffprobe` exception for `review_media` (formerly 0329; amends B002) |
| [B004](B004-office-multi-brand.md) | Multi-brand report identity in the `office` box: brands as host data under `/opt/office/brands/<slug>/`, per-agent default in `/opt/office/agents/<user>.brand` (no strict lock), `--brand` on report/render and `office brand list|show` (formerly 0330) |
| [B005](B005-agent-records.md) | Agent records: a typed record store in the `records` schema of the instance's Postgres, schema as data (no DDL from agents), granted per agent and table (`records.grants`, read/write/admin, several agents per table, expiry), states as select transitions, append-only history with the agent, the run, the person behind it and the approver, approvals for schema, grants and deletions; skill `data-tracker`; human grid in v2 (formerly 0331; proposed) |
| [B006](B006-crm.md) | Native CRM in the core: fixed tables in `public` (`crm_stages`, `crm_companies`, `crm_contacts`, `crm_deals`, `crm_activities`), fixed `crm_*` verbs with `crm:read`/`crm:write` scopes, pipeline, list, company/contact and deal screens with their phone twin, timeline with agent, run, person behind and approver, approvals for archiving; not built on `records`; not a WhatsApp inbox; first draft to refine before building (proposed) |
| [B007](B007-mis.md) | MIS (management reports) in the core: a curated publishing portal over the product's own primitives — versioned publications (`mis_publish` draft → `mis_release` approval → published, immutable, previous kept), catalog company→section, required reports with expiry, data-only refresh with QA and freshness, member audiences by role and share links for outside readers, `mis_*` verbs with scopes and approvals, timeline with agent/run/person/approver; not the Python `auracore-mis` service, not on `records`, not Paneles (dashboards); **rejected as native on 2026-12-27: MIS stays a separate project beside the instance on the same VPS (see the ADR addendum and `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`)** |
| [B008](B008-agent-answer-quality.md) | Agent answer quality for analysis and proposals: the review of why the same LLM answers better outside — reply style `simple` by default (`PLAIN_WORDS_LINE`), the Automático judge downgrading to `small`/`low`, a 68–70k-char system prompt, history capped at 30 messages with `period_summary` blocks, and 4–5 router calls per run; proposes technical-by-default style, a floor on the judge, a trimmer prompt, more context and measuring with an A/B eval set before changing code (proposed) |
