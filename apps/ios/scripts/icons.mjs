// icons.mjs <folder of the micacms repository>: Lucide's icons and Mica's logo as an asset catalog, and the app icon for Icon Composer.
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
mkdirSync(catalog, { recursive: true });
json("Contents.json", { info });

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
const { tokens } = JSON.parse(readFileSync(`${process.argv[2]}/docs/brand/tokens.json`, "utf8")).color;
const valueOf = (name) => tokens.find((token) => token.name === name).value;
const value = valueOf("ground");
const color = (hex) => ({ "color-space": "srgb", components: { alpha: "1", red: `0x${hex.slice(1, 3)}`, green: `0x${hex.slice(3, 5)}`, blue: `0x${hex.slice(5, 7)}` } });
mkdirSync(`${catalog}ground.colorset`);
json("ground.colorset/Contents.json", { colors: [{ color: color(value.light), idiom: "universal" }, { appearances: dark, color: color(value.dark), idiom: "universal" }], info });

// The app icon: the m on its ground as two layers. iOS gives them depth and gloss. In the dark, the green is deeper.
const appIcon = new URL("../App/AppIcon.icon/", import.meta.url).pathname;
const [, m] = readFileSync(`${editor}/public/brand/mica-favicon.svg`, "utf8").match(/(<path .*\/>)/);
const fill = (hex) => ({ solid: `srgb:${[1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(5)).join(",")},1.00000` });
const fills = (light, night) => [{ value: fill(light) }, { appearance: "dark", value: fill(night) }];
rmSync(appIcon, { recursive: true, force: true });
mkdirSync(`${appIcon}Assets`, { recursive: true });
writeFileSync(`${appIcon}Assets/m.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1000 1000">${m}</svg>\n`);
writeFileSync(`${appIcon}icon.json`, `${JSON.stringify({
  "fill-specializations": fills(valueOf("primary").light, valueOf("primary-hover").light),
  groups: [{
    layers: [{ "fill-specializations": fills(value.light, value.light), glass: true, "image-name": "m.svg", name: "m" }],
    shadow: { kind: "neutral", opacity: 0.5 },
    specular: true,
    translucency: { enabled: false, value: 0.5 },
  }],
  "supported-platforms": { squares: ["iOS"] },
}, null, 2)}\n`);
