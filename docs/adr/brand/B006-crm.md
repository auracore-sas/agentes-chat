# B006. Native CRM in the core: fixed tables, fixed verbs, agents and people on the same pipeline

- Status: Proposed (fork `brand`) — **first draft, to refine with calm before building** (see "To refine")
- Date: 2026-12-23
- Code (planned): `packages/db/src/schema/crm.ts` (tables in `public`, one migration),
  `packages/engine/src/crm/*` (`tools.ts` the `crm_*` verbs, `deals.ts` stage rules, `duplicates.ts`),
  `packages/engine/src/access.ts` (`crm:read`, `crm:write`), `apps/server/src/routes/app/crm.ts`,
  web screens under `apps/web/src/pages/crm/*` and their phone twin under `apps/mobile/src/features/crm/*`,
  skill `crm` (`docs/skills/crm/SKILL.md`), help page
- Builds on: ADR 0005 (PostgreSQL is the only required dependency), ADR 0015 (Tool Gateway and approvals),
  ADR 0020 (skills), ADR 0037 (reads never ask), ADR 0053 (the person behind a run), ADR 0082 (agent
  tombstones), ADR 0151 (task audiences, the shape for per-owner visibility later), ADR B005 (agent records, a
  sibling capability, not the base of this one)
- Related: the roadmap line "next phase: task manager and CRM"; the board (`issues`) already covers tasks and
  human projects with a Kanban, so this ADR is only the CRM

## Context

The commercial roadmap already offers a CRM as the next phase, and a collections or sales area asks for the same
things every time: who the customer is (company and contacts), what is being sold (deals), where each one stands
(a pipeline with stages), what has been done (a timeline of activities), who is responsible and when the next step
is. Today that lives in a spreadsheet per area, or in nothing.

The product already has what a CRM needs around it: workspaces with roles, people and agents, runs, approvals,
the Tool Gateway, the audit of tool calls with the person behind them (ADR 0053), Drive, the `office` box, i18n
and the design kit. What it lacks is the CRM itself.

Two shapes were on the table and the owner picked the second:

- **A module on `records` (ADR B005)**: dynamic schema, generic verbs, generic grid. Fine for the long tail
  (lawsuits, field installations), but a CRM needs fixed integrity, duplicates control, real screens, reports and
  a pipeline that behaves the same everywhere.
- **A native capability in the core with its own fixed schema, tables, columns and code**: one CRM every
  workspace has, like the board or the wiki.

Also considered: standing up an external tool on a second VPS and reaching it through MCP or its API. Kaneo (MIT:
boards, Gantt, MCP) duplicates the board we already have; wacrm / Fabula (MIT: a self-hosted WhatsApp CRM
template with a shared inbox, contacts, pipelines, broadcasts and automations on the WhatsApp Business API) is
half CRM, half WhatsApp inbox and its own Next.js + Supabase app. Running either per client would add a second VPS
per company (against `ops/new-instance.md`), another sign-in, another backup and another place where customer data
lives; and changes made by an agent would not carry the run, the person behind it or the approval chain unless
wrapped through our gateway anyway.

## Decision

### 1. A native capability with a fixed schema

- Tables in `public` (the application's own, like `issues` and `wiki_pages`), every one with `org_id` (the schema
  test covers them), columns fixed in one migration, English identifiers (`crm_*`), labels through i18n (Spanish
  in our market). No runtime DDL and no dependency on `records`: the two capabilities share the product's
  primitives (orgs, agents, runs, approvals, Drive, kit), not tables.
- **`crm_stages`** (per workspace): `id`, `org_id`, `name`, `position`, `kind` (`open` | `won` | `lost`). Seeded
  on first use with the default pipeline (prospección, contactado, propuesta, negociación, ganado, perdido),
  editable by administrators; a stage's `kind` decides whether reaching it closes the deal.
- **`crm_companies`**: `id`, `org_id`, `name` (required), `tax_id` (RUC/CNPJ/NIT as the workspace writes it,
  unique among live rows of the org when present), `website`, `sector`, `phone`, `owner_user_id`, `notes`,
  `archived_at`, timestamps.
- **`crm_contacts`**: `id`, `org_id`, `company_id` (nullable), `name` (required), `email` (unique among live rows
  of the org, lowercased, when present), `phone`, `title`, `owner_user_id`, `archived_at`, timestamps.
- **`crm_deals`**: `id`, `org_id`, `title` (required), `company_id`, `contact_id` (nullable), `stage_id`
  (required), `amount` (numeric, nullable), `currency` (default per workspace, USD unless set), `expected_close_date`,
  `next_action_date`, `owner_user_id`, `lost_reason` (required when moving to a `lost` stage), `archived_at`,
  timestamps.
- **`crm_activities`** (append-only timeline, one per deal, company or contact): `id`, `org_id`, `deal_id` /
  `company_id` / `contact_id` (at least one), `kind` (`call` | `meeting` | `email` | `whatsapp` | `note` |
  `stage_change`), `at`, `note`, `attachment_id` (a Drive file), `meta` (JSONB: for `stage_change`, from and to),
  the actor (`actor_kind`, `actor_user_id`, `actor_agent_id`, `run_id`, `on_behalf_of_user_id`,
  `approved_by_user_id`), created at. The engine writes the `stage_change` activity inside the same transaction as
  `crm_move_deal`, so the deal's story and its stage history are one timeline. Nothing updates or deletes it.
- Archiving (companies, contacts, deals) is logical; nothing is hard-deleted.

### 2. Agents: fixed verbs, the same scopes as the rest of the product

- Two scopes in `agent_scopes`, granted by whoever manages the agent: `crm:read`, `crm:write`.
- Fixed tools in the Tool Gateway: `crm_search` (companies, contacts, deals by text and structured filters),
  `crm_get_deal` (deal with its company, contact and recent timeline), `crm_list_pipeline` (counts and amounts by
  stage), `crm_create_company`, `crm_create_contact`, `crm_create_deal`, `crm_update_deal`, `crm_move_deal`
  (validates the stage catalog and the `won`/`lost` rules), `crm_log_activity`, `crm_find_duplicates` (by tax id,
  email or phone) and `crm_archive_deal` / `crm_archive_company` / `crm_archive_contact` (sensitive: always an
  approval, ADR 0015).
- Reads never ask (ADR 0037). Normal writes do not ask; archiving and anything irreversible does.
- Every tool call is audited by the gateway with its run, and the timeline rows carry the same trio the records
  history does: the agent, its run, the person behind it (`personBehindCall`, nullable for routines) and the
  approver when a person approved.
- A skill, `crm`, teaches the pipeline: look for duplicates before creating, log every management as an activity,
  never invent an amount, a date or a stage that is not in a source, ask before archiving, and read the
  workspace's stage names from `crm_stages` instead of assuming them.
- The free text of a note is untrusted content, marked as such like any tool result (ADR 0038).

### 3. People and screens (web, with its phone twin)

- Workspace members use the CRM in the app, as they use the board: members read and edit companies, contacts,
  deals and activities; administrators manage the stage catalog. Per-owner or per-team visibility, if a client
  asks, reuses the board's audience shape (ADR 0151) and is not in v1.
- Screens, built with the product's kit and its UI rules: the **pipeline** (Kanban whose columns are the
  workspace's stages; a card shows title, company, amount, owner and next action; dragging moves the stage with the
  same rules as `crm_move_deal`; filters by owner, stage, next action and text), the **deal list** (sortable,
  filterable), the **company and contact pages** (their data, their deals and their timeline) and the **deal
  page** (fields, timeline, append an activity). The phone carries the pipeline and the detail with its twin.
- The CRM's pipeline is its own screen, not the generic Kanban of `records`.

### 4. Reports and routines

- `records_export` is records' door; the CRM's is a snapshot export to CSV in the Drive (same pattern), which the
  `office` box turns into the weekly pipeline PDF (`office report`, `office render`).
- Routines the module teaches: deals with no activity for N days, the weekly pipeline summary to the owner. The
  agent decides the wording; the numbers come from `crm_list_pipeline` and the export.

### 5. Not in this version

- Not built on `records` (B005) and not a module on it: fixed schema and code, as decided here.
- Not a WhatsApp inbox: a shared inbox, atendentes and broadcasts on the WhatsApp Business API is a separate
  capability (wacrm's ideas, its own ADR if asked). The fork already has the WhatsApp plugin (`wacli`, a linked
  device) and the Instagram connector (DMs) as building blocks.
- Not an integration with an external CRM (HubSpot, Salesforce): a client that already owns a CRM connects it as
  an MCP connector; this capability is for workspaces without one.
- Quotes, products, invoices, inventory, custom fields, duplicate merging, per-owner visibility, import wizards
  (the agent can import a spreadsheet with the `office` box and `crm_create_*`).
- Not for another VPS or another database: same Postgres, same image, same backup, no new service.

## Consequences

- The CRM ships with the product in the client's own VPS, unlimited users, same backup, upgrade and audit; the
  commercial offer's "next phase: CRM" becomes a native feature and not another subscription.
- The fork's surface: mostly new files plus small registrations (`schema/index.ts`, `access.ts` scopes, a route
  file, navigation, i18n keys). The larger part is UI (web and its phone twin), which is ordinary product work in
  this fork; upstream conflicts stay the usual ones and the ADR lives under `docs/adr/brand/` (ADR B006, never
  upstream's numbering).
- Tests on PGlite: schema and constraints, stage rules (`lost` needs a reason, `won`/`lost` close), duplicates,
  the timeline append-only and its `stage_change` rows, actor trio and approver, archive approval; web tests for
  the screens and their empty states; i18n keys.
- Risk to watch: a CRM attracts scope (custom fields, quotes, automation). v1 keeps the fixed schema; anything
  beyond it is another decision with its own ADR.

## To refine (with calm, before building)

- Field list per entity: what is truly required; tax id per country (RUC, CNPJ, NIT), currency default and
  whether it lives on the workspace, phone/email shapes, multiple contacts per company, address.
- Whether `owner_user_id` lives only on deals or also on companies/contacts; how visibility is decided (all
  members like the board, or owner/team from the start).
- Stage catalog: default names and whether moves are free between stages or only along an order; who may
  reorder or delete a stage with deals in it.
- Timeline: one `crm_activities` with `meta` (drafted here) versus a separate `crm_deal_events`; whether an agent
  write should always create an activity on its own.
- Duplicate rules: exact tax id, lowercased email, phone digits; whether v1 merges duplicates or only warns.
- The skill's text and how the agent learns the workspace's stage names; what `crm_search` returns (hidden
  fields? amounts?).
- Screen inventory and the phone twin's exact scope (pipeline and detail only?), empty states, catalog entries in
  `tools/catalog`.
- Which product permission (if any) people need beyond membership; agent scopes and the approvals list.
- The export columns the `office` report profile needs; whether a standard CRM report profile ships in the box.
- Where the extension point for custom fields will be, so v1 does not block it; migration number and the
  `org_id` test (it covers `public` automatically; add constraint tests for the new tables).

## Rejected

- **A module over `records` (B005)**: dynamic schema, generic verbs, generic grid; a CRM needs fixed integrity,
  duplicate control, real screens and reports. Records stays the last mile for what no feature models.
- **External tools on a second VPS, reached by MCP or API** (kaneo, wacrm/Fabula): kaneo duplicates the board;
  every second app adds a VPS per client, another sign-in, backup, deploy and a split of customer data; and the
  agent's changes would not flow through our run identity, approvals and audit. Both are MIT and their ideas can
  be borrowed; their code is a Next.js app of its own, not embeddable in this Bun/Hono/Drizzle server without a
  rewrite.
- **A WhatsApp inbox or broadcasts inside CRM v1**: a different capability with its own decision.
- **Custom fields from day one**: fixed columns in v1; the extension point is designed later, not guessed now.
