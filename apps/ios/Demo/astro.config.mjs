import { appPreviewConfig } from "@micacms/astro/app-preview";

/**
 * The website of the demo. Nobody publishes it: `scripts/demo-preview.sh` makes only its templates for the app.
 * The model has two languages for its labels. The content says which one the demo speaks (`src/lib/language.ts`).
 */
export default appPreviewConfig(
  { site: "https://mirasolberg.example", vite: { define: { LANGUAGE: "globalThis.demoLanguage" } } },
  { out: "preview" },
);
