// icons.mjs <folder of the micacms repository>: Lucide's icons and Mica's logo as an asset catalog.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const editor = `${process.argv[2]}/packages/editor-ui`;
const catalog = new URL("../App/Assets.xcassets/", import.meta.url).pathname;
const names = [
  "bold", "calendar", "camera", "check", "chevron-down", "chevron-right", "circle-alert", "circle-check", "copy", "external-link", "file",
  "files", "heading-2", "heading-3", "image", "italic", "layout-grid", "languages", "link", "list", "list-ordered", "locate-fixed", "map", "map-pin", "maximize-2", "plus", "search", "send", "settings", "share", "shield-check", "sliders-horizontal", "sparkles", "strikethrough", "text-quote", "trash", "triangle-alert", "undo-2", "wifi-off", "x",
];
const lucide = `${editor}/node_modules/@lucide/vue/dist/esm`;
const index = readFileSync(`${lucide}/lucide-vue.mjs`, "utf8");
const wordOf = (name) => name.split("-").map((part) => part[0].toUpperCase() + part.slice(1)).join("");
/** The file of an icon: Lucide keeps the old names of an icon as other names in its index. */
const fileOf = (word) => index.match(new RegExp(`default as ${word}[ ,][^\\n]*from '\\./(icons/[^']+)'`))[1];
/** The icons that a model can name, with the drawings of the web editor. */
const model = [...readFileSync(`${editor}/src/lib/icons.ts`, "utf8").matchAll(/^  (\w+): (\w+),$/gm)].map(([, name, word]) => [`model-${name}`, word]);
const info = { author: "xcode", version: 1 };
const json = (path, value) => writeFileSync(catalog + path, `${JSON.stringify(value, null, 2)}\n`);

rmSync(catalog, { recursive: true, force: true });
mkdirSync(`${catalog}AppIcon.appiconset`, { recursive: true });
json("Contents.json", { info });
json("AppIcon.appiconset/Contents.json", { images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }], info });

for (const [name, word] of [...names.map((name) => [name, wordOf(name)]), ...model]) {
  const { __iconData: icon } = await import(`${lucide}/${fileOf(word)}`);
  const shapes = icon.node.map(([tag, { key, ...rest }]) => `<${tag} ${Object.entries(rest).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
  mkdirSync(`${catalog}${name}.imageset`);
  writeFileSync(`${catalog}${name}.imageset/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>\n`);
  json(`${name}.imageset/Contents.json`, { images: [{ filename: `${name}.svg`, idiom: "universal" }], info, properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" } });
}

const dark = [{ appearance: "luminosity", value: "dark" }];
for (const [name, light, night] of [["wordmark", "mica-wordmark", "mica-wordmark-light"], ["mica", "mica-favicon", "mica-favicon"]]) {
  mkdirSync(`${catalog}${name}.imageset`);
  for (const file of new Set([light, night])) copyFileSync(`${editor}/public/brand/${file}.svg`, `${catalog}${name}.imageset/${file}.svg`);
  json(`${name}.imageset/Contents.json`, { images: [{ filename: `${light}.svg`, idiom: "universal" }, { appearances: dark, filename: `${night}.svg`, idiom: "universal" }], info, properties: { "preserves-vector-representation": true } });
}

// The launch screen draws its image in its own size, so this logo has one.
mkdirSync(`${catalog}launch.imageset`);
writeFileSync(`${catalog}launch.imageset/launch.svg`, readFileSync(`${editor}/public/brand/mica-favicon.svg`, "utf8").replace("<svg ", '<svg width="96" height="96" '));
json("launch.imageset/Contents.json", { images: [{ filename: "launch.svg", idiom: "universal" }], info });

// The ground of the launch screen, as in Shared/Theme.swift.
const { value } = JSON.parse(readFileSync(`${process.argv[2]}/docs/brand/tokens.json`, "utf8")).color.tokens.find((token) => token.name === "ground");
const color = (hex) => ({ "color-space": "srgb", components: { alpha: "1", red: `0x${hex.slice(1, 3)}`, green: `0x${hex.slice(3, 5)}`, blue: `0x${hex.slice(5, 7)}` } });
mkdirSync(`${catalog}ground.colorset`);
json("ground.colorset/Contents.json", { colors: [{ color: color(value.light), idiom: "universal" }, { appearances: dark, color: color(value.dark), idiom: "universal" }], info });
