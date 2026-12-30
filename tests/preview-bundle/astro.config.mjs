import node from "@astrojs/node";
import { micaPreview } from "@micacms/astro/preview";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://example.com",
  base: "/base",
  adapter: node({ mode: "standalone" }),
  redirects: { "/old": "/base/", "/old-notes/[id]": "/notes/[id]" },
  i18n: { locales: ["en", "de"], defaultLocale: "en", fallback: { de: "en" }, routing: { fallbackType: "rewrite" } },
  integrations: [micaPreview({ integrations: ["about"] }), { name: "about", hooks: { "astro:config:setup": ({ injectRoute }) => injectRoute({ pattern: "/about", entrypoint: "./src/about.astro" }) } }],
});
