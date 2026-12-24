# B002. `sudo` for the office helpers only (`office`, `informe`)

- Status: Accepted (fork `brand`)
- Date: 2026-12-16
- Formerly: ADR 0295 (moved here with the fork's ADRs)
- Amended by: ADR B003 (adds the `media` wrapper)
- Amends: ADR 0053 §3 addendum (run outside a mission: `badActorReason` refuses `sudo`)
- Code: `packages/adapters/src/command-policy.ts` (`SUDO_HELPERS`, `sudoOfficeHelper`, `commandProblem`)
- Tests: `packages/adapters/test/bad-actor.test.ts`

## Context

The office toolbox (`ops/office/README.md`) is a Docker image the agents use through a wrapper, `/usr/local/bin/office`
(and its alias `/usr/local/bin/informe`), installed with a sudoers rule that lets every user run *only* those two
binaries without a password. The wrapper needs root to reach the Docker daemon and drops to the calling user inside
the container (`--user "$uid:$gid"`, `--network none`, the working folder mounted at `/work`).

`badActorReason` refused every `sudo` (`PRIVILEGE_REASON`: "it asks for more rights than the agent's own user has"), so
an agent — Marcus in GSF, the same in Sivasa — could not run `sudo office audit …`: the OS would have allowed it, but
the agent's own command policy stopped it before it ran.

## Decision

**`sudo` stays refused, except when the only program it runs is one of the two office helpers.**

- `sudoOfficeHelper(argv)`: the program is `sudo`, the only options before the program are `-n` / `--non-interactive`,
  and the program is `office`, `informe`, `/usr/local/bin/office` or `/usr/local/bin/informe`.
- Anything else through `sudo` — another path, `-u`, `-i`, `-s`, `-E`, another program, a shell — is refused as
  before (`privilege`). Other commands in the same line are read on their own, as always.
- The rule is enforced in the shared policy, so it covers `run_code` (`badActorCode`) and the computers' own approval
  prompts (`badActorReason`) alike.

## Consequences

- The sudoers rule is the boundary: the helpers are the only programs the agents' users may run as root, and inside the
  container they are their own user, with no network and only their working folder.
- Upstream keeps refusing `sudo` for everything else; this exception is small and sits alone, easy to drop (or carry
  forward) when updating from upstream.
- Deploying it needs the runner bundle updated on each computer, which `ops/deploy.sh` already does.
