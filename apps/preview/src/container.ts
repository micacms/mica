/** What both ways to make the pages share: the container's settings, its log and its state. */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { FIRST_SYNC_WAIT_MS, micaSynced } from "./first-sync.js";
import { createStatusBoard } from "./status.js";

export const env = process.env;
export const CLONE = env["MICA_PREVIEW_CLONE"] ?? "/mica/repository";
/** Mica's volume: its clone, its lease, and the bundle of the website's templates. */
export const VOLUME = dirname(CLONE);

export const board = createStatusBoard();

export const log = (message: string): void => {
  console.log(`[mica-preview] ${message}`);
  board.line(`[mica-preview] ${message}`);
};
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The editor's origin, which the page script answers: from MICA_PUBLIC_URL. */
export function editorOrigin(): string | null {
  try {
    return env["MICA_PUBLIC_URL"] ? new URL(env["MICA_PUBLIC_URL"]).origin : null;
  } catch {
    return null;
  }
}

/** Waits until a Mica on the volume ended its first sync, at most FIRST_SYNC_WAIT_MS. */
export async function waitForFirstSync(): Promise<void> {
  const lease = join(VOLUME, "lease.json");
  const read = () => {
    try {
      return readFileSync(lease, "utf8");
    } catch {
      return null;
    }
  };
  if (micaSynced(read())) return;
  log("Waiting for Mica's first sync, so that the preview starts with the newest website.");
  board.set("waiting", "The preview waits for Mica's first sync.");
  const deadline = Date.now() + FIRST_SYNC_WAIT_MS;
  while (Date.now() < deadline) {
    await sleep(1_000);
    if (micaSynced(read())) return;
  }
  log("Mica did not sync in time: the preview starts with the clone as it is, and follows the next sync.");
}
