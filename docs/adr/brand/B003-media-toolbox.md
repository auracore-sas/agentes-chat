# B003. The `media` toolbox family and its `sudo` helper (plus `ffmpeg` on the host for `review_media`)

- Status: Accepted (fork `brand`)
- Date: 2026-12-23
- Formerly: ADR 0329 (moved here with the fork's ADRs)
- Amends: ADR B002 (`sudo` for the toolbox helpers)
- Code: `ops/media/` (`Dockerfile`, `media` wrapper, `cli.py`, `sudoers.d-media`, `skill/SKILL.md`),
  `packages/adapters/src/command-policy.ts` (`SUDO_HELPERS`), `ops/toolbox/{VERSION,check.sh,status.sh,inventory.yml}`
- Tests: `packages/adapters/test/bad-actor.test.ts`

## Context

The office family (`office:1`, ADR B002) covers documents, PDF, sheets and OCR, but agents cannot process audio or
video: build a educational video from slides and narration, trim/compress audio, extract audio, transcribe local
speech, subtitle, synthesize a Spanish voice, or take thumbnails/frames. A new family (`media:1`) must follow the
same model as `office`: one Docker image, no network at runtime, an ephemeral container running as the calling
user, a `sudo` wrapper that only allows that binary, and a skill that teaches agents when to use it.

The upstream `review_media` tool runs `ffmpeg`/`ffprobe` **on the agent's computer** (not through a toolbox image),
so it needs those binaries in the host's PATH; without them it answers `no-ffmpeg` on GSF.

## Decision

1. **New family `media` (`ops/media/`, image `media:1`)**: Debian-based Python 3.12 slim with `ffmpeg`/`ffprobe`,
   faster-whisper 1.2.1 (Whisper `small` int8, CPU) and piper-tts 1.9.2 (voice `es_ES-davefx-medium`); model files
   are downloaded at build time from pinned Hugging Face revisions and no network is available at runtime
   (`--network none`, `HF_HUB_OFFLINE=1`). The wrapper sets CPU/memory limits (`/etc/default/agentes-media` optional:
   2 CPU/4 GB default on Sivasa, 4 CPU/4 GB on GSF), a 2 GB `/tmp` tmpfs, and drops to `$SUDO_UID:$SUDO_GID`.
2. **Wrapper `media` with canonical English subcommands and Spanish aliases** (`info`, `audio cut|compress`,
   `extract-audio`, `video slideshow|compress`, `transcribe`, `subtitles`, `voice`, `thumbnail`, `frames`,
   `version`), following the fork language rule. Paths stay inside `/work`; outputs belong to the agent.
3. **`sudo` policy (amends ADR B002)**: `SUDO_HELPERS` includes `media` and `/usr/local/bin/media` alongside the
   office helpers; the sudoers rule lives in `/etc/sudoers.d/media`. Everything else through `sudo` remains refused.
4. **Host `ffmpeg`/`ffprobe` exception**: to make upstream `review_media` work on both VPS, the OS package
   `ffmpeg` (which brings `ffprobe`) is installed with `apt` on each host (Debian 13: 7.1.6 on GSF; Ubuntu:
   8.0.1 on Sivasa) — documented here as the only host-level binary exception for media; the toolbox rule
   otherwise forbids installing host packages.
5. **Skill not imported from GitHub**: the `multimedia` skill lives in `ops/media/skill/SKILL.md` and is created in the
   agents.chat library by the operator (enabled for the agent that needs it: Glix in GSF), just like `office-files`.
   Installing upstream OfficeCLI/piper skills from their repositories is rejected because they install per-agent
   binaries into user homes (`curl | bash`).
6. **Versioning and fleet sync**: `ops/toolbox/VERSION` (`2026.12.2`) is the single version; both wrappers expose
   `<tool> version`, `check.sh` validates VERSION ↔ wrappers ↔ Dockerfile pins ↔ inventory ↔ skills, and
   `status.sh` checks every instance (wrappers, Dockerfiles, versions, pins, skills).

## Consequences

- Offices and media share the same operation model (one image, one wrapper, one skill per family); rebuilding or
  updating one family does not touch the other.
- New Python/binary versions are explicit bumps in the Dockerfile, inventory and `VERSION`; `status.sh` fails on drift.
- Host `ffmpeg` is a deliberate, pinned exception for `review_media`; upgrades are manual and checked by checksum.
- Out of scope: generative image/video AI and `espeak` (decided with the requirement).
