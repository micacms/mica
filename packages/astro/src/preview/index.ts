/**
 * @micacms/astro/preview — the live preview in the editor.
 *
 *   // astro.config.mjs
 *   import { micaPreview } from "@micacms/astro/preview";
 *   export default defineConfig({ integrations: [micaPreview()] });
 *
 * Then `MICA_PREVIEW=1 astro dev`. Only then do the loaders mark the text
 * fields, and only then does each page get the preview script. A plain
 * `astro dev` stays as it is, and a build gets one more file, `mica.json`, with
 * the commit of its content (`built-commit.ts`). The script answers an editor on this
 * computer, or one of the origins in `MICA_PREVIEW_EDITOR` (comma-separated).
 *
 * Values that cannot carry a marker, such as a date or an option, are found in
 * the templates instead (`templates.ts`), in memory: the website never changes
 * its templates for Mica.
 */

import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

import { BUILT_COMMIT_FILE, writeBuiltCommit } from "../built-commit.js";
import { devServerListening } from "../dev-server.js";
import { importedPlugin } from "./imported.js";
import { previewMarkersEnabled } from "./mark.js";
import { withOptions, type BundleOptions } from "./options.js";
import { loadParser, templatesPlugin } from "./templates.js";

export type { FieldMarker } from "./markers.js";
export type { BundleOptions } from "./options.js";

/** Adds the preview script to each page, in `astro dev` with `MICA_PREVIEW` only. In each `astro dev`, it gives the editor the port that the server listens on. A build gets `mica.json`, with the commit of its content. The options are for `mica preview`, which builds the templates for a preview without a dev server. */
export function micaPreview(options: BundleOptions = {}): AstroIntegration {
  return withOptions(
    {
      "astro:config:setup": ({ command, config, injectScript, logger, updateConfig }) => {
        if (!previewMarkersEnabled(command === "dev")) return;
        // Astro's toolbar would cover the page beside the form.
        updateConfig({ devToolbar: { enabled: false }, vite: { plugins: [importedPlugin()] } });
        const parser = loadParser();
        if (parser === "missing") logger.warn("Live preview: Astro's parser, @astrojs/compiler-rs, is missing, so dates, numbers and options cannot be clicked.");
        else if (parser === "wrong") {
          logger.warn(
            "Live preview: the parser of this Astro version places fields wrong, so dates, numbers and options cannot be clicked. Astro 7.3 or newer has a parser that works, or install @astrojs/compiler-rs@^0.5 beside astro.",
          );
        } else updateConfig({ vite: { plugins: [templatesPlugin(parser, config)] } });
        const editors = (process.env["MICA_PREVIEW_EDITOR"] ?? "")
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean);
        injectScript("page", `import { startPreview } from "@micacms/astro/preview/client";\nstartPreview(${JSON.stringify(editors)});`);
        logger.info("Live preview: text fields are marked, and each page gets the preview script.");
      },
      // Also without MICA_PREVIEW: the editor's Preview must find the port that Astro took.
      "astro:server:start": ({ address, logger }) => {
        try {
          devServerListening(address.port);
        } catch (error) {
          logger.warn(`The local editor cannot find the dev server: ${error instanceof Error ? error.message : String(error)}`);
        }
      },
      "astro:build:done": async ({ dir, logger }) => {
        if (!(await writeBuiltCommit(dir))) logger.info(`No ${BUILT_COMMIT_FILE}: Git does not know the commit of the content.`);
      },
    },
    options,
  );
}
