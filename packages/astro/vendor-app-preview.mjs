/**
 * Copies `@micacms/astro/app-preview` into a website whose published Mica does not have it yet:
 *   node vendor-app-preview.mjs <folder in the website>
 * Each file holds what it needs of this package. `@micacms/*` and `astro` stay the ones of the website.
 */
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const { build } = createRequire(createRequire(import.meta.url).resolve("tsx/package.json"))("esbuild");
const from = fileURLToPath(new URL("./dist/app-preview/", import.meta.url));
const out = resolve(process.argv[2] ?? "");
const own = readdirSync(from).filter((name) => name.endsWith(".js"));

await build({
  entryPoints: own.map((name) => from + name),
  outdir: out,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node24",
  legalComments: "none",
  plugins: [
    {
      name: "outside",
      setup({ onResolve }) {
        // The website has the loader, and the parts of the bundle share one state.
        onResolve({ filter: /^\.\.\/index\.js$/ }, () => ({ path: "@micacms/astro", external: true }));
        onResolve({ filter: /^\.\/[\w-]+\.js$/ }, ({ path, kind, importer }) => (kind !== "entry-point" && importer.startsWith(from) ? { path, external: true } : undefined));
        onResolve({ filter: /^[^./]/ }, ({ path }) => ({ path, external: true }));
      },
    },
  ],
});
console.log(`${own.length} files in ${out}`);
