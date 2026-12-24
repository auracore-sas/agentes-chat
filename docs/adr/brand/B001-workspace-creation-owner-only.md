# B001. Who may create a workspace: `WORKSPACE_CREATE=owner`

- Status: Accepted (fork `brand` only)
- Date: 2026-12-15
- Formerly: ADR 0294 (moved here with the fork's ADRs)
- Amends: ADR 0078 §4 (its rule holds on agentes.chat Cloud alone; this one works on any server)
- Code: `packages/config/src/schema.ts` (`WORKSPACE_CREATE`), `packages/engine/src/organizations.ts`
  (`WorkspaceCreate`, `WorkspacePolicy.create`, `canCreateWorkspace`, `createOrganization`), `apps/server/src/auth.ts`
  (`workspacePolicy`), `apps/server/src/new-workspace.ts`
- Tests: `packages/engine/test/workspace-create-owner.test.ts`, `apps/server/test/workspace-create-owner.test.ts`

## Context

A self-hosted install is one company, usually one workspace (ADR 0002 §6), and its owner invites people in. Nothing
stopped an invited member from making a workspace of their own: `needsWorkspaceAllowance` only refuses accounts on
agentes.chat Cloud (paid machines and sign-up by invitation, ADR 0078 §4), so on any other server `canCreateWorkspace`
is always true and `POST /api/app/organizations` accepts any signed-in account, ten a day.

Creating a workspace makes the person its owner, which hands them every permission in it, `invite_people` included.
An email invitation opens sign-up for that address (`signupAdmission`), so a member making their own workspace could
also bring new accounts into the installation — the very thing the closed sign-up was keeping out.

## Decision

**One environment variable, `WORKSPACE_CREATE`, read by `/me` and by the refusal alike.**

- `open` (default, what every server does today): any account makes workspaces.
- `owner`: only the installation's first account (`pinnedOwner`, ADR 0073). `canCreateWorkspace` answers false for
  everyone else, so the web and the phone hide New workspace and the onboarding says why; `createOrganization` refuses
  them with 403 `org.create_invite_only` (the code the apps already translate and handle) and makes nothing.

No new permission key: creating a workspace is not something a role in a workspace grants, and a member with no role
of their own must lose it too. Setting it to `owner` on an instance that already has workspaces changes nothing for
the people in them; they just cannot make another one.

**Add account goes with it.** With `owner`, the apps also hide "Add account" (`/login?add=true`, the second sign-in
beside one's own, ADR 0183) from accounts whose `canCreateWorkspace` is false: web `Sidebar.tsx` (both account menus)
and the phone's `AddWorkspacePage` (`WorkspacesPages.tsx`). It created no account anyway — sign-up is closed — but a
member of the installation has nothing to add there, and only its owner signs anyone in. The owner keeps it.

## Consequences

- A member of the fork's instances cannot grow the installation: no second workspace, and no invitations of their own
  through one.
- The owner keeps every workspace operation (another workspace, its own settings, invites there): the fork's
  governance is the owner's account plus the Admin role, not the code.
- Upstream's behaviour is the default: servers that don't set it are unchanged, and the patch touches little of the
  upstream files (one config entry, two checks in `organizations.ts`, one field in `workspacePolicy`).
