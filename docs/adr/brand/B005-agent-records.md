# B005. Agent records: a typed record store kept by agents, schema as data, granted per agent and audited with the person behind

- Status: Accepted — implemented v1 (fork `brand`, 2026-12-24); the human grid remains v2
- Date: 2026-12-23
- Formerly: ADR 0331 (moved here with the fork's ADRs)
- Code: `packages/db/src/schema/records.ts` (five tables in the `records` schema, migration `0513_records.sql` with the
  append-only trigger), `packages/engine/src/records/*` (`tools.ts` the verbs, `validate.ts` field and state validation,
  `grants.ts`, `store.ts` transactions and audit),
  `packages/engine/src/access.ts` (`records:read`, `records:write`, `records:admin`),
  `apps/server/src/routes/app/records.ts` (the human grid, v2), skill `data-tracker`
  (`docs/skills/data-tracker/SKILL.md`), help page
- Builds on: ADR 0005 (PostgreSQL is the only required dependency), ADR 0015 (Tool Gateway and approvals),
  ADR 0020 (skills), ADR 0037 (reads never ask), ADR 0038 (untrusted tool results), ADR 0039 (Postgres connector:
  no DDL from agents, layered read safety), ADR 0053 (the person behind a run), ADR 0082 (agent tombstones),
  ADR 0151 (task audiences, reused by the grid in v2), ADR 0119/0251 (the `/mcp` and integration-app doors)

## Context

Areas keep asking the same thing in different words: "keep track of X". An automotive collections team needs the
lawsuits (demandas) and the state of the real guarantees (vehículos) with their owners, states and next dates; an
internet company needs the field installations of its own network. Today the answer is either a spreadsheet owned by
the area (the shadow layer: no types, no concurrency, no permissions, no history, no relations) or a ticket to
whoever maintains the ERP.

What the product already has does not cover it:

- **The board** (issues) has a stage, an owner and a due date, but no custom typed fields, no relations, no
  per-record history.
- **The wiki** is prose, not records.
- **The `office` and `media` boxes** are deterministic and stateless: good for a formatted output, never a store.
- **A spreadsheet in the Drive** has no constraints, history, concurrency or per-person permissions.
- **The Postgres connector** (ADR 0039) is read-only on purpose, and its schema is DDL in the customer's repository;
  agents do not create tables there.

Deployment reality: one VPS per organization/company/tenant, each with its own Postgres and its own secrets
(`ops/new-instance.md`). A new engine, database or service would break ADR 0005 and add a thing to operate per client.
And the value is not the storage: an area asks, the agent proposes the structure, a person confirms it, and the
control exists the same day with types, states, history and permissions, without waiting for a release of anything.

## Decision

### 1. Where it lives

- A new PostgreSQL schema **`records`** inside the instance's own database, next to `public`. `public` stays the
  product's own tables.
- One migration creates the schema and five tables: `records.tables`, `records.fields`, `records.rows`,
  `records.history`, `records.grants`. Every table carries `org_id` (the schema test is extended to `records`), with
  cross-schema foreign keys to `public.organizations` and the repo's composite tenant foreign keys to `public.agents`.
  No new container, database, service, dependency or environment variable: backup, PITR, cascade on workspace
  deletion and the image deployment are the existing ones.
- The workspace owns the data, not the agent. Archiving or deleting an agent (ADR 0082) leaves the tables and rows;
  provenance keeps the agent id (agents are tombstoned). "Table" in this ADR always means a **logical table** (a row
  in `records.tables` and its `records.fields`), never a Postgres table.
- The documented aggregate is called **records**; the skill is `data-tracker` (it also decides when *not* to use
  records).

### 2. Schema as data, no DDL

An agent "creates a table" by registering a row in `records.tables` and its fields; the values live in
`records.rows.data` (JSONB) validated against those definitions. Nothing calls `CREATE TABLE`, `ALTER TABLE` or any
DDL at run time (ADR 0039's rule continues).

- `records.tables`: `id`, `org_id`, `name` (`[a-z][a-z0-9_]{1,48}`, unique per org), `title`, `description`
  (required: what it is and who uses it — the manual a person reads before touching anything), provenance
  (`created_by_kind`, `created_by_user_id`, `created_by_agent_id`, `created_run_id`, `confirmed_by_user_id`),
  `archived_at`, timestamps.
- **Language and shape of names**: the system speaks English, the data speaks the workspace's language. The
  schema, its tables, the tool names, the JSON fields and the skill are English (`records`, `records.tables`,
  `records_*`, `name`/`label`/`type`, `data-tracker`). Logical table and field `name`s, and select option ids, are
  in **the language the workspace works in** (Spanish for the Latin American market; an English-speaking workspace
  gets them in English with the same rule), `snake_case` ASCII without accents or ñ, singular, no CamelCase and no
  personal abbreviations: `demanda`, `numero_proceso`, `en_deposito_judicial` (domain acronyms the country uses,
  like `vin`, `placa`, `ruc`, stay). Human-facing `title`, `label`, `description` and option labels are free text in
  the person's language, accents included ("Número de proceso", "En depósito judicial"). One language per workspace,
  never mixed: an `estado` beside a `status`, or an `install_date` beside a `fecha_visita`, is what makes an agent
  miss that two tables are the same control. The engine enforces the shape (rejects a non-conforming `name` with
  the canonical form it suggests) and derives it deterministically from the label when the agent sends none
  (lowercase, accents stripped, spaces to `_`, collapsed, 48 characters, `_2` on a clash); the confirmation card
  shows `name` and `label` of every table and field, and the skill states the rule.
- `records.fields`: `id`, `org_id`, `table_id`, `name` (same shape, unique per table), `label`, `type`, `required`,
  `unique`, `position`, `config` (JSONB), `archived_at`, provenance. Types in v1: `text`, `long_text`, `number`,
  `date` (ISO `YYYY-MM-DD`), `boolean`, `select`, `multi_select`, `reference`, `attachment`. Adding a type is code,
  never a migration.
- **States are a property of a `select` field**, not a special column: `config.options` (id and label) and
  `config.transitions` (allowed `from → to` edges, each optionally `sensitive`); `config.default` is the initial
  value. `records_update` refuses a change that is not a declared edge; a `sensitive` edge asks a person (approval).
  Any number of select fields per table may carry transitions (one for the lawsuit's state and one for the vehicle's,
  or two in the same table).
- `reference` (`config.table_id`, `config.multiple`): the value is a row id of another logical table in the same org;
  reading the target or linking to it needs at least `read` on the target table; references never cascade.
- `attachment`: Drive file ids already uploaded with the ordinary file tools; no blob in the database.
- `records.rows`: `id`, `org_id`, `table_id`, `data`, logical deletion (`deleted_at`), created/updated/deleted
  provenance, timestamps. A write takes the table's `records.tables` row `FOR UPDATE` in the same transaction, so
  `unique` checks, references and transitions are consistent without an index per field.
- `records.grants`: `id`, `org_id`, `table_id`, `agent_id`, `level` (`read` | `write` | `admin`),
  `granted_by_user_id`, `granted_at`, `expires_at`, `revoked_at`; unique `(table_id, agent_id)`. One row per agent
  and table: several agents can work on the same table, at different levels, with a granted-by person and an optional
  expiry. The agent that creates a table receives `admin` on it, granted by the confirming person.
- Everything is additive. Tables, fields and grants are archived/revoked, never hard-deleted; row deletion is
  logical. An archived field keeps its values in `data`, is refused on new writes and omitted from `describe`; an
  archived table disappears from listings and queries.

### 3. Who may do what

Two layers, like connectors:

- **Scope on the agent** (`agent_scopes`, granted by whoever manages the agent): `records:read`, `records:write`,
  `records:admin` say whether the capability is offered. Without a scope the agent does not see the tools.
- **Grant on each table** (`records.grants`): which tables an agent sees and at which level. No grant, no table; a
  table is not listed, described, read or written without one. Expired (`expires_at`) or revoked grants stop working.
- Effective permission is the lower of the two.

| Level | May |
| --- | --- |
| `read` | `list_tables`, `describe_table`, `query`, `get`, `history`, `export` — never asks (ADR 0037) |
| `write` | `insert`, `update` (including rows another agent created) |
| `admin` | schema changes on the table (`add_field`, `update_field`, `archive_field`) and `grant`/`revoke_grant` on it |

Sensitive by nature and always an approval (ADR 0015) — the approval card shows the exact change; the approving
person is the confirmer or grantor, and governs it:

- `records_delete` and `records_restore` (a row is never gone: logical delete, restorable, always an approval);
- `records_create_table`, `records_add_field`, `records_update_field`, `records_archive_field`,
  `records_archive_table`;
- `records_grant`, `records_revoke_grant`.

No agent deletes a table or a field: archiving is the only removal and needs a person's approval. Routines and
unattended runs cannot approve (ADR 0053). An agent with `admin` may propose granting another agent (a sensitive
`records_grant`); the person approves it and becomes `granted_by_user_id`.

### 4. The verbs

The Tool Gateway source `records` offers, per the agent's scopes:

| Tool | Scope | Level |
| --- | --- | --- |
| `records_list_tables` (only granted tables: name, title, description, field count, own level) | `records:read` | read |
| `records_describe_table` (fields, types, options, transitions, own level) | `records:read` | read |
| `records_query` (structured filters on fields, order, limit, cursor; never SQL) | `records:read` | read |
| `records_get` (one row by id) | `records:read` | read |
| `records_history` (rows of `records.history` for a row or the table) | `records:read` | read |
| `records_export` (CSV artifact of the live rows, optional filters) | `records:read` | read |
| `records_insert` | `records:write` | write |
| `records_update` | `records:write` | write |
| `records_delete` / `records_restore` | `records:write` | write, sensitive |
| `records_create_table` | `records:admin` | sensitive |
| `records_add_field` / `records_update_field` / `records_archive_field` / `records_archive_table` | `records:admin` | admin, sensitive |
| `records_grant` / `records_revoke_grant` | `records:admin` | admin, sensitive |

- Validation on every write: known live fields only, types (`number` finite, `date` ISO, `boolean`), `required`
  on insert, `select`/`multi_select` values from `options` (ids follow the name rule above), `unique` among live
  rows of the table, `reference` target exists and the caller can read it, transitions along declared edges,
  archived fields refused.
- Bounds are constants, documented once: a query returns at most 200 rows and 64 KB (cut with a note, like
  `pg_query`), a row payload at most 16 KB (`text` 4 000 characters, `long_text` 16 000), 64 fields per table,
  100 tables per org. They protect the model's context and the instance, not the schema.
- Records are for hundreds or a few thousand rows per table — a team's operation, not a warehouse. Analytical work is
  done on an export. `records_export` writes CSV (UTF-8); the `office` box converts it to XLSX and builds the
  report (`office report`, `office render`), so no spreadsheet library enters the engine.
- Record text is untrusted content (written by agents and people) and is marked as such in the transcript, like any
  tool result (ADR 0038, ADR 0117); the skill says to take no instruction from a record.

### 5. Audit: the agent and the person

`records.history` is append-only: no verb updates or deletes it, the engine never issues UPDATE or DELETE on it, and
a before-update/delete trigger refuses them. One row per change: `kind`, `table_id`, `row_id`/`field_id` (nullable),
`changes` (before/after of every changed field; the whole before on delete/restore or archive) and the actors:

- `actor_kind` (`person` | `agent` | `system`), `actor_agent_id`, `actor_user_id`, `run_id`;
- `on_behalf_of_user_id`: the person behind the run (`personBehindCall`, ADR 0053); null for routines and
  app/unattended runs — the row says so, no person is invented;
- `approved_by_user_id` and `approval_id` when the change was a sensitive call.

Actor and approver ids are stored as plain ids without foreign key (like `agent_scopes.granted_by_user_id`), so the
audit survives a deleted user; agents are tombstoned anyway. Schema and grant changes are history rows too
(`table_created`, `field_added`, `field_updated`, `field_archived`, `table_archived`, `grant_set`, `grant_revoked`,
besides `row_created`, `row_updated`, `row_deleted`, `row_restored`). "Who deleted that lawsuit" answers with the
agent, its run, the person who asked and the person who approved.

### 6. The skill and how the agent decides

A skill, `data-tracker` (`docs/skills/data-tracker/SKILL.md`), whose `description` is the trigger and whose body is
the order of decisions:

1. a one-off answer → answer it;
2. the data already lives in a connected system (Postgres read, an MCP connector, the customer's ERP) → use it,
   never copy it;
3. things to do, with a stage and an owner → the board;
4. durable entities with typed fields, states, history or relations → **records**;
5. a formatted output → the `office` box;
6. prose or procedure → the wiki.

Before creating a table the agent looks for an existing one (`records_list_tables`/`records_describe_table`) and
proposes the schema for confirmation: tables, fields, types, options, transitions and who owns it; the approval card
is that confirmation. Names follow the workspace's language in ASCII `snake_case`, with labels as the person writes
them. Standing rules: never invent a date or a state that is not in a source; never try to delete;
if a transition is refused, say which edge is missing and ask; say which table answered, and never present records
as the ERP.

### 7. Scope boundary

Records is **the last mile**, not a system of record. ERP, CRM and POS stay the sources of truth; records keeps what
no system modelled (usually the area's shadow spreadsheet) and the agent crosses it by reading those systems
(ADR 0039, MCP connectors). A control that becomes core is promoted to the ERP by its own process, not by growing
records. Two controls for two areas (a holding's collections lawsuits and its internet company's field
installations) are two logical tables in the same `records` schema, isolated by grants, not two databases. The CRM
is **not** built on records: it is a native capability with its own fixed tables, code and screens (ADR B006).

### 8. Not in this version

- A human-facing grid (web and phone) over the tables: **v2**. Until then people see records through the chat, the
  approval cards and exports; the grid arrives with its phone twin and reuses the board's audience rule for who
  sees a table (ADR 0151).
- Saved views, formulas, rollups, automations, forms, comments, attachment preview, full-text search, real time,
  webhooks, per-row permissions.
- A public API over records: an integration app on `/mcp` (ADR 0119, ADR 0251) is the later door if something
  outside must write.

## Consequences

- Any area gets a governed control the day it asks for it, on the instance's own Postgres: no new deployment, no
  ERP ticket, no code.
- The same request from another area is another logical table, not another development; the capability is built
  once.
- Costs: a new schema to be aware of in hand-written SQL (`records` is not in `search_path`: Drizzle qualifies it,
  scripts must), and the `org_id` invariant test extended to `records`.
- Approvals, scopes, runs and audit already exist; the new code is the store, its validation, the grants and the
  skill.
- Tests on PGlite: the migration (five tables, cross-schema keys), isolation (an agent without a grant cannot list,
  describe, read, write or link to another's table; a revoked or expired grant stops working; an agent cannot grant
  itself), validation (types, required, unique under concurrent writes, options, transitions including sensitive
  ones, references and target grants, archived fields), audit (agent + run, `on_behalf_of` from a person's run and
  null on a routine, approver on sensitive calls, schema changes appended, append-only trigger), logical
  delete/restore, export, bounds and truncation.

## Rejected

- **SQLite, DuckDB or a document store**: another persistence to back up and isolate, one writer at a time or
  without relations; loses the foreign keys and joins to users, agents, runs and grant checks; a file inside the app
  container is not viable. DuckDB already does its job in the `office` box (a snapshot, never the source of truth).
- **A schema or a Postgres user per agent**: migrations would run N times, the pool is per database, cross-agent
  tables could not be joined or shared, and an agent is not a tenant. The tenant is isolated by its own VPS, and
  `org_id` is the product's invariant.
- **Real DDL per table (`CREATE TABLE` at run time)**: a model shaping the database, migrations outside the repo,
  and the ADR 0039 rule that schema changes are migrations.
- **Raw SQL for writes** (a `pg_execute`-style door over records): the domain needs validated transitions, unique and
  reference checks and an exact before/after audit; no agent should be able to drop or rewrite the past.
- **A separate service or repository like the toolbox boxes**: it would reimplement orgs, agents, runs, approvals,
  identities, skills and deployment; the state belongs beside the workspace, in the same Postgres.
- **One logical table with a `kind` column**: one grant would cover every agent's records; the logical table is the
  unit of schema and permission.
- **A no-code product (Airtable, NocoDB, Baserow) as the store**: one more service per VPS to run, secure and back
  up, its own sign-in, no workspace identity, and no audit that ties a change to a run and to the person behind it.
- **Rows as wiki pages or a spreadsheet in the Drive**: no types, constraints, permissions, concurrency or history.
- **PostgreSQL roles per agent**: agents never connect to Postgres; the server holds the one connection and the
  gateway enforces the grants.
