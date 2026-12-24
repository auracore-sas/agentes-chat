import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type Database, schema } from "@agenteschat/db";
import { createTestDatabase } from "@agenteschat/db/testing";
import { canCreateWorkspace, createOrganization, ForbiddenError, type WorkspacePolicy } from "../src";

/**
 * `WORKSPACE_CREATE=owner` (ADR B001): only the installation's pinned owner makes workspaces. Every other account
 * (a member invited into a workspace) is refused, and `/me` says `canCreateWorkspace: false` so the apps hide the
 * button. The default (`open`) keeps what any self-hosted server did before.
 */

let db: Database;
let close: () => Promise<void>;
beforeEach(async () => {
  ({ db, close } = await createTestDatabase());
});
afterEach(() => close());

const OPEN: WorkspacePolicy = { paidMachines: false, allowSignup: false, create: "open" };
const OWNER_ONLY: WorkspacePolicy = { ...OPEN, create: "owner" };

async function account(email: string, createdAt: Date) {
  const id = `user_${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(schema.users).values({ id, name: email.split("@")[0] ?? "x", email, createdAt });
  return id;
}

/** An owner (the installation's first account, pinned) and a member of the one workspace. */
async function fixture() {
  const owner = await account("owner@acme.com", new Date("2026-11-01T12:00:00.000Z"));
  const member = await account("member@acme.com", new Date("2026-11-01T12:00:01.000Z"));
  await db.insert(schema.instanceTelemetry).values({ ownerUserId: owner });
  const { organization } = await createOrganization(db, owner, { name: "Acme" });
  await db.insert(schema.organizationMembers).values({ orgId: organization.id, userId: member, role: "member" });
  return { owner, member, organization };
}

describe("WORKSPACE_CREATE=owner", () => {
  test("only the installation's owner may create a workspace; `/me` says false for everyone else", async () => {
    const { owner, member } = await fixture();
    expect(await canCreateWorkspace(db, owner, OWNER_ONLY)).toBe(true);
    expect(await canCreateWorkspace(db, member, OWNER_ONLY)).toBe(false);
    // The default leaves every account free to make one, as before.
    expect(await canCreateWorkspace(db, member, OPEN)).toBe(true);
  });

  test("createOrganization refuses a member with `org.create_invite_only` and makes nothing", async () => {
    const { owner, member } = await fixture();
    const refused = createOrganization(db, member, { name: "De más" }, { create: "owner" });
    await expect(refused).rejects.toBeInstanceOf(ForbiddenError);
    await expect(refused).rejects.toMatchObject({ code: "org.create_invite_only" });
    const rows = await db.select({ name: schema.organizations.name }).from(schema.organizations);
    expect(rows.map((r) => r.name)).toEqual(["Acme"]);

    // The owner makes one; without the option (or with `open`) a member still does.
    const { organization } = await createOrganization(db, owner, { name: "Otra" }, { create: "owner" });
    expect(organization.name).toBe("Otra");
    const { organization: made } = await createOrganization(db, member, { name: "Suya" }, { create: "open" });
    expect(made.name).toBe("Suya");
  });
});
