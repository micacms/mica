/**
 * The image of the self-hosted live preview: it makes the pages of the website
 * from a bundle of its templates and the drafts in Mica's clone (ADR 61, `bundle/`).
 * Mica's volume is read-only here, and the container has none of Mica's secrets.
 *
 * It answers on port 4321, and tells Mica its state and its last lines of
 * output on port 4380 (ADR 40).
 */

import { accessSync, constants } from "node:fs";
import { dirname, join } from "node:path";

import { bundlePreview } from "./bundle/server.js";
import { contentRootIn } from "./layout.js";
import { createStatusBoard, serveStatus } from "./status.js";

const PORT = 4321;
const env = process.env;
const CLONE = env["MICA_PREVIEW_CLONE"] ?? "/mica/repository";
/** Mica's volume: its clone, its lease, and the bundle of the website's templates. */
const VOLUME = dirname(CLONE);

const board = createStatusBoard();
const log = (message: string): void => {
  console.log(`[mica-preview] ${message}`);
  board.line(`[mica-preview] ${message}`);
};

/** The editor's origin, which the page script answers: from MICA_PUBLIC_URL. */
function editorOrigin(): string | null {
  try {
    return env["MICA_PUBLIC_URL"] ? new URL(env["MICA_PUBLIC_URL"]).origin : null;
  } catch {
    return null;
  }
}

function isWritable(folder: string): boolean {
  try {
    accessSync(folder, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  serveStatus(board);
  // The site's code runs here: it must not be able to write Mica's drafts.
  if (isWritable(VOLUME)) throw new Error(`Mica's volume is writable here. Mount it read-only, such as mica-data:${VOLUME}:ro.`);
  const origin = editorOrigin();
  if (!origin) log("MICA_PUBLIC_URL is not set: the page answers only an editor on this machine.");

  log(`Waiting for Mica's clone in ${CLONE}`);
  board.set("waiting", "The preview waits for Mica's copy of the website.");
  let root: string | null = null;
  while (!(root = contentRootIn(CLONE, env["MICA_CONTENT_PATH"]))) await new Promise((resolve) => setTimeout(resolve, 2_000));
  log(`Content root: ${root}`);
  await bundlePreview({ volume: VOLUME, content: join(CLONE, root), editors: origin ? [origin] : [], port: PORT, board, say: log });
}

for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => process.exit(0));

main().catch((error: unknown) => {
  log(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
