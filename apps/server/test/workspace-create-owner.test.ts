import { afterEach, expect, test } from "bun:test";
import { browser, createTestServer, joinByInvitation, signUp, type TestServer } from "./harness";

/* `WORKSPACE_CREATE=owner` (ADR B001): on a self-hosted server of one workspace, only the installation's own account
 * (its pinned owner) makes workspaces. A member is refused and `/me` says `canCreateWorkspace: false`, which hides
 * New workspace in every app. */

let t: TestServer;
afterEach(() => t.close());

test("only the installation's owner makes workspaces; a member is refused and `/me` says so", async () => {
  t = await createTestServer({ env: { WORKSPACE_CREATE: "owner" } });
  const owner = browser(t);
  await signUp(owner, "owner@example.com");
  const created = await owner("/api/app/organizations", { json: { name: "Acme", finished: true } });
  expect(created.status).toBe(201);
  const orgId = ((await created.json()) as { organization: { id: string } }).organization.id;

  const member = await joinByInvitation(t, owner, orgId, "member@example.com");
  const refused = await member("/api/app/organizations", { json: { name: "Suya" } });
  expect(refused.status).toBe(403);
  expect(await refused.json()).toMatchObject({ error: { code: "org.create_invite_only" } });

  const me = async (b: typeof owner) =>
    ((await (await b("/api/app/me")).json()) as { user: { canCreateWorkspace: boolean } }).user.canCreateWorkspace;
  expect(await me(member)).toBe(false);
  expect(await me(owner)).toBe(true);
  // The owner keeps making them.
  expect((await owner("/api/app/organizations", { json: { name: "Otra", finished: true } })).status).toBe(201);
});

test("without WORKSPACE_CREATE a member makes one, as every self-hosted server did", async () => {
  t = await createTestServer();
  const owner = browser(t);
  await signUp(owner, "owner@example.com");
  const created = await owner("/api/app/organizations", { json: { name: "Acme", finished: true } });
  const orgId = ((await created.json()) as { organization: { id: string } }).organization.id;
  const member = await joinByInvitation(t, owner, orgId, "member@example.com");
  expect((await member("/api/app/organizations", { json: { name: "Suya", finished: true } })).status).toBe(201);
});
