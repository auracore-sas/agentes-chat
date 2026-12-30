import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { rowsOf } from "../src";
import { migrationsFolder } from "../src/client";
import { createTestDatabase } from "./pglite";

/**
 * 0549_records was renumbered from the fork's 0513_records (upstream took 0513). Databases deployed with the old
 * number already hold the records schema and its objects, so the file runs again on them: it must be a no-op there.
 */
test("the records migration re-applies on a database that already has it", async () => {
  const { db, close } = await createTestDatabase();
  try {
    const raw = readFileSync(join(migrationsFolder, "0549_records.sql"), "utf8");
    for (const statement of raw.split("--> statement-breakpoint")) {
      const text = statement.trim();
      if (text) await db.execute(sql.raw(text));
    }
    const [trigger] = rowsOf<{ tgname: string }>(
      await db.execute(
        sql`select tgname from pg_trigger where tgname = 'records_history_append_only'
          and tgrelid = '"records"."history"'::regclass`,
      ),
    );
    expect(trigger?.tgname).toBe("records_history_append_only");
  } finally {
    await close();
  }
});
