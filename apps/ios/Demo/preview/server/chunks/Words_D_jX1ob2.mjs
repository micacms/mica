import { S as createComponent, _ as take, g as passed, h as fields, l as locales, n as chosen, x as createAstro, y as $$Image } from "./Page_lzVatFup.mjs";
import { S as unescapeHTML, _ as maybeRenderHead, b as addAttribute, c as Fragment, g as renderTemplate, i as spreadAttributes, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { a as splitMarkers, h as Markdoc, i as markerKey, p as tagSources } from "./markers_CZmpYm6R.mjs";
import { t as $$Card } from "./Card_BcVjHQFG.mjs";
// ../../packages/astro/dist/richtext.js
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
var DEFAULT_IMAGES = {
	widths: [
		480,
		800,
		1200,
		1600
	],
	sizes: "(min-width: 50rem) 50rem, 100vw",
	format: "webp"
};
function decoded(path) {
	try {
		return decodeURI(path);
	} catch {
		return path;
	}
}
/** A file of the media library, or a path without `/` that leads to no file: not an image of the web or of `public/`. */
var needsFile = (src) => src.startsWith("/media/") || src !== "" && !src.startsWith("/") && !/^[a-z][a-z0-9+.-]*:/i.test(src);
var astroGetImage;
/** Astro's `getImage`, or null outside an Astro build, such as in a plain test. */
function loadGetImage() {
	astroGetImage ??= import("./Page_lzVatFup.mjs").then((n) => n.v).then((assets) => assets.getImage, () => null);
	return astroGetImage;
}
var warned = /* @__PURE__ */ new Set();
function warnOnce(key, message) {
	if (warned.has(key)) return;
	warned.add(key);
	console.warn(`[mica] ${message}`);
}
/** The `<img>` attributes for each image of the document that the entry knows, by decoded path. */
async function imageAttributes(sources, images, options) {
	const byPath = new Map(images.map((image) => [decoded(image.path), image.src]));
	const sizing = options.optimize === false ? null : {
		...DEFAULT_IMAGES,
		...options.optimize === true ? {} : options.optimize
	};
	const getImage = sizing ? options.getImage ?? await loadGetImage() : null;
	const found = /* @__PURE__ */ new Map();
	for (const src of new Set(sources.map(decoded))) {
		const image = byPath.get(src);
		if (!image) {
			if (needsFile(src)) warnOnce(src, `An image in rich text has no file: "${src}". Pass the entry's data to renderRichText, so that it finds the entry's images.`);
			continue;
		}
		const original = {
			src: image.src,
			...image.width ? { width: image.width } : {},
			...image.height ? { height: image.height } : {}
		};
		if (!getImage || !sizing || !image.width) {
			found.set(src, original);
			continue;
		}
		const widths = sizing.widths.filter((width) => width <= image.width);
		const result = await getImage({
			src: image,
			width: widths.at(-1) ?? image.width,
			widths: widths.length ? widths : [image.width],
			sizes: sizing.sizes,
			format: sizing.format
		});
		found.set(src, {
			src: result.src,
			srcset: result.srcSet.attribute,
			sizes: sizing.sizes,
			...result.attributes["width"] ? { width: result.attributes["width"] } : {},
			...result.attributes["height"] ? { height: result.attributes["height"] } : {}
		});
	}
	return found;
}
/** Gives each link of a document its new address, before a project's own link node renders it. */
function rewriteLinks(document, link) {
	for (const node of document.walk()) if (node.type === "link" && typeof node.attributes["href"] === "string") node.attributes["href"] = link(node.attributes["href"]);
}
/** The words of a node, with the code in them. */
var wordsOf = (node) => node.type === "text" || node.type === "code" ? String(node.attributes["content"] ?? "") : node.type === "softbreak" ? " " : node.children.map(wordsOf).join("");
/** Gives each heading an `id`, with the rules of GitHub, which Astro uses for Markdown too. The same words again get a number. */
function addHeadingIds(document) {
	const headings = [...document.walk()].filter((node) => node.type === "heading");
	const used = /* @__PURE__ */ new Map();
	for (const { attributes } of headings) if (typeof attributes["id"] === "string") used.set(attributes["id"], 0);
	for (const heading of headings) {
		if (typeof heading.attributes["id"] === "string") continue;
		const slug = wordsOf(heading).toLowerCase().replace(/[^\p{Alphabetic}\p{M}\p{Nd}\p{Nl}\p{Pc}\- ]/gu, "").replace(/ /g, "-");
		if (slug === "") continue;
		let id = slug;
		for (let n = used.get(slug) ?? 0; used.has(id);) {
			id = `${slug}-${++n}`;
			used.set(slug, n);
		}
		used.set(id, 0);
		heading.attributes["id"] = id;
	}
}
/** The `src` of every image in a document. */
function imageSources(document) {
	const sources = [];
	for (const node of document.walk()) if (node.type === "image" && typeof node.attributes["src"] === "string") sources.push(node.attributes["src"]);
	return sources;
}
/** The configuration with an image node that writes what `imageAttributes` found; a project's own image node wins. */
function withImages(config, found) {
	if (found.size === 0) return config;
	return {
		...config,
		nodes: {
			image: {
				attributes: {
					src: { type: String },
					alt: { type: String },
					title: { type: String }
				},
				transform(node, nodeConfig) {
					const attributes = node.transformAttributes(nodeConfig);
					const image = found.get(decoded(String(attributes["src"] ?? "")));
					if (!image) return new Markdoc.Tag("img", attributes);
					return new Markdoc.Tag("img", {
						...attributes,
						...image,
						loading: "lazy",
						decoding: "async"
					});
				}
			},
			...config.nodes
		}
	};
}
/** The tag that stands for a block in the renderable tree. No text can have a tag with this name. */
var PLACE = "mica:block";
/** The renderable tree of a text, and its blocks. With `components`, the tree has a `PLACE` for each block. */
async function treeOf(source, from, options, components) {
	const { text, markers } = splitMarkers(source);
	const document = Markdoc.parse(text);
	const blocks = [];
	const known = new Map(from?._mica?.blocks?.map(({ source: tag, block }) => [tag, block]));
	const sourceOf = tagSources(text);
	for (const node of document.children) {
		if (node.type !== "tag" || node.tag === void 0 || options.config?.tags?.[node.tag]) continue;
		const block = known.get(sourceOf(node).source);
		if (!block && components?.includes(node.tag)) throw new Error(`<RichText> does not know the values of the block "${node.tag}". Give it the entry's data, and the text as it is in the data: <RichText text={entry.data.body} from={entry.data} … />.`);
		if (!block) {
			if (!Object.hasOwn(Markdoc.tags, node.tag)) warnOnce(`tag ${node.tag}`, `The tag "${node.tag}" in a rich text gives no output: options.config does not declare it, and the data has no such block. Declare the tag, or pass the entry's data.`);
			continue;
		}
		Object.assign(node, {
			tag: PLACE,
			attributes: { index: blocks.push(block) - 1 },
			children: []
		});
	}
	if (options.link) rewriteLinks(document, options.link);
	if (options.headingIds) addHeadingIds(document);
	const found = await imageAttributes(imageSources(document), from?._mica?.images ?? [], options);
	const config = withImages(options.config ?? {}, found);
	const tags = {
		...config.tags,
		[PLACE]: { transform: (node) => components ? new Markdoc.Tag(PLACE, { index: node.attributes["index"] }) : null }
	};
	const tree = Markdoc.transform(document, blocks.length > 0 ? {
		...config,
		tags
	} : config);
	return {
		tree: markers[0] ? markBlocks(tree, markers[0]) : tree,
		blocks
	};
}
/**
* A rich text in parts, for `<RichText>`: the HTML between the blocks, and the blocks. `attributes` are those of the
* element around the text. Null for an empty text. `components`: the names of the blocks that the page can show.
*/
async function richTextParts(source, from, options, components) {
	if (!source || source.trim() === "") return null;
	const { tree, blocks } = await treeOf(source, from, options, components);
	const { attributes, children } = Markdoc.Tag.isTag(tree) ? tree : {
		attributes: {},
		children: [tree].flat()
	};
	const parts = [];
	let between = [];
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
		const { _block: name, ...values } = blocks[Number(child.attributes["index"])];
		if (!components.includes(name)) throw new Error(`A rich text has the block "${name}", but <RichText> has no component for it. Add it: blocks={{ ${name}: … }}.`);
		const place = child.attributes["data-mica-block"];
		parts.push({
			name,
			props: {
				_block: name,
				...values,
				from
			},
			...place === void 0 ? {} : { place }
		});
	}
	flush();
	if (parts.filter((part) => "name" in part).length !== blocks.length) throw new Error("<RichText> cannot find the blocks of a text: the `document` node of options.config must keep them at the top level.");
	return {
		attributes,
		parts
	};
}
/**
* Marks the text for the live preview: the whole text is its field, one outline
* for one field, and each top-level block has its place, which is also its
* place in the editor's text. A click on a paragraph then puts the cursor there.
*/
function markBlocks(tree, marker) {
	if (!Markdoc.Tag.isTag(tree)) return tree;
	tree.attributes["data-mica-field"] = markerKey(marker);
	let block = 0;
	for (const child of tree.children) if (Markdoc.Tag.isTag(child)) child.attributes["data-mica-block"] = String(block++);
	return tree;
}
// src/components/Gallery.astro
createAstro("https://mirasolberg.example");
var $$Gallery = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Gallery;
	const __props = take(Astro.props);
	const { heading, images } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<section class="gallery">${heading && renderTemplate`<h2${addAttribute(fields([
		heading,
		[],
		{ is: [__props, ["heading"]] }
	]), "data-mica-fields")}>${heading}</h2>`}<div class="row"${addAttribute(fields([
		0,
		[],
		{ from: [[
			images,
			[],
			{ is: [__props, ["images"]] }
		]] }
	]), "data-mica-fields")}>${(images ?? []).map((image) => image?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": image.src,
		"alt": image.alt,
		"height": 640,
		"data-mica-props": passed(["src", [
			image,
			["src"],
			{
				in: [__props, ["images"]],
				from: [[
					images,
					[],
					{ is: [__props, ["images"]] }
				]]
			}
		]], ["alt", [
			image,
			["alt"],
			{
				in: [__props, ["images"]],
				from: [[
					images,
					[],
					{ is: [__props, ["images"]] }
				]]
			}
		]])
	})}`)}</div></section>`;
}, "/src/components/Gallery.astro", void 0);
// src/components/Projects.astro
createAstro("https://mirasolberg.example");
var $$Projects = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Projects;
	const __props = take(Astro.props);
	const { heading, projects } = Astro.props;
	const locale = locales.find((one) => Astro.url.pathname.startsWith(`/${one}/`)) ?? locales[0];
	const all = await chosen("projects", projects, locale);
	return renderTemplate`${maybeRenderHead($$result)}<section class="projects">${heading && renderTemplate`<h2${addAttribute(fields([
		heading,
		[],
		{ is: [__props, ["heading"]] }
	]), "data-mica-fields")}>${heading}</h2>`}<div class="cards"${addAttribute(fields([
		0,
		[],
		{ from: [[
			projects,
			[],
			{ is: [__props, ["projects"]] }
		]] }
	]), "data-mica-fields")}>${all.map((project) => renderTemplate`${renderComponent($$result, "Card", $$Card, {
		"locale": locale,
		"project": project,
		"data-mica-props": passed(["project", [
			0,
			[],
			{ from: [[
				projects,
				[],
				{ is: [__props, ["projects"]] }
			]] }
		]])
	})}`)}</div></section>`;
}, "/src/components/Projects.astro", void 0);
// src/components/Quote.astro
createAstro("https://mirasolberg.example");
var $$Quote = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Quote;
	const __props = take(Astro.props);
	const { text, name } = Astro.props;
	return renderTemplate`${maybeRenderHead($$result)}<figure class="quote"><blockquote${addAttribute(fields([
		text,
		[],
		{ is: [__props, ["text"]] }
	]), "data-mica-fields")}>${text}</blockquote>${name && renderTemplate`<figcaption${addAttribute(fields([
		name,
		[],
		{ is: [__props, ["name"]] }
	]), "data-mica-fields")}>${name}</figcaption>`}</figure>`;
}, "/src/components/Quote.astro", void 0);
// ../../packages/astro/components/RichText.astro
createAstro("https://mirasolberg.example");
var $$RichText = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$RichText;
	take(Astro.props);
	const { text, from, blocks = {}, options = {}, ...attributes } = Astro.props;
	const rich = await richTextParts(text, from, options, Object.keys(blocks));
	const parts = (rich?.parts ?? []).map((part) => "html" in part ? part : {
		...part,
		Block: blocks[part.name]
	});
	return renderTemplate`${rich && renderTemplate`${maybeRenderHead($$result)}<article${spreadAttributes(attributes)}${spreadAttributes(rich.attributes)}${addAttribute(fields([rich, ["attributes"]], [
		0,
		[],
		{ from: [[rich, ["parts"]]] }
	]), "data-mica-fields")}>${parts.map((part) => "html" in part ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result) => renderTemplate`${unescapeHTML(part.html)}` })}` : part.place === void 0 ? renderTemplate`${renderComponent($$result, "part.Block", part.Block, {
		...part.props,
		"data-mica-props": passed(["*", [typeof part.Block !== "string" && part, ["props"]]])
	})}` : renderTemplate`<div${addAttribute(part.place, "data-mica-block")}${addAttribute(fields([
		part,
		["place"],
		{ from: [[rich, ["parts"]]] }
	]), "data-mica-fields")}>${renderComponent($$result, "part.Block", part.Block, {
		...part.props,
		"data-mica-props": passed(["*", [typeof part.Block !== "string" && part, ["props"]]])
	})}</div>`)}</article>`}`;
}, "/repository/packages/astro/components/RichText.astro", void 0);
// src/components/Words.astro
createAstro("https://mirasolberg.example");
var $$Words = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Words;
	const __props = take(Astro.props);
	const { text, from } = Astro.props;
	return renderTemplate`${text?.trim() && renderTemplate`${renderComponent($$result, "RichText", $$RichText, {
		"class": "words",
		"text": text,
		"from": from,
		"blocks": {
			quote: $$Quote,
			gallery: $$Gallery,
			projects: $$Projects
		},
		"data-mica-props": passed(["text", [
			text,
			[],
			{ is: [__props, ["text"]] }
		]], ["from", [
			from,
			[],
			{ is: [__props, ["from"]] }
		]])
	})}`}`;
}, "/src/components/Words.astro", void 0);
export { $$Gallery as i, $$Quote as n, $$Projects as r, $$Words as t };
