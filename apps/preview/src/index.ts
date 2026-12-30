/**
 * The image of the self-hosted live preview: it makes the pages of the website
 * with the drafts in Mica's clone. Mica's volume is read-only here, and the
 * container has none of Mica's secrets.
 *
 * With a bundle of the website's templates on the volume, a small server makes
 * the pages (ADR 61, `bundle/`). A website without one runs its `astro dev`
 * (ADR 38, `dev-server.ts`), until a bundle comes, and again when it is gone. Both answer on port 4321,
 * and the image tells Mica its state and its last lines of output on port 4380
 * (ADR 40). At its start, it waits a short time for Mica's first sync (ADR 39).
 */

import { accessSync, constants } from "node:fs";
import { join } from "node:path";

import { newestCommit } from "./bundle/volume.js";
import { board, CLONE, describe, editorOrigin, env, log, sleep, VOLUME, waitForFirstSync } from "./container.js";
import { devServer, stopServer } from "./dev-server.js";
import { contentRootIn } from "./layout.js";
import { serveStatus } from "./status.js";

const PORT = 4321;
const hasBundle = (): boolean => newestCommit(VOLUME) !== null;

async function main(): Promise<void> {
  serveStatus(board);
  // The site's code runs here: it must not be able to write Mica's drafts.
  let writable = false;
  try {
    accessSync(VOLUME, constants.W_OK);
    writable = true;
  } catch {
    // Read-only, as it must be.
  }
  if (writable) throw new Error(`Mica's volume is writable here. Mount it read-only, such as mica-data:${VOLUME}:ro.`);
  const origin = editorOrigin();
  if (!origin) log("MICA_PUBLIC_URL is not set: the page answers only an editor on this machine.");

  log(`Waiting for Mica's clone in ${CLONE}`);
  board.set("waiting", "The preview waits for Mica's copy of the website.");
  let root: string | null = null;
  while (!(root = contentRootIn(CLONE, env["MICA_CONTENT_PATH"]))) await sleep(2_000);
  log(`Content root: ${root}`);

  // The bundle follows Mica by itself, so one of before shows pages at once.
  if (!hasBundle()) await waitForFirstSync();
  // Only here: a website without a bundle does not need its packages.
  const bundled = () => import("./bundle/server.js");
  for (;;) {
    if (!hasBundle()) {
      await devServer(root, hasBundle);
      log("The website has a bundle of its templates now: the preview runs without its dev server.");
    }
    const { bundlePreview } = await bundled();
    const preview = await bundlePreview({ volume: VOLUME, content: join(CLONE, root), editors: origin ? [origin] : [], port: PORT, board, say: log });
    while (hasBundle()) await sleep(5_000);
    await preview.close();
    log("The website has no bundle of its templates any more: the preview runs its dev server.");
  }
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    void stopServer().then(() => process.exit(0));
  });
}

main().catch((error: unknown) => {
  log(describe(error));
  process.exit(1);
});
