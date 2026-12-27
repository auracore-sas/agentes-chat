import type { RecordFieldConfig, RecordFieldType, RecordGrantLevel, RecordHistoryKind } from "@agenteschat/db";
import { and, asc, desc, type Executor, eq, inArray, isNull, type SQL, schema, sql } from "@agenteschat/db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import {
  effectiveGrant,
  grantedTable,
  levelAllows,
  liveField,
  type RecordAccessLevel,
  type RecordFieldRow,
  type RecordTableRow,
  tableFields,
} from "./grants";
import {
  type CrossedTransition,
  checkRecordName,
  normalizeFieldConfig,
  RECORD_LIMITS,
  type RecordFieldDef,
  suggestRecordName,
  uniqueRecordName,
  validateInsertData,
  validateUpdateData,
} from "./validate";

const { recordGrants, recordHistory, recordRows, recordTables, recordFields, agents } = schema;

/** Who is calling: the agent, its run, the person behind it and the approver of a sensitive call. */
export interface RecordActor {
  orgId: string;
  agentId: string;
  runId: string;
  onBehalfOfUserId: string | null;
  approvedByUserId: string | null;
  approvalId: string | null;
}

const toFieldDef = (f: RecordFieldRow): RecordFieldDef => ({
  id: f.id,
  name: f.name,
  label: f.label,
  type: f.type,
  required: f.required,
  unique: f.unique,
  position: f.position,
  config: (f.config ?? {}) as RecordFieldConfig,
  archivedAt: f.archivedAt,
});

const fieldSummary = (f: RecordFieldRow) => ({
  id: f.id,
  name: f.name,
  label: f.label,
  type: f.type,
  required: f.required,
  unique: f.unique,
  config: f.config,
});

const tableSummary = (t: RecordTableRow) => ({
  id: t.id,
  name: t.name,
  title: t.title,
  description: t.description,
});

/** Whether a sensitive action has a person approving it (ADR B005 §3). */
export function assertApproved(actor: RecordActor, what: string) {
  if (!actor.approvedByUserId)
    throw new ForbiddenError(
      `${what} needs a person's approval: nothing changed. Ask the person to approve the card.`,
      "records.approval_required",
    );
}

/** Appends one audit row to records.history (never updated or deleted: the migration's trigger refuses it). */
export async function appendHistory(
  db: Executor,
  actor: RecordActor,
  entry: {
    tableId: string;
    rowId?: string | null;
    fieldId?: string | null;
    kind: RecordHistoryKind;
    changes: {
      before?: unknown;
      after?: unknown;
      /** A field's name changed: the values moved with it, in this many rows. */
      renamed?: { from: string; to: string; rows: number };
    };
  },
) {
  await db.insert(recordHistory).values({
    orgId: actor.orgId,
    tableId: entry.tableId,
    rowId: entry.rowId ?? null,
    fieldId: entry.fieldId ?? null,
    kind: entry.kind,
    changes: entry.changes,
    actorKind: "agent",
    actorAgentId: actor.agentId,
    actorUserId: null,
    runId: actor.runId || null,
    onBehalfOfUserId: actor.onBehalfOfUserId,
    approvedByUserId: actor.approvedByUserId,
    approvalId: actor.approvalId,
  });
}

/** Locks the logical table's row for the rest of the transaction (unique, references and transitions stay consistent). */
async function lockTable(tx: Executor, orgId: string, tableId: string): Promise<RecordTableRow> {
  const [row] = await tx
    .select()
    .from(recordTables)
    .where(and(eq(recordTables.orgId, orgId), eq(recordTables.id, tableId)))
    .for("update");
  if (!row) throw new NotFoundError("Table not found", "records.table_not_found");
  return row;
}

async function assertUnique(
  tx: Executor,
  tableId: string,
  fields: RecordFieldDef[],
  data: Record<string, unknown>,
  excludeRowId?: string,
) {
  const uniqueFields = fields.filter((f) => f.unique);
  if (uniqueFields.length === 0) return;
  const rows = await tx
    .select({ id: recordRows.id, data: recordRows.data })
    .from(recordRows)
    .where(and(eq(recordRows.tableId, tableId), isNull(recordRows.deletedAt)));
  for (const field of uniqueFields) {
    const value = data[field.name];
    if (value === undefined || value === null || value === "") continue;
    const wanted = JSON.stringify(value);
    const clash = rows.find((r) => r.id !== excludeRowId && JSON.stringify(r.data[field.name] ?? null) === wanted);
    if (clash)
      throw new ValidationError(
        `Field "${field.label}" (${field.name}) must be unique: ${String(value)} is already used by row ${clash.id}`,
        "records.not_unique",
        { field: field.name },
      );
  }
}

/** Checks every reference value points to a live row of a table the caller may at least read. */
async function assertReferences(
  tx: Executor,
  actor: RecordActor,
  fields: RecordFieldDef[],
  data: Record<string, unknown>,
) {
  for (const field of fields) {
    if (field.type !== "reference") continue;
    const value = data[field.name];
    if (value === undefined || value === null) continue;
    const raw = Array.isArray(value) ? value : [value];
    const ids = [...new Set(raw.map(String))];
    if (ids.length === 0) continue;
    const targetId = field.config.table_id;
    if (!targetId)
      throw new ValidationError(`Reference field "${field.name}" has no target table`, "records.reference_target");
    const [target] = await tx
      .select()
      .from(recordTables)
      .where(and(eq(recordTables.orgId, actor.orgId), eq(recordTables.id, targetId)));
    if (!target || target.archivedAt)
      throw new ValidationError(
        `Reference field "${field.name}" points to a table that is missing or archived`,
        "records.reference_target",
      );
    const level = await effectiveGrant(tx, actor.orgId, actor.agentId, targetId);
    if (!levelAllows(level, "read"))
      throw new ForbiddenError(
        `This agent needs at least read access on table "${target.name}" to link to it`,
        "records.reference_no_grant",
      );
    const found = await tx
      .select({ id: recordRows.id })
      .from(recordRows)
      .where(
        and(
          eq(recordRows.orgId, actor.orgId),
          eq(recordRows.tableId, targetId),
          inArray(recordRows.id, ids),
          isNull(recordRows.deletedAt),
        ),
      );
    const foundIds = new Set(found.map((r) => r.id));
    const missing = ids.filter((id) => !foundIds.has(id));
    if (missing.length > 0)
      throw new ValidationError(
        `Reference field "${field.name}" names a row that does not exist in "${target.name}": ${missing.join(", ")}`,
        "records.reference_missing",
        { field: field.name, missing },
      );
  }
}

// ── Schema: tables and fields ───────────────────────────────────────────────

export interface NewFieldInput {
  name?: string;
  label: string;
  type: RecordFieldType;
  required?: boolean;
  unique?: boolean;
  config?: unknown;
}

export async function createRecordTable(
  db: Executor,
  actor: RecordActor,
  input: { name?: string; title: string; description: string; fields: NewFieldInput[] },
): Promise<{ table: RecordTableRow; fields: RecordFieldRow[] }> {
  assertApproved(actor, "Creating a records table");
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || title.length > 200)
    throw new ValidationError("title is required (at most 200 characters)", "records.title");
  if (!description || description.length > 2000)
    throw new ValidationError(
      "description is required: say what the table is and who uses it (at most 2000 characters)",
      "records.description",
    );
  const requested = Array.isArray(input.fields) ? input.fields : [];
  if (requested.length === 0) throw new ValidationError("A table needs at least one field", "records.fields_required");
  if (requested.length > RECORD_LIMITS.fieldsPerTable)
    throw new ValidationError(`At most ${RECORD_LIMITS.fieldsPerTable} fields per table`, "records.fields_limit");

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ name: recordTables.name })
      .from(recordTables)
      .where(eq(recordTables.orgId, actor.orgId));
    const takenTables = new Set(existing.map((t) => t.name));
    if (existing.length >= RECORD_LIMITS.tablesPerOrg)
      throw new ValidationError(`At most ${RECORD_LIMITS.tablesPerOrg} tables per workspace`, "records.tables_limit");
    let name: string;
    if (input.name !== undefined && String(input.name).trim() !== "") {
      name = checkRecordName(input.name, "table");
      if (takenTables.has(name)) {
        const suggestion = uniqueRecordName(name, takenTables);
        throw new ConflictError(`Table name "${name}" is taken; use "${suggestion}"`, "records.table_name_taken");
      }
    } else {
      name = uniqueRecordName(suggestRecordName(title), takenTables);
    }
    const [table] = await tx
      .insert(recordTables)
      .values({
        orgId: actor.orgId,
        name,
        title,
        description,
        createdByKind: "agent",
        createdByAgentId: actor.agentId,
        createdRunId: actor.runId || null,
        confirmedByUserId: actor.approvedByUserId,
      })
      .returning();
    if (!table) throw new Error("table not created");

    const takenFields = new Set<string>();
    const created: RecordFieldRow[] = [];
    for (const [index, raw] of requested.entries()) {
      const label = typeof raw?.label === "string" ? raw.label.trim() : "";
      if (!label) throw new ValidationError("Every field needs a label", "records.field_label");
      const type = raw.type;
      const config = normalizeFieldConfig(type, raw.config);
      if (type === "reference") {
        const targetId = config.table_id ?? "";
        const [target] = await tx
          .select()
          .from(recordTables)
          .where(and(eq(recordTables.orgId, actor.orgId), eq(recordTables.id, targetId)));
        if (!target || target.archivedAt)
          throw new ValidationError(
            `Reference field "${label}" points to a table that is not in this workspace`,
            "records.reference_target",
          );
        const level = await effectiveGrant(tx, actor.orgId, actor.agentId, targetId);
        if (!levelAllows(level, "read"))
          throw new ForbiddenError(
            `This agent needs at least read access on table "${target.name}" to reference it`,
            "records.reference_no_grant",
          );
      }
      let fieldName: string;
      if (raw.name !== undefined && String(raw.name).trim() !== "") {
        fieldName = checkRecordName(raw.name, "field");
        if (takenFields.has(fieldName))
          throw new ConflictError(
            `Field name "${fieldName}" is repeated; use "${uniqueRecordName(fieldName, takenFields)}"`,
            "records.field_name_taken",
          );
      } else {
        fieldName = uniqueRecordName(suggestRecordName(label), takenFields);
      }
      takenFields.add(fieldName);
      const [field] = await tx
        .insert(recordFields)
        .values({
          orgId: actor.orgId,
          tableId: table.id,
          name: fieldName,
          label,
          type,
          required: raw.required === true,
          unique: raw.unique === true,
          position: index,
          config,
          createdByKind: "agent",
          createdByAgentId: actor.agentId,
          createdRunId: actor.runId || null,
          confirmedByUserId: actor.approvedByUserId,
        })
        .returning();
      if (!field) throw new Error("field not created");
      created.push(field);
    }
    await appendHistory(tx, actor, {
      tableId: table.id,
      kind: "table_created",
      changes: {
        after: { ...tableSummary(table), fields: created.map(fieldSummary) },
      },
    });
    // The creating agent receives admin on its table, granted by the confirming person.
    await tx.insert(recordGrants).values({
      orgId: actor.orgId,
      tableId: table.id,
      agentId: actor.agentId,
      level: "admin",
      grantedByUserId: actor.approvedByUserId,
    });
    await appendHistory(tx, actor, {
      tableId: table.id,
      kind: "grant_set",
      changes: {
        after: { agent_id: actor.agentId, level: "admin", granted_by_user_id: actor.approvedByUserId },
      },
    });
    return { table, fields: created };
  });
}

export async function addRecordField(
  db: Executor,
  actor: RecordActor,
  input: {
    table: string;
    label: string;
    name?: string;
    type: RecordFieldType;
    required?: boolean;
    unique?: boolean;
    config?: unknown;
  },
): Promise<RecordFieldRow> {
  assertApproved(actor, "Adding a field");
  const label = input.label.trim();
  if (!label) throw new ValidationError("label is required", "records.field_label");
  const config = normalizeFieldConfig(input.type, input.config);
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "admin");
    await lockTable(tx, actor.orgId, table.id);
    if (input.type === "reference") await checkReferenceTarget(tx, actor, config);
    const all = await tableFields(tx, actor.orgId, table.id, { includeArchived: true });
    const liveCount = all.filter((f) => !f.archivedAt).length;
    if (liveCount >= RECORD_LIMITS.fieldsPerTable)
      throw new ValidationError(`At most ${RECORD_LIMITS.fieldsPerTable} fields per table`, "records.fields_limit");
    const taken = new Set(all.map((f) => f.name));
    let name: string;
    if (input.name !== undefined && String(input.name).trim() !== "") {
      name = checkRecordName(input.name, "field");
      if (taken.has(name))
        throw new ConflictError(
          `Field name "${name}" is taken; use "${uniqueRecordName(name, taken)}"`,
          "records.field_name_taken",
        );
    } else {
      name = uniqueRecordName(suggestRecordName(label), taken);
    }
    const position = all.reduce((max, f) => Math.max(max, f.position), -1) + 1;
    const [field] = await tx
      .insert(recordFields)
      .values({
        orgId: actor.orgId,
        tableId: table.id,
        name,
        label,
        type: input.type,
        required: input.required === true,
        unique: input.unique === true,
        position,
        config,
        createdByKind: "agent",
        createdByAgentId: actor.agentId,
        createdRunId: actor.runId || null,
        confirmedByUserId: actor.approvedByUserId,
      })
      .returning();
    if (!field) throw new Error("field not created");
    await appendHistory(tx, actor, {
      tableId: table.id,
      fieldId: field.id,
      kind: "field_added",
      changes: { after: fieldSummary(field) },
    });
    return field;
  });
}

async function checkReferenceTarget(tx: Executor, actor: RecordActor, config: RecordFieldConfig) {
  if (!config.table_id) return;
  const [target] = await tx
    .select()
    .from(recordTables)
    .where(and(eq(recordTables.orgId, actor.orgId), eq(recordTables.id, config.table_id)));
  if (!target || target.archivedAt)
    throw new ValidationError("config.table_id must name a live table in this workspace", "records.reference_target");
  const level = await effectiveGrant(tx, actor.orgId, actor.agentId, target.id);
  if (!levelAllows(level, "read"))
    throw new ForbiddenError(
      `This agent needs at least read access on table "${target.name}" to reference it`,
      "records.reference_no_grant",
    );
}

export async function updateRecordField(
  db: Executor,
  actor: RecordActor,
  input: {
    table: string;
    field: string;
    label?: string;
    name?: string;
    required?: boolean;
    unique?: boolean;
    config?: unknown;
  },
): Promise<{ field: RecordFieldRow; renamed?: { from: string; to: string; rows: number } }> {
  assertApproved(actor, "Changing a field");
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "admin");
    await lockTable(tx, actor.orgId, table.id);
    const current = await liveField(tx, actor.orgId, table.id, input.field);
    const before = fieldSummary(current);
    const nextLabel = input.label !== undefined ? input.label.trim() : current.label;
    if (!nextLabel) throw new ValidationError("label cannot be empty", "records.field_label");
    let nextName = current.name;
    if (input.name !== undefined && input.name !== current.name) {
      nextName = checkRecordName(input.name, "field");
      const all = await tableFields(tx, actor.orgId, table.id, { includeArchived: true });
      if (all.some((f) => f.id !== current.id && f.name === nextName))
        throw new ConflictError(
          `Field name "${nextName}" is taken; use "${uniqueRecordName(nextName, new Set(all.map((f) => f.name)))}"`,
          "records.field_name_taken",
        );
    }
    const nextConfig = input.config !== undefined ? normalizeFieldConfig(current.type, input.config) : current.config;
    if (current.type === "reference" && input.config !== undefined) await checkReferenceTarget(tx, actor, nextConfig);
    await tx
      .update(recordFields)
      .set({
        label: nextLabel,
        name: nextName,
        required: input.required !== undefined ? input.required : current.required,
        unique: input.unique !== undefined ? input.unique : current.unique,
        config: nextConfig,
        updatedAt: new Date(),
      })
      .where(and(eq(recordFields.orgId, actor.orgId), eq(recordFields.id, current.id)));
    const [updated] = await tx
      .select()
      .from(recordFields)
      .where(and(eq(recordFields.orgId, actor.orgId), eq(recordFields.id, current.id)));
    if (!updated) throw new Error("field not updated");
    // The values live in rows.data under the field's name: the key moves with the rename, logically deleted rows
    // included, so a restore or a later query finds them under the new name. A stale value already under the new
    // name is the field's own, so the moved value replaces it.
    let renamed: { from: string; to: string; rows: number } | undefined;
    if (nextName !== current.name) {
      const moved = await tx
        .update(recordRows)
        .set({
          data: sql`(${recordRows.data} - ${current.name}::text) || jsonb_build_object(${nextName}::text, ${recordRows.data} -> ${current.name}::text)`,
        })
        .where(
          and(
            eq(recordRows.orgId, actor.orgId),
            eq(recordRows.tableId, table.id),
            sql`${recordRows.data} ? ${current.name}::text`,
          ),
        )
        .returning({ id: recordRows.id });
      renamed = { from: current.name, to: nextName, rows: moved.length };
    }
    await appendHistory(tx, actor, {
      tableId: table.id,
      fieldId: current.id,
      kind: "field_updated",
      changes: { before, after: fieldSummary(updated), ...(renamed ? { renamed } : {}) },
    });
    return { field: updated, ...(renamed ? { renamed } : {}) };
  });
}

export async function archiveRecordField(
  db: Executor,
  actor: RecordActor,
  input: { table: string; field: string },
): Promise<RecordFieldRow> {
  assertApproved(actor, "Archiving a field");
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "admin");
    await lockTable(tx, actor.orgId, table.id);
    const current = await liveField(tx, actor.orgId, table.id, input.field);
    const now = new Date();
    await tx
      .update(recordFields)
      .set({ archivedAt: now, updatedAt: now })
      .where(and(eq(recordFields.orgId, actor.orgId), eq(recordFields.id, current.id)));
    const [updated] = await tx
      .select()
      .from(recordFields)
      .where(and(eq(recordFields.orgId, actor.orgId), eq(recordFields.id, current.id)));
    await appendHistory(tx, actor, {
      tableId: table.id,
      fieldId: current.id,
      kind: "field_archived",
      changes: { before: fieldSummary(current), after: { archived_at: now.toISOString() } },
    });
    return updated ?? current;
  });
}

export async function archiveRecordTable(
  db: Executor,
  actor: RecordActor,
  input: { table: string },
): Promise<RecordTableRow> {
  assertApproved(actor, "Archiving a table");
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "admin");
    await lockTable(tx, actor.orgId, table.id);
    const now = new Date();
    await tx
      .update(recordTables)
      .set({ archivedAt: now, updatedAt: now })
      .where(and(eq(recordTables.orgId, actor.orgId), eq(recordTables.id, table.id)));
    await appendHistory(tx, actor, {
      tableId: table.id,
      kind: "table_archived",
      changes: { before: tableSummary(table), after: { archived_at: now.toISOString() } },
    });
    return { ...table, archivedAt: now, updatedAt: now };
  });
}

// ── Grants ──────────────────────────────────────────────────────────────────

async function resolveAgent(db: Executor, orgId: string, ref: string) {
  const key = ref.trim().replace(/^@/, "");
  if (!key) throw new NotFoundError("Agent not found", "records.agent_not_found");
  const [row] = await db
    .select({ id: agents.id, name: agents.name, handle: agents.handle })
    .from(agents)
    .where(
      and(
        eq(agents.orgId, orgId),
        sql`(${agents.id}::text = ${key} or lower(${agents.handle}) = lower(${key}) or lower(${agents.name}) = lower(${key}))`,
      ),
    );
  if (!row) throw new NotFoundError(`Agent "${key}" not found in this workspace`, "records.agent_not_found");
  return row;
}

const GRANT_LEVELS: RecordGrantLevel[] = ["read", "write", "admin"];

export async function setRecordGrant(
  db: Executor,
  actor: RecordActor,
  input: { table: string; agent: string; level: RecordGrantLevel; expiresAt?: string | null },
): Promise<{ grantId: string; agentId: string; level: RecordGrantLevel; expiresAt: Date | null }> {
  assertApproved(actor, "Granting access to a records table");
  if (!GRANT_LEVELS.includes(input.level))
    throw new ValidationError("level must be read, write or admin", "records.grant_level");
  let expiresAt: Date | null = null;
  if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== "") {
    expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime()))
      throw new ValidationError("expires_at must be an ISO date-time", "records.grant_expiry");
    if (expiresAt.getTime() <= Date.now())
      throw new ValidationError("expires_at must be in the future", "records.grant_expiry");
  }
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "admin");
    await lockTable(tx, actor.orgId, table.id);
    const agent = await resolveAgent(tx, actor.orgId, input.agent);
    if (agent.id === actor.agentId)
      throw new ForbiddenError("An agent cannot grant itself access", "records.self_grant");
    const [existing] = await tx
      .select()
      .from(recordGrants)
      .where(
        and(
          eq(recordGrants.orgId, actor.orgId),
          eq(recordGrants.tableId, table.id),
          eq(recordGrants.agentId, agent.id),
        ),
      );
    const before = existing
      ? {
          level: existing.level,
          revoked_at: existing.revokedAt?.toISOString() ?? null,
          expires_at: existing.expiresAt?.toISOString() ?? null,
        }
      : null;
    const now = new Date();
    let grantId: string;
    if (existing) {
      await tx
        .update(recordGrants)
        .set({
          level: input.level,
          grantedByUserId: actor.approvedByUserId,
          grantedAt: now,
          expiresAt,
          revokedAt: null,
          updatedAt: now,
        })
        .where(eq(recordGrants.id, existing.id));
      grantId = existing.id;
    } else {
      const [created] = await tx
        .insert(recordGrants)
        .values({
          orgId: actor.orgId,
          tableId: table.id,
          agentId: agent.id,
          level: input.level,
          grantedByUserId: actor.approvedByUserId,
          grantedAt: now,
          expiresAt,
        })
        .returning({ id: recordGrants.id });
      if (!created) throw new Error("grant not created");
      grantId = created.id;
    }
    await appendHistory(tx, actor, {
      tableId: table.id,
      kind: "grant_set",
      changes: {
        before,
        after: {
          agent_id: agent.id,
          agent_handle: agent.handle,
          level: input.level,
          expires_at: expiresAt?.toISOString() ?? null,
          granted_by_user_id: actor.approvedByUserId,
        },
      },
    });
    return { grantId, agentId: agent.id, level: input.level, expiresAt };
  });
}

export async function revokeRecordGrant(
  db: Executor,
  actor: RecordActor,
  input: { table: string; agent: string },
): Promise<{ agentId: string }> {
  assertApproved(actor, "Revoking access to a records table");
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "admin");
    await lockTable(tx, actor.orgId, table.id);
    const agent = await resolveAgent(tx, actor.orgId, input.agent);
    const grants = await tx
      .select()
      .from(recordGrants)
      .where(and(eq(recordGrants.orgId, actor.orgId), eq(recordGrants.tableId, table.id)));
    const existing = grants.find((g) => g.agentId === agent.id && !g.revokedAt);
    if (!existing)
      throw new NotFoundError(`Agent @${agent.handle} has no active grant on this table`, "records.grant_not_found");
    const now = Date.now();
    const activeAdmins = grants.filter(
      (g) =>
        g.id !== existing.id && g.level === "admin" && !g.revokedAt && (!g.expiresAt || g.expiresAt.getTime() > now),
    );
    if (existing.level === "admin" && activeAdmins.length === 0)
      throw new ValidationError("Cannot revoke the last active administrator grant of a table", "records.last_admin");
    await tx
      .update(recordGrants)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(eq(recordGrants.id, existing.id));
    await appendHistory(tx, actor, {
      tableId: table.id,
      kind: "grant_revoked",
      changes: {
        before: { agent_id: agent.id, agent_handle: agent.handle, level: existing.level },
        after: { revoked_at: new Date().toISOString() },
      },
    });
    return { agentId: agent.id };
  });
}

// ── Rows ────────────────────────────────────────────────────────────────────

export interface RecordRowView {
  id: string;
  data: Record<string, unknown>;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function insertRecordRow(
  db: Executor,
  actor: RecordActor,
  input: { table: string; data: unknown },
): Promise<RecordRowView> {
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "write");
    await lockTable(tx, actor.orgId, table.id);
    const allFields = await tableFields(tx, actor.orgId, table.id, { includeArchived: true });
    const live = allFields.filter((f) => !f.archivedAt).map(toFieldDef);
    const archived = new Set(allFields.filter((f) => f.archivedAt).map((f) => f.name));
    const data = validateInsertData(live, archived, input.data);
    await assertReferences(tx, actor, live, data);
    await assertUnique(tx, table.id, live, data);
    const [row] = await tx
      .insert(recordRows)
      .values({
        orgId: actor.orgId,
        tableId: table.id,
        data,
        createdByKind: "agent",
        createdByAgentId: actor.agentId,
        createdRunId: actor.runId || null,
      })
      .returning();
    if (!row) throw new Error("row not created");
    await appendHistory(tx, actor, {
      tableId: table.id,
      rowId: row.id,
      kind: "row_created",
      changes: { after: data },
    });
    return row;
  });
}

export async function updateRecordRow(
  db: Executor,
  actor: RecordActor,
  input: { table: string; id: string; values: unknown },
): Promise<RecordRowView & { crossed: CrossedTransition[] }> {
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "write");
    await lockTable(tx, actor.orgId, table.id);
    const [row] = await tx
      .select()
      .from(recordRows)
      .where(and(eq(recordRows.orgId, actor.orgId), eq(recordRows.tableId, table.id), eq(recordRows.id, input.id)))
      .for("update");
    if (!row) throw new NotFoundError("Row not found", "records.row_not_found");
    if (row.deletedAt) throw new ValidationError("Row is deleted; restore it first", "records.row_deleted");
    const allFields = await tableFields(tx, actor.orgId, table.id, { includeArchived: true });
    const live = allFields.filter((f) => !f.archivedAt).map(toFieldDef);
    const archived = new Set(allFields.filter((f) => f.archivedAt).map((f) => f.name));
    const before = row.data;
    const { data, crossed } = validateUpdateData(live, archived, before, input.values);
    if (crossed.some((c) => c.sensitive) && !actor.approvedByUserId)
      throw new ForbiddenError(
        `A sensitive transition needs a person's approval: ${crossed
          .filter((c) => c.sensitive)
          .map((c) => `${c.field.name}: ${c.from}→${c.to}`)
          .join(", ")}`,
        "records.approval_required",
      );
    await assertReferences(tx, actor, live, data);
    await assertUnique(tx, table.id, live, data, row.id);
    const changedBefore: Record<string, unknown> = {};
    const changedAfter: Record<string, unknown> = {};
    for (const field of live) {
      const old = before[field.name] ?? null;
      const next = data[field.name] ?? null;
      if (JSON.stringify(old) !== JSON.stringify(next)) {
        changedBefore[field.name] = old;
        changedAfter[field.name] = next;
      }
    }
    await tx
      .update(recordRows)
      .set({
        data,
        updatedByKind: "agent",
        updatedByAgentId: actor.agentId,
        updatedRunId: actor.runId || null,
        updatedAt: new Date(),
      })
      .where(eq(recordRows.id, row.id));
    const [updated] = await tx.select().from(recordRows).where(eq(recordRows.id, row.id));
    if (!updated) throw new Error("row not updated");
    await appendHistory(tx, actor, {
      tableId: table.id,
      rowId: row.id,
      kind: "row_updated",
      changes: { before: changedBefore, after: changedAfter },
    });
    return { ...updated, crossed };
  });
}

export async function deleteRecordRow(
  db: Executor,
  actor: RecordActor,
  input: { table: string; id: string },
): Promise<RecordRowView> {
  assertApproved(actor, "Deleting a row");
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "write");
    await lockTable(tx, actor.orgId, table.id);
    const [row] = await tx
      .select()
      .from(recordRows)
      .where(and(eq(recordRows.orgId, actor.orgId), eq(recordRows.tableId, table.id), eq(recordRows.id, input.id)))
      .for("update");
    if (!row) throw new NotFoundError("Row not found", "records.row_not_found");
    if (row.deletedAt) throw new ValidationError("Row is already deleted", "records.row_deleted");
    const now = new Date();
    await tx
      .update(recordRows)
      .set({
        deletedAt: now,
        deletedByKind: "agent",
        deletedByAgentId: actor.agentId,
        deletedRunId: actor.runId || null,
        updatedAt: now,
      })
      .where(eq(recordRows.id, row.id));
    await appendHistory(tx, actor, {
      tableId: table.id,
      rowId: row.id,
      kind: "row_deleted",
      changes: { before: row.data, after: { deleted_at: now.toISOString() } },
    });
    return { ...row, deletedAt: now, updatedAt: now };
  });
}

export async function restoreRecordRow(
  db: Executor,
  actor: RecordActor,
  input: { table: string; id: string },
): Promise<RecordRowView> {
  assertApproved(actor, "Restoring a row");
  return db.transaction(async (tx) => {
    const { table } = await grantedTable(tx, actor.orgId, actor.agentId, input.table, "write");
    await lockTable(tx, actor.orgId, table.id);
    const [row] = await tx
      .select()
      .from(recordRows)
      .where(and(eq(recordRows.orgId, actor.orgId), eq(recordRows.tableId, table.id), eq(recordRows.id, input.id)))
      .for("update");
    if (!row) throw new NotFoundError("Row not found", "records.row_not_found");
    if (!row.deletedAt) throw new ValidationError("Row is not deleted", "records.row_not_deleted");
    const allFields = await tableFields(tx, actor.orgId, table.id, { includeArchived: true });
    const live = allFields.filter((f) => !f.archivedAt).map(toFieldDef);
    await assertReferences(tx, actor, live, row.data);
    await assertUnique(tx, table.id, live, row.data, row.id);
    const now = new Date();
    await tx
      .update(recordRows)
      .set({
        deletedAt: null,
        deletedByKind: null,
        deletedByUserId: null,
        deletedByAgentId: null,
        deletedRunId: null,
        updatedByKind: "agent",
        updatedByAgentId: actor.agentId,
        updatedRunId: actor.runId || null,
        updatedAt: now,
      })
      .where(eq(recordRows.id, row.id));
    await appendHistory(tx, actor, {
      tableId: table.id,
      rowId: row.id,
      kind: "row_restored",
      changes: { before: { deleted_at: row.deletedAt.toISOString(), data: row.data }, after: { data: row.data } },
    });
    return { ...row, deletedAt: null, updatedAt: now };
  });
}

/** One live row by id, with the grant checked. */
export async function getRecordRow(
  db: Executor,
  actor: RecordActor,
  input: { table: string; id: string },
): Promise<{ row: RecordRowView; table: RecordTableRow }> {
  const { table } = await grantedTable(db, actor.orgId, actor.agentId, input.table, "read");
  const [row] = await db
    .select()
    .from(recordRows)
    .where(and(eq(recordRows.orgId, actor.orgId), eq(recordRows.tableId, table.id), eq(recordRows.id, input.id)));
  if (!row || row.deletedAt) throw new NotFoundError("Row not found", "records.row_not_found");
  return { row, table };
}

/** All live rows of a granted table (for query, export and history helpers). */
export async function liveRowsOf(
  db: Executor,
  orgId: string,
  tableId: string,
  order: "created" | "updated" = "created",
): Promise<RecordRowView[]> {
  return db
    .select()
    .from(recordRows)
    .where(and(eq(recordRows.orgId, orgId), eq(recordRows.tableId, tableId), isNull(recordRows.deletedAt)))
    .orderBy(order === "created" ? asc(recordRows.createdAt) : desc(recordRows.updatedAt), asc(recordRows.id));
}

/** History rows of a table or one of its rows, newest first. */
export async function historyOf(
  db: Executor,
  actor: RecordActor,
  input: { table: string; rowId?: string; limit?: number },
) {
  const { table } = await grantedTable(db, actor.orgId, actor.agentId, input.table, "read");
  const limit = Math.min(Math.max(Number(input.limit ?? 50) || 50, 1), RECORD_LIMITS.historyPage);
  const where: SQL[] = [eq(recordHistory.orgId, actor.orgId), eq(recordHistory.tableId, table.id)];
  if (input.rowId) where.push(eq(recordHistory.rowId, input.rowId));
  const rows = await db
    .select()
    .from(recordHistory)
    .where(and(...where))
    .orderBy(desc(recordHistory.createdAt), desc(recordHistory.id))
    .limit(limit);
  return { table, rows, limit };
}

export type { RecordAccessLevel, RecordFieldType, RecordGrantLevel, RecordTableRow };
