import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";

const here = (file: string): string => fileURLToPath(new URL(file, import.meta.url));
const astro = path.dirname(createRequire(import.meta.url).resolve("@micacms/astro/app-preview/contract"));

const { version } = JSON.parse(readFileSync(here("../../packages/runtime/package.json"), "utf8")) as { version: string };

/** What stands in for Node in the browser. A name that no stand-in exports stops the build. */
const STAND_INS: Record<string, string> = {
  // The bundle of the preview has these two already.
  "mica:own-hash": path.join(astro, "node-crypto.js"),
  "node:path": path.join(astro, "node-path.js"),
  "node:crypto": here("src/node/crypto.ts"),
  "node:fs": here("src/node/fs.ts"),
  "node:fs/promises": here("src/node/fs.ts"),
  sharp: here("src/node/sharp.ts"),
};
/** Parts of the runtime that the demo never calls: a server, a process, a stream of a file. */
const UNUSED = here("src/node/unused.ts");

function standIns(): Plugin {
  return {
    name: "mica-demo:stand-ins",
    enforce: "pre",
    resolveId(id) {
      if (id in STAND_INS) return STAND_INS[id];
      return id.startsWith("node:") || id === "@hono/node-server" ? UNUSED : null;
    },
  };
}

export default defineConfig({
  plugins: [standIns()],
  // The runtime looks for its version beside itself.
  define: { MICA_VERSION: JSON.stringify(version), "import.meta.dirname": '"/"' },
  build: {
    emptyOutDir: true,
    assetsDir: "demo",
    // The licenses of the bundled packages require their notices.
    license: { fileName: "demo/THIRD_PARTY_NOTICES.md" },
    // The runtime imports `node:crypto` late in one place, and the stand-in is small.
    rolldownOptions: { checks: { ineffectiveDynamicImport: false } },
  },
  worker: { format: "es" },
});
