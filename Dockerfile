# Mica — @micacms/self-hosted in one image: the runtime and the editor UI behind an
# external OIDC provider. CI builds the public website from the content repository, not here.
#
# No content model is baked in: the image reads `.mica/schema.json` from the content
# repository, so one published image serves any project and a content change needs no rebuild.

# ---------------------------------------------------------------- deps
# The base image is pinned by digest, in both stages, so that a build is
# repeatable; Dependabot moves both digests together.
#
# Install and build run on the build machine for every target platform: the
# server's dependencies are JavaScript or WebAssembly, so their output is the
# same on amd64 and arm64. The build stage refuses a native module below.
FROM --platform=$BUILDPLATFORM node:24-alpine@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53 AS deps

WORKDIR /app

# Only the manifests, so a dependency install is cached until they change.
# Every project in rush.json must have one — Rush reads them all at startup,
# even for a filtered install — which is why the two site manifests and the
# browser test's are let through .dockerignore's exclusion of sites/, examples/
# and tests/. Not common/changes: a new change file must not invalidate the install.
COPY rush.json ./
COPY common/config ./common/config
COPY common/scripts ./common/scripts
COPY packages/core/package.json packages/core/
COPY packages/astro/package.json packages/astro/
COPY packages/runtime/package.json packages/runtime/
COPY packages/mcp/package.json packages/mcp/
COPY packages/auth/oidc/package.json packages/auth/oidc/
COPY packages/editor-ui/package.json packages/editor-ui/
COPY packages/plugins/spellcheck/package.json packages/plugins/spellcheck/
COPY apps/local-editor/package.json apps/local-editor/
COPY apps/self-hosted/package.json apps/self-hosted/
COPY apps/preview/package.json apps/preview/
COPY sites/website/package.json sites/website/
COPY examples/company-site/package.json examples/company-site/
COPY tests/browser/package.json tests/browser/

# Installs only the closures the images need: the preview's adds nothing to the
# Mica image's. `rush install` never updates the committed lockfile.
RUN node common/scripts/install-run-rush.js install --to @micacms/self-hosted --to @micacms/preview

# ---------------------------------------------------------------- build
FROM deps AS build

COPY tsconfig.base.json ./
COPY scripts/third-party-notices.mjs scripts/third-party-notices.d.mts scripts/
# The build of @micacms/core writes or checks its API reports (#56).
COPY scripts/api-report.mjs scripts/api-extractor.base.json scripts/
COPY packages/core packages/core
COPY packages/runtime packages/runtime
COPY packages/mcp packages/mcp
COPY packages/auth/oidc packages/auth/oidc
COPY packages/editor-ui packages/editor-ui
COPY apps/self-hosted apps/self-hosted

# With no .git in the build context, every project in the closure builds, not only changed ones.
RUN node common/scripts/install-run-rush.js build --to @micacms/self-hosted

# The app, its workspace dependencies and their production node_modules only, as
# common/config/rush/deploy.json sets. The editor UI's toolchain stays out of the runtime image.
RUN node common/scripts/install-run-rush.js deploy --overwrite --target-folder /deploy

# The licenses of the packages in the image require their notices beside them.
RUN node scripts/third-party-notices.mjs /deploy > /deploy/THIRD_PARTY_NOTICES.txt

# A native module would be built for the build machine, not for the target.
RUN if find /deploy -name '*.node' | grep .; then echo "A native module is in the image; build it per platform." >&2; exit 1; fi

# sharp must find its WebAssembly build, or the editor has no image previews.
RUN cd /deploy && node create-links.js create && cd packages/runtime \
 && node -e "const sharp = require('sharp'); if (!sharp.versions.emscripten) throw new Error('Not the WebAssembly build of sharp'); sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).webp().toBuffer()" \
 && cd /deploy && node create-links.js remove

# ---------------------------------------------------------------- preview
# The live preview's image: `docker build --target preview .`. It makes the
# website's pages from a bundle of its templates (ADR 61), or runs the website's
# `astro dev` when it has none (ADR 38). For that, it keeps the package managers
# that the Mica image removes. On Debian, so that the website's native packages,
# such as sharp, install as they do on a developer's computer. The Mica image
# below stays the default target.
FROM deps AS preview-build

COPY tsconfig.base.json ./
COPY scripts/third-party-notices.mjs scripts/third-party-notices.d.mts scripts/
COPY scripts/api-report.mjs scripts/api-extractor.base.json scripts/
COPY packages/core packages/core
COPY packages/astro packages/astro
COPY apps/preview apps/preview
RUN node common/scripts/install-run-rush.js build --to @micacms/preview

# The one module of @micacms/astro that the server needs: what it and a bundle agree on.
RUN mkdir -p /preview/node_modules/@micacms/astro/dist/app-preview \
 && cp -r apps/preview/dist/. apps/preview/image/package.json apps/preview/image/package-lock.json /preview/ \
 && cp packages/astro/package.json /preview/node_modules/@micacms/astro/ \
 && cp packages/astro/dist/app-preview/contract.js packages/astro/dist/app-preview/sizes.js /preview/node_modules/@micacms/astro/dist/app-preview/

FROM node:24-slim@sha256:55fb5f5a527ea2c5c4a95f963e48ef90aa38c7b346054fdc8ee9957a2b55d205 AS preview

# tini reaps the dev server's children and forwards SIGTERM. Debian's security
# fixes go in at each build, also before the Node image has them. The working
# copy and the package caches belong to the unprivileged `node` user.
RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /work /cache \
 && chown node:node /work /cache

# sharp for the platform of the image, from a lock file of its own (apps/preview/image).
COPY apps/preview/image/package.json apps/preview/image/package-lock.json /opt/mica-preview/
RUN cd /opt/mica-preview && npm ci --no-audit --no-fund --cache /tmp/npm && rm -rf /tmp/npm

COPY --from=preview-build /preview /opt/mica-preview
COPY LICENSE scripts/licenses/ /opt/mica-preview/licenses/
COPY scripts/third-party-notices.mjs /tmp/
# The licenses of the packages in the image require their notices beside them.
RUN { node /tmp/third-party-notices.mjs /opt/mica-preview; printf '\n%s\n%s\n' \
      "The LGPL-3.0 and GPL-3.0 texts for the libraries in sharp are in /opt/mica-preview/licenses. The sources of" \
      "these libraries and their build are at https://github.com/lovell/sharp-libvips."; \
    } > /opt/mica-preview/THIRD_PARTY_NOTICES.txt \
 && rm /tmp/third-party-notices.mjs \
 && cd /opt/mica-preview && node --input-type=module -e "await import('./bundle/server.js')"

USER node
WORKDIR /work

# The package managers' caches, for a website without a bundle: a volume here makes a restart take seconds.
VOLUME ["/cache"]
EXPOSE 4321

# Without a bundle, the first start installs the website's packages, which takes minutes. HEAD makes no page.
HEALTHCHECK --interval=10s --timeout=5s --start-period=15m --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4321/',{method:'HEAD'}).then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--", "node", "/opt/mica-preview/index.js"]

# ---------------------------------------------------------------- runtime
FROM node:24-alpine@sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53 AS runtime

# tini reaps zombies and forwards SIGTERM, so the graceful shutdown runs. Git
# keeps the clone of the content repository that Mica edits and publishes, and
# git-lfs keeps the files that the repository gives to Git LFS. The package
# managers are not needed at run time, so they go.
RUN apk add --no-cache tini git git-lfs \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg

ENV NODE_ENV=production \
    MICA_DATA_DIR=/data \
    HOST=0.0.0.0 \
    PORT=6422

WORKDIR /app

# node:alpine ships an unprivileged `node` user; the volume must be writable by
# it. The clone lives here, and the unpublished drafts are files in it, so the
# volume is part of the backup story.
RUN mkdir -p /data && chown -R node:node /data

# The deploy folder mirrors the repository layout. Its node_modules are real
# directories plus symlinks into the pnpm store it carries; the symlinks are
# recreated here by the script `rush deploy` wrote next to the files, so
# nothing depends on Docker preserving link targets across COPY --from.
# Owned by root, so that the `node` user cannot change the app's own code.
COPY --from=build /deploy ./
RUN node create-links.js create

# The system software has its notices too: apk knows each package's license.
# The LGPL text of the libraries in sharp refers to the GPL-3.0 text.
COPY scripts/licenses/ /app/licenses/
RUN { printf '\n%s\n%s\n\n%s\n%s\n%s\n\n' \
      "The LGPL-3.0 and GPL-3.0 texts for the libraries in sharp are in /app/licenses. The sources of these" \
      "libraries and their build are at https://github.com/lovell/sharp-libvips." \
      "System software in the image. Node.js is MIT, with the licenses of its bundled parts at" \
      "https://github.com/nodejs/node/blob/v24.x/LICENSE. The Alpine Linux packages and their licenses" \
      "follow; their sources are at https://gitlab.alpinelinux.org/alpine/aports, and the GPL-2.0 text is in /app/licenses/GPL-2.0.txt."; \
      apk list --installed; } >> /app/THIRD_PARTY_NOTICES.txt

USER node
WORKDIR /app/apps/self-hosted

VOLUME ["/data"]
EXPOSE 6422

# Liveness only: a repository outage must not restart a container that would
# not be any better for it. /ready is for a load balancer or a monitor.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||6422)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# No arguments serves. `docker compose run --rm mica check` checks the
# configuration and the repository, then exits.
ENTRYPOINT ["/sbin/tini", "--", "node", "dist/index.js"]
CMD []
