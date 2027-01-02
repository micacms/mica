/**
 * Gives each test file a temporary folder of its own, and removes it when the file ends.
 * A test can use `os.tmpdir()` and leave files there, also when it fails.
 *
 * Use: node --test --import tsx --import ../../scripts/test-folder.mjs test/*.test.ts
 * It comes after tsx, so that tsx keeps its cache between the runs.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Only the process of a test file: not the runner, and not what a test starts. Those processes inherit the folder.
if (process.env.NODE_TEST_CONTEXT && !process.env.MICA_TEST_FOLDER) {
  const folder = mkdtempSync(join(tmpdir(), "mica-test-"));
  // macOS and Linux read TMPDIR, and Windows reads TEMP and TMP.
  for (const name of ["MICA_TEST_FOLDER", "TMPDIR", "TEMP", "TMP"]) process.env[name] = folder;
  process.on("exit", () => {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch (error) {
      // Windows keeps a file that another process still has open. That is no failed test.
      console.error(`The temporary folder ${folder} stays: ${error.message}`);
    }
  });
}
