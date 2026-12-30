/**
 * The Astro config that makes the bundle in place of the pages (`buildBundle` in `index.ts`). The build renders no page. It writes:
 * - `server/`: the templates as JavaScript for a web view and for Node (`entry.ts` is its start);
 * - `client/`: the styles, scripts and fonts of the pages, and `public/`;
 * - `files/`: the other files of the project that a template reads;
 * - `others.txt`: the collections that Mica does not edit, `sizes.json`: the sizes of the images;
 * - `manifest.json`: what the host must know.
 *
 * The host adds the content, so that a change of a text needs no new bundle. A change of a template or of the model does.
 */

import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroConfig, AstroIntegration, AstroUserConfig } from "astro";

import { annotateFields, placesFields, type ParseAstro } from "../preview/fields.js";
import { optionsOf, type BundleOptions } from "../preview/options.js";
import { IMPORTED } from "./contract.js";
import { namesOf } from "./imported.js";
import { withoutIslands } from "./islands.js";
import { say } from "./say.js";
import { withoutFolder } from "./site.js";
import type { Facts } from "./finish.js";

interface AppPreviewOptions extends BundleOptions {
  /** The folder of the bundle. */
  out: string;
}

const here = (name: string): string => fileURLToPath(new URL(`${name}.js`, import.meta.url));
const require = createRequire(import.meta.url);
const NODE = new Set(builtinModules);
const isPages = (environment: { name: string }): boolean => environment.name === "prerender";

/** The config for the bundle, from the one of the website. What the website says about the preview is in its `micaPreview()`. */
export function appPreviewConfig(website: AstroUserConfig, { out }: { out: string }): AstroUserConfig {
  const all = ([website.integrations ?? []] as unknown[]).flat(5) as Array<AstroIntegration | false | null | undefined>;
  const options = { ...optionsOf(all), out };
  const used = new Set(options.integrations ?? []);
  const kept = all.filter((one): one is AstroIntegration => !!one && (used.has(one.name) || /^@astrojs\/(vue|react|preact|svelte|solid-js|alpinejs|mdx|markdoc)$/.test(one.name)));
  const others = all.flatMap((one) => (one && !kept.includes(one) && !one.name.startsWith("@micacms/") ? [one.name] : []));
  if (others.length > 0) say(`Not used in the preview: ${others.join(", ")}. If a page needs one, name it: micaPreview({ integrations: [${JSON.stringify(others[0])}] }).`);
  // Not in the preview: a server of the website (its pages are made here), a CDN for its files, and rules that do not know Mica's script.
  const { adapter, output: _output, ...rest } = website;
  return {
    ...rest,
    // One that does nothing: Astro looks only whether there is one, such as for actions.
    ...(adapter ? { adapter: { name: "@micacms/astro/no-server", hooks: {} } } : {}),
    build: { ...website.build, assetsPrefix: undefined },
    security: { ...website.security, csp: false },
    // Astro puts its files here first, and `appPreview` copies what the preview needs.
    outDir: "node_modules/.mica/preview-build",
    integrations: [...kept, appPreview(options)],
    image: { ...website.image, service: { entrypoint: here("image-service") } },
  };
}

/** Makes the bundle in place of the pages. */
function appPreview(options: AppPreviewOptions): AstroIntegration {
  let config: AstroConfig;
  const project = () => fileURLToPath(config.root);
  const { out } = options;
  const model = () => join(project(), options.model ?? "src/mica.ts");
  return {
    name: "@micacms/astro/app-preview",
    hooks: {
      "astro:config:setup": ({ command, updateConfig, injectScript, logger }) => {
        if (command !== "build") return;
        const parse = parser(logger.warn.bind(logger));
        injectScript("page", `import { startPage } from ${JSON.stringify(here("page"))};\nstartPage();`);
        updateConfig({
          vite: {
            environments: {
              prerender: {
                resolve: { noExternal: true, conditions: ["worker", "browser", "module", "import", "default"] },
                build: { minify: true },
              },
            },
            plugins: [entry(model), content(project), imports(project), node(), noSharp(), noSecrets(), noFolder(project), ...(parse ? [fields(parse)] : [])],
          } as never,
        });
      },
      // A page that a server makes for each request: here it is a page like any other.
      "astro:route:setup": ({ route }) => {
        route.prerender = true;
      },
      "astro:config:done": ({ config: done }) => {
        config = done;
        if (!existsSync(model())) throw new Error(`There is no content model at ${relative(project(), model())}. Name its file in the Astro config: micaPreview({ model: "src/model.ts" }).`);
      },
      "astro:build:start": ({ setPrerenderer }) => {
        setPrerenderer((_, { outputDirectories }) => ({
          name: "@micacms/astro/app-preview",
          async getStaticPaths() {
            await rm(out, { recursive: true, force: true });
            await mkdir(out, { recursive: true });
            await cp(outputDirectories.prerender, join(out, "server"), { recursive: true });
            return { paths: [] } as never;
          },
          render: () => {
            throw new Error("The bundle of the templates has no pages.");
          },
        }));
      },
      "astro:build:done": async ({ dir }) => {
        // At the address that the pages use: a host needs to know nothing about `base`.
        await cp(dir, join(out, "client", config.base), { recursive: true });
        await rm(dir, { recursive: true, force: true });
        const facts: Facts = {
          out,
          project: project(),
          store: join(fileURLToPath(config.cacheDir), "data-store.json"),
          astro: astro(),
          site: config.site ?? "",
          hosts: options.hosts ?? [],
        };
        // In a process of its own: it runs the templates as a host does, and Vite has closed what loaded this file.
        // With the few variables that a host has too: a page that needs another one must fail here, and not on the host.
        const env = Object.fromEntries(["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "SystemRoot"].flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
        const { status } = spawnSync(process.execPath, [here("finish"), JSON.stringify(facts)], { stdio: "inherit", env });
        if (status !== 0) throw new Error("The bundle of the templates is not complete.");
      },
    },
  };
}

const astro = (): string => dirname(require.resolve("astro/package.json"));

function parser(warn: (text: string) => void): ParseAstro | null {
  for (const from of [join(astro(), "package.json"), import.meta.url]) {
    try {
      const { parse } = createRequire(from)("@astrojs/compiler-rs") as { parse?: ParseAstro };
      if (typeof parse === "function" && placesFields(parse)) return parse;
    } catch {
      // Not there: try the next one.
    }
  }
  warn("Astro's parser is missing or places fields wrong, so dates, numbers and options cannot be tapped.");
  return null;
}

const isTemplate = (id: string): boolean => id.endsWith(".astro") && !id.includes("/node_modules/");

/** The fields that an element of a template reads, for a tap on a date or a number. */
const fields = (parse: ParseAstro) => ({
  name: "mica:app-fields",
  enforce: "pre" as const,
  load: async (id: string) => (isTemplate(id) ? annotateFields(withoutIslands(await readFile(id, "utf8"), parse), parse) : null),
});

const entry = (model: () => string) => ({
  name: "mica:app-entry",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  resolveId(id: string, importer: string | undefined) {
    if (id === "astro/entrypoints/prerender") return here("entry");
    if (id === "mica:model") return model();
    if (id === "mica:environment") return join(astro(), "dist/core/environment/index.js");
    if (id === "mica:route-cache") return join(astro(), "dist/core/render/route-cache.js");
    if (id === "sharp") return here("sharp");
    if (id === "devalue" && importer === here("entry")) return createRequire(join(astro(), "package.json")).resolve("devalue");
    return undefined;
  },
});

/** The content and its images come from the host, not from the build. */
const content = (project: () => string) => ({
  name: "mica:app-content",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  // Astro's own plugins resolve these first, so their code changes after the load.
  transform(code: string, id: string) {
    const from = JSON.stringify(here("content"));
    if (id.endsWith("astro:data-layer-content")) return { code: `export { store as default } from ${from};`, map: null };
    if (!/asset-imports|content-assets\.mjs/.test(id)) return undefined;
    // `import NAME from "<path>?…&importer=<file>";`: without the images of the content, which would come into the bundle.
    const own = [...code.matchAll(/^import (\w+) from ("(?:[^"\\]|\\.)*");?$/gm)].filter(([, , specifier]) => {
      const [path = "", query] = (JSON.parse(specifier!) as string).split("?");
      return !inContent(join(project(), dirname(new URLSearchParams(query).get("importer") ?? ""), path), project());
    });
    const all = own.map(([, name, specifier]) => `[${specifier}, ${name}]`);
    return { code: [...own.map(([line]) => line), `import { images } from ${from};`, `export default images.beside(new Map([${all.join(", ")}]));`].join("\n"), map: null };
  },
});

const IMPORT = "\0mica-import:";
/** Whether a file is in a content root: a folder around it has the schema of Mica. */
function inContent(file: string, project: string): boolean {
  for (let at = dirname(file); at.startsWith(project) && at !== dirname(at); at = dirname(at)) if (existsSync(join(at, ".mica/schema.json"))) return true;
  return false;
}

/** The JSON files of the content that code imports itself, such as the words of a filter. They come from the host too, for the templates and for the scripts of a page. */
const imports = (project: () => string) => ({
  name: "mica:app-imports",
  enforce: "pre" as const,
  async resolveId(this: Resolver, id: string, importer: string | undefined) {
    const isBrowser = this.environment.name === "client";
    if (!id.endsWith(".json") || !importer || !(isBrowser || isPages(this.environment))) return undefined;
    const found = await this.resolve(id, importer, { skipSelf: true });
    if (!found || found.external || !found.id.endsWith(".json") || !inContent(found.id, project())) return undefined;
    const path = relative(project(), found.id).split(sep).join("/");
    // Without the end `.json`: Vite reads such a module as JSON.
    return isBrowser ? { id: `${IMPORTED}${path}.js`, external: "absolute" as const } : IMPORT + path.slice(0, -5);
  },
  async load(id: string) {
    if (!id.startsWith(IMPORT)) return undefined;
    const path = `${id.slice(IMPORT.length)}.json`;
    const keys = Object.keys(JSON.parse(await readFile(join(project(), path), "utf8")) as object);
    return [`import { imported } from ${JSON.stringify(here("content"))};`, `const data = imported(${JSON.stringify(path)});`, namesOf(keys)].join("\n");
  },
});
interface Resolver {
  environment: { name: string };
  resolve(id: string, importer: string, options: { skipSelf: boolean }): Promise<{ id: string; external?: unknown } | null>;
}

/** Modules that only compute: a host on Node gives the real ones, and a phone has none of them. */
const PURE = /^(assert|async_hooks|buffer|diagnostics_channel|events|os|perf_hooks|punycode|querystring|stream|string_decoder|timers|url|util|zlib)(\/|$)/;

/** Node's modules: the few functions that a page can use, and a clear error for the others. */
const node = () => ({
  name: "mica:app-node",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  resolveId(id: string) {
    const name = id.replace(/^node:/, "");
    if (!NODE.has(name)) return undefined;
    if (name === "fs" || name === "path" || name === "crypto") return here(`node-${name}`);
    if (name === "path/posix") return here("node-path");
    return name === "fs/promises" ? here("node-fs") : `\0mica-node:${name}`;
  },
  load(id: string) {
    if (!id.startsWith("\0mica-node:")) return undefined;
    const name = id.slice(11);
    const all = Object.keys(process.getBuiltinModule(`node:${name}`) as object).filter((one) => one !== "default" && /^[\w$]+$/.test(one));
    return [
      `const no = (n) => new Proxy(function () {}, { apply() { throw new Error("The preview cannot use node:${name} (" + n + ")."); }, construct() { throw new Error("The preview cannot use node:${name} (" + n + ")."); } });`,
      `const real = ${PURE.test(name) ? `/* @__PURE__ */ globalThis.process?.getBuiltinModule?.("node:${name}")` : "undefined"};`,
      ...all.map((one) => `const _${one} = /* @__PURE__ */ real?.${one} ?? /* @__PURE__ */ no("${one}");`),
      `export { ${all.map((one) => `_${one} as ${one}`).join(", ")} };`,
      `export default real ?? /* @__PURE__ */ no("default");`,
    ].join("\n");
  },
});

/** Astro leaves sharp outside a bundle: here it is the stand-in that asks the host. */
const noSharp = () => ({
  name: "mica:app-sharp",
  enforce: "pre" as const,
  applyToEnvironment: isPages,
  transform(code: string, id: string) {
    if (id === here("sharp") || !/["']sharp["']/.test(code)) return undefined;
    return { code: code.replace(/(from\s*|import\s*\(\s*|import\s*)["']sharp["']/g, (_, start: string) => start + JSON.stringify(here("sharp"))), map: null };
  },
});

/** Astro writes the folder of the website into its pages. The host has the project at `/site`, and each checkout must give the same bundle. */
const noFolder = (project: () => string) => ({
  name: "mica:app-no-folder",
  applyToEnvironment: isPages,
  // Before Vite gives a file its name, which is from its content.
  renderChunk: (code: string) => ({ code: withoutFolder(code, project()), map: null }),
});

/** Astro writes the value of a private variable into the templates. A build drops them afterwards, but a bundle goes to other computers: there the variable is not set. */
const noSecrets = () => ({
  name: "mica:app-no-secrets",
  configResolved({ plugins }: { plugins: unknown }) {
    const all = plugins as Array<{ name: string }>;
    const at = all.findIndex(({ name }) => name === "astro:vite-plugin-env");
    if (at < 0) throw new Error("This version of Astro is not known to the preview: its private variables could get into the bundle.");
    all.splice(at, 1);
  },
});
