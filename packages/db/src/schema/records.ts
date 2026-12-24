import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { agents } from "./agents";
import { organizations } from "./tenancy";

/** The fork's record store lives in its own schema beside `public` (ADR B005). */
export const recordsSchema = pgSchema("records");

export type RecordActorKind = "person" | "agent" | "system";

export type RecordFieldType =
  | "text"
  | "long_text"
  | "number"
  | "date"
  | "boolean"
  | "select"
  | "multi_select"
  | "reference"
  | "attachment";

export interface RecordSelectOption {
  id: string;
  label: string;
}

export interface RecordTransition {
  from: string;
  to: string;
  sensitive?: boolean;
}

export interface RecordFieldConfig {
  options?: RecordSelectOption[];
  transitions?: RecordTransition[];
  default?: string | string[] | number | boolean | null;
  table_id?: string;
  multiple?: boolean;
}

export type RecordGrantLevel = "read" | "write" | "admin";

export type RecordHistoryKind =
  | "table_created"
  | "field_added"
  | "field_updated"
  | "field_archived"
  | "table_archived"
  | "grant_set"
  | "grant_revoked"
  | "row_created"
  | "row_updated"
  | "row_deleted"
  | "row_restored";

export interface RecordHistoryChange {
  before?: unknown;
  after?: unknown;
}

/**
 * A logical records table: schema as data, never Postgres DDL (ADR B005). `name` is the workspace's language, ASCII
 * snake_case; `title` and `description` are free text for people. Archived tables leave every listing and query.
 */
export const recordTables = recordsSchema.table(
  "tables",
  {
    id: uuid()
      .primaryKey()
      .$defaultFn(() => Bun.randomUUIDv7()),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    createdByKind: text().$type<RecordActorKind>().notNull(),
    createdByUserId: text(),
    createdByAgentId: uuid(),
    createdRunId: uuid(),
    confirmedByUserId: text(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("records_tables_org_name").on(t.orgId, t.name),
    unique("records_tables_org_id_id").on(t.orgId, t.id),
    index("records_tables_org").on(t.orgId),
  ],
);

/** A field of a logical table: type, constraints and config (options, transitions, reference target, default). */
export const recordFields = recordsSchema.table(
  "fields",
  {
    id: uuid()
      .primaryKey()
      .$defaultFn(() => Bun.randomUUIDv7()),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    tableId: uuid().notNull(),
    name: text().notNull(),
    label: text().notNull(),
    type: text().$type<RecordFieldType>().notNull(),
    required: boolean().notNull().default(false),
    unique: boolean().notNull().default(false),
    position: integer().notNull().default(0),
    config: jsonb().$type<RecordFieldConfig>().notNull().default({}),
    createdByKind: text().$type<RecordActorKind>().notNull(),
    createdByUserId: text(),
    createdByAgentId: uuid(),
    createdRunId: uuid(),
    confirmedByUserId: text(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.orgId, t.tableId], foreignColumns: [recordTables.orgId, recordTables.id] }).onDelete(
      "cascade",
    ),
    unique("records_fields_table_name").on(t.tableId, t.name),
    unique("records_fields_org_table_id_id").on(t.orgId, t.tableId, t.id),
    index("records_fields_table").on(t.orgId, t.tableId, t.position),
  ],
);

/** A row of a logical table: values in `data` (JSONB), validated against its fields; deletion is logical. */
export const recordRows = recordsSchema.table(
  "rows",
  {
    id: uuid()
      .primaryKey()
      .$defaultFn(() => Bun.randomUUIDv7()),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    tableId: uuid().notNull(),
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    deletedAt: timestamp({ withTimezone: true }),
    createdByKind: text().$type<RecordActorKind>().notNull(),
    createdByUserId: text(),
    createdByAgentId: uuid(),
    createdRunId: uuid(),
    updatedByKind: text().$type<RecordActorKind>(),
    updatedByUserId: text(),
    updatedByAgentId: uuid(),
    updatedRunId: uuid(),
    deletedByKind: text().$type<RecordActorKind>(),
    deletedByUserId: text(),
    deletedByAgentId: uuid(),
    deletedRunId: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.orgId, t.tableId], foreignColumns: [recordTables.orgId, recordTables.id] }).onDelete(
      "cascade",
    ),
    unique("records_rows_org_id_id").on(t.orgId, t.id),
    index("records_rows_table").on(t.orgId, t.tableId).where(sql`${t.deletedAt} is null`),
  ],
);

/** Append-only audit rows: one per change, with the agent, its run, the person behind it and the approver. */
export const recordHistory = recordsSchema.table(
  "history",
  {
    id: uuid()
      .primaryKey()
      .$defaultFn(() => Bun.randomUUIDv7()),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    tableId: uuid().notNull(),
    rowId: uuid(),
    fieldId: uuid(),
    kind: text().$type<RecordHistoryKind>().notNull(),
    changes: jsonb().$type<RecordHistoryChange>().notNull().default({}),
    actorKind: text().$type<RecordActorKind>().notNull(),
    actorAgentId: uuid(),
    actorUserId: text(),
    runId: uuid(),
    onBehalfOfUserId: text(),
    approvedByUserId: text(),
    approvalId: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.orgId, t.tableId], foreignColumns: [recordTables.orgId, recordTables.id] }).onDelete(
      "cascade",
    ),
    index("records_history_table").on(t.orgId, t.tableId, t.createdAt),
    index("records_history_row").on(t.orgId, t.rowId, t.createdAt),
  ],
);

/** One grant per agent and logical table, with the level, the person who granted it and an optional expiry. */
export const recordGrants = recordsSchema.table(
  "grants",
  {
    id: uuid()
      .primaryKey()
      .$defaultFn(() => Bun.randomUUIDv7()),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    tableId: uuid().notNull(),
    agentId: uuid().notNull(),
    level: text().$type<RecordGrantLevel>().notNull(),
    grantedByUserId: text(),
    grantedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ columns: [t.orgId, t.tableId], foreignColumns: [recordTables.orgId, recordTables.id] }).onDelete(
      "cascade",
    ),
    foreignKey({ columns: [t.orgId, t.agentId], foreignColumns: [agents.orgId, agents.id] }).onDelete("cascade"),
    unique("records_grants_table_agent").on(t.tableId, t.agentId),
    index("records_grants_agent").on(t.orgId, t.agentId),
  ],
);
