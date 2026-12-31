import { fileURLToPath } from "node:url";

import { micaPreview } from "@micacms/astro/preview";
import { defineConfig } from "astro/config";

// Astro does not read `.env` for this file. A variable that is set already wins, such as one of the CI.
try {
  process.loadEnvFile(fileURLToPath(new URL(".env", import.meta.url)));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

export default defineConfig({
  // `||`: an empty variable of a CI is no address.
  site: process.env.SITE_URL || "http://localhost:4321",
  // Adds the script of the live preview, and only with `MICA_PREVIEW=1 astro dev` (`rushx mica` starts it).
  integrations: [micaPreview()],
  // Rush keeps the packages in common/temp, outside this folder.
  vite: { server: { fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] } } },
});
