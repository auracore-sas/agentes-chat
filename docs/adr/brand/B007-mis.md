# B007. MIS (management reports) in the core: a curated publishing portal over the product's own primitives

- Status: **Rejected as a native capability** (decided 2026-12-27) — the review found the fork would carry ~14 high-churn upstream files; **MIS stays a standalone project installed beside the instance on the same VPS** (same compose, `/informes` path, host session, custom MCP connector with signed caller identity, PWA; see the addendum). The brief for MIS's maintainer lives outside both repos at `~/auracore-apps/MIS_BRIEF_FOR_MAINTAINER.md`. This ADR is kept as the analysis of the model, the native option and the trade-offs. The operating contract, once MIS implements the brief's items, will be `ops/mis.md`.
- Date: 2026-12-23
- Code (planned): `packages/db/src/schema/mis.ts` (tables in `public`, one migration),
  `packages/engine/src/mis/*` (`tools.ts` the `mis_*` verbs, `publish.ts` the version lifecycle, `portal.ts` the
  catalog and audiences), `packages/engine/src/access.ts` (`mis:read`, `mis:write`, `mis:publish`),
  `apps/server/src/routes/app/mis.ts` (portal and reader views), `apps/web/src/pages/mis/*` and their phone twin
  under `apps/mobile/src/features/mis/*`, skill `mis` (`docs/skills/mis/SKILL.md`), help page
- Builds on: ADR 0005 (PostgreSQL is the only required dependency), ADR 0015 (Tool Gateway and approvals),
  ADR 0019 (files and artifacts), ADR 0020 (skills), ADR 0037 (reads never ask), ADR 0053 (the person behind a
  run), ADR 0085 and ADR 0125 (roles and audiences), ADR 0113 (live blocks: HTML in a sandboxed frame), ADR 0135
  (dashboards and widgets — another purpose, reused for embedded charts), ADR 0191 (outside collaborators),
  ADR 0302 and ADR 0309 (public links), ADR 0119 and ADR 0251 (the `/mcp` and integration-app doors)
- Related: ADR B004 (multi-brand in the `office` box), ADR B005 (agent records), ADR B006 (native CRM); the
  commercial offer's "MIS · Sistema de Información Gerencial (tableros e informes armados por los agentes)"

## Context

"Keep the board informed with the numbers the agents already know how to compute" is the next promise after the
CRM: every month an area produces reports for management (sales, collections, portfolio, operations), and today
those end as a PDF or an HTML page sent by mail, with no catalog, no version history, no proof of who approved
them and no way to tell which report is missing or stale.

The prototype `auracore-mis` (a separate Python stdlib service, no git yet) already worked out the model: an agent
produces an HTML/JSON **bundle**, a validator accepts it, the report moves `draft → approved → published`,
published versions are kept, a **catalog** (holding → company → section) and a portal expose them, **required
reports** carry a due date and expire, **data-only refresh** updates the numbers with a freshness stamp and QA, and
a reader sees only what its audience allows (roles, users, even a secret link). It also built its own HTTP server,
its own tokens and magic-link sign-in, its own MCP server and HTTP API, its own approval inbox and its state in
JSON/JSONL files with `flock`.

Most of that scaffolding already exists in agentes.chat: runs and the person behind them (ADR 0053), approval
cards (ADR 0015), roles and audiences (ADR 0085, 0125), versions and isolated HTML (ADR 0019, 0113), public
links (ADR 0302, 0309), routines, the `office` box for reports (B004), `/mcp` (ADR 0119) and Better Auth accounts.
What does not exist is the **publication governance layer**: versioned publication with approval, catalog, portal,
required reports with expiry, reading audiences (including people who do not enter the workspace), freshness.

### Paneles (dashboards, ADR 0135) are not MIS

The product already has **Paneles**: boards of small widgets (`kpi`, `bars`, `line`, `status`, …) that agents keep
up to date in place through a routine, shared with workspace members by audience (`workspace`, `roles`, `private`),
with alerts and an update history. A panel answers "how are we doing today" for people inside the workspace. It
has **no publication lifecycle, no approval, no versions, no catalog by company and section, no required reports
with due dates and no reader outside the workspace**. MIS answers "the November report for management, approved,
published in the holding's catalog, with the data from two days ago, and what is still missing". They overlap
only in that both show numbers; neither replaces the other. MIS reuses the widgets' rendering for embedded charts
and the isolated HTML of blocks for the report body; it does not rebuild a live board.

## Decision

### 1. A native capability, not a second service

- Tables in `public` (the application's own, like `issues`, `crm_*`), every one with `org_id` (the schema test
  covers them), English identifiers, labels through i18n. One migration. No dependency on `records` (B005): MIS is
  a publishing layer, not a generic record store. Content files live in the workspace's own storage/artifacts.
- Planned tables: **`mis_publications`** (one report identity per workspace: `id`, `org_id`, `slug`, `title`,
  `company_id`, `section_id`, `kind` `report` | `home` | `requested`, `about`, `refresh` config, `expires_at`,
  `audience`, `archived_at`, timestamps), **`mis_versions`** (one row per submitted version: `publication_id`,
  `number`, `status` `draft` | `approved` | `published` | `superseded`, manifest JSONB, the file ids of its entry
  HTML, data files and assets, data-freshness stamp, provenance: submitted by, approved by, published by, agent,
  run, person behind — and the approver), **`mis_companies`** and **`mis_sections`** (the per-workspace catalog,
  ordered, with color/brand slug for B004), **`mis_portal`** (portal name and settings, one per workspace),
  **`mis_requirements`** (required reports: company, section, title, period, due date, owner, the publication
  that fulfils it), **`mis_share_links`** (hashed secret token, scope — the whole portal or one company/report,
  expiry, revocation, creator — for readers outside the workspace, the shape of ADR 0302/0309) and
  **`mis_events`** (append-only timeline: submitted, approved, published, unpublished, refreshed, link created or
  revoked, with actor, run, person behind and approver).
- Published versions are **immutable**: a change is a new version; publishing it supersedes the previous one,
  which stays readable in the history (the prototype's `.prev/` becomes rows). Nothing is hard-deleted; a report is
  archived.
- The **files**: the agent produces the report with the `office` box or its own build and uploads it with the
  existing file tools; the entry HTML is served under the product's isolated-HTML policy (ADR 0113), static only,
  relative links, no external scripts, its own security headers — the same rules the prototype enforced, written
  here as the product's, not a second policy. The manifest declares company, section, slug, kind, refresh files
  and expiry; a validator rejects a bundle that does not match.
- **The published report is the one place the product serves HTML inline.** Drive's public links serve only
  passive media inline (images, audio, video) and keep everything else as an attachment — HTML is never served
  inline there, on purpose (ADR 0019, `packages/engine/src/drive-links.ts`), and the public viewer shows previews
  for Office files, tables, documents, diffs and diagrams, not for HTML (or PDF). Today a shared HTML report
  therefore downloads. MIS's reader route answers `text/html` **inline** with the isolated-page policy
  (`packages/client/src/lib/isolated-page.ts`: `sandbox allow-scripts allow-forms` — an opaque origin, no cookies,
  no session — plus `default-src 'none'`, inline styles and scripts only, images as `data:`/`blob:`, no network),
  so a self-contained bundle draws its charts without touching the app's origin. Whether the reader is served on
  the main origin under that sandbox or from a separate public origin (the `DRIVE_PUBLIC_URL` precedent) is
  decided in "To refine". A PDF export made by the `office` box stays an attachment, as any file from Drive.

### 2. Lifecycle and verbs

- Two steps, both Tool Gateway verbs: **`mis_publish`** submits a **draft** (invisible to readers; returns a
  preview page with a "BORRADOR" ribbon), and **`mis_release`** publishes it. Releasing is a **sensitive call**
  (approval, ADR 0015): the card shows the title, company, section, version and a link to the preview; the person
  who approves is the `approved_by` recorded in the version. This is the product's own version of the prototype's
  chat-first flow ("publícalo" → agent releases); no new approval inbox is built.
- Other verbs: `mis_list` (catalog with status, freshness and audience), `mis_get` (a report, its current version,
  timeline and requirements), `mis_refresh` (data-only refresh of the declared files with QA and a new freshness
  stamp; allowed without asking only while the publication was approved with `refresh` enabled — the approval
  covers the declared refresh; otherwise an approval), `mis_unpublish` (sensitive: approval), `mis_requirements`
  (list what is due, missing or overdue), and the catalog/requirements administration used by the portal screens.
- Scopes in `agent_scopes`: `mis:read`, `mis:write` (drafts, refresh), `mis:publish` (release and unpublish, still
  sensitive). Reads never ask (ADR 0037). Every call is audited with its run; `mis_events` carries the agent, the
  run, the person behind (`personBehindCall`, nullable for routines) and the approver, for the same reason the
  records and CRM timelines do.
- A skill, `mis`, teaches the workflow: build the report, submit a draft, hand the preview link to the person,
  release only after their go-ahead, declare what refreshes and when, fulfil a required report by its due date,
  never change a published report in place, and answer with the catalog when asked what exists.

### 3. Where people read it

- **Inside the workspace**: a MIS portal page (web, with its phone twin) showing the catalog by company and
  section, each report with its freshness, current version and status, and the **Informes requeridos** section
  listing what is missing or overdue. Audience uses the product's own model (ADR 0085, 0125: workspace, roles,
  people), not a second ACL. The portal reads as a governed library, not a live board.
- **Outside the workspace**: a reader who is not a member (a director, a holding's manager) opens the portal
  through a **share link** (secret token in the URL, hashed at rest, scoped to the whole portal or one
  company/report, expiring and revocable), the pattern public Drive links already use (ADR 0302, 0309). The link
  shows only what it grants, in the same reader layout; a member who needs an account is invited to the workspace
  (users are unlimited in the offer) with the roles that see the portal.
- **Data-only refresh**: the numbers update with a freshness stamp ("datos al 2026-12-21") and the QA result in the
  timeline; the template does not change. A refresh never edits the HTML.
- Multi-company catalog: a holding (GSF) lists its companies with their sections; company colors/brands come from
  the `office` brand data (B004) so a PRONTONET report and a Corporación SF report look like their own company.

### 4. The boundary with the other primitives

- **Paneles (ADR 0135)**: live operational widgets for members; no approval, no versions, no catalog, no
  requirements, no outside reader. MIS publishes; Paneles display live. A MIS report may embed a widget's chart
  kind, and a panel may link to a published report, but neither is built on the other's tables.
- **Blocks and documents (ADR 0113, 0200)**: live content in a conversation or an editable file; MIS reuses their
  rendering (isolated HTML, widget specs) and stores its own publication records.
- **Drive public links (ADR 0302, 0309)**: sharing one file; MIS adds catalog, versions, approval, freshness,
  requirements and audience — a link is the delivery, not the governance.
- **The `office` box (B003, B004)**: builds the report files and their brand; MIS governs what is published and
  who reads it.
- **Records (B005) and CRM (B006)**: sources the agent reads to build a report; MIS does not store business data,
  only the published artifact and its governance.

### 5. Not in this version

- The `auracore-mis` Python service in production: no second process, port, VPS, database or state directory. The
  prototype stays as the design reference and its model (manifest, lifecycle, catalog, requirements, refresh) is
  what this ADR carries; its own tokens, magic-link sign-in, MCP server, HTTP API, approval inbox and JSON state
  are dropped in favour of the product's.
- A second MCP server or public API: the product's `/mcp` and integration apps (ADR 0119, 0251) are the door if an
  outside system must publish; agents use the Tool Gateway verbs.
- Editing a published report in place, comments or annotations on reports, subscriptions or digests (a routine or
  a notice can be added later), reading analytics (who opened what), per-user ACL beyond roles and links, and
  arbitrary server-side code inside a bundle.

## Consequences

- The offer's MIS becomes a native capability of the product: same VPS, Postgres, image, backup, auth, roles,
  approvals and audit; unlimited readers; no per-seat tool and no second service to operate per client.
- The prototype's good decisions survive (manifest, draft → approved → published, previous version kept, catalog,
  required reports with expiry, data-only refresh with QA and freshness, chat-first approval); its scaffolding goes.
- The fork's surface: mostly new files plus small registrations (schema index, scopes in `access.ts`, a route file,
  navigation, i18n keys). The larger part is UI — portal, report reader, catalog, requirements — with its phone
  twin, ordinary product work in this fork; the ADR lives under `docs/adr/brand/` (B007).
- Tests on PGlite: lifecycle and immutability (published version stays; release needs an approval; superseding
  keeps the previous), catalog ordering and filtering by audience/link scope, requirements due/overdue, refresh QA
  rejecting bad data and stamping freshness, share links hashed/scoped/expiring/revoked, `mis_events` actor trio,
  and the isolated HTML policy on the entry page.
- Risk to watch: drifting into a second dashboard or a document editor. MIS publishes what the agent built and
  governs who reads it; live numbers remain Paneles' job.

## To refine (with calm, before building)

- How a report's files are stored and served: artifacts vs Drive files vs live documents; the reader route's
  origin (main origin under CSP sandbox vs a separate public origin, as `DRIVE_PUBLIC_URL` already does for
  Drive links); what a self-contained bundle may include (inline CSS/JS, `data:` images, no network; the validator
  rules) and what a "bundle" is in the product (entry HTML + data JSON/CSV/XLSX + assets; manifest fields).
- Data-only refresh semantics: which files refresh, what QA checks, whether a refresh is a data revision of the
  same version or a new version, who may refresh (the owner agent under the approved policy), how freshness is
  shown, what happens when QA fails.
- Audience and links: member audience (roles vs roles + people), link scope (portal vs company vs report), expiry
  and revocation UI, whether a link opens the catalog and one report or only a report; whether a "reader" role
  that only sees the portal exists; whether reading analytics is ever wanted.
- Required reports: manual rows vs a recurrence (monthly), owner and notification, what makes a requirement
  "fulfilled", behaviour on expiry and overdue, where the section lives.
- Catalog and portal: companies/sections as rows vs config; ordering, colors and brand slugs (B004); cover/home
  page; whether one workspace can have more than one portal.
- Review flow: what the approval card shows (preview link, version, what changed since the last published
  version), the "BORRADOR" ribbon, and whether the preview page is public while the draft is pending.
- Reader experience: in-app portal navigation, notifications when a new report is published, PDF download via the
  `office` box, the phone twin's exact scope.
- Which product permissions people need (view MIS, manage catalog/requirements), the agent scopes and the list of
  sensitive verbs; migration number and the constraint tests.
- What to port from `auracore-mis` (its sample reports, manifest schema 2, `home`/`requested` kinds) if any real
  report is worth migrating; paths are the product's (`/mis/...`), never `/s/<token>/`.
- Where the extension points will be for later asks (subscriptions, rendering a panel's live widget inside a
  published report) so v1 does not block them.

## Rejected

- **Keeping `auracore-mis` as a Python service beside the product**: a second process, port and per-client VPS,
  its own auth, tokens, MCP/API, approval inbox and JSON state; customer data and audit would split across two
  systems. The prototype stays as the model's reference only.
- **Building MIS on `records` (B005)**: it is a publication and governance layer with fixed tables and real
  screens, not a generic record store; records is for the long tail of area controls.
- **Making MIS a set of dashboards (ADR 0135)**: live widgets answer a different question (daily operation,
  members only, no approval, versions, catalog, requirements or outside readers).
- **Its own auth, tokens or magic links**: product accounts, roles, audiences and the public-link pattern already
  exist; a second identity system is the one thing this product must not grow.
- **A second MCP server or HTTP API**: Tool Gateway verbs for agents, the product's `/mcp` and integration apps
  for outside clients.
- **Public file links alone**: loses catalog, versions, approval, freshness and required reports.
- **Editing a published report in place**: published versions are immutable; a change is a new version, approved
  and audited.

## Addendum (2026-12-27): two ways to deliver it — measured complexity

The user wants this as an embedded HTML viewer / lightweight BI (PowerBI-like) authored and kept by the agents;
after the review the delivery is open between **A (native in the fork, this ADR)** and **B (standalone PWA beside the
product, same login, MCP integration)**. The worry is maintenance inside agentes.chat: every upstream update already
sends us conflict files, and a native MIS adds ~14 files in high-churn areas. Churn measured over upstream's last 501
commits (`4ef31fd4bc..194988ee0e`):

| File a native MIS touches | Upstream changes / 501 commits |
| --- | --- |
| `packages/db/migrations/meta/_journal.json` | 31 |
| `packages/engine/src/tools/gateway.ts` | 35 |
| `packages/engine/src/tools/types.ts` | 16 |
| `packages/engine/src/tools/run-policy.ts` | 15 |
| `packages/engine/src/tools/directory.ts` | 10 |
| `apps/server/src/engine.ts` | 23 |
| `apps/server/src/app.ts` | 8 |
| `packages/engine/src/access.ts` | 7 |
| `packages/db/src/schema/index.ts` | 3 |
| `packages/i18n/src/en.ts` / `locales/es.json` (×12 locales) | 117 / 116 |
| `packages/client/src/api/queries.ts` / `types.ts` | 44 / 57 |

Integration points a standalone MIS depends on: `apps/server/src/auth.ts` **0** changes, `connectors/registry.ts` 0,
`packages/engine/src/connectors/mcp.ts` 15, `docker-compose.yml` 2.

**Option A — native (this ADR).** Build ≈ 8–11 focused days (schema + migration, `mis/*`, 8 tools + scopes +
approval wiring, portal + reader on an isolated origin, i18n in 12 locales, web + phone twin, tests/gate + skill).
Per upstream update: conflicts likely in the journal (every migration), i18n files, gateway/types/run-policy and client
queries/types; each gateway/types conflict is security-relevant and needs its tests; the migration-renumber dance
(0513 → 0549) repeats whenever upstream and the fork add migrations together. Estimate +2–4 h per update plus
regression risk. Upside: one timeline/audit, product design/i18n, native sidebar page and phone twin, direct
role/audience plumbing, live widget embedding inside a published report.

**Option B — standalone PWA beside the product (`auracore-mis`, already v0.8 / 67 tests, to put under git).**
- **One login**: the portal is served on the same origin under a path (`/informes/…`) through the instance's Caddy;
  the browser sends the existing Better Auth session cookie; the MIS server validates it by calling
  `GET /api/auth/get-session` (same origin) and maps the person to audiences (product roles or a per-workspace
  mapping). No second identity, no SSO/OIDC (the product has none). The Caddy route and a `mis` service live in
  `/opt/agentes/docker-compose.override.yml` (ops/new-instance.md §10: updates rewrite `docker-compose.yml`, never
  the override). Fallback if the override cannot replace the inline `caddyfile` config: subdomain + the prototype's
  magic link (a second login, worse).
- **PWA**: manifest + service worker (installable, offline shell and last catalog/report); on a phone it installs like
  an app (no native twin to write).
- **Agents publish through MCP, no code in agentes.chat**: the MIS server is connected as a **custom MCP server by
  URL** (ADR 0016 addendum): tools arrive with a level (`read`/`write`/`approval` — from annotations/verb/judge, an
  admin confirms), so `mis_release`/`mis_unpublish` can be `approval` level and get the product's own approval card;
  `MCP_CALLER_IDENTITY` (ADR 0181) makes every call carry a signed JWT in `_meta['chat.agentes/caller']` with
  `org`, `agent`, `run` and `user`, so MIS audits the agent, the run, the person behind and the approver; the `mis`
  skill is a DB row (an admin or the agent itself creates it) — **zero fork files change**.
- **Outside readers**: the prototype's secret links (hashed token, scope, expiry, revocation, no login).
- Build ≈ 4.5–6.5 focused days (git + cleanup, session check + audiences, PWA, MCP server + signed identity + tool
  levels, override/Caddy + backup of MIS data, skill + demo with a real GSF report). Per upstream update: **0 files
  in agentes.chat**, 10–15 min smoke (login works, the connector lists its tools, one signed call, one report
  loads). Risks: `/api/auth/get-session` shape or custom-MCP classification changing upstream (both low churn,
  caught by the smoke).
- Trade-offs of B: no native sidebar/menu entry (a link/pinned item, or a tiny single-file fork change later), the
  portal's own design/i18n (not the product's components), audit split between product tool-call audit and MIS
  events (linked by the signed run/person), phone as PWA instead of native screens, and no embedding of live Panels
  widgets inside a report without an iframe/public link.

Decision to take before building: A (native) or B (standalone PWA). The prototype (`~/auracore-apps/auracore-mis`,
v0.8, without git) stays as the executable specification of the bundle contract, preview→release flow, data-only
refresh with QA, catalog and required reports either way.
