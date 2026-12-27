import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createMemoryBlobStore, singleStoreResolver } from "@agenteschat/adapters";
import { and, eq, rowsOf, schema, sql } from "@agenteschat/db";
import { createTestDatabase } from "@agenteschat/db/testing";
import {
  addRecordField,
  archiveRecordField,
  archiveRecordTable,
  createRecordsToolSource,
  createRecordTable,
  deleteRecordRow,
  effectiveGrant,
  ForbiddenError,
  getRecordRow,
  grantedTable,
  grantedTables,
  historyOf,
  insertRecordRow,
  type RecordActor,
  restoreRecordRow,
  revokeRecordGrant,
  setRecordGrant,
  updateRecordField,
  updateRecordRow,
} from "../src";
import { isSensitive, unaskedAtNever } from "../src/tools/gateway";

let db: Awaited<ReturnType<typeof createTestDatabase>>["db"];
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await createTestDatabase());
});
afterEach(() => close());

const APPROVER = "user_approver";

async function seed() {
  const [org] = await db.insert(schema.organizations).values({ name: "Acme" }).returning();
  if (!org) throw new Error("no org");
  const mk = async (name: string, handle: string) => {
    const [agent] = await db
      .insert(schema.agents)
      .values({ orgId: org.id, name, handle, model: "claude-sonnet-5-5" })
      .returning();
    if (!agent) throw new Error("no agent");
    return agent;
  };
  const admin = await mk("Admin", "admin");
  const reader = await mk("Reader", "reader");
  const writer = await mk("Writer", "writer");
  const outsider = await mk("Outsider", "outsider");
  return { org, admin, reader, writer, outsider };
}

const actor = (orgId: string, agentId: string, extra: Partial<RecordActor> = {}): RecordActor => ({
  orgId,
  agentId,
  runId: "00000000-0000-7000-8000-000000000001",
  onBehalfOfUserId: "user_ana",
  approvedByUserId: APPROVER,
  approvalId: null,
  ...extra,
});

async function demoTable() {
  const f = await seed();
  const a = actor(f.org.id, f.admin.id);
  const created = await createRecordTable(db, a, {
    title: "Demandas",
    description: "Demandas judiciales de cobranza; las usa el área legal.",
    fields: [
      { label: "Número de proceso", name: "numero_proceso", type: "text", required: true, unique: true },
      {
        label: "Estado",
        type: "select",
        config: {
          options: [{ label: "En trámite" }, { label: "En depósito judicial" }, { label: "Cerrado" }],
          default: "en_tramite",
          transitions: [
            { from: "en_tramite", to: "en_deposito_judicial", sensitive: true },
            { from: "en_deposito_judicial", to: "cerrado" },
            { from: "en_tramite", to: "cerrado" },
          ],
        },
      },
      { label: "Monto", type: "number" },
      { label: "Fecha de ingreso", type: "date" },
      { label: "Activo", type: "boolean" },
      { label: "Etiquetas", type: "multi_select", config: { options: ["urgente", "revisión interna"] } },
      { label: "Notas", type: "long_text" },
    ],
  });
  return { ...f, a, table: created.table, fields: created.fields, name: created.table.name };
}

describe("records: schema, grants and isolation (ADR B005)", () => {
  test("the migration creates the records schema and every table carries org_id", async () => {
    const rows = rowsOf<{ table_name: string }>(
      await db.execute(
        sql`select table_name from information_schema.tables where table_schema = 'records' and table_type = 'BASE TABLE' order by 1`,
      ),
    );
    expect(rows.map((r) => r.table_name)).toEqual(["fields", "grants", "history", "rows", "tables"]);
    const f = await demoTable();
    expect(f.name).toBe("demandas");
    expect(f.fields.map((x) => x.name)).toEqual([
      "numero_proceso",
      "estado",
      "monto",
      "fecha_de_ingreso",
      "activo",
      "etiquetas",
      "notas",
    ]);
    // Names are derived from Spanish labels without accents; option ids too.
    const estado = f.fields.find((x) => x.name === "estado");
    expect(estado?.config).toMatchObject({
      default: "en_tramite",
      options: [
        { id: "en_tramite", label: "En trámite" },
        { id: "en_deposito_judicial", label: "En depósito judicial" },
        { id: "cerrado", label: "Cerrado" },
      ],
    });
  });

  test("an invalid name is refused with the canonical form suggested; duplicate labels get a suffix", async () => {
    const f = await demoTable();
    await expect(
      addRecordField(db, f.a, { table: f.name, label: "Monto", type: "number", name: "Monto Total" }),
    ).rejects.toMatchObject({ code: "records.invalid_name" });
    const added = await addRecordField(db, f.a, { table: f.name, label: "Monto", type: "number" });
    expect(added.name).toBe("monto_2");
  });

  test("an agent without a grant cannot list, describe, read or write; grants give exactly their level", async () => {
    const f = await demoTable();
    const reader = actor(f.org.id, f.reader.id, { approvedByUserId: null });
    // No grant: not even listed.
    expect(await grantedTables(db, f.org.id, f.reader.id)).toEqual([]);
    await expect(grantedTable(db, f.org.id, f.reader.id, f.name, "read")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(insertRecordRow(db, reader, { table: f.name, data: { numero_proceso: "A-1" } })).rejects.toMatchObject(
      {
        code: "records.no_grant",
      },
    );
    // Grant read: reads work, writes are refused.
    await setRecordGrant(db, f.a, { table: f.name, agent: "@reader", level: "read" });
    expect((await grantedTables(db, f.org.id, f.reader.id)).map((g) => [g.table.name, g.level])).toEqual([
      [f.name, "read"],
    ]);
    const row = await insertRecordRow(db, f.a, { table: f.name, data: { numero_proceso: "A-1" } });
    expect((await getRecordRow(db, reader, { table: f.name, id: row.id })).row.id).toBe(row.id);
    await expect(
      updateRecordRow(db, reader, { table: f.name, id: row.id, values: { monto: 10 } }),
    ).rejects.toMatchObject({ code: "records.level_denied" });
    // Write grant allows inserts; schema changes still need admin.
    await setRecordGrant(db, f.a, { table: f.name, agent: "reader", level: "write" });
    const made = await insertRecordRow(db, reader, { table: f.name, data: { numero_proceso: "A-2" } });
    expect(made.id).toBeTruthy();
    await expect(
      addRecordField(db, actor(f.org.id, f.reader.id), { table: f.name, label: "Extra", type: "text" }),
    ).rejects.toMatchObject({ code: "records.level_denied" });
  });

  test("an agent cannot grant itself; expired and revoked grants stop working", async () => {
    const f = await demoTable();
    await expect(setRecordGrant(db, f.a, { table: f.name, agent: "@admin", level: "admin" })).rejects.toMatchObject({
      code: "records.self_grant",
    });
    await setRecordGrant(db, f.a, { table: f.name, agent: "@reader", level: "read" });
    // Expire the grant directly (the API only accepts future dates).
    await db
      .update(schema.recordGrants)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(and(eq(schema.recordGrants.orgId, f.org.id), eq(schema.recordGrants.agentId, f.reader.id)));
    expect(await effectiveGrant(db, f.org.id, f.reader.id, f.table.id)).toBeNull();
    expect(await grantedTables(db, f.org.id, f.reader.id)).toEqual([]);
    // Grant again and revoke it.
    await setRecordGrant(db, f.a, { table: f.name, agent: "@reader", level: "read" });
    expect(await effectiveGrant(db, f.org.id, f.reader.id, f.table.id)).toBe("read");
    await revokeRecordGrant(db, f.a, { table: f.name, agent: "@reader" });
    expect(await effectiveGrant(db, f.org.id, f.reader.id, f.table.id)).toBeNull();
    // The last active administrator grant cannot be revoked.
    await expect(revokeRecordGrant(db, f.a, { table: f.name, agent: "@admin" })).rejects.toMatchObject({
      code: "records.last_admin",
    });
  });
});

describe("records: validation, references and transitions", () => {
  test("required, types, options, dates, unknown fields and unique values are enforced", async () => {
    const f = await demoTable();
    const a = actor(f.org.id, f.admin.id);
    await expect(insertRecordRow(db, a, { table: f.name, data: {} })).rejects.toMatchObject({
      code: "records.required",
    });
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "A", monto: "cinco" } }),
    ).rejects.toMatchObject({ code: "records.invalid_value" });
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "A", fecha_de_ingreso: "2026-02-30" } }),
    ).rejects.toMatchObject({ code: "records.invalid_value" });
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "A", estado: "inventado" } }),
    ).rejects.toMatchObject({ code: "records.invalid_option" });
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "A", desconocido: 1 } }),
    ).rejects.toMatchObject({ code: "records.unknown_field" });
    const row = await insertRecordRow(db, a, {
      table: f.name,
      data: { numero_proceso: "A-1", monto: 1500.5, activo: true, etiquetas: ["urgente"] },
    });
    // Default applied for the select field.
    expect(row.data.estado).toBe("en_tramite");
    await expect(insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "A-1" } })).rejects.toMatchObject({
      code: "records.not_unique",
    });
  });

  test("two concurrent inserts of the same unique value: one wins, the other is refused", async () => {
    const f = await demoTable();
    const a = actor(f.org.id, f.admin.id);
    const results = await Promise.allSettled([
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "B-1" } }),
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "B-1" } }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  test("transitions follow declared edges; a sensitive edge needs an approver and records it", async () => {
    const f = await demoTable();
    const a = actor(f.org.id, f.admin.id);
    const row = await insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "C-1" } });
    // Declared non-sensitive edge.
    await updateRecordRow(db, a, { table: f.name, id: row.id, values: { estado: "cerrado" } });
    const second = await insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "C-2" } });
    await expect(
      updateRecordRow(db, a, { table: f.name, id: second.id, values: { estado: "en_deposito_judicial" } }),
    ).resolves.toMatchObject({ crossed: [{ field: { name: "estado" }, sensitive: true }] });
    // Going back or skipping an edge has no declared transition.
    await expect(
      updateRecordRow(db, a, { table: f.name, id: second.id, values: { estado: "en_tramite" } }),
    ).rejects.toMatchObject({ code: "records.invalid_transition" });

    // A sensitive edge without an approver is refused; with one, the history carries approver and approval id.
    const third = await insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "C-3" } });
    const noApprover = actor(f.org.id, f.admin.id, { approvedByUserId: null, approvalId: null });
    await expect(
      updateRecordRow(db, noApprover, { table: f.name, id: third.id, values: { estado: "en_deposito_judicial" } }),
    ).rejects.toMatchObject({ code: "records.approval_required" });
    const approvalId = "00000000-0000-7000-8000-0000000000aa";
    const approved = actor(f.org.id, f.admin.id, { approvedByUserId: "user_legal", approvalId });
    await updateRecordRow(db, approved, {
      table: f.name,
      id: third.id,
      values: { estado: "en_deposito_judicial" },
    });
    const history = await historyOf(db, a, { table: f.name, rowId: third.id });
    const updated = history.rows.find((h) => h.kind === "row_updated");
    expect(updated?.approvedByUserId).toBe("user_legal");
    expect(updated?.approvalId).toBe(approvalId);
    expect(updated?.onBehalfOfUserId).toBe("user_ana");
    expect(updated?.actorAgentId).toBe(f.admin.id);
    expect(updated?.runId).toBe(a.runId);
  });

  test("references need a live target row and at least read access on the target table", async () => {
    const f = await demoTable();
    const a = actor(f.org.id, f.admin.id);
    const clients = await createRecordTable(db, a, {
      title: "Clientes",
      description: "Clientes con demanda activa; los usa el área legal.",
      fields: [{ label: "Nombre", type: "text", required: true }],
    });
    const demandas = await addRecordField(db, a, {
      table: f.name,
      label: "Cliente",
      type: "reference",
      config: { table_id: clients.table.id },
    });
    expect(demandas.name).toBe("cliente");
    const client = await insertRecordRow(db, a, { table: clients.table.name, data: { nombre: "ACME S.A." } });
    const row = await insertRecordRow(db, a, {
      table: f.name,
      data: { numero_proceso: "D-1", cliente: client.id },
    });
    expect(row.data.cliente).toBe(client.id);
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "D-2", cliente: crypto.randomUUID() } }),
    ).rejects.toMatchObject({ code: "records.reference_missing" });
    // Writer on Demandas but no grant on Clientes cannot link to it.
    await setRecordGrant(db, a, { table: f.name, agent: "@writer", level: "write" });
    const writer = actor(f.org.id, f.writer.id, { approvedByUserId: null });
    await expect(
      insertRecordRow(db, writer, { table: f.name, data: { numero_proceso: "D-3", cliente: client.id } }),
    ).rejects.toMatchObject({ code: "records.reference_no_grant" });
    await setRecordGrant(db, a, { table: clients.table.name, agent: "@writer", level: "read" });
    await expect(
      insertRecordRow(db, writer, { table: f.name, data: { numero_proceso: "D-3", cliente: client.id } }),
    ).resolves.toMatchObject({ data: { cliente: client.id } });
  });

  test("renaming a field's name moves its values to the new key in every row, deleted ones included", async () => {
    const f = await demoTable();
    const a = actor(f.org.id, f.admin.id);
    const live = await insertRecordRow(db, a, {
      table: f.name,
      data: { numero_proceso: "R-1", monto: 50, estado: "en_tramite" },
    });
    const gone = await insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "R-2", monto: 70 } });
    await deleteRecordRow(db, a, { table: f.name, id: gone.id });
    const { field, renamed } = await updateRecordField(db, a, { table: f.name, field: "monto", name: "monto_total" });
    expect(field.name).toBe("monto_total");
    expect(renamed).toEqual({ from: "monto", to: "monto_total", rows: 2 });
    const read = await getRecordRow(db, a, { table: f.name, id: live.id });
    expect(read.row.data.monto_total).toBe(50);
    expect(read.row.data).not.toHaveProperty("monto");
    // New writes and reads speak the new name; the old one is an unknown field.
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "R-3", monto: 1 } }),
    ).rejects.toMatchObject({ code: "records.unknown_field" });
    const updated = await updateRecordRow(db, a, { table: f.name, id: live.id, values: { monto_total: 55 } });
    expect(updated.data.monto_total).toBe(55);
    // The value of the logically deleted row moved too, so restoring it brings the value back under the new key.
    await restoreRecordRow(db, a, { table: f.name, id: gone.id });
    expect((await getRecordRow(db, a, { table: f.name, id: gone.id })).row.data.monto_total).toBe(70);
    // A label-only change leaves the values where they are and records no rename.
    const labelled = await updateRecordField(db, a, { table: f.name, field: "monto_total", label: "Monto total" });
    expect(labelled.renamed).toBeUndefined();
    expect(labelled.field.name).toBe("monto_total");
    const history = await historyOf(db, a, { table: f.name });
    const updates = history.rows.filter((h) => h.kind === "field_updated");
    expect(updates.length).toBe(2);
    expect(updates.find((h) => "renamed" in h.changes)?.changes).toMatchObject({
      renamed: { from: "monto", to: "monto_total", rows: 2 },
    });
  });

  test("archived fields keep their values, accept no new writes and leave describe; archived tables disappear", async () => {
    const f = await demoTable();
    const a = actor(f.org.id, f.admin.id);
    const row = await insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "E-1", monto: 50 } });
    await archiveRecordField(db, a, { table: f.name, field: "monto" });
    await expect(
      insertRecordRow(db, a, { table: f.name, data: { numero_proceso: "E-2", monto: 10 } }),
    ).rejects.toMatchObject({ code: "records.field_archived" });
    const updated = await updateRecordRow(db, a, { table: f.name, id: row.id, values: { notas: "sigue" } });
    expect(updated.data.monto).toBe(50);
    const listed = await historyOf(db, a, { table: f.name });
    expect(listed.rows.some((h) => h.kind === "field_archived")).toBe(true);
    // Archiving the table removes it from listings and queries.
    await archiveRecordTable(db, a, { table: f.name });
    expect((await grantedTables(db, f.org.id, f.admin.id)).map((g) => g.table.name)).not.toContain(f.name);
    await expect(grantedTable(db, f.org.id, f.admin.id, f.name, "read")).rejects.toMatchObject({
      code: "records.table_not_found",
    });
  });
});

describe("records: audit, logical delete and tools", () => {
  test("history is append-only: UPDATE and DELETE are refused by the trigger", async () => {
    const f = await demoTable();
    const history = await historyOf(db, f.a, { table: f.name });
    expect(history.rows.length).toBeGreaterThanOrEqual(2);
    const refusal = async (run: () => Promise<unknown>) => {
      try {
        await run();
        return "";
      } catch (error) {
        const e = error as Error & { cause?: { message?: string } };
        return `${e.message} ${e.cause?.message ?? ""}`;
      }
    };
    expect(
      await refusal(() =>
        db.update(schema.recordHistory).set({ kind: "row_updated" }).where(eq(schema.recordHistory.orgId, f.org.id)),
      ),
    ).toContain("append-only");
    expect(
      await refusal(() => db.delete(schema.recordHistory).where(eq(schema.recordHistory.orgId, f.org.id))),
    ).toContain("append-only");
  });

  test("a routine's write leaves on_behalf_of null; delete and restore are logical and always approved", async () => {
    const f = await demoTable();
    const routine = actor(f.org.id, f.admin.id, { onBehalfOfUserId: null, approvedByUserId: null, approvalId: null });
    const row = await insertRecordRow(db, routine, { table: f.name, data: { numero_proceso: "F-1" } });
    const history = await historyOf(db, f.a, { table: f.name, rowId: row.id });
    const created = history.rows.find((h) => h.kind === "row_created");
    expect(created?.onBehalfOfUserId).toBeNull();
    expect(created?.actorAgentId).toBe(f.admin.id);
    // Deletion without an approval is refused.
    await expect(deleteRecordRow(db, routine, { table: f.name, id: row.id })).rejects.toMatchObject({
      code: "records.approval_required",
    });
    const approved = actor(f.org.id, f.admin.id, { approvedByUserId: "user_legal", approvalId: null });
    await deleteRecordRow(db, approved, { table: f.name, id: row.id });
    await expect(getRecordRow(db, f.a, { table: f.name, id: row.id })).rejects.toMatchObject({
      code: "records.row_not_found",
    });
    const deleted = await historyOf(db, f.a, { table: f.name, rowId: row.id });
    expect(deleted.rows.find((h) => h.kind === "row_deleted")?.approvedByUserId).toBe("user_legal");
    await restoreRecordRow(db, approved, { table: f.name, id: row.id });
    expect((await getRecordRow(db, f.a, { table: f.name, id: row.id })).row.id).toBe(row.id);
  });

  test("the tool source lists, describes, queries with bounds and exposes sensitive-input detection", async () => {
    const f = await demoTable();
    const row = await insertRecordRow(db, f.a, { table: f.name, data: { numero_proceso: "G-1", monto: 10 } });
    await insertRecordRow(db, f.a, { table: f.name, data: { numero_proceso: "G-2", monto: 20 } });
    const blobs = singleStoreResolver(createMemoryBlobStore());
    const source = createRecordsToolSource({ db, artifacts: { db, blobs } });
    const ctx = {
      db,
      orgId: f.org.id,
      agentId: f.admin.id,
      runId: f.a.runId,
      channelId: crypto.randomUUID(),
      threadRootId: crypto.randomUUID(),
      triggerMessageId: crypto.randomUUID(),
      approvedBy: APPROVER,
    };
    const tools = await source.tools(ctx as never);
    const byName = (name: string) => {
      const tool = tools.find((t) => t.name === name);
      if (!tool) throw new Error(`missing tool ${name}`);
      return tool;
    };
    const list = await byName("records_list_tables").execute({}, ctx as never);
    expect(list.isError).toBeUndefined();
    expect(list.content).toContain("demandas");
    expect(list.content).toContain("admin");
    const described = await byName("records_describe_table").execute({ table: f.name }, ctx as never);
    expect(described.content).toContain("En trámite");
    expect(described.content).toContain("transitions");
    const query = await byName("records_query").execute(
      { table: f.name, filters: [{ field: "monto", op: "gte", value: 15 }] },
      ctx as never,
    );
    expect(query.content).toContain("G-2");
    expect(query.content).not.toContain("G-1");
    const limited = await byName("records_query").execute({ table: f.name, limit: 1 }, ctx as never);
    expect((limited.data as { returned: number; truncated: boolean; next_cursor?: string }).returned).toBe(1);
    expect((limited.data as { truncated: boolean }).truncated).toBe(true);
    const next = (limited.data as { next_cursor?: string }).next_cursor;
    const page2 = await byName("records_query").execute({ table: f.name, limit: 1, cursor: next }, ctx as never);
    expect((page2.data as { returned: number }).returned).toBe(1);
    // Sensitive transition detection reads the row and its field config.
    const updateTool = byName("records_update");
    expect(
      await updateTool.sensitiveInput?.(
        { table: f.name, id: row.id, values: { estado: "en_deposito_judicial" } },
        ctx as never,
      ),
    ).toBe(true);
    expect(await updateTool.sensitiveInput?.({ table: f.name, id: row.id, values: { monto: 11 } }, ctx as never)).toBe(
      false,
    );
    // Sensitive tools stay sensitive and ask even for an agent that never asks.
    expect(isSensitive(byName("records_delete"))).toBe(true);
    expect(isSensitive(byName("records_create_table"))).toBe(true);
    expect(isSensitive(byName("records_grant"))).toBe(true);
    expect(unaskedAtNever("never", byName("records_delete"), {} as never)).toBe(false);
    expect(isSensitive(byName("records_query"))).toBe(false);
    // Export writes a CSV artifact.
    const exported = await byName("records_export").execute({ table: f.name }, ctx as never);
    expect(exported.isError).toBeUndefined();
    expect(exported.content).toContain("Exported 2 live rows");
    // History through the tool.
    const hist = await byName("records_history").execute({ table: f.name, row_id: row.id }, ctx as never);
    expect(hist.content).toContain("row_created");
  });
});
