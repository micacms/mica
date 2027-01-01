/**
 * Rendering a rich-text field.
 *
 * A `richText()` field is persisted as Markdoc, and this is what turns it into
 * HTML at build time. It runs during `astro build` only; the deployed page is
 * static, and no visitor's browser ever sees Markdoc.
 *
 * Markdoc rather than Markdown-with-HTML for one reason that matters: a Markdoc
 * document can only produce what the configuration allows. An undeclared
 * `{% tag %}` renders as nothing rather than as itself, and raw HTML is inert
 * unless it is explicitly permitted — which it is not here. So the canonical
 * content format cannot carry markup that escapes the site's own styling, and a
 * compromised or careless editor session cannot inject script into a build.
 */

import { tagSources } from "@micacms/core/internal";
import Markdoc, { type Config, type RenderableTreeNode } from "@markdoc/markdoc";

import { markerKey, splitMarkers, type FieldMarker } from "./preview/markers.js";

/** An image as the loader gives it in `_mica.images`: the path as Markdoc writes it, and Astro's image. */
interface TextImage {
  path: string;
  src: { src: string; width?: number; height?: number; format?: string };
}

/** A block in rich text, as the loader gives it in `_mica.blocks`: the tag as written, and its values. */
interface TextBlock {
  source: string;
  block: { _block: string; [key: string]: unknown };
}

/** What `renderRichText` and `<RichText>` read from an entry or a singleton. */
export interface RichTextSource {
  _mica?: { images?: readonly TextImage[]; blocks?: readonly TextBlock[] } | undefined;
}

/** The sizes that Astro makes of an image in rich text. */
export interface RichTextImageOptions {
  /** The widths of the `srcset`. Wider than the original are left out. Default: 480, 800, 1200 and 1600. */
  widths?: number[];
  /** The `sizes` attribute. Default: the full width up to 50rem. */
  sizes?: string;
  /** Default: `"webp"`. */
  format?: "webp" | "avif" | "png" | "jpeg";
}

/** The part of Astro's `getImage` that this module uses. */
export type GetImage = (options: {
  src: TextImage["src"];
  width: number;
  widths: number[];
  sizes: string;
  format: string;
}) => Promise<{ src: string; srcSet: { attribute: string }; attributes: Record<string, unknown> }>;

export interface RichTextOptions {
  /**
   * Extra Markdoc configuration: custom tags, nodes or variables.
   *
   * The place a project adds a callout or a gallery block without giving up the
   * closed set that makes the format safe. A tag must be declared here to
   * render at all. A project's own `image` node replaces Mica's.
   */
  config?: Config;
  /** `false` writes the original files, with their width and height. Default: optimized through Astro's image service. */
  optimize?: boolean | RichTextImageOptions;
  /** Replaces Astro's `getImage`, for a test. */
  getImage?: GetImage;
  /**
   * Changes the address of each link, for example to add the page's locale: `/team/` becomes `/de/team/`. Editors
   * then write one address for all languages.
   */
  link?: (href: string) => string;
  /**
   * `true` gives each heading an `id` made from its words, as Astro does for Markdown: `## Opening hours` becomes
   * `<h2 id="opening-hours">`, and a link can go to `#opening-hours`. An `id` in the text stays. Default: no `id`.
   */
  headingIds?: boolean;
}

const DEFAULT_IMAGES: Required<RichTextImageOptions> = {
  widths: [480, 800, 1200, 1600],
  sizes: "(min-width: 50rem) 50rem, 100vw",
  format: "webp",
};

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** A file of the media library, or a path without `/` that leads to no file: not an image of the web or of `public/`. */
const needsFile = (src: string) => src.startsWith("/media/") || (src !== "" && !src.startsWith("/") && !/^[a-z][a-z0-9+.-]*:/i.test(src));

let astroGetImage: Promise<GetImage | null> | undefined;

/** Astro's `getImage`, or null outside an Astro build, such as in a plain test. */
function loadGetImage(): Promise<GetImage | null> {
  astroGetImage ??= import("astro:assets").then(
    (assets) => assets.getImage as unknown as GetImage,
    () => null,
  );
  return astroGetImage;
}

const warned = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[mica] ${message}`);
}

/** The `<img>` attributes for each image of the document that the entry knows, by decoded path. */
async function imageAttributes(
  sources: readonly string[],
  images: readonly TextImage[],
  options: RichTextOptions,
): Promise<Map<string, Record<string, unknown>>> {
  const byPath = new Map(images.map((image) => [decoded(image.path), image.src]));
  const sizing = options.optimize === false ? null : { ...DEFAULT_IMAGES, ...(options.optimize === true ? {} : options.optimize) };
  const getImage = sizing ? (options.getImage ?? (await loadGetImage())) : null;
  const found = new Map<string, Record<string, unknown>>();

  for (const src of new Set(sources.map(decoded))) {
    const image = byPath.get(src);
    if (!image) {
      if (needsFile(src)) warnOnce(src, `An image in rich text has no file: "${src}". Pass the entry's data to renderRichText, so that it finds the entry's images.`);
      continue;
    }
    const original = { src: image.src, ...(image.width ? { width: image.width } : {}), ...(image.height ? { height: image.height } : {}) };
    if (!getImage || !sizing || !image.width) {
      found.set(src, original);
      continue;
    }
    const widths = sizing.widths.filter((width) => width <= image.width!);
    const width = widths.at(-1) ?? image.width;
    const result = await getImage({ src: image, width, widths: widths.length ? widths : [image.width], sizes: sizing.sizes, format: sizing.format });
    found.set(src, {
      src: result.src,
      srcset: result.srcSet.attribute,
      sizes: sizing.sizes,
      ...(result.attributes["width"] ? { width: result.attributes["width"] } : {}),
      ...(result.attributes["height"] ? { height: result.attributes["height"] } : {}),
    });
  }
  return found;
}

/** Gives each link of a document its new address, before a project's own link node renders it. */
function rewriteLinks(document: ReturnType<typeof Markdoc.parse>, link: (href: string) => string): void {
  for (const node of document.walk()) {
    if (node.type === "link" && typeof node.attributes["href"] === "string") node.attributes["href"] = link(node.attributes["href"]);
  }
}

/** The words of a node, with the code in them. */
const wordsOf = (node: Markdoc.Node): string =>
  node.type === "text" || node.type === "code" ? String(node.attributes["content"] ?? "") : node.type === "softbreak" ? " " : node.children.map(wordsOf).join("");

/** Gives each heading an `id`, with the rules of GitHub, which Astro uses for Markdown too. The same words again get a number. */
function addHeadingIds(document: Markdoc.Node): void {
  const headings = [...document.walk()].filter((node) => node.type === "heading");
  const used = new Map<string, number>();
  for (const { attributes } of headings) if (typeof attributes["id"] === "string") used.set(attributes["id"], 0);
  for (const heading of headings) {
    if (typeof heading.attributes["id"] === "string") continue;
    const slug = wordsOf(heading).toLowerCase().replace(/[^\p{Alphabetic}\p{M}\p{Nd}\p{Nl}\p{Pc}\- ]/gu, "").replace(/ /g, "-");
    if (slug === "") continue;
    let id = slug;
    for (let n = used.get(slug) ?? 0; used.has(id); ) {
      id = `${slug}-${++n}`;
      used.set(slug, n);
    }
    used.set(id, 0);
    heading.attributes["id"] = id;
  }
}

/** The `src` of every image in a document. */
function imageSources(document: ReturnType<typeof Markdoc.parse>): string[] {
  const sources: string[] = [];
  for (const node of document.walk()) {
    if (node.type === "image" && typeof node.attributes["src"] === "string") sources.push(node.attributes["src"]);
  }
  return sources;
}

/** The configuration with an image node that writes what `imageAttributes` found; a project's own image node wins. */
function withImages(config: Config, found: Map<string, Record<string, unknown>>): Config {
  if (found.size === 0) return config;
  return {
    ...config,
    nodes: {
      image: {
        attributes: { src: { type: String }, alt: { type: String }, title: { type: String } },
        transform(node, nodeConfig) {
          const attributes = node.transformAttributes(nodeConfig) as Record<string, unknown>;
          // Markdoc gives `src` percent-encoded (`z%C3%BCrich.jpg`); the path is as written. Both are compared decoded.
          const image = found.get(decoded(String(attributes["src"] ?? "")));
          if (!image) return new Markdoc.Tag("img", attributes);
          return new Markdoc.Tag("img", { ...attributes, ...image, loading: "lazy", decoding: "async" });
        },
      },
      ...config.nodes,
    },
  };
}

/**
 * Markdoc source to an HTML string.
 *
 * `from` is the entry's or the singleton's data: its `_mica.images` give each
 * image in the text its file, which Astro optimizes. Returns an empty string
 * for empty input, so a caller can render the result directly without a null
 * check ahead of it. A string cannot hold a component: `<RichText>` from
 * `@micacms/astro/components/RichText.astro` shows the blocks in a text.
 */
export async function renderRichText(
  source: string | null | undefined,
  from?: RichTextSource | null,
  options: RichTextOptions = {},
): Promise<string> {
  if (!source || source.trim() === "") return "";
  return Markdoc.renderers.html(await transformRichText(source, from, options));
}

/**
 * The intermediate renderable tree, for a project that wants to render with
 * its own components rather than to an HTML string.
 */
export async function transformRichText(
  source: string,
  from?: RichTextSource | null,
  options: RichTextOptions = {},
): Promise<RenderableTreeNode> {
  const { tree, blocks } = await treeOf(source, from, options);
  for (const { _block: name } of blocks) {
    warnOnce(`block ${name}`, `A rich text has the block "${name}", which renderRichText leaves out. Use <RichText> from "@micacms/astro/components/RichText.astro".`);
  }
  return tree;
}

/** The tag that stands for a block in the renderable tree. No text can have a tag with this name. */
const PLACE = "mica:block";

/** The renderable tree of a text, and its blocks. With `components`, the tree has a `PLACE` for each block. */
async function treeOf(source: string, from: RichTextSource | null | undefined, options: RichTextOptions, components?: readonly string[]) {
  // In the live preview the loader appends a marker; it never reaches Markdoc.
  const { text, markers } = splitMarkers(source);
  const document = Markdoc.parse(text);
  const blocks: TextBlock["block"][] = [];
  const known = new Map(from?._mica?.blocks?.map(({ source: tag, block }) => [tag, block]));
  const sourceOf = tagSources(text);
  for (const node of document.children) {
    // A tag of the project's own configuration wins.
    if (node.type !== "tag" || node.tag === undefined || options.config?.tags?.[node.tag]) continue;
    const block = known.get(sourceOf(node).source);
    if (!block && components?.includes(node.tag)) {
      throw new Error(`<RichText> does not know the values of the block "${node.tag}". Give it the entry's data, and the text as it is in the data: <RichText text={entry.data.body} from={entry.data} … />.`);
    }
    if (!block) {
      if (!Object.hasOwn(Markdoc.tags, node.tag)) warnOnce(`tag ${node.tag}`, `The tag "${node.tag}" in a rich text gives no output: options.config does not declare it, and the data has no such block. Declare the tag, or pass the entry's data.`);
      continue;
    }
    Object.assign(node, { tag: PLACE, attributes: { index: blocks.push(block) - 1 }, children: [] });
  }
  if (options.link) rewriteLinks(document, options.link);
  if (options.headingIds) addHeadingIds(document);
  const found = await imageAttributes(imageSources(document), from?._mica?.images ?? [], options);
  const config = withImages(options.config ?? {}, found);
  const tags = { ...config.tags, [PLACE]: { transform: (node: Markdoc.Node) => (components ? new Markdoc.Tag(PLACE, { index: node.attributes["index"] }) : null) } };
  const tree = Markdoc.transform(document, blocks.length > 0 ? { ...config, tags } : config);
  return { tree: markers[0] ? markBlocks(tree, markers[0]) : tree, blocks };
}

/** A part of a rich text for `<RichText>`: HTML, or a block with its component's props. `place`: only in the live preview. */
export type RichTextPart = { html: string } | { name: string; props: Record<string, unknown>; place?: string };

/**
 * A rich text in parts, for `<RichText>`: the HTML between the blocks, and the blocks. `attributes` are those of the
 * element around the text. Null for an empty text. `components`: the names of the blocks that the page can show.
 */
export async function richTextParts(
  source: string | null | undefined,
  from: RichTextSource | null | undefined,
  options: RichTextOptions,
  components: readonly string[],
): Promise<{ attributes: Record<string, unknown>; parts: RichTextPart[] } | null> {
  if (!source || source.trim() === "") return null;
  const { tree, blocks } = await treeOf(source, from, options, components);
  // A `document` node of the project without an element gives a list.
  const { attributes, children } = Markdoc.Tag.isTag(tree) ? tree : { attributes: {}, children: [tree].flat() };
  const parts: RichTextPart[] = [];
  let between: RenderableTreeNode[] = [];
  const flush = () => {
    if (between.length > 0) parts.push({ html: Markdoc.renderers.html(between) });
    between = [];
  };
  for (const child of children) {
    if (!Markdoc.Tag.isTag(child) || child.name !== PLACE) {
      between.push(child);
      continue;
    }
    flush();
    const { _block: name, ...values } = blocks[Number(child.attributes["index"])]!;
    if (!components.includes(name)) throw new Error(`A rich text has the block "${name}", but <RichText> has no component for it. Add it: blocks={{ ${name}: … }}.`);
    const place = child.attributes["data-mica-block"] as string | undefined;
    parts.push({ name, props: { _block: name, ...values, from }, ...(place === undefined ? {} : { place }) });
  }
  flush();
  if (parts.filter((part) => "name" in part).length !== blocks.length) {
    throw new Error("<RichText> cannot find the blocks of a text: the `document` node of options.config must keep them at the top level.");
  }
  return { attributes, parts };
}

/**
 * Marks the text for the live preview: the whole text is its field, one outline
 * for one field, and each top-level block has its place, which is also its
 * place in the editor's text. A click on a paragraph then puts the cursor there.
 */
function markBlocks(tree: RenderableTreeNode, marker: FieldMarker): RenderableTreeNode {
  if (!Markdoc.Tag.isTag(tree)) return tree;
  tree.attributes["data-mica-field"] = markerKey(marker);
  let block = 0;
  for (const child of tree.children) {
    if (Markdoc.Tag.isTag(child)) child.attributes["data-mica-block"] = String(block++);
  }
  return tree;
}

/**
 * Problems Markdoc found in a document, for a build that wants to be strict.
 *
 * Not called by `renderRichText`: a malformed heading should not stop a site
 * from deploying, and Markdoc degrades to plain text rather than to nothing.
 * Exposed so a project can decide otherwise.
 */
export function validateRichText(source: string, options: RichTextOptions = {}) {
  return Markdoc.validate(Markdoc.parse(splitMarkers(source).text), options.config ?? {});
}
