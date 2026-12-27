# syntax=docker/dockerfile:1.7-labs
# agentes.chat image: API, WebSocket, workers and the web app in one Bun process.
# Self-hosting runs it with docker-compose.yml; agentes.chat Cloud runs the same image.

# The fonts live files use (ADR 0220): downloaded from the commits scripts/fonts/fonts.lock.json pins, each file
# checked against its SHA-256, then instanced and converted. Cached until the lock or the script changes.
FROM python:3.13-slim AS fonts-build
RUN pip install --no-cache-dir --root-user-action=ignore "fonttools[woff]==4.60.1"
COPY scripts/fonts /fonts-src
RUN python -I /fonts-src/build.py /fonts-src/fonts.lock.json /fonts

# The built files alone. CI keeps this stage as an image of its own and gives it here (`fonts` in ci.yml), so its
# builds download no font until the lock, the script or these two stages change.
FROM scratch AS fonts
COPY --from=fonts-build /fonts /fonts

# What an earlier build compiled of the web app. Empty, so an image is compiled whole; CI's boot check gives its own
# folder here (`compiled` in ci.yml), with REACT_COMPILER_CACHE.
FROM scratch AS compiled

# Everything that doesn't change with each commit, for CI to keep between builds.
FROM oven/bun:1.4.4 AS base
WORKDIR /app
# The wiki sync worker uses Git's smart HTTP transport for connected repositories.
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
# A named volume mounted on an empty image directory takes its owner: FILES_DIR in docker-compose.yml.
RUN install -d -o bun -g bun /data/files /data/speech
FROM base
ARG REACT_COMPILER_CACHE
# Layered so a change rebuilds only what it touches (ops/README.md, "Desplegar un cambio de código"):
# the manifests first, alone, so `bun install` stays cached while only code changes (`--parents` keeps each
# workspace's path). The patches and bunfig.toml go with them: the install reads both.
COPY --parents package.json bun.lock bunfig.toml apps/*/package.json packages/*/package.json ./
COPY patches ./patches
RUN --mount=type=bind,from=compiled,target=/compiled,rw bun install --frozen-lockfile
# The web build reads the web app, the extension it bundles and the workspace packages. A change to the server
# alone leaves these layers cached; the runner's bundle, below, only re-runs the bundler (seconds).
COPY tsconfig.base.json ./
COPY apps/web ./apps/web
COPY apps/browser-extension ./apps/browser-extension
COPY packages ./packages
RUN --mount=type=bind,from=compiled,target=/compiled,rw bun run --filter '@agenteschat/web' build
# Everything else (the server, the runner) on top, the fonts, and the runner's bundle.
COPY . .
COPY --from=fonts /fonts /app/fonts
# The build tools (Vite, drizzle-kit and the native binaries they bring) stay out of the image: once the web app and
# the runner are built, the packages are installed again without devDependencies, and the download cache goes.
RUN bun build apps/server/runner/main.ts --target=node --banner '#!/usr/bin/env node' --outfile apps/web/dist/runner/agentes-runner.mjs \
 && rm -rf node_modules apps/*/node_modules packages/*/node_modules \
 && bun install --frozen-lockfile --production \
 && bun pm cache rm
# The root filesystem can be read-only: the server writes only to /tmp and FILES_DIR, and the
# base image already turns off Bun's transpiler cache (BUN_RUNTIME_TRANSPILER_CACHE_PATH=0).
ENV NODE_ENV=production \
    WEB_DIR=/app/apps/web/dist \
    FONTS_DIR=/app/fonts \
    PORT=3000
USER bun
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=120s \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# ENTRYPOINT, not CMD, so `docker compose run --rm agentes migrate` reaches main.ts as argv. An
# absolute path: `docker run -w /work … setup` runs it from the directory being set up.
ENTRYPOINT ["bun", "/app/apps/server/src/main.ts"]
