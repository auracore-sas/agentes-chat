import { and, asc, type Executor, eq, inArray, isNull, schema } from "@agenteschat/db";
import { ForbiddenError, NotFoundError } from "../errors";

const { recordGrants, recordTables, recordFields } = schema;

export type RecordAccessLevel = "read" | "write" | "admin";
export type RecordTableRow = typeof recordTables.$inferSelect;
export type RecordFieldRow = typeof recordFields.$inferSelect;

const RANK: Record<RecordAccessLevel, number> = { read: 1, write: 2, admin: 3 };
export const levelAllows = (have: RecordAccessLevel | null, need: RecordAccessLevel): boolean =>
  have !== null && RANK[have] >= RANK[need];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The live, unexpired grant level of an agent on a table (null: no grant). */
export async function effectiveGrant(
  db: Executor,
  orgId: string,
  agentId: string,
  tableId: string,
): Promise<RecordAccessLevel | null> {
  const [row] = await db
    .select({
      level: recordGrants.level,
      revokedAt: recordGrants.revokedAt,
      expiresAt: recordGrants.expiresAt,
    })
    .from(recordGrants)
    .where(and(eq(recordGrants.orgId, orgId), eq(recordGrants.agentId, agentId), eq(recordGrants.tableId, tableId)));
  if (!row || row.revokedAt) return null;
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;
  return row.level;
}

/** All live tables granted to an agent, with its effective level. */
export async function grantedTables(
  db: Executor,
  orgId: string,
  agentId: string,
): Promise<{ table: RecordTableRow; level: RecordAccessLevel }[]> {
  const rows = await db
    .select({
      table: recordTables,
      level: recordGrants.level,
      revokedAt: recordGrants.revokedAt,
      expiresAt: recordGrants.expiresAt,
    })
    .from(recordGrants)
    .innerJoin(recordTables, and(eq(recordTables.id, recordGrants.tableId), eq(recordTables.orgId, orgId)))
    .where(and(eq(recordGrants.orgId, orgId), eq(recordGrants.agentId, agentId), isNull(recordTables.archivedAt)))
    .orderBy(asc(recordTables.name));
  const now = Date.now();
  const out: { table: RecordTableRow; level: RecordAccessLevel }[] = [];
  for (const row of rows) {
    if (row.revokedAt) continue;
    if (row.expiresAt && row.expiresAt.getTime() <= now) continue;
    out.push({ table: row.table, level: row.level });
  }
  return out;
}

/** A live table by name (or id), or NotFound. */
export async function liveTable(
  db: Executor,
  orgId: string,
  ref: string,
  opts: { includeArchived?: boolean } = {},
): Promise<RecordTableRow> {
  const key = ref.trim();
  if (!key) throw new NotFoundError("Table not found", "records.table_not_found");
  const [row] = UUID_RE.test(key)
    ? await db
        .select()
        .from(recordTables)
        .where(and(eq(recordTables.orgId, orgId), eq(recordTables.id, key)))
    : await db
        .select()
        .from(recordTables)
        .where(and(eq(recordTables.orgId, orgId), eq(recordTables.name, key)));
  if (!row || (!opts.includeArchived && row.archivedAt)) {
    throw new NotFoundError(
      row?.archivedAt ? `Table "${row.name}" is archived` : `Table "${key}" not found`,
      "records.table_not_found",
    );
  }
  return row;
}

/**
 * Resolves a live table the agent is granted at `need` (lower of scope and grant: the scope is the gateway's).
 * No grant or a lower level is refused with the level it holds.
 */
export async function grantedTable(
  db: Executor,
  orgId: string,
  agentId: string,
  ref: string,
  need: RecordAccessLevel,
): Promise<{ table: RecordTableRow; level: RecordAccessLevel }> {
  const table = await liveTable(db, orgId, ref);
  const level = await effectiveGrant(db, orgId, agentId, table.id);
  if (!level) {
    throw new ForbiddenError(
      `This agent has no grant on table "${table.name}". A table's administrator must grant access first.`,
      "records.no_grant",
    );
  }
  if (!levelAllows(level, need)) {
    throw new ForbiddenError(
      `This agent has ${level} access on table "${table.name}" and needs ${need}. A table's administrator can widen the grant.`,
      "records.level_denied",
    );
  }
  return { table, level };
}

/** Fields of a table ordered by position and name, optionally only live ones. */
export async function tableFields(
  db: Executor,
  orgId: string,
  tableId: string,
  opts: { includeArchived?: boolean } = {},
): Promise<RecordFieldRow[]> {
  const rows = await db
    .select()
    .from(recordFields)
    .where(and(eq(recordFields.orgId, orgId), eq(recordFields.tableId, tableId)))
    .orderBy(asc(recordFields.position), asc(recordFields.name));
  return opts.includeArchived ? rows : rows.filter((f) => !f.archivedAt);
}

/** Resolves a live field of a table by name (or id). */
export async function liveField(db: Executor, orgId: string, tableId: string, ref: string): Promise<RecordFieldRow> {
  const key = ref.trim();
  const fields = await tableFields(db, orgId, tableId, { includeArchived: true });
  const field = UUID_RE.test(key) ? fields.find((f) => f.id === key) : fields.find((f) => f.name === key);
  if (!field) throw new NotFoundError(`Field "${key}" not found`, "records.field_not_found");
  if (field.archivedAt) throw new ForbiddenError(`Field "${field.name}" is archived`, "records.field_archived");
  return field;
}

/** Field count per table for one organization, live fields only. */
export async function fieldCounts(db: Executor, orgId: string, tableIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (tableIds.length === 0) return out;
  const rows = await db
    .select({ tableId: recordFields.tableId, id: recordFields.id, archivedAt: recordFields.archivedAt })
    .from(recordFields)
    .where(and(eq(recordFields.orgId, orgId), inArray(recordFields.tableId, tableIds)));
  for (const row of rows) {
    if (row.archivedAt) continue;
    out.set(row.tableId, (out.get(row.tableId) ?? 0) + 1);
  }
  return out;
}
