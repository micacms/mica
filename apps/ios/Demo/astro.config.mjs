import { micaPreview } from "@micacms/astro/preview";
import { defineConfig } from "astro/config";

/**
 * The website of the demo. Nobody publishes it: `scripts/demo-preview.sh` makes only its templates for the app.
 * The model has two languages for its labels. The content says which one the demo speaks (`src/lib/language.ts`).
 */
export default defineConfig({
  site: "https://mirasolberg.example",
  integrations: [micaPreview()],
  vite: { define: { LANGUAGE: "globalThis.demoLanguage" } },
});
