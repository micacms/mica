import { _ as url$1, c as looseObject, d as preprocess, f as record, g as unknown, i as custom, j as _isoDateTime, l as number$1, m as tuple, n as array, o as discriminatedUnion, p as string, r as boolean$1, s as literal, t as ZodISODateTime, u as object$1 } from "./schemas_c6jaV4Xq.mjs";
import { n as imported } from "./content_DSYeqVpg.mjs";
// node_modules/zod/v4/classic/iso.js
function datetime(params) {
	return _isoDateTime(ZodISODateTime, params);
}
// \0mica-import:content/.mica/schema
var data = imported("content/.mica/schema.json");
data["protocolVersion"];
data["contentVersion"];
data["generatedBy"];
data["label"];
data["locales"];
data["defaultLocale"];
data["collections"];
data["singletons"];
data["groups"];
data["blocks"];
// src/lib/language.ts
/** The first language of the demo: the one of the app when somebody started it. The model reads it. */
Object.assign(globalThis, { demoLanguage: data.defaultLocale });
// ../../packages/core/dist/fields.js
/**
* Field builders.
*
* Each builder is a thin factory that stamps a `kind` onto its options and
* returns the descriptor unchanged, so `JSON.stringify(site)` round-trips.
*
* `required` is a `boolean`: a generic keeps the literal `true` or `false`, which
* is what lets `InferField` decide nullability. `multiple` stays `true |
* undefined`, because a single value and a list are different shapes.
*/
/**
* Every field kind, as a runtime value.
*
* `FieldKind` alone is erased at compile time, which is no help to anything
* that ingests a model as plain data — a schema loaded from disk or received
* over the wire has to be checked against something. The `satisfies` clause
* below is what keeps this list honest: adding a kind to the union without
* adding it here stops compiling.
*/
var FIELD_KINDS = [
	"text",
	"textarea",
	"richText",
	"number",
	"boolean",
	"date",
	"email",
	"url",
	"id",
	"select",
	"object",
	"repeater",
	"blocks",
	"relation",
	"media",
	"color",
	"location",
	"tags"
];
/** The options of every field, as runtime values: a reader names an option that this build does not know. */
var COMMON_OPTIONS = [
	"kind",
	"label",
	"description",
	"required",
	"listed",
	"readonly",
	"hidden",
	"group",
	"width",
	"localized"
];
/** The options of each kind beside `COMMON_OPTIONS`. The checks below keep both lists complete. */
var FIELD_OPTIONS = {
	text: [
		"minLength",
		"maxLength",
		"pattern",
		"patternMessage",
		"placeholder",
		"default"
	],
	textarea: [
		"minLength",
		"maxLength",
		"rows",
		"placeholder",
		"default"
	],
	richText: [
		"toolbar",
		"maxLength",
		"blocks",
		"default",
		"definitions"
	],
	number: [
		"min",
		"max",
		"step",
		"integer",
		"unit",
		"default"
	],
	boolean: ["default"],
	date: [
		"includeTime",
		"min",
		"max",
		"default"
	],
	email: ["placeholder", "default"],
	url: ["placeholder", "default"],
	id: ["from", "maxLength"],
	select: [
		"options",
		"multiple",
		"default"
	],
	object: [
		"fields",
		"collapsible",
		"collapsed"
	],
	repeater: [
		"fields",
		"min",
		"max",
		"itemLabel",
		"addLabel"
	],
	blocks: [
		"blocks",
		"min",
		"max",
		"addLabel",
		"definitions"
	],
	relation: ["collection", "multiple"],
	media: [
		"multiple",
		"accept",
		"max",
		"alt"
	],
	color: ["presets", "default"],
	location: ["map"],
	tags: [
		"max",
		"maxLength",
		"suggestions",
		"default"
	]
};
function isFieldKind(value) {
	return typeof value === "string" && FIELD_KINDS.includes(value);
}
var make = (kind, options) => ({
	kind,
	...options ?? {}
});
/** One line of plain text. */
function text$1(options) {
	return make("text", options);
}
/** Plain text with line breaks, and no formatting. */
function textarea(options) {
	return make("textarea", options);
}
/** Formatted text, stored as Markdoc in its own `.mdoc` file beside the entry. */
function richText(options) {
	return make("richText", options);
}
/** A number. */
function number(options) {
	return make("number", options);
}
/** Yes or no. Never null. */
function boolean(options) {
	return make("boolean", options);
}
/** A calendar date (`YYYY-MM-DD`), or with `includeTime` a timestamp. */
function date(options) {
	return make("date", options);
}
/** An email address, stored in lower case. */
function email(options) {
	return make("email", options);
}
/** A web address that starts with `http://` or `https://`. */
function url(options) {
	return make("url", options);
}
/**
* An entry's ID: lower-case letters, digits and hyphens. Among a collection's
* own fields, it is the name of the entry's folder, so it is never null; the
* collection's `url` puts it into the page's address as `{id}`. Elsewhere, such
* as one per language in an object, it is an ordinary value.
*/
function id(options) {
	return make("id", options);
}
/** One choice from a fixed list, or several with `multiple`. */
function select(options) {
	return make("select", options);
}
/**
* A group of fields, stored as one object.
*
* `Omit<…, "fields">` matters for inference. Returning `ObjectField & O` would
* intersect the caller's literal field map with the interface's broad
* `FieldMap`, and `keyof` of that intersection collapses back to an index
* signature — losing every child field type. Dropping `fields` from the left
* side leaves the literal map as the only declaration of that property.
*/
function object(options) {
	return make("object", options);
}
/** A list of rows with the same fields. See `object` for why `fields` is omitted from the left side. */
function repeater(options) {
	return make("repeater", options);
}
/**
* A list of blocks from the site's `blocks`, in the editor's order. Never null: empty is `[]`. The type keeps the
* names, so that `_block` tells the items apart.
*/
function blocks(options) {
	return make("blocks", options);
}
/** A link to an entry of another collection, or of the same one. */
function relation(options) {
	return make("relation", options);
}
/** A file in the media library, `media/` at the content root. */
function media(options) {
	return make("media", options);
}
/** A colour, stored as a hex value such as `#1a2b3c`. */
function color(options) {
	return make("color", options);
}
/** A free list of short words, such as tags or keywords, in the order the editor gave them. Never null: empty is `[]`. */
function tags(options) {
	return make("tags", options);
}
/** A place, stored as a GeoJSON Feature with a Point. */
function location(options) {
	return make("location", options);
}
/** Every icon name, in alphabetical order. */
var ICONS = Object.keys({
	audio: true,
	award: true,
	bed: true,
	book: true,
	building: true,
	button: true,
	calendar: true,
	camera: true,
	car: true,
	chart: true,
	clock: true,
	code: true,
	columns: true,
	file: true,
	food: true,
	form: true,
	gallery: true,
	globe: true,
	heart: true,
	home: true,
	image: true,
	info: true,
	link: true,
	list: true,
	mail: true,
	map: true,
	message: true,
	mountain: true,
	music: true,
	news: true,
	people: true,
	person: true,
	phone: true,
	product: true,
	question: true,
	quote: true,
	route: true,
	search: true,
	settings: true,
	shop: true,
	star: true,
	table: true,
	tag: true,
	text: true,
	ticket: true,
	tool: true,
	video: true,
	work: true
});
/**
* What is wrong with an `icon` option, as the end of a sentence that starts with its block, collection or singleton;
* null when it is absent or known. No stored value depends on it: `defineSite` refuses it, and a reader of a manifest leaves it out.
*/
var iconProblem = (icon) => icon === void 0 || ICONS.includes(icon) ? null : `has the unknown icon ${JSON.stringify(icon)}. Use one of: ${ICONS.join(", ")}`;
// ../../packages/core/dist/walk.js
/**
* The one traversal of a document's values: every field of a field map with its
* value, through objects, repeater rows and blocks. Links, media paths, rich text and
* `mica check` read a document with it, so they agree on what is nested where. A rich
* text is one value here: `readTextBlocks` reads the blocks in it.
*/
/** The property of an item of a `blocks()` field that names its block. As `_key`, a name that no field can have. */
var BLOCK_KEY = "_block";
/** The field maps inside a field: of an object, of a repeater's rows, or of each permitted block, also in rich text. */
function innerFields(field) {
	if (field.kind === "object" || field.kind === "repeater") return [field.fields];
	if (field.kind === "blocks" || field.kind === "richText") return Object.values(field.definitions ?? {}).map((block) => block.fields);
	return [];
}
/** Whether a field holds a list of rows with fields. */
var hasRows = (field) => field.kind === "repeater" || field.kind === "blocks";
/** The fields of one row; null for an item whose block the field does not permit. Mica keeps such an item as it is. */
function rowFields(field, row) {
	if (field.kind === "repeater") return field.fields;
	const name = isRecord(row) ? row[BLOCK_KEY] : void 0;
	return typeof name === "string" && Object.hasOwn(field.definitions ?? {}, name) ? field.definitions[name].fields : null;
}
/** Calls `visit` for every field with its value, also an absent one; a container before its fields. `path` has a row's index. */
function walkFields(fields, data, visit, at = []) {
	for (const [key, field] of Object.entries(fields)) {
		const value = data[key];
		const path = [...at, key];
		visit(field, value, path);
		if (field.kind === "object" && isRecord(value)) walkFields(field.fields, value, visit, path);
		if (hasRows(field) && Array.isArray(value)) value.forEach((row, index) => {
			const inner = rowFields(field, row);
			if (inner && isRecord(row)) walkFields(inner, row, visit, [...path, index]);
		});
	}
}
/**
* A copy of `data` where `map` gives the value of every field that is not an
* object or a list of rows, nested fields included. A key stays absent when `map`
* gives back its absent value; keys that the model does not have stay as they are.
*/
function mapFields(fields, data, map, at = []) {
	const result = { ...data };
	for (const [key, field] of Object.entries(fields)) {
		const value = data[key];
		const path = [...at, key];
		if (field.kind === "object") {
			if (isRecord(value)) result[key] = mapFields(field.fields, value, map, path);
		} else if (hasRows(field)) {
			if (Array.isArray(value)) result[key] = value.map((row, index) => {
				const inner = rowFields(field, row);
				return inner && isRecord(row) ? mapFields(inner, row, map, [...path, index]) : row;
			});
		} else {
			const next = map(field, value, path);
			if (next !== value || key in data) result[key] = next;
		}
	}
	return result;
}
function isRecord(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}
// ../../packages/core/dist/locale.js
/**
* Localized fields (docs/adr/0042-localized-fields.md). `defineSite` expands a
* `localized` field into the object that the content stores, one field for each
* locale, so that validation, serialization and the editor read an object.
* The fallback is resolved only when the website reads the content.
*/
/** Letters, digits and hyphens, such as `de`, `en-us` or `pt-BR`: a JSON key and a part of a file name. */
var LOCALE_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;
/** Why the locales of a site cannot be used, as the end of a sentence; null when they can. */
function localesProblem(locales, defaultLocale, fallback) {
	if (!Array.isArray(locales) || locales.length === 0) return "`locales` must be a list of locale codes, such as [\"de\", \"en\"]";
	const seen = /* @__PURE__ */ new Map();
	for (const locale of locales) {
		if (typeof locale !== "string" || !LOCALE_PATTERN.test(locale)) return `the locale "${String(locale)}" must be a code of letters, digits and hyphens, such as "de" or "en-us"`;
		const other = seen.get(locale.toLowerCase());
		if (other === locale) return `the locale "${locale}" is in the list twice`;
		if (other !== void 0) return `the locales "${other}" and "${locale}" differ only in case`;
		seen.set(locale.toLowerCase(), locale);
	}
	if (defaultLocale !== void 0 && !locales.includes(defaultLocale)) return `the defaultLocale "${String(defaultLocale)}" is not one of the locales`;
	if (fallback === void 0) return null;
	if (!isRecord(fallback)) return "`fallback` must be an object, such as { \"de-ch\": \"de\" }";
	for (const [from, to] of Object.entries(fallback)) if (!locales.includes(from) || typeof to !== "string" || !locales.includes(to)) return `the fallback from "${from}" to "${String(to)}" must name two of the locales`;
	const map = fallback;
	for (const start of Object.keys(map)) {
		const chain = [start];
		for (let next = map[start]; next !== void 0; next = map[next]) {
			if (chain.includes(next)) return `the fallback ${[...chain, next].join(" → ")} is a circle`;
			chain.push(next);
		}
	}
	return null;
}
/** The locales of a site, or null when it has none. */
function siteLocales(site) {
	if (!site.locales || site.locales.length === 0) return null;
	return {
		locales: site.locales,
		defaultLocale: site.defaultLocale ?? site.locales[0],
		fallback: site.fallback ?? {}
	};
}
/** Whether a field is a localized field as the content stores it: an object with one field for each locale. */
function isLocalizedObject(field) {
	return field.kind === "object" && field.localized !== void 0 && field.localized !== false;
}
/**
* A field's value as one value: for a localized field, the value of the first locale that has one, the default locale
* first. For a title, a list column, a sort, or the source of an ID.
*/
function singleValue(field, value) {
	if (!field || field.kind !== "object" || !isLocalizedObject(field) || !isRecord(value)) return value;
	return Object.keys(field.fields).map((locale) => value[locale]).find((one) => !isMissing(one)) ?? null;
}
/**
* The fields with each `localized` field expanded into an object with one field for each locale. `required` and
* `default` go to the default locale. An object that is expanded already stays as it is, when its fields are the
* locales. Throws an `Error` with the reason, for `defineSite` to report.
*/
function expandLocalized(fields, locales, at) {
	const result = {};
	for (const [key, field] of Object.entries(fields)) {
		const here = `${at}.${key}`;
		const localized = field.localized !== void 0 && field.localized !== false;
		if (localized && !locales) throw new Error(`"${here}" is localized, but the site has no locales. Add \`locales\` to defineSite.`);
		if (localized && field.kind === "object") {
			const keys = Object.keys(field.fields);
			const inside = Object.values(field.fields);
			if (!(keys.length === locales.locales.length && locales.locales.every((locale) => keys.includes(locale))) || inside.some((one) => one.kind === "object" || hasRows(one) || one.localized !== void 0 && one.localized !== false)) throw new Error(`"${here}" is a localized object. Localize the fields inside it instead.`);
			result[key] = field;
		} else if (localized && field.kind === "repeater") throw new Error(`"${here}" is a localized repeater. Localize the fields of its rows instead.`);
		else if (localized && field.kind === "blocks") throw new Error(`"${here}" is a localized list of blocks. Localize the fields of the blocks instead.`);
		else if (localized && field.kind === "id" && field.from !== void 0) throw new Error(`"${here}" is a localized ID with \`from\`. A localized ID cannot follow another field: remove \`from\`.`);
		else if (localized) result[key] = expandField(key, field, locales);
		else if (field.kind === "object" || field.kind === "repeater") result[key] = {
			...field,
			fields: expandLocalized(field.fields, locales, here)
		};
		else result[key] = field;
	}
	return result;
}
/**
* The reverse for a block in rich text: one value for each field, because the text itself has a language. Each expanded
* field becomes the field of its default locale.
*/
function withoutLocales(fields) {
	return Object.fromEntries(Object.entries(fields).map(([key, field]) => {
		if (field.kind !== "object" && field.kind !== "repeater") return [key, field];
		if (!isLocalizedObject(field)) return [key, {
			...field,
			fields: withoutLocales(field.fields)
		}];
		const { label: _label, ...own } = Object.values(field.fields)[0];
		const shared = Object.fromEntries(OBJECT_OPTIONS.filter((option) => option !== "localized" && field[option] !== void 0).map((option) => [option, field[option]]));
		return [key, {
			...own,
			...shared
		}];
	}));
}
/** The options that belong to the object, and not to the field of each locale. */
var OBJECT_OPTIONS = [
	"label",
	"description",
	"listed",
	"readonly",
	"hidden",
	"group",
	"width",
	"localized"
];
function expandField(key, field, locales) {
	const value = { ...field };
	const object = { kind: "object" };
	for (const option of OBJECT_OPTIONS) {
		if (value[option] !== void 0) object[option] = value[option];
		delete value[option];
	}
	const { required, default: initial, ...each } = value;
	const name = field.label ?? humanise(key);
	const order = [locales.defaultLocale, ...locales.locales.filter((locale) => locale !== locales.defaultLocale)];
	object["fields"] = Object.fromEntries(order.map((locale) => {
		const own = locale === locales.defaultLocale;
		const one = {
			...each,
			label: `${name} (${locale.toUpperCase()})`
		};
		if (own && required !== void 0) one["required"] = required;
		if (own && initial !== void 0) one["default"] = initial;
		return [locale, one];
	}));
	return object;
}
/** A field key in words, as the editor shows a field without a label: `metaTitle` is "Meta title". */
function humanise(key) {
	if (key === "id") return "ID";
	const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
	return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}
/** The locales to try for `locale`, in order: the locale, its `fallback` chain, then the default locale. */
function fallbackChain(locales, locale) {
	const chain = [locale];
	for (let next = locales.fallback[locale]; next !== void 0 && !chain.includes(next); next = locales.fallback[next]) chain.push(next);
	if (!chain.includes(locales.defaultLocale)) chain.push(locales.defaultLocale);
	return chain;
}
/**
* The values of `data` in one locale: each localized value becomes the value of `locale`, or with a fallback, of the
* first locale in its chain that has one. `fields` is a collection's or singleton's fields from `defineSite`.
*/
function localize(site, fields, data, locale) {
	const locales = siteLocales(site);
	if (!locales || !locales.locales.includes(locale)) throw new Error(`"${locale}" is not a locale of the site.`);
	return isRecord(data) ? localizeFields(fields, data, locales, locale) : data;
}
function localizeFields(fields, data, locales, locale) {
	const result = { ...data };
	for (const [key, field] of Object.entries(fields)) {
		const value = data[key];
		if (field.kind === "object" && isLocalizedObject(field)) {
			const values = isRecord(value) ? value : {};
			const found = (typeof field.localized === "object" && field.localized.fallback === false ? [locale] : fallbackChain(locales, locale)).find((candidate) => !isMissing(values[candidate]));
			result[key] = found === void 0 ? values[locale] ?? null : values[found];
		} else if (field.kind === "object" && isRecord(value)) result[key] = localizeFields(field.fields, value, locales, locale);
		else if (hasRows(field) && Array.isArray(value)) result[key] = value.map((row) => {
			const inner = rowFields(field, row);
			return inner && isRecord(row) ? localizeFields(inner, row, locales, locale) : row;
		});
	}
	return result;
}
/** No value: null, empty text or an empty list. */
function isMissing(value) {
	return value === null || value === void 0 || value === "" || Array.isArray(value) && value.length === 0;
}
// ../../packages/core/dist/block.js
/** Blocks: the builder, and the checks of a block's name and of its card in the editor (docs/adr/0049-blocks.md). */
/** A named set of fields, defined one time in `blocks` of `defineSite`. See `object` for why `fields` is omitted from the left side. */
function block$1(options) {
	return {
		type: "block",
		name: "",
		...options
	};
}
/** Whether a field permits blocks: a `blocks()` field, or rich text with the option `blocks`. */
var permitsBlocks = (field) => field.kind === "blocks" || field.kind === "richText" && field.blocks !== void 0;
/** A copy of `fields` with `change` applied to each field that permits blocks, also in an object. */
function mapBlocksFields(fields, change) {
	return Object.fromEntries(Object.entries(fields).map(([key, field]) => {
		if (permitsBlocks(field)) return [key, change(field)];
		return [key, field.kind === "object" ? {
			...field,
			fields: mapBlocksFields(field.fields, change)
		} : field];
	}));
}
/**
* Puts the permitted blocks into each field that names them, so that a function that has only the fields knows the
* fields of each item. A name that is not a block of the site has no definition: `checkFields` refuses it.
*/
var withDefinitions = (fields, blocks) => mapBlocksFields(fields, (field) => ({
	...field,
	definitions: Object.fromEntries((Array.isArray(field.blocks) ? field.blocks : []).filter((name) => Object.hasOwn(blocks, name)).map((name) => {
		const block = blocks[name];
		return [name, field.kind === "richText" ? {
			...block,
			fields: withoutLocales(block.fields)
		} : block];
	}))
}));
/** The reverse, for the manifest: it has each block one time. */
var withoutDefinitions = (fields) => mapBlocksFields(fields, ({ definitions: _, ...field }) => field);
/** Why a block cannot be in rich text, as the end of a sentence; null when it can. */
function textBlockProblem({ fields }) {
	const name = Object.keys(fields).find((key) => /^(?:true|false|null)/.test(key));
	if (name) return `has a field with the name "${name}". In a Markdoc tag, a name cannot start with "true", "false" or "null"`;
	if (Object.values(fields).filter((field) => field.kind === "richText").length > 1) return "has two rich-text fields. One can be between the tags of a block";
	const nested = (map) => Object.values(map).some((field) => (field.kind === "object" || field.kind === "repeater") && (Object.values(field.fields).some((one) => one.kind === "richText") || nested(field.fields)));
	return nested(fields) ? "has rich text in an object or in a repeater" : null;
}
/** The tags that Markdoc has itself: in rich text, a block is a tag with the block's name. */
var MARKDOC_TAGS = [
	"else",
	"if",
	"partial",
	"slot",
	"table"
];
/** The kinds whose value a card can show as one line of text. */
var LINE_KINDS = [
	"text",
	"textarea",
	"number",
	"date",
	"email",
	"url",
	"id",
	"select",
	"relation",
	"tags"
];
/**
* What is wrong with the block's card. No stored value depends on the card: `defineSite` refuses such an option, and a
* reader of a manifest leaves it out. The values can be of any type, because a manifest is untrusted input.
*/
function cardProblems(def) {
	const found = [];
	const field = (key) => typeof key === "string" && Object.hasOwn(def.fields, key) ? storedField(def.fields[key]) : void 0;
	const lineProblem = (option, key) => {
		const kind = field(key)?.kind;
		if (kind === void 0) return `has the ${option} ${JSON.stringify(key)}, which is not one of its fields`;
		if (!LINE_KINDS.includes(kind)) return `has the ${option} ${JSON.stringify(key)}, which a card cannot show as text. Use a field of the kind ${LINE_KINDS.join(", ")}`;
		return null;
	};
	const icon = iconProblem(def.icon);
	if (icon) found.push({
		option: "icon",
		problem: icon
	});
	const title = def.titleField === void 0 ? null : lineProblem("titleField", def.titleField);
	if (title) found.push({
		option: "titleField",
		problem: title
	});
	if (def.summaryFields !== void 0) {
		if (!Array.isArray(def.summaryFields)) found.push({
			option: "summaryFields",
			problem: "has `summaryFields` that are not a list of field keys"
		});
		else for (const item of def.summaryFields) {
			const problem = lineProblem("summaryFields", item);
			if (problem) found.push({
				option: "summaryFields",
				item,
				problem
			});
		}
	}
	if (def.thumbnailField !== void 0) {
		const media = field(def.thumbnailField);
		if (media?.kind !== "media" || !acceptsImages(media.accept)) found.push({
			option: "thumbnailField",
			problem: `has the thumbnailField ${JSON.stringify(def.thumbnailField)}, which is not a media field that accepts images`
		});
	}
	return found;
}
/** Not `acceptedFileTypes`: it needs a valid `accept`, and `checkFields` refuses one that is not. */
function acceptsImages(accept) {
	return accept === void 0 || accept === "any" || accept === "image" || Array.isArray(accept) && accept.includes("image");
}
/** The field that holds a value: for a localized field, the field of its first locale. */
function storedField(field) {
	return field.kind === "object" && isLocalizedObject(field) ? Object.values(field.fields)[0] : field;
}
// ../../packages/core/dist/source.js
/**
* Where content files come from. Only `read` and `list`, so one reader serves
* an Astro build, the server's working tree and a test fixture.
* `fileSystemSource` is in `@micacms/core/node`, because this module is also
* bundled into the browser.
*/
var ContentSourceError = class extends Error {
	name = "ContentSourceError";
};
/** A content path that could leave the content root, or name it where a file is needed. */
var ContentPathError = class extends ContentSourceError {
	name = "ContentPathError";
};
var CONTROL = /[\u0000-\u001f\u007f]/;
function trimSlashes(path) {
	let start = 0;
	let end = path.length;
	while (path[start] === "/") start++;
	while (end > start && path[end - 1] === "/") end--;
	return path.slice(start, end);
}
/**
* The check every source applies before a path reaches a filesystem. A leading
* or trailing `/` is dropped; `.`, `..`, `.git`, empty segments, `\`, control
* characters and a drive letter are refused. The root itself (`""`) is only a
* path for reading and listing.
*/
function contentPath(path, options = {}) {
	const clean = trimSlashes(path);
	const refuse = (why) => {
		throw new ContentPathError(`Content path "${path}" ${why}.`);
	};
	if (clean === "") return options.allowRoot ? "" : refuse("names the content root");
	if (path.includes("\\")) refuse("contains a backslash");
	if (CONTROL.test(path)) refuse("contains a control character");
	const segments = clean.split("/");
	if (/^[A-Za-z]:$/.test(segments[0])) refuse("starts with a drive letter");
	for (const segment of segments) {
		if (segment === "") refuse("contains an empty segment");
		if (segment === "." || segment === "..") refuse("contains a relative segment");
		if (segment.toLowerCase() === ".git") refuse("names Git's own folder");
	}
	return clean;
}
// ../../packages/core/dist/layout.js
/**
* How a collection entry or a singleton is laid out in the repository: a
* folder with `index.json` and its rich text. The files that fields use are in
* one media library.
*
*   projects/                       collection
*   └── buchholzstrasse/            entry
*       ├── index.json              structured fields
*       └── description.mdoc        one rich-text field
*
*   site/                           singleton
*   └── index.json
*
*   media/                          media library
*   └── projects/buchholzstrasse/   what was uploaded from this entry
*       └── exterior.jpg
*/
var FormatError = class extends Error {
	name = "FormatError";
};
/** File name holding the structured fields of an entry. */
var INDEX_FILE = "index.json";
/** The folder of the media library, at the content root. */
var MEDIA_DIR = "media";
/** Whether a value is the path of a file in the media library, `/media/projects/house.jpg`: the one form that content stores. */
function isMediaPath(value) {
	if (!value.startsWith(`/media/`)) return false;
	try {
		return contentPath(value) === value.slice(1);
	} catch {
		return false;
	}
}
/** Extension of a rich-text sidecar. */
var DOCUMENT_EXTENSION = ".mdoc";
/** The reverse of `documentName`, for reading a directory back. */
function documentPath(name) {
	if (!name.endsWith(".mdoc")) throw new FormatError(`"${name}" is not a rich-text document.`);
	return name.slice(0, -5).split(".");
}
/** The folder of a collection entry, or of a singleton without `id`: `team/anna-vogt`, `site`. */
function entryFolder(name, id) {
	return id === void 0 ? name : `${name}/${id}`;
}
/** The file with the structured fields of a collection entry or a singleton. */
function entryDataPath(name, id) {
	return `${entryFolder(name, id)}/${INDEX_FILE}`;
}
// ../../packages/core/dist/map.js
/** The OpenFreeMap styles that a field can name. */
var MAP_PRESETS = [
	"liberty",
	"bright",
	"positron"
];
var httpsUrl = (value) => {
	try {
		const url = new URL(value);
		return url.protocol === "https:" ? url : null;
	} catch {
		return null;
	}
};
/** Why a `map` option is not valid, or null when it is. */
function mapProblem(map) {
	if (typeof map === "string") return MAP_PRESETS.includes(map) ? null : `use ${MAP_PRESETS.map((name) => `"${name}"`).join(", ")}, or { style, hosts }`;
	if (map === null || typeof map !== "object" || Array.isArray(map)) return "use a preset name, or { style, hosts }";
	const { style, hosts } = map;
	if (typeof style !== "string" || !httpsUrl(style)) return "the style must be an https address";
	if (hosts === void 0) return null;
	if (!Array.isArray(hosts)) return "hosts must be a list of https origins";
	for (const host of hosts) {
		const url = typeof host === "string" ? httpsUrl(host) : null;
		if (!url) return `the host ${JSON.stringify(host)} must be an https origin, such as "https://tiles.example.com"`;
		if (url.origin !== host) return `the host "${host}" must be an origin, without a path: use "${url.origin}"`;
	}
	return null;
}
// ../../packages/core/dist/menu.js
/** The groups of the editor's menu: the `groups` option of the site. */
/** Why the groups cannot be used, as the end of a sentence; null when they can. `names`: the collections and singletons. */
function groupsProblem(groups, names) {
	if (!Array.isArray(groups)) return "must be a list";
	const seen = /* @__PURE__ */ new Set();
	for (const [index, group] of groups.entries()) {
		const label = labelProblem(group?.label);
		if (label) return `have a label at position ${index + 1} that ${label}`;
		if (!Array.isArray(group?.items) || group.items.length === 0) return `have no items in "${group?.label}"`;
		for (const name of group.items) {
			if (!names.includes(name)) return `name "${String(name)}", which is not a collection or a singleton`;
			if (seen.has(name)) return `name "${name}" twice`;
			seen.add(name);
		}
	}
	return null;
}
// ../../packages/core/dist/media-types.js
/**
* The file types that a `media()` field can hold. Mica keeps one table: the
* editor serves files from its own origin, so the server checks the bytes of
* each type, and a model can only choose from the table, never add to it.
*/
var MEDIA_FILE_TYPES = {
	image: {
		label: "Images",
		mimeTypes: [
			"image/jpeg",
			"image/png",
			"image/gif",
			"image/webp",
			"image/avif"
		],
		extensions: [
			"jpg",
			"jpeg",
			"png",
			"gif",
			"webp",
			"avif"
		]
	},
	pdf: {
		label: "PDF documents",
		mimeTypes: ["application/pdf"],
		extensions: ["pdf"]
	},
	gpx: {
		label: "GPX tracks",
		mimeTypes: ["application/gpx+xml"],
		extensions: ["gpx"]
	},
	kml: {
		label: "KML files",
		mimeTypes: ["application/vnd.google-earth.kml+xml"],
		extensions: ["kml"]
	},
	geojson: {
		label: "GeoJSON files",
		mimeTypes: ["application/geo+json"],
		extensions: ["geojson"]
	},
	zip: {
		label: "ZIP archives",
		mimeTypes: ["application/zip"],
		extensions: ["zip"]
	},
	csv: {
		label: "CSV tables",
		mimeTypes: ["text/csv"],
		extensions: ["csv"]
	}
};
var MEDIA_FILE_TYPE_NAMES = Object.keys(MEDIA_FILE_TYPES);
var isMediaFileType = (name) => typeof name === "string" && Object.hasOwn(MEDIA_FILE_TYPES, name);
// ../../packages/core/dist/page-url.js
/**
* The page of an entry or a singleton on the website: the `url` option of the
* model, such as `/news/{id}` or `/{activity}/{id}`, and `{locale}` on a site
* with locales, such as `/{locale}/news/{id}`. Mica only links to it; it never
* calls the website.
*/
var PLACEHOLDER = /\{([^{}]*)\}/g;
/** The names in an address, in their order: `/{activity}/{id}` gives `activity` and `id`. */
function pagePlaceholders(url) {
	return [...url.matchAll(PLACEHOLDER)].map((match) => match[1]);
}
/**
* A field that can give a part of an address: one value that the developer
* controls, so that it fits a path. A relation gives the ID of its entry.
* Free text does not: a title with "/" or "&" is not a part of a path.
*/
function givesPathPart(field) {
	switch (field?.kind) {
		case "select":
		case "relation": return !field.multiple;
		case "date": return !field.includeTime;
		default: return false;
	}
}
/**
* Why a `url` option is not valid, or null. A collection's address names
* `{id}` once, and other fields of the collection with one value, each as a
* whole part of the path; a singleton's names nothing. On a site with
* `locales`, both can name `{locale}` once, as a whole part of the path: the
* page's language. On a site without, `{locale}` can be a field.
*/
function pageUrlProblem(url, kind, fields = {}, locales = false) {
	if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) return "it must be a path that starts with one /, such as /news/{id}";
	if (/[\s?#\\]/.test(url)) return "it must be a path without spaces, ? or #";
	if (/[{}]/.test(url.replace(PLACEHOLDER, ""))) return "it must name each field as {name}, without other { or }";
	const all = pagePlaceholders(url);
	const localeCount = all.filter((name) => name === "locale").length;
	if (localeCount > 0 && !locales && !fields["locale"]) return "{locale} needs the site's locales";
	if (localeCount > 0 && locales && fields["locale"]) return "{locale} is the page's language on a site with locales: rename the field \"locale\"";
	if (localeCount > 1 && locales) return "it can name {locale} once";
	if (localeCount === 1 && locales && !url.split("/").includes("{locale}")) return "{locale} must be a part alone, between two /, such as /{locale}/news/{id}";
	const names = locales ? all.filter((name) => name !== "locale") : all;
	if (kind === "singleton") return names.length === 0 ? null : "a singleton has one page, so its address has no {id}";
	if (names.filter((name) => name === "id").length !== 1) return "a collection's address must name {id} once";
	const other = names.find((name) => name !== "id" && !givesPathPart(fields[name]));
	if (other !== void 0) return `{${other}} must name a select, relation or date field of the collection, with one value`;
	const shared = url.split("/").find((part) => pagePlaceholders(part).some((name) => name !== "id" && part !== `{${name}}`));
	if (shared !== void 0) return `"${shared}" must be a name alone, between two /, such as /{activity}/{id}`;
	return null;
}
/**
* The ID of the entry whose page is `path`, by the address `url`, its locale
* (null for an address without `{locale}`), and the length of the address's
* own text, so that the most specific address wins. Null when the path is not
* one of its pages. For an address without `{id}`, as a singleton's, the ID
* is empty.
*/
function idAtPath(url, path, site) {
	const parts = url.split(PLACEHOLDER);
	const named = (name) => parts.some((part, index) => index % 2 === 1 && part === name);
	const language = !!site?.locales;
	let pattern = "";
	let literal = 0;
	parts.forEach((part, index) => {
		if (index % 2 === 0) {
			const text = language && parts[index + 1] === "locale" && part.endsWith("/") ? part.slice(0, -1) : part;
			pattern += text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			literal += text.length;
		} else if (language && part === "locale") pattern += site?.prefixDefaultLocale ? "/(?<locale>[^/]+)" : "(?:/(?<locale>[^/]+))?";
		else pattern += part === "id" ? "(?<id>[^/]+)" : "[^/]+";
	});
	const expression = new RegExp(`^${pattern}$`);
	const match = expression.exec(path) ?? (path === "/" ? expression.exec("") : null);
	if (!match) return null;
	const groups = match.groups ?? {};
	let locale = null;
	if (language && named("locale")) {
		const found = groups["locale"];
		const main = site?.defaultLocale ?? null;
		if (found !== void 0 && (!site?.locales?.includes(found) || found === main && !site.prefixDefaultLocale)) return null;
		locale = found ?? main;
	}
	if (!named("id")) return {
		id: "",
		locale,
		literal
	};
	try {
		return {
			id: decodeURIComponent(groups["id"]),
			locale,
			literal
		};
	} catch {
		return null;
	}
}
// ../../packages/core/dist/plugin.js
/** The checks of a `Plugin` item: in `defineSite`, and for each reader of a manifest. */
var NAME = /^[a-z][a-z0-9-]*$/;
var PACKAGE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
var ITEM_KEYS = /* @__PURE__ */ new Set([
	"name",
	"package",
	"options",
	"collections"
]);
/** Why `value` is not a plugin item, or `null`. */
function pluginProblem(value) {
	if (!isPlainObject(value)) return "must be an object: { name, package, options, collections }";
	const unknown = Object.keys(value).filter((key) => !ITEM_KEYS.has(key));
	if (unknown.length > 0) return `has keys that a plugin item does not have: ${unknown.join(", ")}`;
	if (typeof value["name"] !== "string" || !NAME.test(value["name"])) return "needs a `name` of lower-case letters, digits and -, that starts with a letter";
	if (typeof value["package"] !== "string" || value["package"].length > 214 || !PACKAGE.test(value["package"])) return "needs a `package` that is an npm package name";
	if (value["options"] !== void 0 && !(isPlainObject(value["options"]) && isJsonData(value["options"]))) return "has `options` that are not a JSON object";
	const { collections } = value;
	if (collections !== void 0 && !(Array.isArray(collections) && collections.every((name) => typeof name === "string" && name !== ""))) return "has `collections` that are not a list of collection names";
	return null;
}
/** Why the list is not valid, or `null`: each item is valid, its collections are in the model, and no two items have the same name. */
function pluginsProblem(plugins, collections) {
	if (!Array.isArray(plugins)) return "`plugins` must be a list";
	const names = /* @__PURE__ */ new Set();
	for (const [index, item] of plugins.entries()) {
		const problem = pluginProblem(item);
		if (problem) return `the plugin at position ${index + 1} ${problem}`;
		const { name } = item;
		const missing = item.collections?.find((collection) => !collections.includes(collection));
		if (missing !== void 0) return `the plugin "${name}" reads the collection "${missing}", which the site does not have`;
		if (names.has(name)) return `two plugins have the name "${name}"`;
		names.add(name);
	}
	return null;
}
function isPlainObject(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}
function isJsonData(value, open = /* @__PURE__ */ new Set()) {
	if (value === null || typeof value === "string" || typeof value === "boolean") return true;
	if (typeof value === "number") return Number.isFinite(value);
	if (!Array.isArray(value) && !isPlainObject(value)) return false;
	if (open.has(value)) return false;
	open.add(value);
	const valid = Object.values(value).every((item) => isJsonData(item, open));
	open.delete(value);
	return valid;
}
// ../../packages/core/dist/pattern.js
/** A text field's `pattern`, compiled: it must match the whole value, and counts code points. Internal. */
function textPattern(pattern) {
	return new RegExp(`^(?:${pattern})$`, "u");
}
/**
* The first group that repeats and contains a repeat, such as `(a+)+`, or null.
* Such a pattern can take exponential time on a short value. A `?` after the group is safe. Internal.
*/
function nestedRepeat(pattern) {
	const groups = [{
		start: 0,
		repeats: false
	}];
	const repeated = () => groups[groups.length - 1].repeats = true;
	for (let i = 0; i < pattern.length; i++) {
		const char = pattern[i];
		if (char === "\\") {
			const close = /[pPu]/.test(pattern[i + 1] ?? "") && pattern[i + 2] === "{" ? "}" : pattern[i + 1] === "k" ? ">" : null;
			i = close ? pattern.indexOf(close, i) : i + 1;
		} else if (char === "[") {
			for (i++; i < pattern.length && pattern[i] !== "]"; i++) if (pattern[i] === "\\") i++;
		} else if (char === "(") {
			groups.push({
				start: i,
				repeats: false
			});
			if (pattern[i + 1] === "?") i = pattern[i + 2] === "<" && /[^=!]/.test(pattern[i + 3] ?? "") ? pattern.indexOf(">", i) : i + 1;
		} else if (char === ")") {
			const group = groups.pop();
			const next = pattern[i + 1];
			if (group.repeats && (next === "*" || next === "+" || next === "{")) return pattern.slice(group.start, next === "{" ? pattern.indexOf("}", i) + 1 : i + 2);
			if (group.repeats) repeated();
		} else if (char === "*" || char === "+" || char === "?" || char === "{") {
			repeated();
			if (char === "{") i = pattern.indexOf("}", i);
		}
	}
	return null;
}
// ../../packages/core/dist/rich-text.js
/**
* Links and images inside rich text. A file of the media library has the path
* that a media field has: `/media/house.jpg`. The server, the Astro loader and
* `mica check` read the paths with these same rules.
*/
/** The features of each toolbar preset. */
var RICH_TEXT_TOOLBARS = {
	minimal: [
		"bold",
		"italic",
		"link"
	],
	default: [
		"bold",
		"italic",
		"heading",
		"bulletList",
		"orderedList",
		"link"
	],
	full: [
		"bold",
		"italic",
		"strike",
		"heading",
		"bulletList",
		"orderedList",
		"blockquote",
		"link",
		"horizontalRule",
		"table",
		"image"
	]
};
/** A target in one of its two forms: `<a target>`, or one without spaces, where brackets come in pairs. */
var TARGET = String.raw`(?:<([^<>\n]+)>|((?:[^\s()]|\([^\s()]*\))+))`;
/** `](target)`, and `[name]: target`: what comes before the target, and the target. */
var INLINE = new RegExp(String.raw`(\]\(\s*)${TARGET}`, "g");
var REFERENCE = /^(\s{0,3}\[[^\]]+\]:\s*)(?:<([^<>\n]+)>|(\S+))/gm;
/** A path of the library in quotes, wherever a tag has it: in an attribute, a list or an object. An escaped quote starts none. */
var QUOTED = /(?<!\\)"(\/media\/(?:[^"\\\n]|\\.)*)"/g;
var unquoted = (source) => source.replace(/\\(.)/g, "$1");
/**
* The targets that Markdoc names: `![alt](/media/x.jpg)`, `[Price list](/media/prices.pdf)`, a reference
* `[x]: /media/x.jpg`, and a path in quotes, as in the tag `{% figure src="/media/x.jpg" %}`. `moveMarkdocTargets`
* changes the same ones: a target that only one of the two finds is a file that Mica loses.
*/
function markdocTargets(text) {
	return [...[...text.matchAll(INLINE), ...text.matchAll(REFERENCE)].map((match) => match[2] ?? match[3]), ...[...text.matchAll(QUOTED)].map((match) => unquoted(match[1]))];
}
/** Markdoc without its code blocks and code spans, where `![…](…)` is text, not an image. */
function withoutCode(text) {
	return text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "").replace(/`[^`\n]*`/g, "");
}
var IMAGE = new RegExp(String.raw`!\[((?:[^\]\\]|\\.)*)\]\(\s*${TARGET}`, "g");
/** The images in Markdoc, `![alt](/media/x.jpg)` or `![alt](</media/x y.jpg>)`, with their path as written and their alt text. Code is left out. */
function markdocImages(text) {
	return [...withoutCode(text).matchAll(IMAGE)].map((match) => ({
		target: match[2] ?? match[3],
		alt: match[1].replace(/\\([^\w\s])/g, "$1")
	}));
}
/** An address on the web, an address of another kind such as `mailto:`, or an anchor: not a file of the content. */
function isWebAddress(target) {
	return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//") || target.startsWith("#");
}
/** A rich-text target as the content path of a file in the media library, or null for any other target. */
function resolveMarkdocTarget(target) {
	if (!target.startsWith("/") || isWebAddress(target)) return null;
	let decoded = target.split(/[?#]/)[0];
	try {
		decoded = decodeURI(decoded);
	} catch {}
	return isMediaPath(decoded) ? decoded.slice(1) : null;
}
// ../../packages/core/dist/to-id.js
/** `true` when the string is already a well-formed ID. */
function isValidId(value) {
	return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
// ../../packages/core/dist/row-key.js
/** The row property that holds the key. */
var ROW_KEY = "_key";
/** A letter, then letters and digits. */
var KEY_PATTERN = /^[a-z][a-z0-9]{3,15}$/;
function isRowKey(value) {
	return typeof value === "string" && KEY_PATTERN.test(value);
}
/** Whether the rows of a repeater with these fields need keys: rich text anywhere inside them. */
function needsRowKey(fields) {
	return Object.values(fields).some((field) => field.kind === "richText" || (field.kind === "object" || field.kind === "repeater") && needsRowKey(field.fields));
}
// node_modules/@markdoc/markdoc/dist/index.mjs
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
	try {
		return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
	} catch (e) {
		throw mod = 0, e;
	}
};
var __export = (target, all) => {
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
};
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: () => from[key],
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
var require_tag = __commonJS({ "src/grammar/tag.js"(exports, module) {
	"use strict";
	function peg$subclass(child, parent) {
		function C() {
			this.constructor = child;
		}
		C.prototype = parent.prototype;
		child.prototype = new C();
	}
	function peg$SyntaxError(message, expected, found, location) {
		this.message = message;
		this.expected = expected;
		this.found = found;
		this.location = location;
		this.name = "SyntaxError";
		if (typeof Error.captureStackTrace === "function") Error.captureStackTrace(this, peg$SyntaxError);
	}
	peg$subclass(peg$SyntaxError, Error);
	peg$SyntaxError.buildMessage = function(expected, found, location) {
		var DESCRIBE_EXPECTATION_FNS = {
			literal: function(expectation) {
				return "\"" + literalEscape(expectation.text) + "\"";
			},
			class: function(expectation) {
				var escapedParts = expectation.parts.map(function(part) {
					return Array.isArray(part) ? classEscape(part[0]) + "-" + classEscape(part[1]) : classEscape(part);
				});
				return "[" + (expectation.inverted ? "^" : "") + escapedParts + "]";
			},
			any: function() {
				return "any character";
			},
			end: function() {
				return "end of input";
			},
			other: function(expectation) {
				return expectation.description;
			},
			not: function(expectation) {
				return "not " + describeExpectation(expectation.expected);
			}
		};
		function hex(ch) {
			return ch.charCodeAt(0).toString(16).toUpperCase();
		}
		function literalEscape(s2) {
			return s2.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, function(ch) {
				return "\\x0" + hex(ch);
			}).replace(/[\x10-\x1F\x7F-\x9F]/g, function(ch) {
				return "\\x" + hex(ch);
			});
		}
		function classEscape(s2) {
			return s2.replace(/\\/g, "\\\\").replace(/\]/g, "\\]").replace(/\^/g, "\\^").replace(/-/g, "\\-").replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, function(ch) {
				return "\\x0" + hex(ch);
			}).replace(/[\x10-\x1F\x7F-\x9F]/g, function(ch) {
				return "\\x" + hex(ch);
			});
		}
		function describeExpectation(expectation) {
			return DESCRIBE_EXPECTATION_FNS[expectation.type](expectation);
		}
		function describeExpected(expected2) {
			var descriptions = expected2.map(describeExpectation);
			var i, j;
			descriptions.sort();
			if (descriptions.length > 0) {
				for (i = 1, j = 1; i < descriptions.length; i++) if (descriptions[i - 1] !== descriptions[i]) {
					descriptions[j] = descriptions[i];
					j++;
				}
				descriptions.length = j;
			}
			switch (descriptions.length) {
				case 1: return descriptions[0];
				case 2: return descriptions[0] + " or " + descriptions[1];
				default: return descriptions.slice(0, -1).join(", ") + ", or " + descriptions[descriptions.length - 1];
			}
		}
		function describeFound(found2) {
			return found2 ? "\"" + literalEscape(found2) + "\"" : "end of input";
		}
		return "Expected " + describeExpected(expected) + " but " + describeFound(found) + " found.";
	};
	function peg$parse(input, options) {
		options = options !== void 0 ? options : {};
		var peg$FAILED = {};
		var peg$startRuleFunctions = { Top: peg$parseTop };
		var peg$startRuleFunction = peg$parseTop;
		var peg$c0 = "/";
		var peg$c1 = ".";
		var peg$c2 = "#";
		var peg$c3 = "=";
		var peg$c4 = "(";
		var peg$c5 = ")";
		var peg$c6 = ",";
		var peg$c7 = "[";
		var peg$c8 = "]";
		var peg$c9 = "null";
		var peg$c10 = "true";
		var peg$c11 = "false";
		var peg$c12 = "{";
		var peg$c13 = "}";
		var peg$c14 = ":";
		var peg$c15 = "-";
		var peg$c16 = "\"";
		var peg$c17 = "\\";
		var peg$c18 = "n";
		var peg$c19 = "r";
		var peg$c20 = "t";
		var peg$r0 = /^[$@]/;
		var peg$r1 = /^[0-9]/;
		var peg$r2 = /^[^\0-\x1F"\\]/;
		var peg$r3 = /^[a-zA-Z0-9_\-]/;
		var peg$r4 = /^[ \n\t]/;
		var peg$e0 = peg$literalExpectation("/", false);
		var peg$e1 = peg$otherExpectation("tag name");
		var peg$e2 = peg$otherExpectation("class");
		var peg$e3 = peg$otherExpectation("id");
		var peg$e4 = peg$literalExpectation("=", false);
		var peg$e5 = peg$literalExpectation("(", false);
		var peg$e6 = peg$literalExpectation(")", false);
		var peg$e7 = peg$literalExpectation(",", false);
		var peg$e8 = peg$otherExpectation("variable");
		var peg$e9 = peg$otherExpectation("null");
		var peg$e10 = peg$otherExpectation("boolean");
		var peg$e11 = peg$literalExpectation("[", false);
		var peg$e12 = peg$literalExpectation("]", false);
		var peg$e13 = peg$literalExpectation("{", false);
		var peg$e14 = peg$literalExpectation("}", false);
		var peg$e15 = peg$literalExpectation(":", false);
		var peg$e16 = peg$otherExpectation("number");
		var peg$e17 = peg$otherExpectation("string");
		var peg$e18 = peg$otherExpectation("identifier");
		var peg$e19 = peg$otherExpectation("whitespace");
		var peg$f0 = function(variable) {
			return {
				type: "variable",
				meta: { variable }
			};
		};
		var peg$f1 = function(attributes) {
			return {
				type: "annotation",
				meta: { attributes }
			};
		};
		var peg$f2 = function(tag, value) {
			return value;
		};
		var peg$f3 = function(tag, primary, attributes, close) {
			if (primary) {
				attributes = attributes || [];
				attributes.unshift({
					type: "attribute",
					name: "primary",
					value: primary
				});
			}
			const [type, nesting] = close ? ["tag", 0] : ["tag_open", 1];
			return {
				type,
				nesting,
				meta: {
					tag,
					attributes
				}
			};
		};
		var peg$f4 = function(tag) {
			return {
				type: "tag_close",
				nesting: -1,
				meta: { tag }
			};
		};
		var peg$f5 = function(head, tail) {
			return !head ? [] : [head, ...tail];
		};
		var peg$f6 = function(item2) {
			return item2;
		};
		var peg$f7 = function(ids) {
			return ids;
		};
		var peg$f8 = function(classes) {
			return classes;
		};
		var peg$f9 = function(attribute) {
			return attribute;
		};
		var peg$f10 = function(name) {
			return {
				type: "class",
				name,
				value: true
			};
		};
		var peg$f11 = function(value) {
			return {
				type: "attribute",
				name: "id",
				value
			};
		};
		var peg$f12 = function(name, value) {
			return {
				type: "attribute",
				name,
				value
			};
		};
		var peg$f13 = function(name, head, tail) {
			return head ? [head, ...tail] : [];
		};
		var peg$f14 = function(name, params) {
			const parameters = Object.fromEntries(params.map(({ name: name2, value }, index) => [name2 || index, value]));
			return new Function3(name, parameters);
		};
		var peg$f15 = function(name) {
			return name;
		};
		var peg$f16 = function(name, value) {
			return {
				name,
				value
			};
		};
		var peg$f17 = function(value) {
			return value;
		};
		var peg$f18 = function(prefix, head, tail) {
			if (prefix === "@") return [head, ...tail];
			return new Variable2([head, ...tail]);
		};
		var peg$f19 = function() {
			return null;
		};
		var peg$f20 = function() {
			return true;
		};
		var peg$f21 = function() {
			return false;
		};
		var peg$f22 = function(head, tail) {
			return [head, ...tail];
		};
		var peg$f23 = function(value) {
			return value || [];
		};
		var peg$f24 = function(head, tail) {
			return Object.fromEntries([head, ...tail].flatMap(Object.entries));
		};
		var peg$f25 = function(value) {
			return value || {};
		};
		var peg$f26 = function(key, value) {
			return key === "$$mdtype" ? {} : { [key]: value };
		};
		var peg$f27 = function() {
			return parseFloat(text3());
		};
		var peg$f28 = function(value) {
			return value.join("");
		};
		var peg$f29 = function() {
			return "\n";
		};
		var peg$f30 = function() {
			return "\r";
		};
		var peg$f31 = function() {
			return "	";
		};
		var peg$f32 = function(sequence) {
			return sequence;
		};
		var peg$currPos = 0;
		var peg$savedPos = 0;
		var peg$posDetailsCache = [{
			line: 1,
			column: 1
		}];
		var peg$expected = [];
		var peg$silentFails = 0;
		var peg$result;
		if ("startRule" in options) {
			if (!(options.startRule in peg$startRuleFunctions)) throw new Error(`Can't start parsing from rule "` + options.startRule + "\".");
			peg$startRuleFunction = peg$startRuleFunctions[options.startRule];
		}
		function text3() {
			return input.substring(peg$savedPos, peg$currPos);
		}
		function peg$literalExpectation(text4, ignoreCase) {
			return {
				type: "literal",
				text: text4,
				ignoreCase
			};
		}
		function peg$endExpectation() {
			return { type: "end" };
		}
		function peg$otherExpectation(description) {
			return {
				type: "other",
				description
			};
		}
		function peg$computePosDetails(pos) {
			var details = peg$posDetailsCache[pos];
			var p;
			if (details) return details;
			else {
				p = pos - 1;
				while (!peg$posDetailsCache[p]) p--;
				details = peg$posDetailsCache[p];
				details = {
					line: details.line,
					column: details.column
				};
				while (p < pos) {
					if (input.charCodeAt(p) === 10) {
						details.line++;
						details.column = 1;
					} else details.column++;
					p++;
				}
				peg$posDetailsCache[pos] = details;
				return details;
			}
		}
		var peg$VALIDFILENAME = typeof options.filename === "string" && options.filename.length > 0;
		function peg$computeLocation(startPos, endPos) {
			var loc = {};
			if (peg$VALIDFILENAME) loc.filename = options.filename;
			var startPosDetails = peg$computePosDetails(startPos);
			loc.start = {
				offset: startPos,
				line: startPosDetails.line,
				column: startPosDetails.column
			};
			var endPosDetails = peg$computePosDetails(endPos);
			loc.end = {
				offset: endPos,
				line: endPosDetails.line,
				column: endPosDetails.column
			};
			return loc;
		}
		function peg$begin() {
			peg$expected.push({
				pos: peg$currPos,
				variants: []
			});
		}
		function peg$expect(expected2) {
			var top = peg$expected[peg$expected.length - 1];
			if (peg$currPos < top.pos) return;
			if (peg$currPos > top.pos) {
				top.pos = peg$currPos;
				top.variants = [];
			}
			top.variants.push(expected2);
		}
		function peg$buildStructuredError(expected2, found, location2) {
			return new peg$SyntaxError(peg$SyntaxError.buildMessage(expected2, found, location2), expected2, found, location2);
		}
		function peg$buildError() {
			var expected2 = peg$expected[0];
			var failPos = expected2.pos;
			return peg$buildStructuredError(expected2.variants, failPos < input.length ? input.charAt(failPos) : null, failPos < input.length ? peg$computeLocation(failPos, failPos + 1) : peg$computeLocation(failPos, failPos));
		}
		function peg$parseTop() {
			var s0 = peg$parseTopLevelValue();
			if (s0 === peg$FAILED) {
				s0 = peg$parseAnnotation();
				if (s0 === peg$FAILED) {
					s0 = peg$parseTagOpen();
					if (s0 === peg$FAILED) s0 = peg$parseTagClose();
				}
			}
			return s0;
		}
		function peg$parseTopLevelValue() {
			var s0 = peg$currPos, s1 = peg$parseVariable();
			if (s1 === peg$FAILED) s1 = peg$parseFunction();
			if (s1 !== peg$FAILED) {
				peg$savedPos = s0;
				s1 = peg$f0(s1);
			}
			s0 = s1;
			return s0;
		}
		function peg$parseAnnotation() {
			var s0 = peg$currPos, s1 = peg$parseTagAttributes(), s2, s3;
			if (s1 !== peg$FAILED) {
				s2 = [];
				s3 = peg$parse_();
				while (s3 !== peg$FAILED) {
					s2.push(s3);
					s3 = peg$parse_();
				}
				peg$savedPos = s0;
				s0 = peg$f1(s1);
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseTagOpen() {
			var s0, s1, s2, s3, s4, s5, s6;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = peg$parseTagName();
			if (s1 !== peg$FAILED) {
				s2 = [];
				s3 = peg$parse_();
				while (s3 !== peg$FAILED) {
					s2.push(s3);
					s3 = peg$parse_();
				}
				s3 = peg$currPos;
				s4 = peg$parseValue();
				if (s4 !== peg$FAILED) {
					s5 = peg$parse_();
					if (s5 === peg$FAILED) s5 = null;
					peg$savedPos = s3;
					s3 = peg$f2(s1, s4);
				} else {
					peg$currPos = s3;
					s3 = peg$FAILED;
				}
				if (s3 === peg$FAILED) s3 = null;
				s4 = peg$parseTagAttributes();
				if (s4 === peg$FAILED) s4 = null;
				s5 = [];
				s6 = peg$parse_();
				while (s6 !== peg$FAILED) {
					s5.push(s6);
					s6 = peg$parse_();
				}
				rule$expects(peg$e0);
				if (input.charCodeAt(peg$currPos) === 47) {
					s6 = peg$c0;
					peg$currPos++;
				} else s6 = peg$FAILED;
				if (s6 === peg$FAILED) s6 = null;
				peg$savedPos = s0;
				s0 = peg$f3(s1, s3, s4, s6);
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseTagClose() {
			var s0, s1, s2;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			rule$expects(peg$e0);
			if (input.charCodeAt(peg$currPos) === 47) {
				s1 = peg$c0;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = peg$parseTagName();
				if (s2 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f4(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseTagName() {
			var s0;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e1);
			peg$silentFails++;
			s0 = peg$parseIdentifier();
			peg$silentFails--;
			return s0;
		}
		function peg$parseTagAttributes() {
			var s0 = peg$currPos, s1 = peg$parseTagAttributesItem(), s2, s3;
			if (s1 !== peg$FAILED) {
				s2 = [];
				s3 = peg$parseTagAttributesTail();
				while (s3 !== peg$FAILED) {
					s2.push(s3);
					s3 = peg$parseTagAttributesTail();
				}
				peg$savedPos = s0;
				s0 = peg$f5(s1, s2);
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseTagAttributesTail() {
			var s0 = peg$currPos, s1 = [], s2 = peg$parse_();
			if (s2 !== peg$FAILED) while (s2 !== peg$FAILED) {
				s1.push(s2);
				s2 = peg$parse_();
			}
			else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = peg$parseTagAttributesItem();
				if (s2 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f6(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseTagAttributesItem() {
			var s0 = peg$currPos, s1 = peg$parseTagShortcutId();
			if (s1 !== peg$FAILED) {
				peg$savedPos = s0;
				s1 = peg$f7(s1);
			}
			s0 = s1;
			if (s0 === peg$FAILED) {
				s0 = peg$currPos;
				s1 = peg$parseTagShortcutClass();
				if (s1 !== peg$FAILED) {
					peg$savedPos = s0;
					s1 = peg$f8(s1);
				}
				s0 = s1;
				if (s0 === peg$FAILED) {
					s0 = peg$currPos;
					s1 = peg$parseTagAttribute();
					if (s1 !== peg$FAILED) {
						peg$savedPos = s0;
						s1 = peg$f9(s1);
					}
					s0 = s1;
				}
			}
			return s0;
		}
		function peg$parseTagShortcutClass() {
			var s0, s1, s2;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e2);
			peg$silentFails++;
			s0 = peg$currPos;
			if (input.charCodeAt(peg$currPos) === 46) {
				s1 = peg$c1;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = peg$parseIdentifier();
				if (s2 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f10(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			peg$silentFails--;
			return s0;
		}
		function peg$parseTagShortcutId() {
			var s0, s1, s2;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e3);
			peg$silentFails++;
			s0 = peg$currPos;
			if (input.charCodeAt(peg$currPos) === 35) {
				s1 = peg$c2;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = peg$parseIdentifier();
				if (s2 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f11(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			peg$silentFails--;
			return s0;
		}
		function peg$parseTagAttribute() {
			var s0, s1, s2, s3;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = peg$parseIdentifier();
			if (s1 !== peg$FAILED) {
				rule$expects(peg$e4);
				if (input.charCodeAt(peg$currPos) === 61) {
					s2 = peg$c3;
					peg$currPos++;
				} else s2 = peg$FAILED;
				if (s2 !== peg$FAILED) {
					s3 = peg$parseValue();
					if (s3 !== peg$FAILED) {
						peg$savedPos = s0;
						s0 = peg$f12(s1, s3);
					} else {
						peg$currPos = s0;
						s0 = peg$FAILED;
					}
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseFunction() {
			var s0, s1, s2, s3, s4, s5, s6, s7;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = peg$parseIdentifier();
			if (s1 !== peg$FAILED) {
				rule$expects(peg$e5);
				if (input.charCodeAt(peg$currPos) === 40) {
					s2 = peg$c4;
					peg$currPos++;
				} else s2 = peg$FAILED;
				if (s2 !== peg$FAILED) {
					s3 = [];
					s4 = peg$parse_();
					while (s4 !== peg$FAILED) {
						s3.push(s4);
						s4 = peg$parse_();
					}
					s4 = peg$currPos;
					s5 = peg$parseFunctionParameter();
					if (s5 === peg$FAILED) s5 = null;
					s6 = [];
					s7 = peg$parseFunctionParameterTail();
					while (s7 !== peg$FAILED) {
						s6.push(s7);
						s7 = peg$parseFunctionParameterTail();
					}
					peg$savedPos = s4;
					s4 = peg$f13(s1, s5, s6);
					rule$expects(peg$e6);
					if (input.charCodeAt(peg$currPos) === 41) {
						s5 = peg$c5;
						peg$currPos++;
					} else s5 = peg$FAILED;
					if (s5 !== peg$FAILED) {
						peg$savedPos = s0;
						s0 = peg$f14(s1, s4);
					} else {
						peg$currPos = s0;
						s0 = peg$FAILED;
					}
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseFunctionParameter() {
			var s0, s1, s2, s3;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = peg$currPos;
			s2 = peg$parseIdentifier();
			if (s2 !== peg$FAILED) {
				rule$expects(peg$e4);
				if (input.charCodeAt(peg$currPos) === 61) {
					s3 = peg$c3;
					peg$currPos++;
				} else s3 = peg$FAILED;
				if (s3 !== peg$FAILED) {
					peg$savedPos = s1;
					s1 = peg$f15(s2);
				} else {
					peg$currPos = s1;
					s1 = peg$FAILED;
				}
			} else {
				peg$currPos = s1;
				s1 = peg$FAILED;
			}
			if (s1 === peg$FAILED) s1 = null;
			s2 = peg$parseValue();
			if (s2 !== peg$FAILED) {
				peg$savedPos = s0;
				s0 = peg$f16(s1, s2);
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseFunctionParameterTail() {
			var s0, s1, s2, s3, s4;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = [];
			s2 = peg$parse_();
			while (s2 !== peg$FAILED) {
				s1.push(s2);
				s2 = peg$parse_();
			}
			rule$expects(peg$e7);
			if (input.charCodeAt(peg$currPos) === 44) {
				s2 = peg$c6;
				peg$currPos++;
			} else s2 = peg$FAILED;
			if (s2 !== peg$FAILED) {
				s3 = [];
				s4 = peg$parse_();
				while (s4 !== peg$FAILED) {
					s3.push(s4);
					s4 = peg$parse_();
				}
				s4 = peg$parseFunctionParameter();
				if (s4 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f17(s4);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseTrailingComma() {
			var s0, s1, s2;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = [];
			s2 = peg$parse_();
			while (s2 !== peg$FAILED) {
				s1.push(s2);
				s2 = peg$parse_();
			}
			rule$expects(peg$e7);
			if (input.charCodeAt(peg$currPos) === 44) {
				s2 = peg$c6;
				peg$currPos++;
			} else s2 = peg$FAILED;
			if (s2 !== peg$FAILED) {
				s1 = [s1, s2];
				s0 = s1;
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			if (s0 === peg$FAILED) s0 = null;
			return s0;
		}
		function peg$parseVariable() {
			var s0, s1, s2, s3, s4;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e8);
			peg$silentFails++;
			s0 = peg$currPos;
			if (peg$r0.test(input.charAt(peg$currPos))) {
				s1 = input.charAt(peg$currPos);
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = peg$parseIdentifier();
				if (s2 !== peg$FAILED) {
					s3 = [];
					s4 = peg$parseVariableTail();
					while (s4 !== peg$FAILED) {
						s3.push(s4);
						s4 = peg$parseVariableTail();
					}
					peg$savedPos = s0;
					s0 = peg$f18(s1, s2, s3);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			peg$silentFails--;
			return s0;
		}
		function peg$parseVariableTail() {
			var s0 = peg$currPos, s1, s2, s3;
			if (input.charCodeAt(peg$currPos) === 46) {
				s1 = peg$c1;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = peg$parseIdentifier();
				if (s2 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f15(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			if (s0 === peg$FAILED) {
				s0 = peg$currPos;
				if (input.charCodeAt(peg$currPos) === 91) {
					s1 = peg$c7;
					peg$currPos++;
				} else s1 = peg$FAILED;
				if (s1 !== peg$FAILED) {
					s2 = peg$parseValueNumber();
					if (s2 === peg$FAILED) s2 = peg$parseValueString();
					if (s2 !== peg$FAILED) {
						if (input.charCodeAt(peg$currPos) === 93) {
							s3 = peg$c8;
							peg$currPos++;
						} else s3 = peg$FAILED;
						if (s3 !== peg$FAILED) {
							peg$savedPos = s0;
							s0 = peg$f17(s2);
						} else {
							peg$currPos = s0;
							s0 = peg$FAILED;
						}
					} else {
						peg$currPos = s0;
						s0 = peg$FAILED;
					}
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			}
			return s0;
		}
		function peg$parseValue() {
			var s0 = peg$parseValueNull();
			if (s0 === peg$FAILED) {
				s0 = peg$parseValueBoolean();
				if (s0 === peg$FAILED) {
					s0 = peg$parseValueString();
					if (s0 === peg$FAILED) {
						s0 = peg$parseValueNumber();
						if (s0 === peg$FAILED) {
							s0 = peg$parseValueArray();
							if (s0 === peg$FAILED) {
								s0 = peg$parseValueHash();
								if (s0 === peg$FAILED) {
									s0 = peg$parseFunction();
									if (s0 === peg$FAILED) s0 = peg$parseVariable();
								}
							}
						}
					}
				}
			}
			return s0;
		}
		function peg$parseValueNull() {
			var s0, s1;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e9);
			peg$silentFails++;
			s0 = peg$currPos;
			if (input.substr(peg$currPos, 4) === peg$c9) {
				s1 = peg$c9;
				peg$currPos += 4;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				peg$savedPos = s0;
				s1 = peg$f19();
			}
			s0 = s1;
			peg$silentFails--;
			return s0;
		}
		function peg$parseValueBoolean() {
			var s0, s1;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e10);
			peg$silentFails++;
			s0 = peg$currPos;
			if (input.substr(peg$currPos, 4) === peg$c10) {
				s1 = peg$c10;
				peg$currPos += 4;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				peg$savedPos = s0;
				s1 = peg$f20();
			}
			s0 = s1;
			if (s0 === peg$FAILED) {
				s0 = peg$currPos;
				if (input.substr(peg$currPos, 5) === peg$c11) {
					s1 = peg$c11;
					peg$currPos += 5;
				} else s1 = peg$FAILED;
				if (s1 !== peg$FAILED) {
					peg$savedPos = s0;
					s1 = peg$f21();
				}
				s0 = s1;
			}
			peg$silentFails--;
			return s0;
		}
		function peg$parseValueArray() {
			var s0, s1, s2, s3, s4, s5, s6;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			rule$expects(peg$e11);
			if (input.charCodeAt(peg$currPos) === 91) {
				s1 = peg$c7;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = [];
				s3 = peg$parse_();
				while (s3 !== peg$FAILED) {
					s2.push(s3);
					s3 = peg$parse_();
				}
				s3 = peg$currPos;
				s4 = peg$parseValue();
				if (s4 !== peg$FAILED) {
					s5 = [];
					s6 = peg$parseValueArrayTail();
					while (s6 !== peg$FAILED) {
						s5.push(s6);
						s6 = peg$parseValueArrayTail();
					}
					s6 = peg$parseTrailingComma();
					peg$savedPos = s3;
					s3 = peg$f22(s4, s5);
				} else {
					peg$currPos = s3;
					s3 = peg$FAILED;
				}
				if (s3 === peg$FAILED) s3 = null;
				s4 = [];
				s5 = peg$parse_();
				while (s5 !== peg$FAILED) {
					s4.push(s5);
					s5 = peg$parse_();
				}
				rule$expects(peg$e12);
				if (input.charCodeAt(peg$currPos) === 93) {
					s5 = peg$c8;
					peg$currPos++;
				} else s5 = peg$FAILED;
				if (s5 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f23(s3);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseValueArrayTail() {
			var s0, s1, s2, s3, s4;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = [];
			s2 = peg$parse_();
			while (s2 !== peg$FAILED) {
				s1.push(s2);
				s2 = peg$parse_();
			}
			rule$expects(peg$e7);
			if (input.charCodeAt(peg$currPos) === 44) {
				s2 = peg$c6;
				peg$currPos++;
			} else s2 = peg$FAILED;
			if (s2 !== peg$FAILED) {
				s3 = [];
				s4 = peg$parse_();
				while (s4 !== peg$FAILED) {
					s3.push(s4);
					s4 = peg$parse_();
				}
				s4 = peg$parseValue();
				if (s4 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f17(s4);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseValueHash() {
			var s0, s1, s2, s3, s4, s5, s6;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			rule$expects(peg$e13);
			if (input.charCodeAt(peg$currPos) === 123) {
				s1 = peg$c12;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = [];
				s3 = peg$parse_();
				while (s3 !== peg$FAILED) {
					s2.push(s3);
					s3 = peg$parse_();
				}
				s3 = peg$currPos;
				s4 = peg$parseValueHashItem();
				if (s4 !== peg$FAILED) {
					s5 = [];
					s6 = peg$parseValueHashTail();
					while (s6 !== peg$FAILED) {
						s5.push(s6);
						s6 = peg$parseValueHashTail();
					}
					s6 = peg$parseTrailingComma();
					peg$savedPos = s3;
					s3 = peg$f24(s4, s5);
				} else {
					peg$currPos = s3;
					s3 = peg$FAILED;
				}
				if (s3 === peg$FAILED) s3 = null;
				s4 = [];
				s5 = peg$parse_();
				while (s5 !== peg$FAILED) {
					s4.push(s5);
					s5 = peg$parse_();
				}
				rule$expects(peg$e14);
				if (input.charCodeAt(peg$currPos) === 125) {
					s5 = peg$c13;
					peg$currPos++;
				} else s5 = peg$FAILED;
				if (s5 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f25(s3);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseValueHashTail() {
			var s0, s1, s2, s3, s4;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = [];
			s2 = peg$parse_();
			while (s2 !== peg$FAILED) {
				s1.push(s2);
				s2 = peg$parse_();
			}
			rule$expects(peg$e7);
			if (input.charCodeAt(peg$currPos) === 44) {
				s2 = peg$c6;
				peg$currPos++;
			} else s2 = peg$FAILED;
			if (s2 !== peg$FAILED) {
				s3 = [];
				s4 = peg$parse_();
				while (s4 !== peg$FAILED) {
					s3.push(s4);
					s4 = peg$parse_();
				}
				s4 = peg$parseValueHashItem();
				if (s4 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f6(s4);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseValueHashItem() {
			var s0, s1, s2, s3, s4;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			s0 = peg$currPos;
			s1 = peg$parseIdentifier();
			if (s1 === peg$FAILED) s1 = peg$parseValueString();
			if (s1 !== peg$FAILED) {
				rule$expects(peg$e15);
				if (input.charCodeAt(peg$currPos) === 58) {
					s2 = peg$c14;
					peg$currPos++;
				} else s2 = peg$FAILED;
				if (s2 !== peg$FAILED) {
					s3 = [];
					s4 = peg$parse_();
					while (s4 !== peg$FAILED) {
						s3.push(s4);
						s4 = peg$parse_();
					}
					s4 = peg$parseValue();
					if (s4 !== peg$FAILED) {
						peg$savedPos = s0;
						s0 = peg$f26(s1, s4);
					} else {
						peg$currPos = s0;
						s0 = peg$FAILED;
					}
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseValueNumber() {
			var s0, s1, s2, s3, s4, s5, s6;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e16);
			peg$silentFails++;
			s0 = peg$currPos;
			if (input.charCodeAt(peg$currPos) === 45) {
				s1 = peg$c15;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 === peg$FAILED) s1 = null;
			s2 = [];
			if (peg$r1.test(input.charAt(peg$currPos))) {
				s3 = input.charAt(peg$currPos);
				peg$currPos++;
			} else s3 = peg$FAILED;
			if (s3 !== peg$FAILED) while (s3 !== peg$FAILED) {
				s2.push(s3);
				if (peg$r1.test(input.charAt(peg$currPos))) {
					s3 = input.charAt(peg$currPos);
					peg$currPos++;
				} else s3 = peg$FAILED;
			}
			else s2 = peg$FAILED;
			if (s2 !== peg$FAILED) {
				s3 = peg$currPos;
				if (input.charCodeAt(peg$currPos) === 46) {
					s4 = peg$c1;
					peg$currPos++;
				} else s4 = peg$FAILED;
				if (s4 !== peg$FAILED) {
					s5 = [];
					if (peg$r1.test(input.charAt(peg$currPos))) {
						s6 = input.charAt(peg$currPos);
						peg$currPos++;
					} else s6 = peg$FAILED;
					if (s6 !== peg$FAILED) while (s6 !== peg$FAILED) {
						s5.push(s6);
						if (peg$r1.test(input.charAt(peg$currPos))) {
							s6 = input.charAt(peg$currPos);
							peg$currPos++;
						} else s6 = peg$FAILED;
					}
					else s5 = peg$FAILED;
					if (s5 !== peg$FAILED) {
						s4 = [s4, s5];
						s3 = s4;
					} else {
						peg$currPos = s3;
						s3 = peg$FAILED;
					}
				} else {
					peg$currPos = s3;
					s3 = peg$FAILED;
				}
				if (s3 === peg$FAILED) s3 = null;
				peg$savedPos = s0;
				s0 = peg$f27();
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			peg$silentFails--;
			return s0;
		}
		function peg$parseValueString() {
			var s0, s1, s2, s3;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e17);
			peg$silentFails++;
			s0 = peg$currPos;
			if (input.charCodeAt(peg$currPos) === 34) {
				s1 = peg$c16;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				s2 = [];
				s3 = peg$parseValueStringChars();
				while (s3 !== peg$FAILED) {
					s2.push(s3);
					s3 = peg$parseValueStringChars();
				}
				if (input.charCodeAt(peg$currPos) === 34) {
					s3 = peg$c16;
					peg$currPos++;
				} else s3 = peg$FAILED;
				if (s3 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f28(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			peg$silentFails--;
			return s0;
		}
		function peg$parseValueStringChars() {
			var s0;
			if (peg$r2.test(input.charAt(peg$currPos))) {
				s0 = input.charAt(peg$currPos);
				peg$currPos++;
			} else s0 = peg$FAILED;
			if (s0 === peg$FAILED) s0 = peg$parseValueStringEscapes();
			return s0;
		}
		function peg$parseValueStringEscapes() {
			var s0 = peg$currPos, s1, s2, s3;
			if (input.charCodeAt(peg$currPos) === 92) {
				s1 = peg$c17;
				peg$currPos++;
			} else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) {
				if (input.charCodeAt(peg$currPos) === 34) {
					s2 = peg$c16;
					peg$currPos++;
				} else s2 = peg$FAILED;
				if (s2 === peg$FAILED) {
					if (input.charCodeAt(peg$currPos) === 92) {
						s2 = peg$c17;
						peg$currPos++;
					} else s2 = peg$FAILED;
					if (s2 === peg$FAILED) {
						s2 = peg$currPos;
						if (input.charCodeAt(peg$currPos) === 110) {
							s3 = peg$c18;
							peg$currPos++;
						} else s3 = peg$FAILED;
						if (s3 !== peg$FAILED) {
							peg$savedPos = s2;
							s3 = peg$f29();
						}
						s2 = s3;
						if (s2 === peg$FAILED) {
							s2 = peg$currPos;
							if (input.charCodeAt(peg$currPos) === 114) {
								s3 = peg$c19;
								peg$currPos++;
							} else s3 = peg$FAILED;
							if (s3 !== peg$FAILED) {
								peg$savedPos = s2;
								s3 = peg$f30();
							}
							s2 = s3;
							if (s2 === peg$FAILED) {
								s2 = peg$currPos;
								if (input.charCodeAt(peg$currPos) === 116) {
									s3 = peg$c20;
									peg$currPos++;
								} else s3 = peg$FAILED;
								if (s3 !== peg$FAILED) {
									peg$savedPos = s2;
									s3 = peg$f31();
								}
								s2 = s3;
							}
						}
					}
				}
				if (s2 !== peg$FAILED) {
					peg$savedPos = s0;
					s0 = peg$f32(s2);
				} else {
					peg$currPos = s0;
					s0 = peg$FAILED;
				}
			} else {
				peg$currPos = s0;
				s0 = peg$FAILED;
			}
			return s0;
		}
		function peg$parseIdentifier() {
			var s0, s1, s2;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e18);
			peg$silentFails++;
			s0 = peg$currPos;
			s1 = [];
			if (peg$r3.test(input.charAt(peg$currPos))) {
				s2 = input.charAt(peg$currPos);
				peg$currPos++;
			} else s2 = peg$FAILED;
			if (s2 !== peg$FAILED) while (s2 !== peg$FAILED) {
				s1.push(s2);
				if (peg$r3.test(input.charAt(peg$currPos))) {
					s2 = input.charAt(peg$currPos);
					peg$currPos++;
				} else s2 = peg$FAILED;
			}
			else s1 = peg$FAILED;
			if (s1 !== peg$FAILED) s0 = input.substring(s0, peg$currPos);
			else s0 = s1;
			peg$silentFails--;
			return s0;
		}
		function peg$parse_() {
			var s0;
			var rule$expects = function(expected2) {
				if (peg$silentFails === 0) peg$expect(expected2);
			};
			rule$expects(peg$e19);
			peg$silentFails++;
			if (peg$r4.test(input.charAt(peg$currPos))) {
				s0 = input.charAt(peg$currPos);
				peg$currPos++;
			} else s0 = peg$FAILED;
			peg$silentFails--;
			return s0;
		}
		const { Variable: Variable2, Function: Function3 } = options;
		peg$begin();
		peg$result = peg$startRuleFunction();
		if (peg$result !== peg$FAILED && peg$currPos === input.length) return peg$result;
		else {
			if (peg$result !== peg$FAILED && peg$currPos < input.length) peg$expect(peg$endExpectation());
			throw peg$buildError();
		}
	}
	module.exports = {
		SyntaxError: peg$SyntaxError,
		parse: peg$parse
	};
} });
var base_exports = {};
__export(base_exports, {
	getAstValues: () => getAstValues,
	isAst: () => isAst,
	isFunction: () => isFunction,
	isVariable: () => isVariable,
	resolve: () => resolve
});
var Function2 = class {
	constructor(name, parameters) {
		this.$$mdtype = "Function";
		this.name = name;
		this.parameters = parameters;
	}
	resolve(config2 = {}) {
		const fn = config2?.functions?.[this.name];
		if (!fn) return null;
		const parameters = resolve(this.parameters, config2);
		return fn.transform?.(parameters, config2);
	}
};
var Variable = class {
	constructor(path = []) {
		this.$$mdtype = "Variable";
		this.path = path;
	}
	resolve({ variables } = {}) {
		return variables instanceof Function ? variables(this.path) : this.path.reduce((obj = {}, key) => obj[key], variables);
	}
};
function isAst(value) {
	return !!value?.$$mdtype;
}
function isFunction(value) {
	return !!(value?.$$mdtype === "Function");
}
function isVariable(value) {
	return !!(value?.$$mdtype === "Variable");
}
function* getAstValues(value) {
	if (value == null || typeof value !== "object") return;
	if (Array.isArray(value)) for (const v of value) yield* getAstValues(v);
	if (isAst(value)) yield value;
	const prototype = Object.getPrototypeOf(value);
	if (prototype !== Object.prototype && prototype !== null) return;
	for (const v of Object.values(value)) yield* getAstValues(v);
}
function resolve(value, config2 = {}) {
	if (value == null || typeof value !== "object") return value;
	if (Array.isArray(value)) return value.map((item2) => resolve(item2, config2));
	if (isAst(value) && value?.resolve instanceof Function) return value.resolve(config2);
	if (isFunction(value)) return new Function2(value.name, value.parameters).resolve(config2);
	if (isVariable(value)) return new Variable(value.path).resolve(config2);
	const prototype = Object.getPrototypeOf(value);
	if (prototype !== Object.prototype && prototype !== null) return value;
	const output = Object.create(prototype);
	for (const [k, v] of Object.entries(value)) Object.defineProperty(output, k, {
		value: resolve(v, config2),
		enumerable: true,
		configurable: true,
		writable: true
	});
	return output;
}
var Class = class {
	validate(value, _config, key) {
		if (typeof value === "string" || typeof value === "object") return [];
		return [{
			id: "attribute-type-invalid",
			level: "error",
			message: `Attribute '${key}' must be type 'string | object'`
		}];
	}
	transform(value) {
		if (!value || typeof value === "string") return value;
		const classes = [];
		for (const [k, v] of Object.entries(value ?? {})) if (v) classes.push(k);
		return classes.join(" ");
	}
};
var Id = class {
	validate(value) {
		if (typeof value === "string" && value.match(/^[a-zA-Z]/)) return [];
		return [{
			id: "attribute-value-invalid",
			level: "error",
			message: "The 'id' attribute must start with a letter"
		}];
	}
};
var Tag = class {
	constructor(name = "div", attributes = {}, children = []) {
		this.$$mdtype = "Tag";
		this.name = name;
		this.attributes = attributes;
		this.children = children;
	}
	static {
		this.isTag = (tag) => {
			return !!(tag?.$$mdtype === "Tag");
		};
	}
};
var import_tag = __toESM(require_tag());
var OPEN = "{%";
var CLOSE = "%}";
var IDENTIFIER_REGEX = /^[a-zA-Z0-9_-]+$/;
function isIdentifier(s2) {
	return typeof s2 === "string" && IDENTIFIER_REGEX.test(s2);
}
function isPromise(a) {
	return a && typeof a === "object" && typeof a.then === "function";
}
function findTagEnd(content, start = 0) {
	let state = 0;
	for (let pos = start; pos < content.length; pos++) {
		const char = content[pos];
		switch (state) {
			case 1:
				switch (char) {
					case "\"":
						state = 0;
						break;
					case "\\": state = 2;
				}
				break;
			case 2:
				state = 1;
				break;
			case 0: if (char === "\"") state = 1;
			else if (content.startsWith(CLOSE, pos)) return pos;
		}
	}
	return null;
}
function containsMarkdocTagInUrl(content, allowedProtocols) {
	for (let pos = 0; pos < content.length; pos++) {
		if (!content.startsWith(OPEN, pos)) continue;
		if (findTagEnd(content, pos) === null) {
			pos += OPEN.length - 1;
			continue;
		}
		let start = pos;
		while (start > 0 && !/\s/.test(content[start - 1])) start--;
		for (const protocol of allowedProtocols) if (content.slice(start, pos).includes(`${protocol}://`)) return true;
		return false;
	}
	return false;
}
function parseTag(content, line, contentStart) {
	try {
		return (0, import_tag.parse)(content, {
			Variable,
			Function: Function2
		});
	} catch (error3) {
		if (!(error3 instanceof import_tag.SyntaxError)) throw error3;
		const { message, location: { start, end } } = error3;
		return {
			type: "error",
			meta: { error: {
				message,
				location: {
					start: {
						line,
						character: start.offset + contentStart
					},
					end: {
						line: line + 1,
						character: end.offset + contentStart
					}
				}
			} }
		};
	}
}
function parseTags(content, firstLine = 0) {
	let line = firstLine + 1;
	const output = [];
	let start = 0;
	for (let pos = 0; pos < content.length; pos++) {
		if (content[pos] === "\n") {
			line++;
			continue;
		}
		if (!content.startsWith(OPEN, pos)) continue;
		const end = findTagEnd(content, pos);
		if (end == null) {
			pos = pos + OPEN.length;
			continue;
		}
		const text3 = content.slice(pos, end + CLOSE.length);
		const inner = content.slice(pos + OPEN.length, end);
		const lineStart = content.lastIndexOf("\n", pos);
		const lineEnd = content.indexOf("\n", end);
		const lineContent = content.slice(lineStart, lineEnd);
		const tag = parseTag(inner.trim(), line, pos - lineStart);
		const precedingTextEnd = lineContent.trim() === text3 ? lineStart : pos;
		const precedingText = content.slice(start, precedingTextEnd);
		output.push({
			type: "text",
			start,
			end: pos - 1,
			content: precedingText
		});
		output.push({
			map: [line, line + 1],
			position: {
				start: pos - lineStart,
				end: pos - lineStart + text3.length
			},
			start: pos,
			end: pos + text3.length - 1,
			info: text3,
			...tag
		});
		start = end + CLOSE.length;
		pos = start - 1;
	}
	output.push({
		type: "text",
		start,
		end: content.length - 1,
		content: content.slice(start)
	});
	return output;
}
var globalAttributes = {
	class: {
		type: Class,
		render: true
	},
	id: {
		type: Id,
		render: true
	}
};
var transformer_default = {
	findSchema(node2, { nodes = {}, tags = {} } = {}) {
		return node2.tag ? tags[node2.tag] : nodes[node2.type];
	},
	attributes(node2, config2 = {}) {
		const schema = this.findSchema(node2, config2) ?? {};
		const output = /* @__PURE__ */ Object.create(null);
		const attrs = {
			...globalAttributes,
			...schema.attributes
		};
		for (const [key, attr] of Object.entries(attrs)) {
			if (attr.render == false) continue;
			const name = typeof attr.render === "string" ? attr.render : key;
			let value = Object.prototype.hasOwnProperty.call(node2.attributes, key) ? node2.attributes[key] : void 0;
			if (typeof attr.type === "function") {
				const instance = new attr.type();
				if (instance.transform) value = instance.transform(value, config2);
			}
			value = value === void 0 ? attr.default : value;
			if (value === void 0) continue;
			output[name] = value;
		}
		if (schema.slots) for (const [key, slot2] of Object.entries(schema.slots)) {
			if (slot2.render === false) continue;
			const name = typeof slot2.render === "string" ? slot2.render : key;
			if (node2.slots[key]) output[name] = this.node(node2.slots[key], config2);
		}
		return output;
	},
	children(node2, config2 = {}) {
		const children = node2.children.flatMap((child) => this.node(child, config2));
		if (children.some(isPromise)) return Promise.all(children);
		return children;
	},
	node(node2, config2 = {}) {
		const schema = this.findSchema(node2, config2) ?? {};
		if (schema && schema.transform instanceof Function) return schema.transform(node2, config2);
		const children = this.children(node2, config2);
		if (!schema?.render) return children;
		const attributes = this.attributes(node2, config2);
		if (isPromise(attributes) || isPromise(children)) return Promise.all([attributes, children]).then((values) => new Tag(schema.render, ...values));
		return new Tag(schema.render, attributes, children);
	}
};
var Node = class _Node {
	constructor(type = "node", attributes = {}, children = [], tag) {
		this.$$mdtype = "Node";
		this.errors = [];
		this.lines = [];
		this.inline = false;
		this.attributes = Object.assign(/* @__PURE__ */ Object.create(null), attributes);
		this.children = children;
		this.type = type;
		this.tag = tag;
		this.annotations = [];
		this.slots = {};
	}
	*walk() {
		for (const child of [...Object.values(this.slots), ...this.children]) {
			yield child;
			yield* child.walk();
		}
	}
	push(node2) {
		this.children.push(node2);
	}
	resolve(config2 = {}) {
		return Object.assign(new _Node(), this, {
			children: this.children.map((child) => child.resolve(config2)),
			attributes: resolve(this.attributes, config2),
			slots: Object.fromEntries(Object.entries(this.slots).map(([name, slot2]) => [name, slot2.resolve(config2)]))
		});
	}
	findSchema(config2 = {}) {
		return transformer_default.findSchema(this, config2);
	}
	transformAttributes(config2 = {}) {
		return transformer_default.attributes(this, config2);
	}
	transformChildren(config2) {
		return transformer_default.children(this, config2);
	}
	transform(config2) {
		return transformer_default.node(this, config2);
	}
};
var AstTypes = {
	Function: Function2,
	Node,
	Variable
};
function reviver(_, value) {
	if (!value) return value;
	const klass = AstTypes[value.$$mdtype];
	return klass ? Object.assign(new klass(), value) : value;
}
function fromJSON(text3) {
	return JSON.parse(text3, reviver);
}
var ast_default = {
	...AstTypes,
	...base_exports,
	fromJSON
};
var SPACE = " ";
var SEP = ", ";
var NL = "\n";
var OL = ".";
var UL = "-";
var MAX_TAG_OPENING_WIDTH = 80;
var WRAPPING_TYPES = [
	"strong",
	"em",
	"s"
];
var max = (a, b) => Math.max(a, b);
var increment = (o, n = 2) => ({
	...o,
	indent: (o.indent || 0) + n
});
function* formatChildren(a, options) {
	for (const child of a.children) yield* formatValue(child, options);
}
function* formatInline(g) {
	yield [...g].join("").trim();
}
function* formatTableRow(items) {
	yield `| ${items.join(" | ")} |`;
}
function formatScalar(v) {
	if (v === void 0) return;
	if (ast_default.isAst(v)) return format(v);
	if (v === null) return "null";
	if (Array.isArray(v)) return "[" + v.map(formatScalar).join(SEP) + "]";
	if (typeof v === "object") return "{" + Object.entries(v).map(([key, value]) => `${isIdentifier(key) ? key : `"${key}"`}: ${formatScalar(value)}`).join(SEP) + "}";
	return JSON.stringify(v);
}
function formatAnnotationValue(a) {
	const formattedValue = formatScalar(a.value);
	if (formattedValue === void 0) return void 0;
	if (a.name === "primary") return formattedValue;
	if (a.name === "id" && typeof a.value === "string" && isIdentifier(a.value)) return "#" + a.value;
	if (a.type === "class" && isIdentifier(a.name)) return "." + a.name;
	return `${a.name}=${formattedValue}`;
}
function* formatAttributes(n) {
	for (const [key, value] of Object.entries(n.attributes)) if (key === "class" && typeof value === "object" && !ast_default.isAst(value)) for (const name of Object.keys(value)) yield formatAnnotationValue({
		type: "class",
		name,
		value
	});
	else yield formatAnnotationValue({
		type: "attribute",
		name: key,
		value
	});
}
function* formatAnnotations(n) {
	if (n.annotations.length) {
		yield OPEN + SPACE;
		yield n.annotations.map(formatAnnotationValue).join(SPACE);
		yield SPACE + CLOSE;
	}
}
function* formatVariable(v) {
	yield "$";
	yield v.path.map((p, i) => {
		if (i === 0) return p;
		if (isIdentifier(p)) return "." + p;
		if (typeof p === "number") return `[${p}]`;
		return `["${p}"]`;
	}).join("");
}
function* formatFunction(f) {
	yield f.name;
	yield "(";
	yield Object.values(f.parameters).map(formatScalar).join(SEP);
	yield ")";
}
function* trimStart(g) {
	let n;
	do {
		const { value, done } = g.next();
		if (done) return;
		n = value.trimStart();
	} while (!n.length);
	yield n;
	yield* g;
}
function* escapeMarkdownCharacters(s2, characters) {
	yield s2.replace(characters, "\\$&").replace(/\xa0/g, "&nbsp;");
}
function* formatNode(n, o = {}) {
	const no = {
		...o,
		parent: n
	};
	const indent = SPACE.repeat(no.indent || 0);
	switch (n.type) {
		case "document":
			if (n.attributes.frontmatter?.length) yield "---\n" + n.attributes.frontmatter + "\n---\n\n";
			yield* trimStart(formatChildren(n, no));
			break;
		case "heading":
			yield NL;
			yield indent;
			yield "#".repeat(n.attributes.level || 1);
			yield SPACE;
			yield* trimStart(formatChildren(n, no));
			yield* formatAnnotations(n);
			yield NL;
			break;
		case "paragraph":
			yield NL;
			yield* formatChildren(n, no);
			yield* formatAnnotations(n);
			yield NL;
			break;
		case "inline":
			yield indent;
			yield* formatChildren(n, no);
			break;
		case "image":
			yield "!";
			yield "[";
			yield* formatValue(n.attributes.alt, no);
			yield "]";
			yield "(";
			yield* typeof n.attributes.src === "string" ? escapeMarkdownCharacters(n.attributes.src, /[()]/g) : formatValue(n.attributes.src, no);
			if (n.attributes.title) yield ` "${n.attributes.title}"`;
			yield ")";
			break;
		case "link": {
			const children = [...formatChildren(n, no)].join("");
			if (children === n.attributes.href && !n.attributes.title) {
				yield `<${n.attributes.href}>`;
				break;
			}
			yield "[";
			yield children;
			yield "]";
			yield "(";
			yield* typeof n.attributes.href === "string" ? escapeMarkdownCharacters(n.attributes.href, /[()]/g) : formatValue(n.attributes.href, no);
			if (n.attributes.title) yield ` "${n.attributes.title}"`;
			yield ")";
			break;
		}
		case "text": {
			const { content } = n.attributes;
			if (ast_default.isAst(content)) {
				yield OPEN + SPACE;
				yield* formatValue(content, no);
				yield SPACE + CLOSE;
			} else if (o.parent && WRAPPING_TYPES.includes(o.parent.type)) yield* escapeMarkdownCharacters(content, /[*_~]/g);
			else yield* escapeMarkdownCharacters(content, /^\*|#+\s|^>/);
			break;
		}
		case "blockquote": {
			const prefix = NL + indent + "> ";
			yield prefix + n.children.map((child) => format(child, {
				...no,
				indent: 0
			}).trim()).join("\n\n").split(NL).join(prefix) + NL;
			break;
		}
		case "hr":
			yield NL;
			yield indent;
			yield "---";
			yield NL;
			break;
		case "fence": {
			yield NL;
			yield indent;
			const innerFenceLength = (n.attributes.content.match(/`{3,}/g) || []).map((s2) => s2.length).reduce(max, 0);
			const boundary = "`".repeat(innerFenceLength ? innerFenceLength + 1 : 3);
			const needsNlBeforeEndBoundary = !n.attributes.content.endsWith(NL);
			yield boundary;
			if (n.attributes.language) yield n.attributes.language;
			if (n.annotations.length) yield SPACE;
			yield* formatAnnotations(n);
			yield NL;
			yield indent;
			yield n.attributes.content.split(NL).join(NL + indent);
			if (needsNlBeforeEndBoundary) yield NL;
			yield boundary;
			yield NL;
			break;
		}
		case "tag": {
			if (!n.inline) {
				yield NL;
				yield indent;
			}
			const open = OPEN + SPACE;
			const attributes = [...formatAttributes(n)].filter((v) => v !== void 0);
			const tag = [open + n.tag, ...attributes];
			const inlineTag = tag.join(SPACE);
			const isLongTagOpening = inlineTag.length + open.length * 2 > (o.maxTagOpeningWidth || MAX_TAG_OPENING_WIDTH);
			yield (!n.inline && isLongTagOpening ? tag.join(NL + SPACE.repeat(open.length) + indent) : inlineTag) + SPACE + (n.children.length ? "" : "/") + CLOSE;
			if (n.children.length) {
				yield* formatChildren(n, no.allowIndentation ? increment(no) : no);
				if (!n.inline) yield indent;
				yield OPEN + " /" + n.tag + SPACE + CLOSE;
			}
			if (!n.inline) yield NL;
			break;
		}
		case "list": {
			const isLoose = n.children.some((n2) => n2.children.some((c) => c.type === "paragraph"));
			for (let i = 0; i < n.children.length; i++) {
				const prefix = (() => {
					if (!n.attributes.ordered) return n.attributes.marker ?? UL;
					let number = "1";
					const startNumber = n.attributes.start ?? 1;
					if (i === 0) number = startNumber.toString();
					if (o.orderedListMode === "increment") number = (parseInt(startNumber) + i).toString();
					return `${number}${n.attributes.marker ?? OL}`;
				})();
				let d = format(n.children[i], increment(no, prefix.length + 1));
				if (!isLoose || i === n.children.length - 1) d = d.trim();
				yield NL + indent + prefix + " " + d;
			}
			yield NL;
			break;
		}
		case "item":
			for (let i = 0; i < n.children.length; i++) {
				yield* formatValue(n.children[i], no);
				if (i === 0) yield* formatAnnotations(n);
			}
			break;
		case "strong":
			yield n.attributes.marker ?? "**";
			yield* formatInline(formatChildren(n, no));
			yield n.attributes.marker ?? "**";
			break;
		case "em":
			yield n.attributes.marker ?? "*";
			yield* formatInline(formatChildren(n, no));
			yield n.attributes.marker ?? "*";
			break;
		case "code":
			yield "`";
			yield* formatInline(formatValue(n.attributes.content, no));
			yield "`";
			break;
		case "s":
			yield "~~";
			yield* formatInline(formatChildren(n, no));
			yield "~~";
			break;
		case "hardbreak":
			yield "\\\n";
			yield indent;
			break;
		case "softbreak":
			yield NL;
			yield indent;
			break;
		case "table": {
			const table4 = [...formatChildren(n, increment(no))];
			if (o.parent && o.parent.type === "tag" && o.parent.tag === "table") {
				for (let i = 0; i < table4.length; i++) {
					const row = table4[i];
					if (typeof row === "string") {
						if (row.trim().length) {
							yield NL;
							yield row;
						}
					} else {
						if (i !== 0) {
							yield NL;
							yield indent + "---";
						}
						for (const d of row) yield NL + indent + "- " + d;
					}
				}
				yield NL;
			} else {
				const widths = [];
				for (const row of table4) for (let i = 0; i < row.length; i++) widths[i] = widths[i] ? Math.max(widths[i], row[i].length) : row[i].length;
				const [head, ...rows] = table4;
				yield NL;
				yield* formatTableRow(head.map((cell, i) => cell + SPACE.repeat(widths[i] - cell.length)));
				yield NL;
				yield* formatTableRow(head.map((_cell, i) => "-".repeat(widths[i])));
				yield NL;
				for (const row of rows) {
					yield* formatTableRow(row.map((cell, i) => cell + SPACE.repeat(widths[i] - cell.length)));
					yield NL;
				}
			}
			break;
		}
		case "thead": {
			const [head] = [...formatChildren(n, no)];
			yield head || [];
			break;
		}
		case "tr":
			yield [...formatChildren(n, no)];
			break;
		case "td":
		case "th":
			yield [...formatChildren(n, no), ...formatAnnotations(n)].join("").trim();
			break;
		case "tbody":
			yield* formatChildren(n, no);
			break;
		case "comment": yield "<!-- " + n.attributes.content + " -->\n";
	}
}
function* formatValue(v, o = {}) {
	switch (typeof v) {
		case "boolean":
		case "number":
		case "string":
			yield v.toString();
			break;
		case "object":
			if (v === null) break;
			if (Array.isArray(v)) {
				for (const n of v) yield* formatValue(n, o);
				break;
			}
			switch (v.$$mdtype) {
				case "Function":
					yield* formatFunction(v);
					break;
				case "Node":
					yield* formatNode(v, o);
					break;
				case "Variable":
					yield* formatVariable(v);
					break;
				default: throw new Error(`Unimplemented: "${v.$$mdtype}"`);
			}
	}
}
function format(v, options) {
	let doc = "";
	for (const s2 of formatValue(v, options)) doc += s2;
	return doc.trimStart();
}
var ConditionalAttributeType = class {
	validate(value, _config, key) {
		if (typeof value === "boolean" || value === null || value === void 0 || typeof value === "object") return [];
		return [{
			id: "attribute-type-invalid",
			level: "error",
			message: `Attribute '${key}' must be type 'boolean | object' (null or undefined are also allowed)`
		}];
	}
};
function truthy(value) {
	return value !== false && value !== void 0 && value !== null;
}
function renderConditions(node2) {
	const conditions = [{
		condition: node2.attributes.primary,
		children: []
	}];
	for (const child of node2.children) if (child.type === "tag" && child.tag === "else") conditions.push({
		condition: "primary" in child.attributes ? child.attributes.primary : true,
		children: []
	});
	else conditions[conditions.length - 1].children.push(child);
	return conditions;
}
var tagIf = {
	attributes: { primary: {
		type: ConditionalAttributeType,
		render: false
	} },
	transform(node2, config2) {
		const conditions = renderConditions(node2);
		for (const { condition, children } of conditions) if (truthy(condition)) {
			const nodes = children.flatMap((child) => child.transform(config2));
			if (nodes.some(isPromise)) return Promise.all(nodes).then((nodes2) => nodes2.flat());
			return nodes;
		}
		return [];
	}
};
var tagElse = {
	selfClosing: true,
	attributes: { primary: {
		type: ConditionalAttributeType,
		render: false
	} }
};
var functions_default = {
	and: { transform(parameters) {
		return Object.values(parameters).every((x) => truthy(x));
	} },
	or: { transform(parameters) {
		return Object.values(parameters).find((x) => truthy(x)) !== void 0;
	} },
	not: {
		parameters: { 0: { required: true } },
		transform(parameters) {
			return !truthy(parameters[0]);
		}
	},
	equals: { transform(parameters) {
		const values = Object.values(parameters);
		return values.every((v) => v === values[0]);
	} },
	default: { transform(parameters) {
		return parameters[0] === void 0 ? parameters[1] : parameters[0];
	} },
	debug: { transform(parameters) {
		return JSON.stringify(parameters[0], null, 2);
	} }
};
function convertToRow(node2, cellType = "td") {
	node2.type = "tr";
	node2.attributes = {};
	for (const cell of node2.children) cell.type = cellType;
	return node2;
}
function isConditionalTag(node2, conditionalTags) {
	return node2.type === "tag" && !!node2.tag && conditionalTags.includes(node2.tag);
}
function isComment(node2) {
	return node2.type === "comment" || node2.type === "tag" && node2.tag === "comment";
}
function unexpectedNodeError(node2) {
	return {
		id: "table-syntax",
		level: "critical",
		message: `Found ${node2.type}${node2.tag ? ` ${node2.tag}` : ""} where a list was expected. Make sure all content inside table cells is indented.`,
		location: node2.location
	};
}
function transform(document2, conditionalTags = ["if"]) {
	for (const node2 of document2.walk()) {
		if (node2.type !== "tag" || node2.tag !== "table") continue;
		const [first, ...rest] = node2.children;
		if (!first || first.type === "table") continue;
		const table4 = new ast_default.Node("table", node2.attributes, [new ast_default.Node("thead"), new ast_default.Node("tbody")]);
		const [thead2, tbody2] = table4.children;
		if (first.type === "list") thead2.push(convertToRow(first, "th"));
		for (const row of rest) {
			if (row.type === "list") convertToRow(row);
			else if (isConditionalTag(row, conditionalTags)) {
				const children = [];
				for (const child of row.children) {
					if (child.type === "hr") continue;
					if (child.type === "list") convertToRow(child);
					else if (isComment(child) || child.tag === "else" || isConditionalTag(child, conditionalTags)) {} else {
						row.errors.push(unexpectedNodeError(child));
						continue;
					}
					children.push(child);
				}
				row.children = children;
			} else if (row.type !== "hr" && !isComment(row)) {
				node2.errors.push(unexpectedNodeError(row));
				continue;
			} else continue;
			tbody2.push(row);
		}
		node2.children = [table4];
	}
}
var transforms_default = [transform];
var mappings = {
	ordered_list: "list",
	bullet_list: "list",
	code_inline: "code",
	list_item: "item",
	variable: "text"
};
function annotate(node2, attributes) {
	for (const attribute of attributes) {
		node2.annotations.push(attribute);
		const { name, value, type } = attribute;
		if (type === "attribute") {
			if ([
				"__proto__",
				"prototype",
				"constructor"
			].includes(name)) {
				node2.errors.push({
					id: "attribute-name-invalid",
					level: "critical",
					message: `Invalid attribute name: '${name}'`
				});
				continue;
			}
			if (node2.type === "heading" && name === "level" && !(Number.isInteger(value) && value >= 1 && value <= 6)) {
				node2.errors.push({
					id: "attribute-value-invalid",
					level: "error",
					message: `Invalid heading level: '${value}'`
				});
				continue;
			}
			if (Object.prototype.hasOwnProperty.call(node2.attributes, name)) node2.errors.push({
				id: "duplicate-attribute",
				level: "warning",
				message: `Attribute '${name}' already set`
			});
			node2.attributes[name] = value;
		} else if (type === "class") if (node2.attributes.class) node2.attributes.class[name] = value;
		else node2.attributes.class = { [name]: value };
	}
}
function handleAttrs(token, type) {
	switch (type) {
		case "heading": return { level: Number(token.tag.replace("h", "")) };
		case "list": {
			const attrs = token.attrs ? Object.fromEntries(token.attrs) : void 0;
			const ordered = token.type.startsWith("ordered");
			return ordered && attrs?.start ? {
				ordered: true,
				start: attrs.start,
				marker: token.markup
			} : {
				ordered,
				marker: token.markup
			};
		}
		case "link": {
			const attrs = Object.fromEntries(token.attrs ?? []);
			return attrs.title ? {
				href: attrs.href,
				title: attrs.title
			} : { href: attrs.href };
		}
		case "image": {
			const attrs = Object.fromEntries(token.attrs ?? []);
			return attrs.title ? {
				alt: token.content,
				src: attrs.src,
				title: attrs.title
			} : {
				alt: token.content,
				src: attrs.src
			};
		}
		case "em":
		case "strong": return { marker: token.markup };
		case "text":
		case "code":
		case "comment": return { content: token.meta?.variable || token.content };
		case "fence": {
			const [language] = token.info.split(" ", 1);
			return language === "" || language === OPEN ? { content: token.content } : {
				content: token.content,
				language
			};
		}
		case "td":
		case "th":
			if (token.attrs) {
				const attrs = Object.fromEntries(token.attrs);
				let align;
				if (attrs.style) {
					const style = String(attrs.style);
					if (style.includes("left")) align = "left";
					else if (style.includes("center")) align = "center";
					else if (style.includes("right")) align = "right";
				}
				if (align) return { align };
			}
			return {};
		default: return {};
	}
}
function handleToken(token, nodes, file, handleSlots, addLocation, inlineParent) {
	if (token.type === "frontmatter") {
		nodes[0].attributes.frontmatter = token.content;
		return;
	}
	if (token.hidden || token.type === "text" && token.content === "") return;
	const errors2 = token.errors || [];
	const parent = nodes[nodes.length - 1];
	const { tag, attributes, error: error3 } = token.meta || {};
	if (token.type === "annotation") {
		if (inlineParent) return annotate(inlineParent, attributes);
		return parent.errors.push({
			id: "no-inline-annotations",
			level: "error",
			message: `Can't apply inline annotations to '${parent.type}'`
		});
	}
	let typeName = token.type.replace(/_(open|close)$/, "");
	if (mappings[typeName]) typeName = mappings[typeName];
	if (typeName === "error") {
		const { message, location } = error3;
		errors2.push({
			id: "parse-error",
			level: "critical",
			message,
			location
		});
	}
	if ((token.nesting ?? 0) < 0) {
		if (parent.type === typeName && parent.tag === tag) {
			if (parent.lines && token.map) parent.lines.push(...token.map);
			return nodes.pop();
		}
		errors2.push({
			id: "missing-opening",
			level: "critical",
			message: `Node '${typeName}' is missing opening`
		});
	}
	const attrs = handleAttrs(token, typeName);
	const node2 = new Node(typeName, attrs, void 0, tag || void 0);
	const { position = {} } = token;
	node2.errors = errors2;
	if (addLocation !== false) {
		node2.lines = token.map || parent.lines || [];
		node2.location = {
			file,
			start: {
				line: node2.lines[0],
				character: position.start
			},
			end: {
				line: node2.lines[1],
				character: position.end
			}
		};
	}
	if (inlineParent) node2.inline = true;
	if (attributes && [
		"tag",
		"fence",
		"image"
	].includes(typeName)) annotate(node2, attributes);
	if (handleSlots && tag === "slot" && typeof node2.attributes.primary === "string") parent.slots[node2.attributes.primary] = node2;
	else parent.push(node2);
	if ((token.nesting ?? 0) > 0) nodes.push(node2);
	if (!Array.isArray(token.children)) return;
	if (node2.type === "inline") inlineParent = parent;
	nodes.push(node2);
	if (!(typeName === "image")) for (const child of token.children) handleToken(child, nodes, file, handleSlots, addLocation, inlineParent);
	nodes.pop();
}
function parser(tokens, args) {
	const doc = new Node("document");
	const nodes = [doc];
	if (typeof args === "string") args = { file: args };
	for (const token of tokens) handleToken(token, nodes, args?.file, args?.slots, args?.location);
	if (nodes.length > 1) for (const node2 of nodes.slice(1)) node2.errors.push({
		id: "missing-closing",
		level: "critical",
		message: `Node '${node2.tag || node2.type}' is missing closing`
	});
	for (const transform3 of transforms_default) transform3(doc, args?.conditionalTags);
	return doc;
}
var mdurl_exports = {};
__export(mdurl_exports, {
	decode: () => decode_default,
	encode: () => encode_default,
	format: () => format2,
	parse: () => parse_default
});
var decodeCache = {};
function getDecodeCache(exclude) {
	let cache = decodeCache[exclude];
	if (cache) return cache;
	cache = decodeCache[exclude] = [];
	for (let i = 0; i < 128; i++) {
		const ch = String.fromCharCode(i);
		cache.push(ch);
	}
	for (let i = 0; i < exclude.length; i++) {
		const ch = exclude.charCodeAt(i);
		cache[ch] = "%" + ("0" + ch.toString(16).toUpperCase()).slice(-2);
	}
	return cache;
}
function decode(string, exclude) {
	if (typeof exclude !== "string") exclude = decode.defaultChars;
	const cache = getDecodeCache(exclude);
	return string.replace(/(%[a-f0-9]{2})+/gi, function(seq) {
		let result = "";
		for (let i = 0, l = seq.length; i < l; i += 3) {
			const b1 = parseInt(seq.slice(i + 1, i + 3), 16);
			if (b1 < 128) {
				result += cache[b1];
				continue;
			}
			if ((b1 & 224) === 192 && i + 3 < l) {
				const b2 = parseInt(seq.slice(i + 4, i + 6), 16);
				if ((b2 & 192) === 128) {
					const chr = b1 << 6 & 1984 | b2 & 63;
					if (chr < 128) result += "��";
					else result += String.fromCharCode(chr);
					i += 3;
					continue;
				}
			}
			if ((b1 & 240) === 224 && i + 6 < l) {
				const b2 = parseInt(seq.slice(i + 4, i + 6), 16);
				const b3 = parseInt(seq.slice(i + 7, i + 9), 16);
				if ((b2 & 192) === 128 && (b3 & 192) === 128) {
					const chr = b1 << 12 & 61440 | b2 << 6 & 4032 | b3 & 63;
					if (chr < 2048 || chr >= 55296 && chr <= 57343) result += "���";
					else result += String.fromCharCode(chr);
					i += 6;
					continue;
				}
			}
			if ((b1 & 248) === 240 && i + 9 < l) {
				const b2 = parseInt(seq.slice(i + 4, i + 6), 16);
				const b3 = parseInt(seq.slice(i + 7, i + 9), 16);
				const b4 = parseInt(seq.slice(i + 10, i + 12), 16);
				if ((b2 & 192) === 128 && (b3 & 192) === 128 && (b4 & 192) === 128) {
					let chr = b1 << 18 & 1835008 | b2 << 12 & 258048 | b3 << 6 & 4032 | b4 & 63;
					if (chr < 65536 || chr > 1114111) result += "����";
					else {
						chr -= 65536;
						result += String.fromCharCode(55296 + (chr >> 10), 56320 + (chr & 1023));
					}
					i += 9;
					continue;
				}
			}
			result += "�";
		}
		return result;
	});
}
decode.defaultChars = ";/?:@&=+$,#";
decode.componentChars = "";
var decode_default = decode;
var encodeCache = {};
function getEncodeCache(exclude) {
	let cache = encodeCache[exclude];
	if (cache) return cache;
	cache = encodeCache[exclude] = [];
	for (let i = 0; i < 128; i++) {
		const ch = String.fromCharCode(i);
		if (/^[0-9a-z]$/i.test(ch)) cache.push(ch);
		else cache.push("%" + ("0" + i.toString(16).toUpperCase()).slice(-2));
	}
	for (let i = 0; i < exclude.length; i++) cache[exclude.charCodeAt(i)] = exclude[i];
	return cache;
}
function encode(string, exclude, keepEscaped) {
	if (typeof exclude !== "string") {
		keepEscaped = exclude;
		exclude = encode.defaultChars;
	}
	if (typeof keepEscaped === "undefined") keepEscaped = true;
	const cache = getEncodeCache(exclude);
	let result = "";
	for (let i = 0, l = string.length; i < l; i++) {
		const code3 = string.charCodeAt(i);
		if (keepEscaped && code3 === 37 && i + 2 < l) {
			if (/^[0-9a-f]{2}$/i.test(string.slice(i + 1, i + 3))) {
				result += string.slice(i, i + 3);
				i += 2;
				continue;
			}
		}
		if (code3 < 128) {
			result += cache[code3];
			continue;
		}
		if (code3 >= 55296 && code3 <= 57343) {
			if (code3 >= 55296 && code3 <= 56319 && i + 1 < l) {
				const nextCode = string.charCodeAt(i + 1);
				if (nextCode >= 56320 && nextCode <= 57343) {
					result += encodeURIComponent(string[i] + string[i + 1]);
					i++;
					continue;
				}
			}
			result += "%EF%BF%BD";
			continue;
		}
		result += encodeURIComponent(string[i]);
	}
	return result;
}
encode.defaultChars = ";/?:@&=+$,-_.!~*'()#";
encode.componentChars = "-_.!~*'()";
var encode_default = encode;
function format2(url) {
	let result = "";
	result += url.protocol || "";
	result += url.slashes ? "//" : "";
	result += url.auth ? url.auth + "@" : "";
	if (url.hostname && url.hostname.indexOf(":") !== -1) result += "[" + url.hostname + "]";
	else result += url.hostname || "";
	result += url.port ? ":" + url.port : "";
	result += url.pathname || "";
	result += url.search || "";
	result += url.hash || "";
	return result;
}
function Url() {
	this.protocol = null;
	this.slashes = null;
	this.auth = null;
	this.port = null;
	this.hostname = null;
	this.hash = null;
	this.search = null;
	this.pathname = null;
}
var protocolPattern = /^([a-z0-9.+-]+:)/i;
var portPattern = /:[0-9]*$/;
var simplePathPattern = /^(\/\/?(?!\/)[^\?\s]*)(\?[^\s]*)?$/;
var unwise = [
	"{",
	"}",
	"|",
	"\\",
	"^",
	"`"
].concat([
	"<",
	">",
	"\"",
	"`",
	" ",
	"\r",
	"\n",
	"	"
]);
var autoEscape = ["'"].concat(unwise);
var nonHostChars = [
	"%",
	"/",
	"?",
	";",
	"#"
].concat(autoEscape);
var hostEndingChars = [
	"/",
	"?",
	"#"
];
var hostnameMaxLen = 255;
var hostnamePartPattern = /^[+a-z0-9A-Z_-]{0,63}$/;
var hostnamePartStart = /^([+a-z0-9A-Z_-]{0,63})(.*)$/;
var hostlessProtocol = {
	javascript: true,
	"javascript:": true
};
var slashedProtocol = {
	http: true,
	https: true,
	ftp: true,
	gopher: true,
	file: true,
	"http:": true,
	"https:": true,
	"ftp:": true,
	"gopher:": true,
	"file:": true
};
function urlParse(url, slashesDenoteHost) {
	if (url && url instanceof Url) return url;
	const u = new Url();
	u.parse(url, slashesDenoteHost);
	return u;
}
Url.prototype.parse = function(url, slashesDenoteHost) {
	let lowerProto, hec, slashes;
	let rest = url;
	rest = rest.trim();
	if (!slashesDenoteHost && url.split("#").length === 1) {
		const simplePath = simplePathPattern.exec(rest);
		if (simplePath) {
			this.pathname = simplePath[1];
			if (simplePath[2]) this.search = simplePath[2];
			return this;
		}
	}
	let proto = protocolPattern.exec(rest);
	if (proto) {
		proto = proto[0];
		lowerProto = proto.toLowerCase();
		this.protocol = proto;
		rest = rest.substr(proto.length);
	}
	if (slashesDenoteHost || proto || rest.match(/^\/\/[^@\/]+@[^@\/]+/)) {
		slashes = rest.substr(0, 2) === "//";
		if (slashes && !(proto && hostlessProtocol[proto])) {
			rest = rest.substr(2);
			this.slashes = true;
		}
	}
	if (!hostlessProtocol[proto] && (slashes || proto && !slashedProtocol[proto])) {
		let hostEnd = -1;
		for (let i = 0; i < hostEndingChars.length; i++) {
			hec = rest.indexOf(hostEndingChars[i]);
			if (hec !== -1 && (hostEnd === -1 || hec < hostEnd)) hostEnd = hec;
		}
		let auth, atSign;
		if (hostEnd === -1) atSign = rest.lastIndexOf("@");
		else atSign = rest.lastIndexOf("@", hostEnd);
		if (atSign !== -1) {
			auth = rest.slice(0, atSign);
			rest = rest.slice(atSign + 1);
			this.auth = auth;
		}
		hostEnd = -1;
		for (let i = 0; i < nonHostChars.length; i++) {
			hec = rest.indexOf(nonHostChars[i]);
			if (hec !== -1 && (hostEnd === -1 || hec < hostEnd)) hostEnd = hec;
		}
		if (hostEnd === -1) hostEnd = rest.length;
		if (rest[hostEnd - 1] === ":") hostEnd--;
		const host = rest.slice(0, hostEnd);
		rest = rest.slice(hostEnd);
		this.parseHost(host);
		this.hostname = this.hostname || "";
		const ipv6Hostname = this.hostname[0] === "[" && this.hostname[this.hostname.length - 1] === "]";
		if (!ipv6Hostname) {
			const hostparts = this.hostname.split(/\./);
			for (let i = 0, l = hostparts.length; i < l; i++) {
				const part = hostparts[i];
				if (!part) continue;
				if (!part.match(hostnamePartPattern)) {
					let newpart = "";
					for (let j = 0, k = part.length; j < k; j++) if (part.charCodeAt(j) > 127) newpart += "x";
					else newpart += part[j];
					if (!newpart.match(hostnamePartPattern)) {
						const validParts = hostparts.slice(0, i);
						const notHost = hostparts.slice(i + 1);
						const bit = part.match(hostnamePartStart);
						if (bit) {
							validParts.push(bit[1]);
							notHost.unshift(bit[2]);
						}
						if (notHost.length) rest = notHost.join(".") + rest;
						this.hostname = validParts.join(".");
						break;
					}
				}
			}
		}
		if (this.hostname.length > hostnameMaxLen) this.hostname = "";
		if (ipv6Hostname) this.hostname = this.hostname.substr(1, this.hostname.length - 2);
	}
	const hash = rest.indexOf("#");
	if (hash !== -1) {
		this.hash = rest.substr(hash);
		rest = rest.slice(0, hash);
	}
	const qm = rest.indexOf("?");
	if (qm !== -1) {
		this.search = rest.substr(qm);
		rest = rest.slice(0, qm);
	}
	if (rest) this.pathname = rest;
	if (slashedProtocol[lowerProto] && this.hostname && !this.pathname) this.pathname = "";
	return this;
};
Url.prototype.parseHost = function(host) {
	let port = portPattern.exec(host);
	if (port) {
		port = port[0];
		if (port !== ":") this.port = port.substr(1);
		host = host.substr(0, host.length - port.length);
	}
	if (host) this.hostname = host;
};
var parse_default = urlParse;
var build_exports = {};
__export(build_exports, {
	Any: () => Any,
	Cc: () => Cc,
	Cf: () => Cf,
	P: () => P,
	S: () => S,
	Z: () => Z
});
var Any = /[\0-\uD7FF\uE000-\uFFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
var Cc = /[\0-\x1F\x7F-\x9F]/;
var Cf = /[\xAD\u0600-\u0605\u061C\u06DD\u070F\u0890\u0891\u08E2\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]|\uD804[\uDCBD\uDCCD]|\uD80D[\uDC30-\uDC3F]|\uD82F[\uDCA0-\uDCA3]|\uD834[\uDD73-\uDD7A]|\uDB40[\uDC01\uDC20-\uDC7F]/;
var P = /[!-#%-\*,-\/:;\?@\[-\]_\{\}\xA1\xA7\xAB\xB6\xB7\xBB\xBF\u037E\u0387\u055A-\u055F\u0589\u058A\u05BE\u05C0\u05C3\u05C6\u05F3\u05F4\u0609\u060A\u060C\u060D\u061B\u061D-\u061F\u066A-\u066D\u06D4\u0700-\u070D\u07F7-\u07F9\u0830-\u083E\u085E\u0964\u0965\u0970\u09FD\u0A76\u0AF0\u0C77\u0C84\u0DF4\u0E4F\u0E5A\u0E5B\u0F04-\u0F12\u0F14\u0F3A-\u0F3D\u0F85\u0FD0-\u0FD4\u0FD9\u0FDA\u104A-\u104F\u10FB\u1360-\u1368\u1400\u166E\u169B\u169C\u16EB-\u16ED\u1735\u1736\u17D4-\u17D6\u17D8-\u17DA\u1800-\u180A\u1944\u1945\u1A1E\u1A1F\u1AA0-\u1AA6\u1AA8-\u1AAD\u1B4E\u1B4F\u1B5A-\u1B60\u1B7D-\u1B7F\u1BFC-\u1BFF\u1C3B-\u1C3F\u1C7E\u1C7F\u1CC0-\u1CC7\u1CD3\u2010-\u2027\u2030-\u2043\u2045-\u2051\u2053-\u205E\u207D\u207E\u208D\u208E\u2308-\u230B\u2329\u232A\u2768-\u2775\u27C5\u27C6\u27E6-\u27EF\u2983-\u2998\u29D8-\u29DB\u29FC\u29FD\u2CF9-\u2CFC\u2CFE\u2CFF\u2D70\u2E00-\u2E2E\u2E30-\u2E4F\u2E52-\u2E5D\u3001-\u3003\u3008-\u3011\u3014-\u301F\u3030\u303D\u30A0\u30FB\uA4FE\uA4FF\uA60D-\uA60F\uA673\uA67E\uA6F2-\uA6F7\uA874-\uA877\uA8CE\uA8CF\uA8F8-\uA8FA\uA8FC\uA92E\uA92F\uA95F\uA9C1-\uA9CD\uA9DE\uA9DF\uAA5C-\uAA5F\uAADE\uAADF\uAAF0\uAAF1\uABEB\uFD3E\uFD3F\uFE10-\uFE19\uFE30-\uFE52\uFE54-\uFE61\uFE63\uFE68\uFE6A\uFE6B\uFF01-\uFF03\uFF05-\uFF0A\uFF0C-\uFF0F\uFF1A\uFF1B\uFF1F\uFF20\uFF3B-\uFF3D\uFF3F\uFF5B\uFF5D\uFF5F-\uFF65]|\uD800[\uDD00-\uDD02\uDF9F\uDFD0]|\uD801\uDD6F|\uD802[\uDC57\uDD1F\uDD3F\uDE50-\uDE58\uDE7F\uDEF0-\uDEF6\uDF39-\uDF3F\uDF99-\uDF9C]|\uD803[\uDD6E\uDEAD\uDED0\uDF55-\uDF59\uDF86-\uDF89]|\uD804[\uDC47-\uDC4D\uDCBB\uDCBC\uDCBE-\uDCC1\uDD40-\uDD43\uDD74\uDD75\uDDC5-\uDDC8\uDDCD\uDDDB\uDDDD-\uDDDF\uDE38-\uDE3D\uDEA9\uDFD4\uDFD5\uDFD7\uDFD8]|\uD805[\uDC4B-\uDC4F\uDC5A\uDC5B\uDC5D\uDCC6\uDDC1-\uDDD7\uDE41-\uDE43\uDE60-\uDE6C\uDEB9\uDF3C-\uDF3E]|\uD806[\uDC3B\uDD44-\uDD46\uDDE2\uDE3F-\uDE46\uDE9A-\uDE9C\uDE9E-\uDEA2\uDF00-\uDF09\uDFE1]|\uD807[\uDC41-\uDC45\uDC70\uDC71\uDEF7\uDEF8\uDF43-\uDF4F\uDFFF]|\uD809[\uDC70-\uDC74]|\uD80B[\uDFF1\uDFF2]|\uD81A[\uDE6E\uDE6F\uDEF5\uDF37-\uDF3B\uDF44]|\uD81B[\uDD6D-\uDD6F\uDE97-\uDE9A\uDFE2]|\uD82F\uDC9F|\uD836[\uDE87-\uDE8B]|\uD839\uDDFF|\uD83A[\uDD5E\uDD5F]/;
var S = /[\$\+<->\^`\|~\xA2-\xA6\xA8\xA9\xAC\xAE-\xB1\xB4\xB8\xD7\xF7\u02C2-\u02C5\u02D2-\u02DF\u02E5-\u02EB\u02ED\u02EF-\u02FF\u0375\u0384\u0385\u03F6\u0482\u058D-\u058F\u0606-\u0608\u060B\u060E\u060F\u06DE\u06E9\u06FD\u06FE\u07F6\u07FE\u07FF\u0888\u09F2\u09F3\u09FA\u09FB\u0AF1\u0B70\u0BF3-\u0BFA\u0C7F\u0D4F\u0D79\u0E3F\u0F01-\u0F03\u0F13\u0F15-\u0F17\u0F1A-\u0F1F\u0F34\u0F36\u0F38\u0FBE-\u0FC5\u0FC7-\u0FCC\u0FCE\u0FCF\u0FD5-\u0FD8\u109E\u109F\u1390-\u1399\u166D\u17DB\u1940\u19DE-\u19FF\u1B61-\u1B6A\u1B74-\u1B7C\u1FBD\u1FBF-\u1FC1\u1FCD-\u1FCF\u1FDD-\u1FDF\u1FED-\u1FEF\u1FFD\u1FFE\u2044\u2052\u207A-\u207C\u208A-\u208C\u20A0-\u20C1\u2100\u2101\u2103-\u2106\u2108\u2109\u2114\u2116-\u2118\u211E-\u2123\u2125\u2127\u2129\u212E\u213A\u213B\u2140-\u2144\u214A-\u214D\u214F\u218A\u218B\u2190-\u2307\u230C-\u2328\u232B-\u2429\u2440-\u244A\u249C-\u24E9\u2500-\u2767\u2794-\u27C4\u27C7-\u27E5\u27F0-\u2982\u2999-\u29D7\u29DC-\u29FB\u29FE-\u2B73\u2B76-\u2BFF\u2CE5-\u2CEA\u2E50\u2E51\u2E80-\u2E99\u2E9B-\u2EF3\u2F00-\u2FD5\u2FF0-\u2FFF\u3004\u3012\u3013\u3020\u3036\u3037\u303E\u303F\u309B\u309C\u3190\u3191\u3196-\u319F\u31C0-\u31E5\u31EF\u3200-\u321E\u322A-\u3247\u3250\u3260-\u327F\u328A-\u32B0\u32C0-\u33FF\u4DC0-\u4DFF\uA490-\uA4C6\uA700-\uA716\uA720\uA721\uA789\uA78A\uA828-\uA82B\uA836-\uA839\uAA77-\uAA79\uAB5B\uAB6A\uAB6B\uFB29\uFBB2-\uFBD2\uFD40-\uFD4F\uFD90\uFD91\uFDC8-\uFDCF\uFDFC-\uFDFF\uFE62\uFE64-\uFE66\uFE69\uFF04\uFF0B\uFF1C-\uFF1E\uFF3E\uFF40\uFF5C\uFF5E\uFFE0-\uFFE6\uFFE8-\uFFEE\uFFFC\uFFFD]|\uD800[\uDD37-\uDD3F\uDD79-\uDD89\uDD8C-\uDD8E\uDD90-\uDD9C\uDDA0\uDDD0-\uDDFC]|\uD802[\uDC77\uDC78\uDEC8]|\uD803[\uDD8E\uDD8F\uDED1-\uDED8]|\uD805\uDF3F|\uD807[\uDFD5-\uDFF1]|\uD81A[\uDF3C-\uDF3F\uDF45]|\uD82F\uDC9C|\uD833[\uDC00-\uDCEF\uDCFA-\uDCFC\uDD00-\uDEB3\uDEBA-\uDED0\uDEE0-\uDEF0\uDF50-\uDFC3]|\uD834[\uDC00-\uDCF5\uDD00-\uDD26\uDD29-\uDD64\uDD6A-\uDD6C\uDD83\uDD84\uDD8C-\uDDA9\uDDAE-\uDDEA\uDE00-\uDE41\uDE45\uDF00-\uDF56]|\uD835[\uDEC1\uDEDB\uDEFB\uDF15\uDF35\uDF4F\uDF6F\uDF89\uDFA9\uDFC3]|\uD836[\uDC00-\uDDFF\uDE37-\uDE3A\uDE6D-\uDE74\uDE76-\uDE83\uDE85\uDE86]|\uD838[\uDD4F\uDEFF]|\uD83B[\uDCAC\uDCB0\uDD2E\uDEF0\uDEF1]|\uD83C[\uDC00-\uDC2B\uDC30-\uDC93\uDCA0-\uDCAE\uDCB1-\uDCBF\uDCC1-\uDCCF\uDCD1-\uDCF5\uDD0D-\uDDAD\uDDE6-\uDE02\uDE10-\uDE3B\uDE40-\uDE48\uDE50\uDE51\uDE60-\uDE65\uDF00-\uDFFF]|\uD83D[\uDC00-\uDED8\uDEDC-\uDEEC\uDEF0-\uDEFC\uDF00-\uDFD9\uDFE0-\uDFEB\uDFF0]|\uD83E[\uDC00-\uDC0B\uDC10-\uDC47\uDC50-\uDC59\uDC60-\uDC87\uDC90-\uDCAD\uDCB0-\uDCBB\uDCC0\uDCC1\uDCD0-\uDCD8\uDD00-\uDE57\uDE60-\uDE6D\uDE70-\uDE7C\uDE80-\uDE8A\uDE8E-\uDEC6\uDEC8\uDECD-\uDEDC\uDEDF-\uDEEA\uDEEF-\uDEF8\uDF00-\uDF92\uDF94-\uDFEF\uDFFA]/;
var Z = /[ \xA0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/;
var decodeMap = /* @__PURE__ */ new Map([
	[0, 65533],
	[128, 8364],
	[130, 8218],
	[131, 402],
	[132, 8222],
	[133, 8230],
	[134, 8224],
	[135, 8225],
	[136, 710],
	[137, 8240],
	[138, 352],
	[139, 8249],
	[140, 338],
	[142, 381],
	[145, 8216],
	[146, 8217],
	[147, 8220],
	[148, 8221],
	[149, 8226],
	[150, 8211],
	[151, 8212],
	[152, 732],
	[153, 8482],
	[154, 353],
	[155, 8250],
	[156, 339],
	[158, 382],
	[159, 376]
]);
function replaceCodePoint(codePoint) {
	if (codePoint >= 55296 && codePoint <= 57343 || codePoint > 1114111) return 65533;
	return decodeMap.get(codePoint) ?? codePoint;
}
function decodeBase64(input) {
	const binary = atob(input);
	const evenLength = binary.length & -2;
	const out = new Uint16Array(evenLength / 2);
	for (let index = 0, outIndex = 0; index < evenLength; index += 2) {
		const lo = binary.charCodeAt(index);
		const hi = binary.charCodeAt(index + 1);
		out[outIndex++] = lo | hi << 8;
	}
	return out;
}
var htmlDecodeTree = /* @__PURE__ */ decodeBase64("QR08ALkAAgH6AYsDNQR2BO0EPgXZBQEGLAbdBxMISQrvCmQLfQurDKQNLw4fD4YPpA+6D/IPAAAAAAAAAAAAAAAAKhBMEY8TmxUWF2EYLBkxGuAa3RsJHDscWR8YIC8jSCSIJcMl6ie3Ku8rEC0CLjoupS7kLgAIRU1hYmNmZ2xtbm9wcnN0dVQAWgBeAGUAaQBzAHcAfgCBAIQAhwCSAJoAoACsALMAbABpAGcAO4DGAMZAUAA7gCYAJkBjAHUAdABlADuAwQDBQHIiZXZlAAJhAAFpeW0AcgByAGMAO4DCAMJAEGRyAADgNdgE3XIAYQB2AGUAO4DAAMBA8CFoYZFj4SFjcgBhZAAAoFMqAAFncIsAjgBvAG4ABGFmAADgNdg43fAlbHlGdW5jdGlvbgCgYSBpAG4AZwA7gMUAxUAAAWNzpACoAHIAAOA12Jzc6SFnbgCgVCJpAGwAZABlADuAwwDDQG0AbAA7gMQAxEAABGFjZWZvcnN1xQDYANoA7QDxAPYA+QD8AAABY3LJAM8AayNzbGFzaAAAoBYidgHTANUAAKDnKmUAZAAAoAYjeQARZIABY3J0AOAA5QDrAGEidXNlAACgNSLuI291bGxpcwCgLCFhAJJjcgAA4DXYBd1wAGYAAOA12Dnd5SF2ZdhiYwDyAOoAbSJwZXEAAKBOIgAHSE9hY2RlZmhpbG9yc3UXARoBHwE6AVIBVQFiAWQBZgGCAakB6QHtAfIBYwB5ACdkUABZADuAqQCpQIABY3B5ACUBKAE1AfUhdGUGYWmg0iJ0KGFsRGlmZmVyZW50aWFsRAAAoEUhbCJleXMAAKAtIQACYWVpb0EBRAFKAU0B8iFvbgxhZABpAGwAO4DHAMdAcgBjAAhhbiJpbnQAAKAwIm8AdAAKYQABZG5ZAV0BaSJsbGEAuGB0I2VyRG90ALdg8gA5AWkAp2NyImNsZQAAAkRNUFRwAXQBeQF9AW8AdAAAoJkiaSJudXMAAKCWIuwhdXMAoJUiaSJtZXMAAKCXIm8AAAFjc4cBlAFrKndpc2VDb250b3VySW50ZWdyYWwAAKAyImUjQ3VybHkAAAFEUZwBpAFvJXVibGVRdW90ZQAAoB0gdSJvdGUAAKAZIAACbG5wdbABtgHNAdgBbwBuAGWgNyIAoHQqgAFnaXQAvAHBAcUB8iJ1ZW50AKBhIm4AdAAAoC8i7yV1ckludGVncmFsAKAuIgABZnLRAdMBAKACIe8iZHVjdACgECJuLnRlckNsb2Nrd2lzZUNvbnRvdXJJbnRlZ3JhbAAAoDMi7yFzcwCgLypjAHIAAOA12J7ccABDoNMiYQBwAACgTSKABURKU1phY2VmaW9zAAsCEgIVAhgCGwIsAjQCOQI9AnMCfwNvoEUh9CJyYWhkAKARKWMAeQACZGMAeQAFZGMAeQAPZIABZ3JzACECJQIoAuchZXIAoCEgcgAAoKEhaAB2AACg5CoAAWF5MAIzAvIhb24OYRRkbAB0oAciYQCUY3IAAOA12AfdAAFhZkECawIAAWNtRQJnAvIjaXRpY2FsAAJBREdUUAJUAl8CYwJjInV0ZQC0YG8AdAFZAloC2WJiJGxlQWN1dGUA3WJyImF2ZQBgYGkibGRlANxi7yFuZACgxCJmJWVyZW50aWFsRAAAoEYhcAR9AgAAAAAAAIECjgIAABoDZgAA4DXYO91EoagAhQKJAm8AdAAAoNwgcSJ1YWwAAKBQIuIhbGUAA0NETFJVVpkCqAK1Au8C/wIRA28AbgB0AG8AdQByAEkAbgB0AGUAZwByAGEA7ADEAW8AdAKvAgAAAACwAqhgbiNBcnJvdwAAoNMhAAFlb7kC0AJmAHQAgAFBUlQAwQLGAs0CciJyb3cAAKDQIekkZ2h0QXJyb3cAoNQhZQDlACsCbgBnAAABTFLWAugC5SFmdAABQVLcAuECciJyb3cAAKD4J+kkZ2h0QXJyb3cAoPon6SRnaHRBcnJvdwCg+SdpImdodAAAAUFU9gL7AnIicm93AACg0iFlAGUAAKCoInAAQQIGAwAAAAALA3Iicm93AACg0SFvJHduQXJyb3cAAKDVIWUlcnRpY2FsQmFyAACgJSJuAAADQUJMUlRhJAM2AzoDWgNxA3oDciJyb3cAAKGTIUJVLAMwA2EAcgAAoBMpcCNBcnJvdwAAoPUhciJldmUAEWPlIWZ00gJDAwAASwMAAFIDaSVnaHRWZWN0b3IAAKBQKWUkZVZlY3RvcgAAoF4p5SJjdG9yQqC9IWEAcgAAoFYpaSJnaHQA1AFiAwAAaQNlJGVWZWN0b3IAAKBfKeUiY3RvckKgwSFhAHIAAKBXKWUAZQBBoKQiciJyb3cAAKCnIXIAcgBvAPcAtAIAAWN0gwOHA3IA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YwAAoN8i4SFycnCgtiEAoD0pgKIqImJjZG9zACsVMBU6FT4VQRVyImNhcAAAoEgqAAFhdTQVNxVwAACgRipwAACgSipvAHQAAKCNInIAAKBFKgDgKiIA/gACYWxydksVURVuFXMVcgByAG2gtyEAoDwpeQCAAWV2dwBYFWUVaRVxAHACXxUAAAAAYxVyAGUA4wAXFXUA4wAZFWUAZQAAoM4iZSJkZ2UAAKDPImUAbgA7gKQApEBlI2Fycm93AAABbHJ7FX8V5SFmdACgtiFpImdodAAAoLchZQDkAG0VAAFjaYsVkRVvAG4AaQBuAPQAkwFuAHQAAKAxImwiY3R5AACgLSOACUFIYWJjZGVmaGlqbG9yc3R1d3oAuBW7Fb8V1RXgFegV+RUKFhUWHxZUFlcWZRbFFtsW7xb7FgUXChdyAPIAtAJhAHIAAKBlKQACZ2xyc8YVyhXOFdAV5yFlcgCgICDlIXRoAKA4IfIA9QxoAHagECAAoKMiawHZFd4VYSJyb3cAAKAPKWEA4wBfAgABYXnkFecV8iFvbg9hNGQAoUYhYW/tFfQVAAFnciEC8RVyAACgyiF0InNlcQAAoHcqgAFnbG0A/xUCFgUWO4CwALBAdABhALRjcCJ0eXYAAKCxKQABaXIOFhIW8yFodACgfykA4DXYId1hAHIAAAFschsWHRYAoMMhAKDCIYACYWVnc3YAKBauAjYWOhY+Fm0AAKHEIm9zLhY0Fm4AZABzoMQi9SFpdACgZiZhIm1tYQDdY2kAbgAAoPIiAKH3AGlvQxZRFmQAZQAAgfcAO29KFksW90BuI3RpbWVzAACgxyJuAPgAUBZjAHkAUmRjAG8CXhYAAAAAYhZyAG4AAKAeI28AcAAAoA0jgAJscHR1dwBuFnEWdRaSFp4W7CFhciRgZgAA4DXYVd0AotkCZW1wc30WhBaJFo0WcQBkoFAibwB0AACgUSJpIm51cwAAoDgi7CF1cwCgFCLxInVhcmUAoKEiYgBsAGUAYgBhAHIAdwBlAGQAZwDlANcAbgCAAWFkaAClFqoWtBZyAHIAbwD3APUMbwB3AG4AYQByAHIAbwB3APMA8xVhI3Jwb29uAAABbHK8FsAWZQBmAPQAHBZpAGcAaAD0AB4WYgHJFs8WawBhAHIAbwD3AJILbwLUFgAAAADYFnIAbgAAoB8jbwBwAACgDCOAAWNvdADhFukW7BYAAXJ55RboFgDgNdi53FVkbAAAoPYp8iFvaxFhAAFkcvMW9xZvAHQAAKDxImkA5qC/JVsSAAFhaP8WAhdyAPIANQNhAPIA1wvhIm5nbGUAoKYpAAFjaQ4XEBd5AF9k5yJyYXJyAKD/JwAJRGFjZGVmZ2xtbm9wcXJzdHV4MRc4F0YXWxcyBF4XaRd5F40XrBe0F78X2RcVGCEYLRg1GEAYAAFEbzUXgRZvAPQA+BUAAWNzPBdCF3UAdABlADuA6QDpQPQhZXIAoG4qAAJhaW95TRdQF1YXWhfyIW9uG2FyAGOgViI7gOoA6kDsIW9uAKBVIk1kbwB0ABdhAAFEcmIXZhdvAHQAAKBSIgDgNdgi3XKhmipuF3QXYQB2AGUAO4DoAOhAZKCWKm8AdAAAoJgqgKGZKmlscwCAF4UXhxfuInRlcnMAoOcjAKATIWSglSpvAHQAAKCXKoABYXBzAJMXlheiF2MAcgATYXQAeQBzogUinxcAAAAAoRdlAHQAAKAFInAAMaADIDMBqRerFwCgBCAAoAUgAAFnc7AXsRdLYXAAAKACIAABZ3C4F7sXbwBuABlhZgAA4DXYVt2AAWFscwDFF8sXzxdyAHOg1SJsAACg4yl1AHMAAKBxKmkAAKG1A2x21RfYF28AbgC1Y/VjAAJjc3V24BfoF/0XEBgAAWlv5BdWF3IAYwAAoFYiaQLuFwAAAADwF+0ADQThIW50AAFnbPUX+Rd0AHIAAKCWKuUhc3MAoJUqgAFhZWkAAxgGGAoYbABzAD1gcwB0AACgXyJ2AESgYSJEAACgeCrwImFyc2wAoOUpAAFEYRkYHRhvAHQAAKBTInIAcgAAoHEpgAFjZGkAJxgqGO0XcgAAoC8hbwD0AIwCAAFhaDEYMhi3YzuA8ADwQAABbXI5GD0YbAA7gOsA60BvAACgrCCAAWNpcABGGEgYSxhsACFgcwD0ACwEAAFlb08YVxhjAHQAYQB0AGkAbwDuABoEbgBlAG4AdABpAGEAbADlADME4Ql1GAAAgRgAAIMYiBgAAAAAoRilGAAAqhgAALsYvhjRGAAA1xgnGWwAbABpAG4AZwBkAG8AdABzAGUA8QBlF3kARGRtImFsZQAAoEAmgAFpbHIAjRiRGJ0Y7CFpZwCgA/tpApcYAAAAAJoYZwAAoAD7aQBnAACgBPsA4DXYI93sIWlnAKAB++whaWcA4GYAagCAAWFsdACvGLIYthh0AACgbSZpAGcAAKAC+24AcwAAoLElbwBmAJJh8AHCGAAAxhhmAADgNdhX3QABYWvJGMwYbADsAGsEdqDUIgCg2SphI3J0aW50AACgDSoAAWFv2hgiGQABY3PeGB8ZsQPnGP0YBRkSGRUZAAAdGbID7xjyGPQY9xj5GAAA+xg7gL0AvUAAoFMhO4C8ALxAAKBVIQCgWSEAoFshswEBGQAAAxkAoFQhAKBWIbQCCxkOGQAAAAAQGTuAvgC+QACgVyEAoFwhNQAAoFghtgEZGQAAGxkAoFohAKBdITgAAKBeIWwAAKBEIHcAbgAAoCIjYwByAADgNdi73IAIRWFiY2RlZmdpamxub3JzdHYARhlKGVoZXhlmGWkZkhmWGZkZnRmgGa0ZxhnLGc8Z4BkjGmygZyIAoIwqgAFjbXAAUBlTGVgZ9SF0ZfVhbQBhAOSgswM6FgCghipyImV2ZQAfYQABaXliGWUZcgBjAB1hM2RvAHQAIWGAoWUibHFzAMYEcBl6GfGhZSLOBAAAdhlsAGEAbgD0AN8EgKF+KmNkbACBGYQZjBljAACgqSpvAHQAb6CAKmyggioAoIQqZeDbIgD+cwAAoJQqcgAA4DXYJN3noGsirATtIWVsAKA3IWMAeQBTZIChdyJFYWoApxmpGasZAKCSKgCgpSoAoKQqAAJFYWVztBm2Gb0ZwhkAoGkicABwoIoq8iFveACgiipxoIgq8aCIKrUZaQBtAACg5yJwAGYAAOA12FjdYQB2AOUAYwIAAWNp0xnWGXIAAKAKIW0AAKFzImVs3BneGQCgjioAoJAqAIM+ADtjZGxxco0E6xn0GfgZ/BkBGgABY2nvGfEZAKCnKnIAAKB6Km8AdAAAoNci0CFhcgCglSl1ImVzdAAAoHwqgAJhZGVscwAKGvQZFhrVBCAa8AEPGgAAFBpwAHIAbwD4AFkZcgAAoHgpcQAAAWxxxAQbGmwAZQBzAPMASRlpAO0A5AQAAWVuJxouGnIjdG5lcXEAAOBpIgD+xQAsGgAFQWFiY2Vma29zeUAaQxpmGmoabRqDGocalhrCGtMacgDyAMwCAAJpbG1yShpOGlAaVBpyAHMA8ABxD2YAvWBpAGwA9AASBQABZHJYGlsaYwB5AEpkAKGUIWN3YBpkGmkAcgAAoEgpAKCtIWEAcgAAoA8h6SFyYyVhgAFhbHIAcxp7Gn8a8iF0c3WgZSZpAHQAAKBlJuwhaXAAoCYg4yFvbgCguSJyAADgNdgl3XMAAAFld4wakRphInJvdwAAoCUpYSJyb3cAAKAmKYACYW1vcHIAnxqjGqcauhq+GnIAcgAAoP8h9CFodACgOyJrAAABbHKsGrMaZSRmdGFycm93AACgqSHpJGdodGFycm93AKCqIWYAAOA12Fnd4iFhcgCgFSCAAWNsdADIGswa0BpyAADgNdi93GEAcwDoAGka8iFvaydhAAFicNca2xr1IWxsAKBDIOghZW4AoBAg4Qr2GgAA/RoAAAgbExsaGwAAIRs7GwAAAAA+G2IbmRuVG6sbAACyG80b0htjAHUAdABlADuA7QDtQAChYyBpeQEbBhtyAGMAO4DuAO5AOGQAAWN4CxsNG3kANWRjAGwAO4ChAKFAAAFmcssCFhsA4DXYJt1yAGEAdgBlADuA7ADsQIChSCFpbm8AJxsyGzYbAAFpbisbLxtuAHQAAKAMKnQAAKAtIuYhaW4AoNwpdABhAACgKSHsIWlnM2GAAWFvcABDG1sbXhuAAWNndABJG0sbWRtyACthgAFlbHAAcQVRG1UbaQBuAOUAyAVhAHIA9AByBWgAMWFmAACgtyJlAGQAtWEAoggiY2ZvdGkbbRt1G3kb4SFyZQCgBSFpAG4AdKAeImkAZQAAoN0pZABvAPQAWxsAoisiY2VscIEbhRuPG5QbYQBsAACguiIAAWdyiRuNG2UAcgDzACMQ4wCCG2EicmhrAACgFyryIW9kAKA8KgACY2dwdJ8boRukG6gbeQBRZG8AbgAvYWYAAOA12FrdYQC5Y3UAZQBzAHQAO4C/AL9AAAFjabUbuRtyAADgNdi+3G4AAKIIIkVkc3bCG8QbyBvQAwCg+SJvAHQAAKD1Inag9CIAoPMiaaBiIOwhZGUpYesB1hsAANkbYwB5AFZkbAA7gO8A70AAA2NmbW9zdeYb7hvyG/Ub+hsFHAABaXnqG+0bcgBjADVhOWRyAADgNdgn3eEhdGg3YnAAZgAA4DXYW93jAf8bAAADHHIAAOA12L/c8iFjeVhk6yFjeVRkAARhY2ZnaGpvcxUcGhwiHCYcKhwtHDAcNRzwIXBhdqC6A/BjAAFleR4cIRzkIWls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ZmdobG1vcHJzdHV3CiwNLBEsHSwnLDEsQCxLLFIsYix6LIQsjyzLLOgs7Sz/LAotcgDyAAkDYQByAACgYykAAWNyFSwbLHUAdABlADuA+gD6QPIACQ1yAOMBIywAACUseQBeZHYAZQBtYQABaXkrLDAscgBjADuA+wD7QENkgAFhYmgANyw6LD0scgDyANEO7CFhY3FhYQDyAOAOAAFpckQsSCzzIWh0AKB+KQDgNdgy3XIAYQB2AGUAO4D5APlAYQFWLF8scgAAAWxyWixcLACgvyEAoL4hbABrAACggCUAAWN0Zix2LG8CbCwAAAAAcyxyAG4AZaAcI3IAAKAcI28AcAAAoA8jcgBpAACg+CUAAWFsfiyBLGMAcgBrYTuAqACoQAABZ3CILIssbwBuAHNhZgAA4DXYZt0AA2FkaGxzdZksniynLLgsuyzFLHIAcgBvAPcACQ1vAHcAbgBhAHIAcgBvAPcA2A5hI3Jwb29uAAABbHKvLLMsZQBmAPQAWyxpAGcAaAD0AF0sdQDzAKYOaQAAocUDaGzBLMIs0mNvAG4AxWPwI2Fycm93cwCgyCGAAWNpdADRLOEs5CxvAtcsAAAAAN4scgBuAGWgHSNyAACgHSNvAHAAAKAOI24AZwBvYXIAaQAAoPklYwByAADgNdjK3IABZGlyAPMs9yz6LG8AdAAAoPAi7CFkZWlhaQBmoLUlAKC0JQABYW0DLQYtcgDyAMosbAA7gPwA/EDhIm5nbGUAoKcpgAdBQkRhY2RlZmxub3Byc3oAJy0qLTAtNC2bLZ0toS2/LcMtxy3TLdgt3C3gLfwtcgDyABADYQByAHag6CoAoOkqYQBzAOgA/gIAAW5yOC08LechcnQAoJwpgANla25wcnN0AJkpSC1NLVQtXi1iLYItYQBwAHAA4QAaHG8AdABoAGkAbgDnAKEXgAFoaXIAoSmzJFotbwBwAPQAdCVooJUh7wD4JgABaXVmLWotZwBtAOEAuygAAWJwbi14LXMjZXRuZXEAceCKIgD+AODLKgD+cyNldG5lcQBx4IsiAP4A4MwqAP4AAWhyhi2KLWUAdADhABIraSNhbmdsZQAAAWxyki2WLeUhZnQAoLIiaSJnaHQAAKCzInkAMmThIXNoAKCiIoABZWxyAKcttC24LWKiKCKuLQAAAACyLWEAcgAAoLsicQAAoFoi7CFpcACg7iIAAWJ0vC1eD2EA8gBfD3IAAOA12DPddAByAOkAlS1zAHUAAAFicM0t0C0A4IIi0iAA4IMi0iBwAGYAAOA12GfdcgBvAPAAWQt0AHIA6QCaLQABY3XkLegtcgAA4DXYy9wAAWJw7C30LW4AAAFFZXUt8S0A4IoiAP5uAAABRWV/LfktAOCLIgD+6SJnemFnAKCaKYADY2Vmb3BycwANLhAuJS4pLiMuLi40LukhcmN1YQABZGkULiEuAAFiZxguHC5hAHIAAKBfKmUAcaAnIgCgWSLlIXJwAKAYIXIAAOA12DTdcABmAADgNdho3WWgQCJhAHQA6ABqD2MAcgAA4DXYzNzjCuQRUC4AAFQuAABYLmIuAAAAAGMubS5wLnQuAAAAAIguki4AAJouJxIqEnQAcgDpAB0ScgAA4DXYNd0AAUFhWy5eLnIA8gDnAnIA8gCTB75jAAFBYWYuaS5yAPIA4AJyAPIAjAdhAPAAeh5pAHMAAKD7IoABZHB0APgReS6DLgABZmx9LoAuAOA12GnddQDzAP8RaQBtAOUABBIAAUFhiy6OLnIA8gDuAnIA8gCaBwABY3GVLgoScgAA4DXYzdwAAXB0nS6hLmwAdQDzACUScgDpACASAARhY2VmaW9zdbEuvC7ELsguzC7PLtQu2S5jAAABdXm2LrsudABlADuA/QD9QE9kAAFpecAuwy5yAGMAd2FLZG4AO4ClAKVAcgAA4DXYNt1jAHkAV2RwAGYAAOA12GrdYwByAADgNdjO3AABY23dLt8ueQBOZGwAO4D/AP9AAAVhY2RlZmhpb3N38y73Lv8uAi8MLxAvEy8YLx0vIi9jInV0ZQB6YQABYXn7Lv4u8iFvbn5hN2RvAHQAfGEAAWV0Bi8KL3QAcgDmAB8QYQC2Y3IAAOA12DfdYwB5ADZk5yJyYXJyAKDdIXAAZgAA4DXYa91jAHIAAOA12M/cAAFqbiYvKC8AoA0gagAAoAwg");
var BinTrieFlags;
(function(BinTrieFlags2) {
	BinTrieFlags2[BinTrieFlags2["VALUE_LENGTH"] = 49152] = "VALUE_LENGTH";
	BinTrieFlags2[BinTrieFlags2["FLAG13"] = 8192] = "FLAG13";
	BinTrieFlags2[BinTrieFlags2["BRANCH_LENGTH"] = 8064] = "BRANCH_LENGTH";
	BinTrieFlags2[BinTrieFlags2["JUMP_TABLE"] = 127] = "JUMP_TABLE";
})(BinTrieFlags || (BinTrieFlags = {}));
var CharCodes;
(function(CharCodes2) {
	CharCodes2[CharCodes2["NUM"] = 35] = "NUM";
	CharCodes2[CharCodes2["SEMI"] = 59] = "SEMI";
	CharCodes2[CharCodes2["EQUALS"] = 61] = "EQUALS";
	CharCodes2[CharCodes2["ZERO"] = 48] = "ZERO";
	CharCodes2[CharCodes2["NINE"] = 57] = "NINE";
	CharCodes2[CharCodes2["LOWER_A"] = 97] = "LOWER_A";
	CharCodes2[CharCodes2["LOWER_F"] = 102] = "LOWER_F";
	CharCodes2[CharCodes2["LOWER_X"] = 120] = "LOWER_X";
	CharCodes2[CharCodes2["LOWER_Z"] = 122] = "LOWER_Z";
	CharCodes2[CharCodes2["UPPER_A"] = 65] = "UPPER_A";
	CharCodes2[CharCodes2["UPPER_F"] = 70] = "UPPER_F";
	CharCodes2[CharCodes2["UPPER_Z"] = 90] = "UPPER_Z";
})(CharCodes || (CharCodes = {}));
var TO_LOWER_BIT = 32;
function isNumber(code3) {
	return code3 >= CharCodes.ZERO && code3 <= CharCodes.NINE;
}
function isHexadecimalCharacter(code3) {
	return code3 >= CharCodes.UPPER_A && code3 <= CharCodes.UPPER_F || code3 >= CharCodes.LOWER_A && code3 <= CharCodes.LOWER_F;
}
function isAsciiAlphaNumeric(code3) {
	return code3 >= CharCodes.UPPER_A && code3 <= CharCodes.UPPER_Z || code3 >= CharCodes.LOWER_A && code3 <= CharCodes.LOWER_Z || isNumber(code3);
}
function isEntityInAttributeInvalidEnd(code3) {
	return code3 === CharCodes.EQUALS || isAsciiAlphaNumeric(code3);
}
var EntityDecoderState;
(function(EntityDecoderState2) {
	EntityDecoderState2[EntityDecoderState2["EntityStart"] = 0] = "EntityStart";
	EntityDecoderState2[EntityDecoderState2["NumericStart"] = 1] = "NumericStart";
	EntityDecoderState2[EntityDecoderState2["NumericDecimal"] = 2] = "NumericDecimal";
	EntityDecoderState2[EntityDecoderState2["NumericHex"] = 3] = "NumericHex";
	EntityDecoderState2[EntityDecoderState2["NamedEntity"] = 4] = "NamedEntity";
})(EntityDecoderState || (EntityDecoderState = {}));
var DecodingMode;
(function(DecodingMode2) {
	DecodingMode2[DecodingMode2["Legacy"] = 0] = "Legacy";
	DecodingMode2[DecodingMode2["Strict"] = 1] = "Strict";
	DecodingMode2[DecodingMode2["Attribute"] = 2] = "Attribute";
})(DecodingMode || (DecodingMode = {}));
var EntityDecoder = class {
	decodeTree;
	emitCodePoint;
	errors;
	constructor(decodeTree, emitCodePoint, errors2) {
		this.decodeTree = decodeTree;
		this.emitCodePoint = emitCodePoint;
		this.errors = errors2;
	}
	/** The current state of the decoder. */
	state = EntityDecoderState.EntityStart;
	/** Characters that were consumed while parsing an entity. */
	consumed = 1;
	/**
	* The result of the entity.
	*
	* Either the result index of a numeric entity, or the codepoint of a
	* numeric entity.
	*/
	result = 0;
	/** The current index in the decode tree. */
	treeIndex = 0;
	/** The number of characters that were consumed in excess. */
	excess = 1;
	/** The mode in which the decoder is operating. */
	decodeMode = DecodingMode.Strict;
	/** The number of characters that have been consumed in the current run. */
	runConsumed = 0;
	/**
	* Resets the instance to make it reusable.
	* @param decodeMode Entity decoding mode to use.
	*/
	startEntity(decodeMode) {
		this.decodeMode = decodeMode;
		this.state = EntityDecoderState.EntityStart;
		this.result = 0;
		this.treeIndex = 0;
		this.excess = 1;
		this.consumed = 1;
		this.runConsumed = 0;
	}
	/**
	* Write an entity to the decoder. This can be called multiple times with partial entities.
	* If the entity is incomplete, the decoder will return -1.
	*
	* Mirrors the implementation of `getDecoder`, but with the ability to stop decoding if the
	* entity is incomplete, and resume when the next string is written.
	* @param input The string containing the entity (or a continuation of the entity).
	* @param offset The offset at which the entity begins. Should be 0 if this is not the first call.
	* @returns The number of characters that were consumed, or -1 if the entity is incomplete.
	*/
	write(input, offset) {
		switch (this.state) {
			case EntityDecoderState.EntityStart:
				if (input.charCodeAt(offset) === CharCodes.NUM) {
					this.state = EntityDecoderState.NumericStart;
					this.consumed += 1;
					return this.stateNumericStart(input, offset + 1);
				}
				this.state = EntityDecoderState.NamedEntity;
				return this.stateNamedEntity(input, offset);
			case EntityDecoderState.NumericStart: return this.stateNumericStart(input, offset);
			case EntityDecoderState.NumericDecimal: return this.stateNumericDecimal(input, offset);
			case EntityDecoderState.NumericHex: return this.stateNumericHex(input, offset);
			case EntityDecoderState.NamedEntity: return this.stateNamedEntity(input, offset);
		}
	}
	/**
	* Switches between the numeric decimal and hexadecimal states.
	*
	* Equivalent to the `Numeric character reference state` in the HTML spec.
	* @param input The string containing the entity (or a continuation of the entity).
	* @param offset The current offset.
	* @returns The number of characters that were consumed, or -1 if the entity is incomplete.
	*/
	stateNumericStart(input, offset) {
		if (offset >= input.length) return -1;
		if ((input.charCodeAt(offset) | TO_LOWER_BIT) === CharCodes.LOWER_X) {
			this.state = EntityDecoderState.NumericHex;
			this.consumed += 1;
			return this.stateNumericHex(input, offset + 1);
		}
		this.state = EntityDecoderState.NumericDecimal;
		return this.stateNumericDecimal(input, offset);
	}
	/**
	* Parses a hexadecimal numeric entity.
	*
	* Equivalent to the `Hexademical character reference state` in the HTML spec.
	* @param input The string containing the entity (or a continuation of the entity).
	* @param offset The current offset.
	* @returns The number of characters that were consumed, or -1 if the entity is incomplete.
	*/
	stateNumericHex(input, offset) {
		while (offset < input.length) {
			const char = input.charCodeAt(offset);
			if (isNumber(char) || isHexadecimalCharacter(char)) {
				const digit = char <= CharCodes.NINE ? char - CharCodes.ZERO : (char | TO_LOWER_BIT) - CharCodes.LOWER_A + 10;
				this.result = this.result * 16 + digit;
				this.consumed++;
				offset++;
			} else return this.emitNumericEntity(char, 3);
		}
		return -1;
	}
	/**
	* Parses a decimal numeric entity.
	*
	* Equivalent to the `Decimal character reference state` in the HTML spec.
	* @param input The string containing the entity (or a continuation of the entity).
	* @param offset The current offset.
	* @returns The number of characters that were consumed, or -1 if the entity is incomplete.
	*/
	stateNumericDecimal(input, offset) {
		while (offset < input.length) {
			const char = input.charCodeAt(offset);
			if (isNumber(char)) {
				this.result = this.result * 10 + (char - CharCodes.ZERO);
				this.consumed++;
				offset++;
			} else return this.emitNumericEntity(char, 2);
		}
		return -1;
	}
	/**
	* Validate and emit a numeric entity.
	*
	* Implements the logic from the `Hexademical character reference start
	* state` and `Numeric character reference end state` in the HTML spec.
	* @param lastCp The last code point of the entity. Used to see if the
	*               entity was terminated with a semicolon.
	* @param expectedLength The minimum number of characters that should be
	*                       consumed. Used to validate that at least one digit
	*                       was consumed.
	* @returns The number of characters that were consumed.
	*/
	emitNumericEntity(lastCp, expectedLength) {
		if (this.consumed <= expectedLength) {
			this.errors?.absenceOfDigitsInNumericCharacterReference(this.consumed);
			return 0;
		}
		if (lastCp === CharCodes.SEMI) this.consumed += 1;
		else if (this.decodeMode === DecodingMode.Strict) return 0;
		this.emitCodePoint(replaceCodePoint(this.result), this.consumed);
		if (this.errors) {
			if (lastCp !== CharCodes.SEMI) this.errors.missingSemicolonAfterCharacterReference();
			this.errors.validateNumericCharacterReference(this.result);
		}
		return this.consumed;
	}
	/**
	* Parses a named entity.
	*
	* Equivalent to the `Named character reference state` in the HTML spec.
	* @param input The string containing the entity (or a continuation of the entity).
	* @param offset The current offset.
	* @returns The number of characters that were consumed, or -1 if the entity is incomplete.
	*/
	stateNamedEntity(input, offset) {
		const { decodeTree } = this;
		let current = decodeTree[this.treeIndex];
		let valueLength = (current & BinTrieFlags.VALUE_LENGTH) >> 14;
		while (offset < input.length) {
			if (valueLength === 0 && (current & BinTrieFlags.FLAG13) !== 0) {
				const runLength = (current & BinTrieFlags.BRANCH_LENGTH) >> 7;
				if (this.runConsumed === 0) {
					const firstChar = current & BinTrieFlags.JUMP_TABLE;
					if (input.charCodeAt(offset) !== firstChar) return this.result === 0 ? 0 : this.emitNotTerminatedNamedEntity();
					offset++;
					this.excess++;
					this.runConsumed++;
				}
				while (this.runConsumed < runLength) {
					if (offset >= input.length) return -1;
					const charIndexInPacked = this.runConsumed - 1;
					const packedWord = decodeTree[this.treeIndex + 1 + (charIndexInPacked >> 1)];
					const expectedChar = charIndexInPacked % 2 === 0 ? packedWord & 255 : packedWord >> 8 & 255;
					if (input.charCodeAt(offset) !== expectedChar) {
						this.runConsumed = 0;
						return this.result === 0 ? 0 : this.emitNotTerminatedNamedEntity();
					}
					offset++;
					this.excess++;
					this.runConsumed++;
				}
				this.runConsumed = 0;
				this.treeIndex += 1 + (runLength >> 1);
				current = decodeTree[this.treeIndex];
				valueLength = (current & BinTrieFlags.VALUE_LENGTH) >> 14;
			}
			if (offset >= input.length) break;
			const char = input.charCodeAt(offset);
			if (char === CharCodes.SEMI && valueLength !== 0 && (current & BinTrieFlags.FLAG13) !== 0) return this.emitNamedEntityData(this.treeIndex, valueLength, this.consumed + this.excess);
			this.treeIndex = determineBranch(decodeTree, current, this.treeIndex + Math.max(1, valueLength), char);
			if (this.treeIndex < 0) return this.result === 0 || this.decodeMode === DecodingMode.Attribute && (valueLength === 0 || isEntityInAttributeInvalidEnd(char)) ? 0 : this.emitNotTerminatedNamedEntity();
			current = decodeTree[this.treeIndex];
			valueLength = (current & BinTrieFlags.VALUE_LENGTH) >> 14;
			if (valueLength !== 0) {
				if (char === CharCodes.SEMI) return this.emitNamedEntityData(this.treeIndex, valueLength, this.consumed + this.excess);
				if (this.decodeMode !== DecodingMode.Strict && (current & BinTrieFlags.FLAG13) === 0) {
					this.result = this.treeIndex;
					this.consumed += this.excess;
					this.excess = 0;
				}
			}
			offset++;
			this.excess++;
		}
		return -1;
	}
	/**
	* Emit a named entity that was not terminated with a semicolon.
	* @returns The number of characters consumed.
	*/
	emitNotTerminatedNamedEntity() {
		const { result, decodeTree } = this;
		const valueLength = (decodeTree[result] & BinTrieFlags.VALUE_LENGTH) >> 14;
		this.emitNamedEntityData(result, valueLength, this.consumed);
		this.errors?.missingSemicolonAfterCharacterReference();
		return this.consumed;
	}
	/**
	* Emit a named entity.
	* @param result The index of the entity in the decode tree.
	* @param valueLength The number of bytes in the entity.
	* @param consumed The number of characters consumed.
	* @returns The number of characters consumed.
	*/
	emitNamedEntityData(result, valueLength, consumed) {
		const { decodeTree } = this;
		this.emitCodePoint(valueLength === 1 ? decodeTree[result] & ~(BinTrieFlags.VALUE_LENGTH | BinTrieFlags.FLAG13) : decodeTree[result + 1], consumed);
		if (valueLength === 3) this.emitCodePoint(decodeTree[result + 2], consumed);
		return consumed;
	}
	/**
	* Signal to the parser that the end of the input was reached.
	*
	* Remaining data will be emitted and relevant errors will be produced.
	* @returns The number of characters consumed.
	*/
	end() {
		switch (this.state) {
			case EntityDecoderState.NamedEntity: return this.result !== 0 && (this.decodeMode !== DecodingMode.Attribute || this.result === this.treeIndex) ? this.emitNotTerminatedNamedEntity() : 0;
			case EntityDecoderState.NumericDecimal: return this.emitNumericEntity(0, 2);
			case EntityDecoderState.NumericHex: return this.emitNumericEntity(0, 3);
			case EntityDecoderState.NumericStart:
				this.errors?.absenceOfDigitsInNumericCharacterReference(this.consumed);
				return 0;
			case EntityDecoderState.EntityStart: return 0;
		}
	}
};
function getDecoder(decodeTree) {
	let returnValue = "";
	const decoder = new EntityDecoder(decodeTree, (data) => returnValue += String.fromCodePoint(data));
	return function decodeWithTrie(input, decodeMode) {
		let lastIndex = 0;
		let offset = 0;
		while ((offset = input.indexOf("&", offset)) >= 0) {
			returnValue += input.slice(lastIndex, offset);
			decoder.startEntity(decodeMode);
			const length = decoder.write(input, offset + 1);
			if (length < 0) {
				lastIndex = offset + decoder.end();
				break;
			}
			lastIndex = offset + length;
			offset = length === 0 ? lastIndex + 1 : lastIndex;
		}
		const result = returnValue + input.slice(lastIndex);
		returnValue = "";
		return result;
	};
}
function determineBranch(decodeTree, current, nodeIndex, char) {
	const branchCount = (current & BinTrieFlags.BRANCH_LENGTH) >> 7;
	const jumpOffset = current & BinTrieFlags.JUMP_TABLE;
	if (branchCount === 0) return jumpOffset !== 0 && char === jumpOffset ? nodeIndex : -1;
	if (jumpOffset) {
		const value = char - jumpOffset;
		return value < 0 || value >= branchCount ? -1 : decodeTree[nodeIndex + value] - 1;
	}
	const packedKeySlots = branchCount + 1 >> 1;
	let lo = 0;
	let hi = branchCount - 1;
	while (lo <= hi) {
		const mid = lo + hi >>> 1;
		const midKey = decodeTree[nodeIndex + (mid >> 1)] >> (mid & 1) * 8 & 255;
		if (midKey < char) lo = mid + 1;
		else if (midKey > char) hi = mid - 1;
		else return decodeTree[nodeIndex + packedKeySlots + mid];
	}
	return -1;
}
var htmlDecoder = /* @__PURE__ */ getDecoder(htmlDecodeTree);
function decodeHTMLStrict(htmlString) {
	return htmlDecoder(htmlString, DecodingMode.Strict);
}
var EntityLevel;
(function(EntityLevel2) {
	EntityLevel2[EntityLevel2["XML"] = 0] = "XML";
	EntityLevel2[EntityLevel2["HTML"] = 1] = "HTML";
})(EntityLevel || (EntityLevel = {}));
var EncodingMode;
(function(EncodingMode2) {
	EncodingMode2[EncodingMode2["UTF8"] = 0] = "UTF8";
	EncodingMode2[EncodingMode2["ASCII"] = 1] = "ASCII";
	EncodingMode2[EncodingMode2["Extensive"] = 2] = "Extensive";
	EncodingMode2[EncodingMode2["Attribute"] = 3] = "Attribute";
	EncodingMode2[EncodingMode2["Text"] = 4] = "Text";
})(EncodingMode || (EncodingMode = {}));
var REBuilder = class {
	src_Any = Any.source;
	src_Cc = Cc.source;
	src_Z = Z.source;
	src_P = P.source;
	src_ZPCc = [
		this.src_Z,
		this.src_P,
		this.src_Cc
	].join("|");
	src_ZCc = [this.src_Z, this.src_Cc].join("|");
	cache = {};
	opts = {
		maxLength: 1e4,
		urlAuth: false,
		schema_names: []
	};
	constructor(opts = {}) {
		this.opts = {
			...this.opts,
			...opts
		};
	}
	set(opts = {}) {
		this.opts = {
			...this.opts,
			...opts
		};
		this.cache = {};
		return this;
	}
	escapeRE(str) {
		return str.replace(/[.?*+^$[\]\\(){}|-]/g, "\\$&");
	}
	nestedPairRE(open, close, depth = 4) {
		const openRE = this.escapeRE(open);
		const closeRE = this.escapeRE(close);
		const atom = `(?:(?!${this.src_ZCc}|${openRE}|${closeRE}).)`;
		let pair = `${openRE}${atom}{0,1000}${closeRE}`;
		for (let level = 2; level <= depth; level++) pair = `${openRE}(?:${atom}|${pair}){0,1000}${closeRE}`;
		return pair;
	}
	get_text_separators() {
		return this.cache.text_separators ??= /[><\uff5c]/;
	}
	get_pseudo_letter() {
		return this.cache.src_pseudo_letter ??= new RegExp(`(?:(?!${this.get_text_separators().source}|${this.src_ZPCc})${this.src_Any})`);
	}
	get_ipv4_addr() {
		return this.cache.src_ip4 ??= /* @__PURE__ */ new RegExp("(?:(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9][0-9]|[0-9])[.]){3}(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9][0-9]|[0-9])");
	}
	get_ipv6_addr() {
		const h16 = "[0-9A-Fa-f]{1,4}";
		const ls32 = `(?:(?:${h16}:${h16})|${this.get_ipv4_addr().source})`;
		return this.cache.src_ip6_addr ??= new RegExp(`(?:(?:${h16}:){6}${ls32}|::(?:${h16}:){5}${ls32}|(?:${h16})?::(?:${h16}:){4}${ls32}|(?:(?:${h16}:){0,1}${h16})?::(?:${h16}:){3}${ls32}|(?:(?:${h16}:){0,2}${h16})?::(?:${h16}:){2}${ls32}|(?:(?:${h16}:){0,3}${h16})?::${h16}:${ls32}|(?:(?:${h16}:){0,4}${h16})?::${ls32}|(?:(?:${h16}:){0,5}${h16})?::${h16}|(?:(?:${h16}:){0,6}${h16})?::)`);
	}
	get_ipv6_url_host() {
		return this.cache.src_ip6_host ??= new RegExp(`\\[${this.get_ipv6_addr().source}\\]`);
	}
	get_ipv6_mail_host() {
		return this.cache.src_ipv6_mail_host ??= new RegExp(`\\[IPv6:${this.get_ipv6_addr().source}\\]`);
	}
	get_auth() {
		return this.cache.src_auth ??= new RegExp(`(?:(?:(?!${this.src_ZCc}|[@/\\[\\]()]).){1,50}@)?`);
	}
	get_port() {
		return this.cache.src_port ??= /* @__PURE__ */ new RegExp("(?::(?:6(?:[0-4]\\d{3}|5(?:[0-4]\\d{2}|5(?:[0-2]\\d|3[0-5])))|[1-5]?\\d{1,4}))?");
	}
	get_host_terminator() {
		return this.cache.src_host_terminator ??= new RegExp(`(?=$|${this.get_text_separators().source}|${this.src_ZPCc})(?!${this.opts["---"] ? "-(?!--)|" : "-|"}_|:\\d|\\.-|\\.(?!$|${this.src_ZPCc}))`);
	}
	get_path_terminator() {
		return this.cache.src_path_terminator ??= new RegExp(`${this.src_ZPCc}|${this.get_text_separators().source}`);
	}
	get_path() {
		return this.cache.src_path ??= new RegExp(`(?:[/?#](?:${this.nestedPairRE("[", "]")}|${this.nestedPairRE("(", ")")}|${this.nestedPairRE("{", "}")}|\\"(?:(?!${this.src_ZCc}|["]).){1,100}\\"|\\'(?:(?!${this.src_ZCc}|[']).){1,100}\\'|\\'(?=${this.get_pseudo_letter().source}|[-])|\\.{2,20}[:]?[a-zA-Z0-9%/&]|\\.(?!${this.src_ZCc}|[.]|$)|` + (this.opts["---"] ? "\\-(?!--(?:[^-]|$))(?:-{0,19})|" : "\\-{1,20}|") + `,(?!${this.src_ZCc}|$)|;(?!${this.src_ZCc}|$)|\\!{1,20}(?!${this.src_ZCc}|[!]|$)|\\?(?!${this.src_ZCc}|[?]|$)|` + this.get_path_extra().source + `[\\\\/:%@#&=_~*]|(?!${this.get_path_terminator().source}).){1,${this.opts.maxLength}}|\\/)?`);
	}
	get_mail_name() {
		return this.cache.src_mail_name ??= /* @__PURE__ */ new RegExp("[-!#$%&'*+/=?^_`{|}~a-zA-Z0-9](?:[-!#$%&'*+/=?^_`{|}~a-zA-Z0-9]|[.](?=[-!#$%&'*+/=?^_`{|}~a-zA-Z0-9])){0,63}");
	}
	get_xn() {
		return this.cache.src_xn ??= /* @__PURE__ */ new RegExp("xn--[a-z0-9\\-]{1,59}");
	}
	get_tld() {
		if (this.cache.tld) return this.cache.tld;
		const tlds_src = [...new Set(this.opts.tlds || [])].sort().reverse().join("|");
		this.cache.tld = new RegExp(`${tlds_src || "$#none#$"}|${this.get_xn().source}`);
		return this.cache.tld;
	}
	get_domain_root() {
		return this.cache.src_domain_root ??= new RegExp("(?:" + this.get_xn().source + `|${this.get_pseudo_letter().source}{1,63})`);
	}
	get_domain() {
		return this.cache.src_domain ??= new RegExp("(?:" + this.get_xn().source + `|(?:${this.get_pseudo_letter().source})|(?:${this.get_pseudo_letter().source}(?:-|${this.get_pseudo_letter().source}){0,61}${this.get_pseudo_letter().source}))`);
	}
	get_url_host_port() {
		return this.cache.url_host_port ??= new RegExp("(?:" + this.get_ipv6_url_host().source + `|(?:(?:(?:${this.get_domain().source})\\.){0,10}${this.get_domain().source}))` + this.get_port().source + this.get_host_terminator().source);
	}
	get_fuzzy_url_host_port() {
		return this.cache.fuzzy_url_host_port ??= new RegExp("(?:" + (this.opts.fuzzyIP ? this.get_ipv4_addr().source + "|" : "") + `(?:(?:(?:${this.get_domain().source})\\.){1,10}(?:${this.get_tld().source})))` + this.get_host_terminator().source);
	}
	get_mail_host() {
		return this.cache.src_mail_host ??= new RegExp("(?:" + this.get_ipv6_mail_host().source + `|(?:(?:(?:${this.get_domain().source})\\.){0,4}${this.get_domain().source}))` + this.get_host_terminator().source);
	}
	get_fuzzy_mail_host() {
		return this.cache.src_fuzzy_mail_host ??= new RegExp("(?:" + this.get_ipv6_mail_host().source + `|(?:(?:(?:${this.get_domain().source})[.]){1,4}${this.get_domain_root().source}))` + this.get_host_terminator().source);
	}
	get_path_extra() {
		return this.cache.src_path_extra ??= /* @__PURE__ */ new RegExp("");
	}
	get_fuzzy_mail_host_search() {
		return this.cache.mail_fuzzy_host_search ??= new RegExp(`@${this.get_fuzzy_mail_host().source}`, "ig");
	}
	get_fuzzy_link_search() {
		return this.cache.link_fuzzy_search ??= new RegExp(`(^|(?![.:/\\-_@])(?:[$+<=>^\`|\uFF5C]|${this.src_ZPCc}))(?:(?![$+<=>^\`|\uFF5C])${this.get_fuzzy_url_host_port().source}${this.get_path().source})`, "ig");
	}
	get_http_validator() {
		return this.cache.http_validator ??= new RegExp("\\/\\/" + (this.opts.urlAuth ? this.get_auth().source : "") + this.get_url_host_port().source + this.get_path().source, "iy");
	}
	get_relative_proto_validator() {
		return this.cache.relative_proto_validator ??= new RegExp((this.opts.urlAuth ? this.get_auth().source : "") + `(?:localhost|${this.get_ipv6_url_host().source}|(?:(?:${this.get_domain().source})[.]){1,10}${this.get_domain_root().source})` + this.get_port().source + this.get_host_terminator().source + this.get_path().source, "iy");
	}
	get_mail_name_validator() {
		return this.cache.mail_name_validator ??= new RegExp(`(?:^|${this.get_text_separators().source}|"|\\(|${this.src_ZCc})(${this.get_mail_name().source})$`);
	}
	get_mailto_validator() {
		return this.cache.mailto_validator ??= new RegExp(`${this.get_mail_name().source}@${this.get_mail_host().source}`, "iy");
	}
	get_schema_names() {
		return this.cache.schema_names ??= new RegExp((this.opts.schema_names || []).map((name) => this.escapeRE(name)).join("|"));
	}
	get_schema_search() {
		return this.cache.schema_search ??= new RegExp(`(^|(?!_)(?:[><\uFF5C]|${this.src_ZPCc}))(${this.get_schema_names().source})`, "ig");
	}
	get_schema_at_start() {
		return this.cache.schema_at_start ??= new RegExp(`^${this.get_schema_search().source}`, "i");
	}
};
var web_schema = {
	validate: (text3, pos, self) => {
		const re = self.re.get_http_validator();
		re.lastIndex = pos;
		const m = re.exec(text3);
		return m ? m[0].length : 0;
	},
	normalize: (match, self) => self.normalize(match)
};
var defaultSchemas = {
	"http:": web_schema,
	"https:": web_schema,
	"ftp:": web_schema,
	"//": {
		validate: function(text3, pos, self) {
			const re = self.re.get_relative_proto_validator();
			re.lastIndex = pos;
			const m = re.exec(text3);
			if (m) {
				if (pos >= 3 && text3[pos - 3] === ":") return 0;
				if (pos >= 3 && text3[pos - 3] === "/") return 0;
				return m[0].length;
			}
			return 0;
		},
		normalize: (match, self) => self.normalize(match)
	},
	"mailto:": {
		validate: function(text3, pos, self) {
			const re = self.re.get_mailto_validator();
			re.lastIndex = pos;
			const m = re.exec(text3);
			return m ? m[0].length : 0;
		},
		normalize: (match, self) => self.normalize(match)
	}
};
var tlds_2ch = "a:cdefgilmnoqrstuwxz|b:abdefghijmnorstvwyz|c:acdfghiklmnoruvwxyz|d:ejkmoz|e:cegrstu|f:ijkmor|g:abdefghilmnpqrstuwy|h:kmnrtu|i:delmnoqrst|j:emop|k:eghimnprwyz|l:abcikrstuvy|m:acdeghklmnopqrstuvwxyz|n:acefgilopruz|o:m|p:aefghklmnrstwy|q:a|r:eosuw|s:abcdeghijklmnortuvxyz|t:cdfghjklmnortvwz|u:agksyz|v:aceginu|w:fs|y:et|z:amw";
var tlds_default = "biz|com|edu|gov|net|org|pro|web|xxx|aero|asia|coop|info|museum|name|shop|рф";
function unpackTlds() {
	const result = tlds_default.split("|");
	tlds_2ch.split("|").forEach((item2) => {
		const sep = item2.indexOf(":");
		const prefix = item2.slice(0, sep);
		for (const suffix of item2.slice(sep + 1)) result.push(prefix + suffix);
	});
	return result;
}
var defaultOptions = {
	fuzzyLink: false,
	fuzzyEmail: true,
	fuzzyIP: false,
	"---": false,
	tlds: unpackTlds(),
	urlAuth: false,
	maxLength: 1e4
};
var Match = class {
	/** Prefix (protocol) for matched string. Empty for fuzzy links. */
	schema;
	/** First position of matched string. */
	index;
	/** Next position after matched string. */
	lastIndex;
	/** Matched string. */
	raw;
	/** Normalized text of matched string. */
	text;
	/** Normalized URL of matched string. */
	url;
	constructor(text3, schema, index, lastIndex) {
		const raw = text3.slice(index, lastIndex);
		this.schema = schema.toLowerCase();
		this.index = index;
		this.lastIndex = lastIndex;
		this.raw = raw;
		this.text = raw;
		this.url = raw;
	}
};
var LinkifyIt = class {
	__opts__;
	__schemas__;
	re;
	/**
	* Creates new linkifier instance.
	*
	* By default understands:
	*
	* - `http(s)://...` , `ftp://...`, `mailto:...` & `//...` links
	* - "fuzzy" emails (foo@bar.com).
	*
	* See {@link LinkifyConstructorOptions} for available options.
	*
	* @param options Recognition options.
	*
	* @example
	* ```javascript
	* import { LinkifyIt } from 'linkify-it'
	*
	* const linkify = new LinkifyIt({ fuzzyLink: true })
	*
	* linkify
	*   .tlds(require('tlds'))       // Reload with full TLD list
	*   .tlds('onion', true)         // Add unofficial `.onion` domain
	*   .add('ftp:', null)           // Disable `ftp:` protocol
	*   .set({ fuzzyIP: true })      // Enable IPs in fuzzy links
	*
	* console.log(linkify.test('Site github.com!')) // true
	* console.log(linkify.match('Site github.com!'))
	* ```
	*/
	constructor(options = {}) {
		const { rebuilder, ...linkifyOptions } = options;
		this.__opts__ = {
			...defaultOptions,
			...linkifyOptions
		};
		this.__schemas__ = { ...defaultSchemas };
		this.re = rebuilder || new REBuilder();
		this.re.set({
			...this.__opts__,
			schema_names: Object.keys(this.__schemas__)
		});
	}
	/**
	* Add new rule definition.
	*
	* `schema` is a link prefix (usually, protocol name with `:` at the end,
	* `skype:` for example). `linkify-it` makes sure that prefix is not
	* preceded with alphanumeric char and symbols. Only whitespaces and
	* punctuation allowed.
	*
	* `definition` is a rule to check tail after link prefix. To disable an
	* existing rule, pass `null`.
	*
	* @param schema Rule name (fixed pattern prefix).
	* @param definition Schema definition, or `null` to disable the rule.
	*
	* See [twitter mentions example](https://github.com/markdown-it/linkify-it/blob/master/examples/twitter.mjs).
	*/
	add(schema, definition = null) {
		if (!definition) delete this.__schemas__[schema];
		else {
			const def = {
				normalize: (match, self) => self.normalize(match),
				...definition
			};
			this.__schemas__[schema] = def;
		}
		this.re.set({
			...this.__opts__,
			schema_names: Object.keys(this.__schemas__)
		});
		return this;
	}
	/**
	* Set recognition options for links without schema.
	*
	* @param options Recognition options.
	*/
	set(options = {}) {
		this.__opts__ = {
			...this.__opts__,
			...options
		};
		this.re.set({
			...this.__opts__,
			schema_names: Object.keys(this.__schemas__)
		});
		return this;
	}
	/**
	* Searches linkifiable pattern and returns `true` on success or `false` on fail.
	*
	* @param text Text to scan.
	*/
	test(text3) {
		if (!text3.length) return false;
		let m, re;
		re = this.re.get_schema_search();
		re.lastIndex = 0;
		while ((m = re.exec(text3)) !== null) if (this.testSchemaAt(text3, m[2], re.lastIndex)) return true;
		if (this.__opts__.fuzzyLink && this.__schemas__["http:"]) {
			re = this.re.get_fuzzy_link_search();
			re.lastIndex = 0;
			if (re.exec(text3) !== null) return true;
		}
		if (this.__opts__.fuzzyEmail && this.__schemas__["mailto:"]) {
			if (text3.indexOf("@") >= 0) {
				const mailHostRe = this.re.get_fuzzy_mail_host_search();
				const mailNameRe = this.re.get_mail_name_validator();
				mailHostRe.lastIndex = 0;
				while ((m = mailHostRe.exec(text3)) !== null) {
					const name = text3.slice(Math.max(0, m.index - 65), m.index);
					if (mailNameRe.test(name)) return true;
				}
			}
		}
		return false;
	}
	/**
	* Similar to {@link LinkifyIt.test} but checks only specific protocol tail exactly
	* at given position. Returns length of found pattern (0 on fail).
	*
	* @param text Text to scan.
	* @param schema Rule (schema) name.
	* @param pos Text offset to check from.
	*/
	testSchemaAt(text3, schema, pos) {
		if (!this.__schemas__[schema.toLowerCase()]) return 0;
		return this.__schemas__[schema.toLowerCase()].validate(text3.slice(0, pos + this.__opts__.maxLength), pos, this);
	}
	/**
	* Returns array of found link descriptions or `null` on fail. We strongly
	* recommend to use {@link LinkifyIt.test} first, for best speed.
	*
	* @param text Text to scan.
	*/
	match(text3) {
		const result = [];
		const schemaRe = this.re.get_schema_search();
		let fuzzyLinkRe;
		let mailHostRe;
		let mailNameRe;
		let fuzzyLinkCandidate;
		let fuzzyEmailCandidate;
		let schemaPrefix;
		let schemaDone = false;
		let fuzzyLinkDone = false;
		let fuzzyEmailDone = false;
		let pos = 0;
		if (!text3.length) return null;
		schemaRe.lastIndex = 0;
		if (this.__opts__.fuzzyLink && this.__schemas__["http:"]) {
			fuzzyLinkRe = this.re.get_fuzzy_link_search();
			fuzzyLinkRe.lastIndex = 0;
		}
		if (this.__opts__.fuzzyEmail && this.__schemas__["mailto:"]) {
			mailHostRe = this.re.get_fuzzy_mail_host_search();
			mailHostRe.lastIndex = 0;
			mailNameRe = this.re.get_mail_name_validator();
		}
		for (;;) {
			const scanFrom = Math.max(pos - 1, 0);
			if (mailHostRe && mailNameRe && !fuzzyEmailDone && (!fuzzyEmailCandidate || fuzzyEmailCandidate.index < pos)) {
				if (mailHostRe.lastIndex < scanFrom) mailHostRe.lastIndex = scanFrom;
				for (;;) {
					const m = mailHostRe.exec(text3);
					if (!m) {
						fuzzyEmailDone = true;
						fuzzyEmailCandidate = void 0;
						break;
					}
					const name = mailNameRe.exec(text3.slice(Math.max(0, m.index - 65), m.index));
					if (!name) continue;
					fuzzyEmailCandidate = {
						schema: "mailto:",
						index: m.index - name[1].length,
						lastIndex: m.index + m[0].length
					};
					if (fuzzyEmailCandidate.index >= pos) break;
					if (mailHostRe.lastIndex < scanFrom) mailHostRe.lastIndex = scanFrom;
				}
			}
			if (fuzzyLinkRe && !fuzzyLinkDone && (!fuzzyLinkCandidate || fuzzyLinkCandidate.index < pos)) {
				if (fuzzyLinkRe.lastIndex < scanFrom) fuzzyLinkRe.lastIndex = scanFrom;
				for (;;) {
					const m = fuzzyLinkRe.exec(text3);
					if (!m) {
						fuzzyLinkDone = true;
						fuzzyLinkCandidate = void 0;
						break;
					}
					fuzzyLinkCandidate = {
						schema: "",
						index: m.index + m[1].length,
						lastIndex: m.index + m[0].length
					};
					if (fuzzyLinkCandidate.index >= pos) break;
					if (fuzzyLinkRe.lastIndex < scanFrom) fuzzyLinkRe.lastIndex = scanFrom;
				}
			}
			let fuzzyCandidate = fuzzyEmailCandidate;
			if (!fuzzyCandidate || fuzzyLinkCandidate && (fuzzyLinkCandidate.index < fuzzyCandidate.index || fuzzyLinkCandidate.index === fuzzyCandidate.index && fuzzyLinkCandidate.lastIndex > fuzzyCandidate.lastIndex)) fuzzyCandidate = fuzzyLinkCandidate;
			let schemaCandidate;
			if (!schemaDone) for (;;) {
				if (!schemaPrefix) {
					if (schemaRe.lastIndex < scanFrom) schemaRe.lastIndex = scanFrom;
					const m = schemaRe.exec(text3);
					if (!m) {
						schemaDone = true;
						break;
					}
					schemaPrefix = {
						schema: m[2],
						index: m.index + m[1].length,
						lastIndex: m.index + m[0].length
					};
				}
				if (schemaPrefix.index < pos) {
					schemaPrefix = void 0;
					continue;
				}
				if (fuzzyCandidate && schemaPrefix.index > fuzzyCandidate.index) break;
				const prefix = schemaPrefix;
				schemaPrefix = void 0;
				const len = this.testSchemaAt(text3, prefix.schema, prefix.lastIndex);
				if (len) {
					schemaCandidate = {
						schema: prefix.schema,
						index: prefix.index,
						lastIndex: prefix.lastIndex + len
					};
					break;
				}
			}
			let candidate = schemaCandidate;
			if (!candidate || fuzzyEmailCandidate && (fuzzyEmailCandidate.index < candidate.index || fuzzyEmailCandidate.index === candidate.index && fuzzyEmailCandidate.lastIndex > candidate.lastIndex)) candidate = fuzzyEmailCandidate;
			if (!candidate || fuzzyLinkCandidate && (fuzzyLinkCandidate.index < candidate.index || fuzzyLinkCandidate.index === candidate.index && fuzzyLinkCandidate.lastIndex > candidate.lastIndex)) candidate = fuzzyLinkCandidate;
			if (!candidate) break;
			if (candidate === fuzzyEmailCandidate) fuzzyEmailCandidate = void 0;
			else if (candidate === fuzzyLinkCandidate) fuzzyLinkCandidate = void 0;
			const match = new Match(text3, candidate.schema, candidate.index, candidate.lastIndex);
			if (match.schema) this.__schemas__[match.schema].normalize(match, this);
			else this.normalize(match);
			result.push(match);
			pos = candidate.lastIndex;
		}
		if (result.length) return result;
		return null;
	}
	/**
	* Returns fully-formed (not fuzzy) link if it starts at the beginning
	* of the string, and null otherwise.
	*
	* @param text Text to scan.
	*/
	matchAtStart(text3) {
		if (!text3.length) return null;
		const m = this.re.get_schema_at_start().exec(text3);
		if (!m) return null;
		const len = this.testSchemaAt(text3, m[2], m[0].length);
		if (!len) return null;
		const match = new Match(text3, m[2], m.index + m[1].length, m.index + m[0].length + len);
		this.__schemas__[match.schema].normalize(match, this);
		return match;
	}
	/**
	* Load (or merge) new TLDs list. Those are used for fuzzy links (without
	* prefix) to avoid false positives. By default this algorithm is used:
	*
	* - hostname with any 2-letter root zones are ok.
	* - biz|com|edu|gov|net|org|pro|web|xxx|aero|asia|coop|info|museum|name|shop|рф
	*   are ok.
	* - encoded (`xn--...`) root zones are ok.
	*
	* If list is replaced, then exact match for 2-chars root zones will be checked.
	*
	* @param list List of TLDs.
	* @param keepOld Merge with current list if `true` (`false` by default).
	*/
	tlds(list3, keepOld = false) {
		list3 = Array.isArray(list3) ? list3 : [list3];
		if (!keepOld) this.__opts__.tlds = list3;
		else this.__opts__.tlds = this.__opts__.tlds.concat(list3);
		this.re.set({
			...this.__opts__,
			schema_names: Object.keys(this.__schemas__)
		});
		return this;
	}
	/**
	* Default normalizer (if schema does not define its own).
	*
	* @param match Match to normalize.
	*/
	normalize(match) {
		if (!match.schema) match.url = `http://${match.url}`;
		if (match.schema === "mailto:" && !/^mailto:/i.test(match.url)) match.url = `mailto:${match.url}`;
	}
};
var maxInt = 0x7fffffff;
var base = 36;
var tMin = 1;
var tMax = 26;
var skew = 38;
var damp = 700;
var initialBias = 72;
var initialN = 128;
var delimiter = "-";
var regexPunycode = /^xn--/;
var regexNonASCII = /[^\0-\x7F]/;
var regexSeparators = /[\x2E\u3002\uFF0E\uFF61]/g;
var errors = {
	"overflow": "Overflow: input needs wider integers to process",
	"not-basic": "Illegal input >= 0x80 (not a basic code point)",
	"invalid-input": "Invalid input"
};
var baseMinusTMin = base - tMin;
var floor = Math.floor;
var stringFromCharCode = String.fromCharCode;
function error(type) {
	throw new RangeError(errors[type]);
}
function map(array, callback) {
	const result = [];
	let length = array.length;
	while (length--) result[length] = callback(array[length]);
	return result;
}
function mapDomain(domain, callback) {
	const parts = domain.split("@");
	let result = "";
	if (parts.length > 1) {
		result = parts[0] + "@";
		domain = parts[1];
	}
	domain = domain.replace(regexSeparators, ".");
	const encoded = map(domain.split("."), callback).join(".");
	return result + encoded;
}
function ucs2decode(string) {
	const output = [];
	let counter = 0;
	const length = string.length;
	while (counter < length) {
		const value = string.charCodeAt(counter++);
		if (value >= 55296 && value <= 56319 && counter < length) {
			const extra = string.charCodeAt(counter++);
			if ((extra & 64512) == 56320) output.push(((value & 1023) << 10) + (extra & 1023) + 65536);
			else {
				output.push(value);
				counter--;
			}
		} else output.push(value);
	}
	return output;
}
var ucs2encode = (codePoints) => String.fromCodePoint(...codePoints);
var basicToDigit = function(codePoint) {
	if (codePoint >= 48 && codePoint < 58) return 26 + (codePoint - 48);
	if (codePoint >= 65 && codePoint < 91) return codePoint - 65;
	if (codePoint >= 97 && codePoint < 123) return codePoint - 97;
	return base;
};
var digitToBasic = function(digit, flag) {
	return digit + 22 + 75 * (digit < 26) - ((flag != 0) << 5);
};
var adapt = function(delta, numPoints, firstTime) {
	let k = 0;
	delta = firstTime ? floor(delta / damp) : delta >> 1;
	delta += floor(delta / numPoints);
	for (; delta > baseMinusTMin * tMax >> 1; k += base) delta = floor(delta / baseMinusTMin);
	return floor(k + (baseMinusTMin + 1) * delta / (delta + skew));
};
var decode2 = function(input) {
	const output = [];
	const inputLength = input.length;
	let i = 0;
	let n = initialN;
	let bias = initialBias;
	let basic = input.lastIndexOf(delimiter);
	if (basic < 0) basic = 0;
	for (let j = 0; j < basic; ++j) {
		if (input.charCodeAt(j) >= 128) error("not-basic");
		output.push(input.charCodeAt(j));
	}
	for (let index = basic > 0 ? basic + 1 : 0; index < inputLength;) {
		const oldi = i;
		for (let w = 1, k = base;; k += base) {
			if (index >= inputLength) error("invalid-input");
			const digit = basicToDigit(input.charCodeAt(index++));
			if (digit >= base) error("invalid-input");
			if (digit > floor((maxInt - i) / w)) error("overflow");
			i += digit * w;
			const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
			if (digit < t) break;
			const baseMinusT = base - t;
			if (w > floor(maxInt / baseMinusT)) error("overflow");
			w *= baseMinusT;
		}
		const out = output.length + 1;
		bias = adapt(i - oldi, out, oldi == 0);
		if (floor(i / out) > maxInt - n) error("overflow");
		n += floor(i / out);
		i %= out;
		output.splice(i++, 0, n);
	}
	return String.fromCodePoint(...output);
};
var encode2 = function(input) {
	const output = [];
	input = ucs2decode(input);
	const inputLength = input.length;
	let n = initialN;
	let delta = 0;
	let bias = initialBias;
	for (const currentValue of input) if (currentValue < 128) output.push(stringFromCharCode(currentValue));
	const basicLength = output.length;
	let handledCPCount = basicLength;
	if (basicLength) output.push(delimiter);
	while (handledCPCount < inputLength) {
		let m = maxInt;
		for (const currentValue of input) if (currentValue >= n && currentValue < m) m = currentValue;
		const handledCPCountPlusOne = handledCPCount + 1;
		if (m - n > floor((maxInt - delta) / handledCPCountPlusOne)) error("overflow");
		delta += (m - n) * handledCPCountPlusOne;
		n = m;
		for (const currentValue of input) {
			if (currentValue < n && ++delta > maxInt) error("overflow");
			if (currentValue === n) {
				let q = delta;
				for (let k = base;; k += base) {
					const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
					if (q < t) break;
					const qMinusT = q - t;
					const baseMinusT = base - t;
					output.push(stringFromCharCode(digitToBasic(t + qMinusT % baseMinusT, 0)));
					q = floor(qMinusT / baseMinusT);
				}
				output.push(stringFromCharCode(digitToBasic(q, 0)));
				bias = adapt(delta, handledCPCountPlusOne, handledCPCount === basicLength);
				delta = 0;
				++handledCPCount;
			}
		}
		++delta;
		++n;
	}
	return output.join("");
};
var toUnicode = function(input) {
	return mapDomain(input, function(string) {
		return regexPunycode.test(string) ? decode2(string.slice(4).toLowerCase()) : string;
	});
};
var toASCII = function(input) {
	return mapDomain(input, function(string) {
		return regexNonASCII.test(string) ? "xn--" + encode2(string) : string;
	});
};
var punycode_es6_default = {
	/**
	* A string representing the current Punycode.js version number.
	* @memberOf punycode
	* @type String
	*/
	"version": "2.3.1",
	/**
	* An object of methods to convert from JavaScript's internal character
	* representation (UCS-2) to Unicode code points, and back.
	* @see <https://mathiasbynens.be/notes/javascript-encoding>
	* @memberOf punycode
	* @type Object
	*/
	"ucs2": {
		"decode": ucs2decode,
		"encode": ucs2encode
	},
	"decode": decode2,
	"encode": encode2,
	"toASCII": toASCII,
	"toUnicode": toUnicode
};
var __defProp2 = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp2(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp2(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
var utils_exports = /* @__PURE__ */ __exportAll({
	arrayReplaceAt: () => arrayReplaceAt,
	asciiTrim: () => asciiTrim,
	callable: () => callable,
	escapeHtml: () => escapeHtml,
	escapeRE: () => escapeRE,
	fromCodePoint: () => fromCodePoint,
	isMdAsciiPunct: () => isMdAsciiPunct,
	isPunctChar: () => isPunctChar,
	isPunctCharCode: () => isPunctCharCode,
	isSpace: () => isSpace,
	isValidEntityCode: () => isValidEntityCode,
	isWhiteSpace: () => isWhiteSpace,
	lib: () => lib,
	normalizeReference: () => normalizeReference,
	unescapeAll: () => unescapeAll,
	unescapeMd: () => unescapeMd
});
function callable(cls) {
	const wrapper = function(...args) {
		return Reflect.construct(cls, args, new.target && new.target !== wrapper ? new.target : cls);
	};
	Object.defineProperty(wrapper, "name", { value: cls.name });
	Object.setPrototypeOf(wrapper, cls);
	wrapper.prototype = cls.prototype;
	return wrapper;
}
function arrayReplaceAt(src, pos, newElements) {
	return [].concat(src.slice(0, pos), newElements, src.slice(pos + 1));
}
function isValidEntityCode(c) {
	if (c >= 55296 && c <= 57343) return false;
	if (c >= 64976 && c <= 65007) return false;
	if ((c & 65535) === 65535 || (c & 65535) === 65534) return false;
	if (c >= 0 && c <= 8) return false;
	if (c === 11) return false;
	if (c >= 14 && c <= 31) return false;
	if (c >= 127 && c <= 159) return false;
	if (c > 1114111) return false;
	return true;
}
function fromCodePoint(c) {
	if (c > 65535) {
		c -= 65536;
		const surrogate1 = 55296 + (c >> 10);
		const surrogate2 = 56320 + (c & 1023);
		return String.fromCharCode(surrogate1, surrogate2);
	}
	return String.fromCharCode(c);
}
var UNESCAPE_MD_RE = /\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g;
var UNESCAPE_ALL_RE = new RegExp(`${UNESCAPE_MD_RE.source}|${/&([a-z#][a-z0-9]{1,31});/gi.source}`, "gi");
var DIGITAL_ENTITY_TEST_RE = /^#((?:x[a-f0-9]{1,8}|[0-9]{1,8}))$/i;
function replaceEntityPattern(match, name) {
	if (name.charCodeAt(0) === 35 && DIGITAL_ENTITY_TEST_RE.test(name)) {
		const code3 = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
		if (isValidEntityCode(code3)) return fromCodePoint(code3);
		return match;
	}
	const decoded = decodeHTMLStrict(match);
	if (decoded !== match) return decoded;
	return match;
}
function unescapeMd(str) {
	if (str.indexOf("\\") < 0) return str;
	return str.replace(UNESCAPE_MD_RE, "$1");
}
function unescapeAll(str) {
	if (str.indexOf("\\") < 0 && str.indexOf("&") < 0) return str;
	return str.replace(UNESCAPE_ALL_RE, function(match, escaped, entity2) {
		if (escaped) return escaped;
		return replaceEntityPattern(match, entity2);
	});
}
var HTML_ESCAPE_TEST_RE = /[&<>"]/;
var HTML_ESCAPE_REPLACE_RE = /[&<>"]/g;
var HTML_REPLACEMENTS = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
};
function replaceUnsafeChar(ch) {
	return HTML_REPLACEMENTS[ch];
}
function escapeHtml(str) {
	if (HTML_ESCAPE_TEST_RE.test(str)) return str.replace(HTML_ESCAPE_REPLACE_RE, replaceUnsafeChar);
	return str;
}
var REGEXP_ESCAPE_RE = /[.?*+^$[\]\\(){}|-]/g;
function escapeRE(str) {
	return str.replace(REGEXP_ESCAPE_RE, "\\$&");
}
function isSpace(code3) {
	switch (code3) {
		case 9:
		case 32: return true;
	}
	return false;
}
function isWhiteSpace(code3) {
	if (code3 >= 8192 && code3 <= 8202) return true;
	switch (code3) {
		case 9:
		case 10:
		case 11:
		case 12:
		case 13:
		case 32:
		case 160:
		case 5760:
		case 8239:
		case 8287:
		case 12288: return true;
	}
	return false;
}
function isPunctChar(ch) {
	return P.test(ch) || S.test(ch);
}
function isPunctCharCode(code3) {
	return isPunctChar(fromCodePoint(code3));
}
function isMdAsciiPunct(ch) {
	switch (ch) {
		case 33:
		case 34:
		case 35:
		case 36:
		case 37:
		case 38:
		case 39:
		case 40:
		case 41:
		case 42:
		case 43:
		case 44:
		case 45:
		case 46:
		case 47:
		case 58:
		case 59:
		case 60:
		case 61:
		case 62:
		case 63:
		case 64:
		case 91:
		case 92:
		case 93:
		case 94:
		case 95:
		case 96:
		case 123:
		case 124:
		case 125:
		case 126: return true;
		default: return false;
	}
}
function normalizeReference(str) {
	str = str.trim().replace(/\s+/g, " ");
	return str.toLowerCase().toUpperCase();
}
function isAsciiTrimmable(c) {
	return c === 32 || c === 9 || c === 10 || c === 13;
}
function asciiTrim(str) {
	let start = 0;
	for (; start < str.length; start++) if (!isAsciiTrimmable(str.charCodeAt(start))) break;
	let end = str.length - 1;
	for (; end >= start; end--) if (!isAsciiTrimmable(str.charCodeAt(end))) break;
	return str.slice(start, end + 1);
}
var lib = {
	mdurl: mdurl_exports,
	ucmicro: build_exports
};
function parseLinkLabel(state, start, disableNested) {
	let level, found, marker, prevPos;
	const max2 = state.posMax;
	const oldPos = state.pos;
	state.pos = start + 1;
	level = 1;
	while (state.pos < max2) {
		marker = state.src.charCodeAt(state.pos);
		if (marker === 93) {
			level--;
			if (level === 0) {
				found = true;
				break;
			}
		}
		prevPos = state.pos;
		state.md.inline.skipToken(state);
		if (marker === 91) {
			if (prevPos === state.pos - 1) level++;
			else if (disableNested) {
				state.pos = oldPos;
				return -1;
			}
		}
	}
	let labelEnd = -1;
	if (found) labelEnd = state.pos;
	state.pos = oldPos;
	return labelEnd;
}
function parseLinkDestination(str, start, max2) {
	let code3;
	let pos = start;
	const result = {
		ok: false,
		pos: 0,
		str: ""
	};
	if (str.charCodeAt(pos) === 60) {
		pos++;
		while (pos < max2) {
			code3 = str.charCodeAt(pos);
			if (code3 === 10) return result;
			if (code3 === 60) return result;
			if (code3 === 62) {
				result.pos = pos + 1;
				result.str = unescapeAll(str.slice(start + 1, pos));
				result.ok = true;
				return result;
			}
			if (code3 === 92 && pos + 1 < max2) {
				pos += 2;
				continue;
			}
			pos++;
		}
		return result;
	}
	let level = 0;
	while (pos < max2) {
		code3 = str.charCodeAt(pos);
		if (code3 === 32) break;
		if (code3 < 32 || code3 === 127) break;
		if (code3 === 92 && pos + 1 < max2) {
			if (str.charCodeAt(pos + 1) === 32) {
				pos++;
				continue;
			}
			pos += 2;
			continue;
		}
		if (code3 === 40) {
			level++;
			if (level > 32) return result;
		}
		if (code3 === 41) {
			if (level === 0) break;
			level--;
		}
		pos++;
	}
	if (start === pos) return result;
	if (level !== 0) return result;
	result.str = unescapeAll(str.slice(start, pos));
	result.pos = pos;
	result.ok = true;
	return result;
}
function parseLinkTitle(str, start, max2, prev_state) {
	let code3;
	let pos = start;
	const state = {
		ok: false,
		can_continue: false,
		pos: 0,
		str: "",
		marker: 0
	};
	if (prev_state) {
		state.str = prev_state.str;
		state.marker = prev_state.marker;
	} else {
		if (pos >= max2) return state;
		let marker = str.charCodeAt(pos);
		if (marker !== 34 && marker !== 39 && marker !== 40) return state;
		start++;
		pos++;
		if (marker === 40) marker = 41;
		state.marker = marker;
	}
	while (pos < max2) {
		code3 = str.charCodeAt(pos);
		if (code3 === state.marker) {
			state.pos = pos + 1;
			state.str += unescapeAll(str.slice(start, pos));
			state.ok = true;
			return state;
		} else if (code3 === 40 && state.marker === 41) return state;
		else if (code3 === 92 && pos + 1 < max2) pos++;
		pos++;
	}
	state.can_continue = true;
	state.str += unescapeAll(str.slice(start, pos));
	return state;
}
var helpers_exports = /* @__PURE__ */ __exportAll({
	parseLinkDestination: () => parseLinkDestination,
	parseLinkLabel: () => parseLinkLabel,
	parseLinkTitle: () => parseLinkTitle
});
function _typeof(o) {
	"@babel/helpers - typeof";
	return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
		return typeof o2;
	} : function(o2) {
		return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
	}, _typeof(o);
}
function toPrimitive(t, r) {
	if ("object" != _typeof(t) || !t) return t;
	var e = t[Symbol.toPrimitive];
	if (void 0 !== e) {
		var i = e.call(t, r || "default");
		if ("object" != _typeof(i)) return i;
		throw new TypeError("@@toPrimitive must return a primitive value.");
	}
	return ("string" === r ? String : Number)(t);
}
function toPropertyKey(t) {
	var i = toPrimitive(t, "string");
	return "symbol" == _typeof(i) ? i : i + "";
}
function _defineProperty(e, r, t) {
	return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
		value: t,
		enumerable: true,
		configurable: true,
		writable: true
	}) : e[r] = t, e;
}
var Token = class {
	constructor(type, tag, nesting) {
		_defineProperty(
			this,
			/**
			* Source map info. Format: `[ line_begin, line_end ]`
			*/
			"map",
			null
		);
		_defineProperty(
			this,
			/**
			* nesting level, the same as `state.level`
			*/
			"level",
			0
		);
		_defineProperty(
			this,
			/**
			* An array of child nodes (inline and img tokens)
			*/
			"children",
			null
		);
		_defineProperty(
			this,
			/**
			* In a case of self-closing tag (code, html, fence, etc.),
			* it has contents of this tag.
			*/
			"content",
			""
		);
		_defineProperty(
			this,
			/**
			* '*' or '_' for emphasis, fence string for fence, etc.
			*/
			"markup",
			""
		);
		_defineProperty(
			this,
			/**
			* Additional information:
			*
			* - Info string for "fence" tokens
			* - The value "auto" for autolink "link_open" and "link_close" tokens
			* - The string value of the item marker for ordered-list "list_item_open" tokens
			*/
			"info",
			""
		);
		_defineProperty(
			this,
			/**
			* True for block-level tokens, false for inline tokens.
			* Used in renderer to calculate line breaks
			*/
			"block",
			false
		);
		_defineProperty(
			this,
			/**
			* If it's true, ignore this element when rendering. Used for tight lists
			* to hide paragraphs.
			*/
			"hidden",
			false
		);
		this.type = type;
		this.tag = tag;
		this.attrs = null;
		this.nesting = nesting;
		this.meta = null;
	}
	/**
	* Search attribute index by name.
	*/
	attrIndex(name) {
		if (!this.attrs) return -1;
		const attrs = this.attrs;
		for (let i = 0, len = attrs.length; i < len; i++) if (attrs[i][0] === name) return i;
		return -1;
	}
	/**
	* Add `[ name, value ]` attribute to list. Init attrs if necessary
	*/
	attrPush(attrData) {
		if (this.attrs) this.attrs.push(attrData);
		else this.attrs = [attrData];
	}
	/**
	* Set `name` attribute to `value`. Override old value if exists.
	*/
	attrSet(name, value) {
		const idx = this.attrIndex(name);
		const attrData = [name, value];
		if (idx < 0) this.attrPush(attrData);
		else this.attrs[idx] = attrData;
	}
	/**
	* Get the value of attribute `name`, or null if it does not exist.
	*/
	attrGet(name) {
		const idx = this.attrIndex(name);
		let value = null;
		if (idx >= 0) value = this.attrs[idx][1];
		return value;
	}
	/**
	* Join value to existing attribute via space. Or create new attribute if not
	* exists. Useful to operate with token classes.
	*/
	attrJoin(name, value) {
		const idx = this.attrIndex(name);
		if (idx < 0) this.attrPush([name, value]);
		else this.attrs[idx][1] = `${this.attrs[idx][1]} ${value}`;
	}
};
var Ruler = class {
	constructor() {
		_defineProperty(
			this,
			/** @internal */
			"__rules__",
			[]
		);
		_defineProperty(
			this,
			/** @internal */
			"__cache__",
			null
		);
	}
	/** @internal */
	__find__(name) {
		for (let i = 0; i < this.__rules__.length; i++) if (this.__rules__[i].name === name) return i;
		return -1;
	}
	/** @internal */
	__compile__() {
		const chains = /* @__PURE__ */ new Set();
		this.__rules__.forEach((rule) => {
			if (!rule.enabled) return;
			rule.alt.forEach((altName) => {
				if (altName) chains.add(altName);
			});
		});
		this.__cache__ = /* @__PURE__ */ Object.create(null);
		this.__cache__[""] = [];
		this.__rules__.forEach((rule) => {
			if (rule.enabled) this.__cache__[""].push(rule.fn);
		});
		chains.forEach((chain) => {
			this.__cache__[chain] = [];
			this.__rules__.forEach((rule) => {
				if (rule.enabled && rule.alt.indexOf(chain) >= 0) this.__cache__[chain].push(rule.fn);
			});
		});
	}
	/**
	* Replace rule by name with new function & options. Throws error if name not
	* found.
	*
	* @example Replace existing typographer replacement rule with new one
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	* const md = new MarkdownIt()
	*
	* md.core.ruler.at('replacements', function replace(state) {
	*   //...
	* });
	* ```
	*/
	at(name, fn, options = {}) {
		const index = this.__find__(name);
		if (index === -1) throw new Error(`Parser rule not found: ${name}`);
		this.__rules__[index].fn = fn;
		this.__rules__[index].alt = options.alt || [];
		this.__cache__ = null;
	}
	/**
	* Add new rule to chain before one with given name. See also
	* {@link Ruler.after}, {@link Ruler.push}.
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	* const md = new MarkdownIt()
	*
	* md.block.ruler.before('paragraph', 'my_rule', function replace(state) {
	*   //...
	* });
	* ```
	*/
	before(beforeName, ruleName, fn, options = {}) {
		const index = this.__find__(beforeName);
		if (index === -1) throw new Error(`Parser rule not found: ${beforeName}`);
		this.__rules__.splice(index, 0, {
			name: ruleName,
			enabled: true,
			fn,
			alt: options.alt || []
		});
		this.__cache__ = null;
	}
	/**
	* Add new rule to chain after one with given name. See also
	* {@link Ruler.before}, {@link Ruler.push}.
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	* const md = new MarkdownIt()
	*
	* md.inline.ruler.after('text', 'my_rule', function replace(state) {
	*   //...
	* });
	* ```
	*/
	after(afterName, ruleName, fn, options = {}) {
		const index = this.__find__(afterName);
		if (index === -1) throw new Error(`Parser rule not found: ${afterName}`);
		this.__rules__.splice(index + 1, 0, {
			name: ruleName,
			enabled: true,
			fn,
			alt: options.alt || []
		});
		this.__cache__ = null;
	}
	/**
	* Push new rule to the end of chain. See also
	* {@link Ruler.before}, {@link Ruler.after}.
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	* const md = new MarkdownIt()
	*
	* md.core.ruler.push('my_rule', function replace(state) {
	*   //...
	* });
	* ```
	*/
	push(ruleName, fn, options = {}) {
		this.__rules__.push({
			name: ruleName,
			enabled: true,
			fn,
			alt: options.alt || []
		});
		this.__cache__ = null;
	}
	/**
	* Enable rules with given names. If any rule name not found - throw Error.
	* Errors can be disabled by second param.
	*
	* See also {@link Ruler.disable}, {@link Ruler.enableOnly}.
	*
	* Returns list of found rule names (if no exception happened).
	*/
	enable(list3, ignoreInvalid = false) {
		if (!Array.isArray(list3)) list3 = [list3];
		const result = [];
		list3.forEach((name) => {
			const idx = this.__find__(name);
			if (idx < 0) {
				if (ignoreInvalid) return;
				throw new Error(`Rules manager: invalid rule name ${name}`);
			}
			this.__rules__[idx].enabled = true;
			result.push(name);
		});
		this.__cache__ = null;
		return result;
	}
	/**
	* Enable rules with given names, and disable everything else. If any rule name
	* not found - throw Error. Errors can be disabled by second param.
	*
	* See also {@link Ruler.disable}, {@link Ruler.enable}.
	*/
	enableOnly(list3, ignoreInvalid = false) {
		if (!Array.isArray(list3)) list3 = [list3];
		this.__rules__.forEach((rule) => {
			rule.enabled = false;
		});
		this.enable(list3, ignoreInvalid);
	}
	/**
	* Disable rules with given names. If any rule name not found - throw Error.
	* Errors can be disabled by second param.
	*
	* See also {@link Ruler.enable}, {@link Ruler.enableOnly}.
	*
	* Returns list of found rule names (if no exception happened).
	*/
	disable(list3, ignoreInvalid = false) {
		if (!Array.isArray(list3)) list3 = [list3];
		const result = [];
		list3.forEach((name) => {
			const idx = this.__find__(name);
			if (idx < 0) {
				if (ignoreInvalid) return;
				throw new Error(`Rules manager: invalid rule name ${name}`);
			}
			this.__rules__[idx].enabled = false;
			result.push(name);
		});
		this.__cache__ = null;
		return result;
	}
	/**
	* Return array of active functions (rules) for given chain name. It analyzes
	* rules configuration, compiles caches if not exists and returns result.
	*
	* Default chain name is `''` (empty string). It can't be skipped. That's
	* done intentionally, to keep signature monomorphic for high speed.
	*/
	getRules(chainName) {
		if (!this.__cache__) this.__compile__();
		return this.__cache__[chainName] || [];
	}
};
var default_rules = {};
default_rules.code_inline = function(tokens, idx, options, env, slf) {
	const token = tokens[idx];
	return `<code${slf.renderAttrs(token)}>${escapeHtml(token.content)}</code>`;
};
default_rules.code_block = function(tokens, idx, options, env, slf) {
	const token = tokens[idx];
	return `<pre${slf.renderAttrs(token)}><code>${escapeHtml(tokens[idx].content)}</code></pre>
`;
};
default_rules.fence = function(tokens, idx, options, env, slf) {
	const token = tokens[idx];
	const info = token.info ? unescapeAll(token.info).trim() : "";
	let langName = "";
	let langAttrs = "";
	if (info) {
		const arr = info.split(/(\s+)/g);
		langName = arr[0];
		langAttrs = arr.slice(2).join("");
	}
	let highlighted;
	if (options.highlight) highlighted = options.highlight(token.content, langName, langAttrs) || escapeHtml(token.content);
	else highlighted = escapeHtml(token.content);
	if (highlighted.indexOf("<pre") === 0) return highlighted + "\n";
	if (info) {
		const i = token.attrIndex("class");
		const tmpAttrs = token.attrs ? token.attrs.slice() : [];
		if (i < 0) tmpAttrs.push(["class", `${options.langPrefix}${langName}`]);
		else {
			tmpAttrs[i] = [tmpAttrs[i][0], tmpAttrs[i][1]];
			tmpAttrs[i][1] += ` ${options.langPrefix}${langName}`;
		}
		const tmpToken = { attrs: tmpAttrs };
		return `<pre><code${slf.renderAttrs(tmpToken)}>${highlighted}</code></pre>
`;
	}
	return `<pre><code${slf.renderAttrs(token)}>${highlighted}</code></pre>
`;
};
default_rules.image = function(tokens, idx, options, env, slf) {
	const token = tokens[idx];
	token.attrs[token.attrIndex("alt")][1] = slf.renderInlineAsText(token.children, options, env);
	return slf.renderToken(tokens, idx, options);
};
default_rules.hardbreak = function(tokens, idx, options) {
	return options.xhtmlOut ? "<br />\n" : "<br>\n";
};
default_rules.softbreak = function(tokens, idx, options) {
	return options.breaks ? options.xhtmlOut ? "<br />\n" : "<br>\n" : "\n";
};
default_rules.text = function(tokens, idx) {
	return escapeHtml(tokens[idx].content);
};
default_rules.html_block = function(tokens, idx) {
	return tokens[idx].content;
};
default_rules.html_inline = function(tokens, idx) {
	return tokens[idx].content;
};
var Renderer = class {
	constructor() {
		_defineProperty(
			this,
			/**
			* Contains render rules for tokens. Can be updated and extended.
			*
			* See [source code](https://github.com/markdown-it/markdown-it/blob/master/src/renderer.ts)
			* for more details and examples.
			*
			* @example Custom render rules
			* ```javascript
			* import MarkdownIt from 'markdown-it'
			* const md = new MarkdownIt()
			*
			* md.renderer.rules.strong_open  = function () { return '<b>'; };
			* md.renderer.rules.strong_close = function () { return '</b>'; };
			*
			* const result = md.renderInline(...);
			* ```
			*
			* @example Each rule is called as independent static function with fixed signature
			* ```javascript
			* function my_token_render(tokens, idx, options, env, renderer) {
			*   // ...
			*   return renderedHTML;
			* }
			* ```
			*/
			"rules",
			Object.assign({}, default_rules)
		);
	}
	/**
	* Render token attributes to string.
	*/
	renderAttrs(token) {
		let i, l, result;
		if (!token.attrs) return "";
		result = "";
		for (i = 0, l = token.attrs.length; i < l; i++) result += ` ${escapeHtml(token.attrs[i][0])}="${escapeHtml(String(token.attrs[i][1]))}"`;
		return result;
	}
	/**
	* Default token renderer. Can be overriden by custom function
	* in {@link Renderer.rules}.
	*/
	renderToken(tokens, idx, options) {
		const token = tokens[idx];
		let result = "";
		if (token.hidden) return "";
		let prev = idx - 1;
		while (prev >= 0 && tokens[prev].hidden && tokens[prev].nesting === 0) prev--;
		if (token.block && token.nesting !== -1 && prev >= 0 && tokens[prev].hidden && tokens[prev].nesting === -1) result += "\n";
		result += (token.nesting === -1 ? "</" : "<") + token.tag;
		result += this.renderAttrs(token);
		if (token.nesting === 0 && options.xhtmlOut) result += " /";
		let needLf = false;
		if (token.block) {
			needLf = true;
			if (token.nesting === 1) {
				let next = idx + 1;
				while (next < tokens.length && tokens[next].hidden && tokens[next].nesting === 0) next++;
				if (next < tokens.length) {
					const nextToken = tokens[next];
					if (nextToken.type === "inline" || nextToken.hidden) needLf = false;
					else if (nextToken.nesting === -1 && nextToken.tag === token.tag) needLf = false;
				}
			}
		}
		result += needLf ? ">\n" : ">";
		return result;
	}
	/**
	* The same as {@link Renderer.render}, but for single token of `inline` type.
	*/
	renderInline(tokens, options, env) {
		let result = "";
		const rules = this.rules;
		for (let i = 0, len = tokens.length; i < len; i++) {
			const type = tokens[i].type;
			if (typeof rules[type] !== "undefined") result += rules[type](tokens, i, options, env, this);
			else result += this.renderToken(tokens, i, options);
		}
		return result;
	}
	/**
	* Special kludge for image `alt` attributes to conform CommonMark spec.
	* Don't try to use it! Spec requires to show `alt` content with stripped markup,
	* instead of simple escaping.
	*/
	renderInlineAsText(tokens, options, env) {
		let result = "";
		for (let i = 0, len = tokens.length; i < len; i++) switch (tokens[i].type) {
			case "text":
			case "code_inline":
				result += tokens[i].content;
				break;
			case "image":
				result += this.renderInlineAsText(tokens[i].children, options, env);
				break;
			case "html_inline":
			case "html_block":
				result += tokens[i].content;
				break;
			case "softbreak":
			case "hardbreak": result += "\n";
		}
		return result;
	}
	/**
	* Takes token stream and generates HTML. Probably, you will never need to call
	* this method directly.
	*/
	render(tokens, options, env) {
		let result = "";
		const rules = this.rules;
		for (let i = 0, len = tokens.length; i < len; i++) {
			const type = tokens[i].type;
			if (type === "inline") result += this.renderInline(tokens[i].children, options, env);
			else if (typeof rules[type] !== "undefined") result += rules[type](tokens, i, options, env, this);
			else result += this.renderToken(tokens, i, options);
		}
		return result;
	}
};
var StateCore = class {
	constructor(src, md, env) {
		_defineProperty(this, "tokens", []);
		_defineProperty(this, "inlineMode", false);
		_defineProperty(this, "Token", Token);
		this.src = src;
		this.env = env;
		this.md = md;
	}
};
var UNNORMALIZED_NEWLINE_RE = /\r\n?/g;
var NULL_RE = /\0/g;
function normalize(state) {
	let str;
	str = state.src.replace(UNNORMALIZED_NEWLINE_RE, "\n");
	str = str.replace(NULL_RE, "�");
	state.src = str;
}
function block(state) {
	let token;
	if (state.inlineMode) {
		token = new state.Token("inline", "", 0);
		token.content = state.src;
		token.map = [0, 1];
		token.children = [];
		state.tokens.push(token);
	} else state.md.block.parse(state.src, state.md, state.env, state.tokens);
}
function strip_references(state) {
	const tokens = state.tokens;
	let last = 0;
	for (let curr = 0; curr < tokens.length; curr++) {
		if (tokens[curr].type === "reference_definition") continue;
		if (curr !== last) tokens[last] = tokens[curr];
		last++;
	}
	if (tokens.length !== last) tokens.length = last;
}
function inline(state) {
	const tokens = state.tokens;
	for (let i = 0, l = tokens.length; i < l; i++) {
		const tok = tokens[i];
		if (tok.type === "inline") state.md.inline.parse(tok.content, state.md, state.env, tok.children);
	}
}
function isLinkOpen$1(str) {
	return /^<a[>\s]/i.test(str);
}
function isLinkClose$1(str) {
	return /^<\/a\s*>/i.test(str);
}
function linkify$1(state) {
	const blockTokens = state.tokens;
	if (!state.md.options.linkify) return;
	for (let j = 0, l = blockTokens.length; j < l; j++) {
		if (blockTokens[j].type !== "inline" || !state.md.linkify.test(blockTokens[j].content)) continue;
		const tokens = blockTokens[j].children;
		const replacements = [];
		let htmlLinkLevel = 0;
		for (let i = tokens.length - 1; i >= 0; i--) {
			const currentToken = tokens[i];
			if (currentToken.type === "link_close") {
				i--;
				while (tokens[i].level !== currentToken.level && tokens[i].type !== "link_open") i--;
				continue;
			}
			if (currentToken.type === "html_inline") {
				if (isLinkOpen$1(currentToken.content) && htmlLinkLevel > 0) htmlLinkLevel--;
				if (isLinkClose$1(currentToken.content)) htmlLinkLevel++;
			}
			if (htmlLinkLevel > 0) continue;
			if (currentToken.type === "text" && state.md.linkify.test(currentToken.content)) {
				const text3 = currentToken.content;
				let links = state.md.linkify.match(text3);
				const nodes = [];
				let level = currentToken.level;
				let lastPos = 0;
				if (links.length > 0 && links[0].index === 0 && i > 0 && tokens[i - 1].type === "text_special") links = links.slice(1);
				for (let ln = 0; ln < links.length; ln++) {
					const url = links[ln].url;
					const fullUrl = state.md.normalizeLink(url);
					if (!state.md.validateLink(fullUrl)) continue;
					let urlText = links[ln].text;
					if (!links[ln].schema) urlText = state.md.normalizeLinkText(`http://${urlText}`).replace(/^http:\/\//, "");
					else if (links[ln].schema === "mailto:" && !/^mailto:/i.test(urlText)) urlText = state.md.normalizeLinkText(`mailto:${urlText}`).replace(/^mailto:/, "");
					else urlText = state.md.normalizeLinkText(urlText);
					const pos = links[ln].index;
					if (pos > lastPos) {
						const token = new state.Token("text", "", 0);
						token.content = text3.slice(lastPos, pos);
						token.level = level;
						nodes.push(token);
					}
					const token_o = new state.Token("link_open", "a", 1);
					token_o.attrs = [["href", fullUrl]];
					token_o.level = level++;
					token_o.markup = "linkify";
					token_o.info = "auto";
					nodes.push(token_o);
					const token_t = new state.Token("text", "", 0);
					token_t.content = urlText;
					token_t.level = level;
					nodes.push(token_t);
					const token_c = new state.Token("link_close", "a", -1);
					token_c.level = --level;
					token_c.markup = "linkify";
					token_c.info = "auto";
					nodes.push(token_c);
					lastPos = links[ln].lastIndex;
				}
				if (lastPos < text3.length) {
					const token = new state.Token("text", "", 0);
					token.content = text3.slice(lastPos);
					token.level = level;
					nodes.push(token);
				}
				replacements.push({
					index: i,
					nodes
				});
			}
		}
		if (replacements.length > 0) {
			let newTokensLength = tokens.length;
			for (const replacement of replacements) newTokensLength += replacement.nodes.length - 1;
			const newTokens = new Array(newTokensLength);
			let replacementIndex = 0;
			let newTokenIndex = 0;
			replacements.reverse();
			for (let i = 0; i < tokens.length; i++) {
				const replacement = replacements[replacementIndex];
				if ((replacement === null || replacement === void 0 ? void 0 : replacement.index) === i) {
					for (const node2 of replacement.nodes) newTokens[newTokenIndex++] = node2;
					replacementIndex++;
				} else newTokens[newTokenIndex++] = tokens[i];
			}
			blockTokens[j].children = newTokens;
		}
	}
}
var RARE_RE = /\+-|\.\.|\?\?\?\?|!!!!|,,|--/;
var SCOPED_ABBR_TEST_RE = /\((c|tm|r)\)/i;
var SCOPED_ABBR_RE = /\((c|tm|r)\)/gi;
var SCOPED_ABBR = {
	c: "©",
	r: "®",
	tm: "™"
};
function replaceFn(match, name) {
	return SCOPED_ABBR[name.toLowerCase()];
}
function replace_scoped(inlineTokens) {
	let inside_autolink = 0;
	for (let i = inlineTokens.length - 1; i >= 0; i--) {
		const token = inlineTokens[i];
		if (token.type === "text" && !inside_autolink) token.content = token.content.replace(SCOPED_ABBR_RE, replaceFn);
		if (token.type === "link_open" && token.info === "auto") inside_autolink--;
		if (token.type === "link_close" && token.info === "auto") inside_autolink++;
	}
}
function replace_rare(inlineTokens) {
	let inside_autolink = 0;
	for (let i = inlineTokens.length - 1; i >= 0; i--) {
		const token = inlineTokens[i];
		if (token.type === "text" && !inside_autolink) {
			if (RARE_RE.test(token.content)) token.content = token.content.replace(/\+-/g, "±").replace(/\.{2,}/g, "…").replace(/([?!])…/g, "$1..").replace(/([?!]){4,}/g, "$1$1$1").replace(/,{2,}/g, ",").replace(/(^|[^-])---(?=[^-]|$)/gm, "$1—").replace(/(^|\s)--(?=\s|$)/gm, "$1–").replace(/(^|[^-\s])--(?=[^-\s]|$)/gm, "$1–");
		}
		if (token.type === "link_open" && token.info === "auto") inside_autolink--;
		if (token.type === "link_close" && token.info === "auto") inside_autolink++;
	}
}
function replace(state) {
	let blkIdx;
	if (!state.md.options.typographer) return;
	for (blkIdx = state.tokens.length - 1; blkIdx >= 0; blkIdx--) {
		if (state.tokens[blkIdx].type !== "inline") continue;
		if (SCOPED_ABBR_TEST_RE.test(state.tokens[blkIdx].content)) replace_scoped(state.tokens[blkIdx].children);
		if (RARE_RE.test(state.tokens[blkIdx].content)) replace_rare(state.tokens[blkIdx].children);
	}
}
var QUOTE_TEST_RE = /['"]/;
var QUOTE_RE = /['"]/g;
var APOSTROPHE = "’";
function addReplacement(replacements, tokenIdx, pos, ch) {
	if (!replacements[tokenIdx]) replacements[tokenIdx] = [];
	replacements[tokenIdx].push({
		pos,
		ch
	});
}
function applyReplacements(str, replacements) {
	let result = "";
	let lastPos = 0;
	replacements.sort((a, b) => a.pos - b.pos);
	for (let i = 0; i < replacements.length; i++) {
		const replacement = replacements[i];
		result += str.slice(lastPos, replacement.pos) + replacement.ch;
		lastPos = replacement.pos + 1;
	}
	return result + str.slice(lastPos);
}
function process_inlines(tokens, state) {
	let j;
	const stack = [];
	const replacements = {};
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		const thisLevel = tokens[i].level;
		for (j = stack.length - 1; j >= 0; j--) if (stack[j].level <= thisLevel) break;
		stack.length = j + 1;
		if (token.type !== "text") continue;
		const text3 = token.content;
		let pos = 0;
		const max2 = text3.length;
		OUTER: while (pos < max2) {
			QUOTE_RE.lastIndex = pos;
			const t = QUOTE_RE.exec(text3);
			if (!t) break;
			let canOpen = true;
			let canClose = true;
			pos = t.index + 1;
			const isSingle = t[0] === "'";
			let lastChar = 32;
			if (t.index - 1 >= 0) lastChar = text3.charCodeAt(t.index - 1);
			else for (j = i - 1; j >= 0; j--) {
				if (tokens[j].type === "softbreak" || tokens[j].type === "hardbreak") break;
				if (!tokens[j].content) continue;
				lastChar = tokens[j].content.charCodeAt(tokens[j].content.length - 1);
				break;
			}
			let nextChar = 32;
			if (pos < max2) nextChar = text3.charCodeAt(pos);
			else for (j = i + 1; j < tokens.length; j++) {
				if (tokens[j].type === "softbreak" || tokens[j].type === "hardbreak") break;
				if (!tokens[j].content) continue;
				nextChar = tokens[j].content.charCodeAt(0);
				break;
			}
			const isLastPunctChar = isMdAsciiPunct(lastChar) || isPunctCharCode(lastChar);
			const isNextPunctChar = isMdAsciiPunct(nextChar) || isPunctCharCode(nextChar);
			const isLastWhiteSpace = isWhiteSpace(lastChar);
			const isNextWhiteSpace = isWhiteSpace(nextChar);
			if (isNextWhiteSpace) canOpen = false;
			else if (isNextPunctChar) {
				if (!(isLastWhiteSpace || isLastPunctChar)) canOpen = false;
			}
			if (isLastWhiteSpace) canClose = false;
			else if (isLastPunctChar) {
				if (!(isNextWhiteSpace || isNextPunctChar)) canClose = false;
			}
			if (nextChar === 34 && t[0] === "\"") {
				if (lastChar >= 48 && lastChar <= 57) canClose = canOpen = false;
			}
			if (canOpen && canClose) {
				canOpen = isLastPunctChar;
				canClose = isNextPunctChar;
			}
			if (!canOpen && !canClose) {
				if (isSingle) addReplacement(replacements, i, t.index, APOSTROPHE);
				continue;
			}
			if (canClose) for (j = stack.length - 1; j >= 0; j--) {
				let item2 = stack[j];
				if (stack[j].level < thisLevel) break;
				if (item2.single === isSingle && stack[j].level === thisLevel) {
					item2 = stack[j];
					let openQuote;
					let closeQuote;
					if (isSingle) {
						openQuote = state.md.options.quotes[2];
						closeQuote = state.md.options.quotes[3];
					} else {
						openQuote = state.md.options.quotes[0];
						closeQuote = state.md.options.quotes[1];
					}
					addReplacement(replacements, i, t.index, closeQuote);
					addReplacement(replacements, item2.token, item2.pos, openQuote);
					stack.length = j;
					continue OUTER;
				}
			}
			if (canOpen) stack.push({
				token: i,
				pos: t.index,
				single: isSingle,
				level: thisLevel
			});
			else if (canClose && isSingle) addReplacement(replacements, i, t.index, APOSTROPHE);
		}
	}
	Object.keys(replacements).forEach(function(tokenIdx) {
		const idx = Number(tokenIdx);
		tokens[idx].content = applyReplacements(tokens[idx].content, replacements[tokenIdx]);
	});
}
function smartquotes(state) {
	if (!state.md.options.typographer) return;
	for (let blkIdx = state.tokens.length - 1; blkIdx >= 0; blkIdx--) {
		if (state.tokens[blkIdx].type !== "inline" || !QUOTE_TEST_RE.test(state.tokens[blkIdx].content)) continue;
		process_inlines(state.tokens[blkIdx].children, state);
	}
}
function join_alt(tokens) {
	let curr, last;
	const max2 = tokens.length;
	for (curr = 0; curr < max2; curr++) if (tokens[curr].type === "text_special") tokens[curr].type = "text";
	for (curr = last = 0; curr < max2; curr++) if (tokens[curr].type === "text" && curr + 1 < max2 && tokens[curr + 1].type === "text") tokens[curr + 1].content = tokens[curr].content + tokens[curr + 1].content;
	else {
		if (curr !== last) tokens[last] = tokens[curr];
		last++;
	}
	if (curr !== last) tokens.length = last;
}
function text_join(state) {
	let curr, last;
	const blockTokens = state.tokens;
	const l = blockTokens.length;
	for (let j = 0; j < l; j++) {
		if (blockTokens[j].type !== "inline") continue;
		const tokens = blockTokens[j].children;
		const max2 = tokens.length;
		for (curr = 0; curr < max2; curr++) {
			if (tokens[curr].type === "text_special") tokens[curr].type = "text";
			if (tokens[curr].children) join_alt(tokens[curr].children);
		}
		for (curr = last = 0; curr < max2; curr++) if (tokens[curr].type === "text" && curr + 1 < max2 && tokens[curr + 1].type === "text") tokens[curr + 1].content = tokens[curr].content + tokens[curr + 1].content;
		else {
			if (curr !== last) tokens[last] = tokens[curr];
			last++;
		}
		if (curr !== last) tokens.length = last;
	}
}
var _rules$2 = [
	["normalize", normalize],
	["block", block],
	["strip_references", strip_references],
	["inline", inline],
	["linkify", linkify$1],
	["replacements", replace],
	["smartquotes", smartquotes],
	["text_join", text_join]
];
var ParserCore = class {
	constructor() {
		_defineProperty(
			this,
			/**
			* {@link Ruler} instance. Keep configuration of core rules.
			*/
			"ruler",
			new Ruler()
		);
		_defineProperty(this, "State", StateCore);
		for (let i = 0; i < _rules$2.length; i++) this.ruler.push(_rules$2[i][0], _rules$2[i][1]);
	}
	/**
	* Executes core chain rules.
	*/
	process(state) {
		const rules = this.ruler.getRules("");
		for (let i = 0, l = rules.length; i < l; i++) rules[i](state);
	}
};
var StateBlock = class {
	constructor(src, md, env, tokens) {
		_defineProperty(this, "bMarks", []);
		_defineProperty(this, "eMarks", []);
		_defineProperty(this, "tShift", []);
		_defineProperty(this, "sCount", []);
		_defineProperty(this, "bsCount", []);
		_defineProperty(this, "blkIndent", 0);
		_defineProperty(this, "line", 0);
		_defineProperty(this, "lineMax", 0);
		_defineProperty(this, "tight", false);
		_defineProperty(this, "listIndent", -1);
		_defineProperty(this, "parentType", "root");
		_defineProperty(this, "level", 0);
		_defineProperty(this, "Token", Token);
		this.src = src;
		this.md = md;
		this.env = env;
		this.tokens = tokens;
		const s2 = this.src;
		for (let start = 0, pos = 0, indent = 0, offset = 0, len = s2.length, indent_found = false; pos < len; pos++) {
			const ch = s2.charCodeAt(pos);
			if (!indent_found) if (isSpace(ch)) {
				indent++;
				if (ch === 9) offset += 4 - offset % 4;
				else offset++;
				continue;
			} else indent_found = true;
			if (ch === 10 || pos === len - 1) {
				if (ch !== 10) pos++;
				this.bMarks.push(start);
				this.eMarks.push(pos);
				this.tShift.push(indent);
				this.sCount.push(offset);
				this.bsCount.push(0);
				indent_found = false;
				indent = 0;
				offset = 0;
				start = pos + 1;
			}
		}
		this.bMarks.push(s2.length);
		this.eMarks.push(s2.length);
		this.tShift.push(0);
		this.sCount.push(0);
		this.bsCount.push(0);
		this.lineMax = this.bMarks.length - 1;
	}
	push(type, tag, nesting) {
		const token = new Token(type, tag, nesting);
		token.block = true;
		if (nesting < 0) this.level--;
		token.level = this.level;
		if (nesting > 0) this.level++;
		this.tokens.push(token);
		return token;
	}
	isEmpty(line) {
		return this.bMarks[line] + this.tShift[line] >= this.eMarks[line];
	}
	skipEmptyLines(from) {
		for (let max2 = this.lineMax; from < max2; from++) if (this.bMarks[from] + this.tShift[from] < this.eMarks[from]) break;
		return from;
	}
	skipSpaces(pos) {
		for (let max2 = this.src.length; pos < max2; pos++) if (!isSpace(this.src.charCodeAt(pos))) break;
		return pos;
	}
	skipSpacesBack(pos, min) {
		if (pos <= min) return pos;
		while (pos > min) if (!isSpace(this.src.charCodeAt(--pos))) return pos + 1;
		return pos;
	}
	skipChars(pos, code3) {
		for (let max2 = this.src.length; pos < max2; pos++) if (this.src.charCodeAt(pos) !== code3) break;
		return pos;
	}
	skipCharsBack(pos, code3, min) {
		if (pos <= min) return pos;
		while (pos > min) if (code3 !== this.src.charCodeAt(--pos)) return pos + 1;
		return pos;
	}
	getLines(begin, end, indent, keepLastLF) {
		if (begin >= end) return "";
		const queue = new Array(end - begin);
		for (let i = 0, line = begin; line < end; line++, i++) {
			let lineIndent = 0;
			const lineStart = this.bMarks[line];
			let first = lineStart;
			let last;
			if (line + 1 < end || keepLastLF) last = this.eMarks[line] + 1;
			else last = this.eMarks[line];
			while (first < last && lineIndent < indent) {
				const ch = this.src.charCodeAt(first);
				if (isSpace(ch)) if (ch === 9) lineIndent += 4 - (lineIndent + this.bsCount[line]) % 4;
				else lineIndent++;
				else if (first - lineStart < this.tShift[line]) lineIndent++;
				else break;
				first++;
			}
			if (lineIndent > indent) queue[i] = new Array(lineIndent - indent + 1).join(" ") + this.src.slice(first, last);
			else queue[i] = this.src.slice(first, last);
		}
		return queue.join("");
	}
};
var MAX_AUTOCOMPLETED_CELLS = 65536;
function getLine(state, line) {
	const pos = state.bMarks[line] + state.tShift[line];
	const max2 = state.eMarks[line];
	return state.src.slice(pos, max2);
}
function escapedSplit(str) {
	const result = [];
	const max2 = str.length;
	let pos = 0;
	let ch = str.charCodeAt(pos);
	let isEscaped = false;
	let lastPos = 0;
	let current = "";
	while (pos < max2) {
		if (ch === 124) if (!isEscaped) {
			result.push(current + str.substring(lastPos, pos));
			current = "";
			lastPos = pos + 1;
		} else {
			current += str.substring(lastPos, pos - 1);
			lastPos = pos;
		}
		isEscaped = ch === 92;
		pos++;
		ch = str.charCodeAt(pos);
	}
	result.push(current + str.substring(lastPos));
	return result;
}
function table(state, startLine, endLine, silent) {
	if (startLine + 2 > endLine) return false;
	let nextLine = startLine + 1;
	if (state.sCount[nextLine] < state.blkIndent) return false;
	if (!state.md.options.allowIndentation && state.sCount[nextLine] - state.blkIndent >= 4) return false;
	let pos = state.bMarks[nextLine] + state.tShift[nextLine];
	if (pos >= state.eMarks[nextLine]) return false;
	const firstCh = state.src.charCodeAt(pos++);
	if (firstCh !== 124 && firstCh !== 45 && firstCh !== 58) return false;
	if (pos >= state.eMarks[nextLine]) return false;
	const secondCh = state.src.charCodeAt(pos++);
	if (secondCh !== 124 && secondCh !== 45 && secondCh !== 58 && !isSpace(secondCh)) return false;
	if (firstCh === 45 && isSpace(secondCh)) return false;
	while (pos < state.eMarks[nextLine]) {
		const ch = state.src.charCodeAt(pos);
		if (ch !== 124 && ch !== 45 && ch !== 58 && !isSpace(ch)) return false;
		pos++;
	}
	let lineText = getLine(state, startLine + 1);
	let columns = lineText.split("|");
	const aligns = [];
	for (let i = 0; i < columns.length; i++) {
		const t = columns[i].trim();
		if (!t) if (i === 0 || i === columns.length - 1) continue;
		else return false;
		if (!/^:?-+:?$/.test(t)) return false;
		if (t.charCodeAt(t.length - 1) === 58) aligns.push(t.charCodeAt(0) === 58 ? "center" : "right");
		else if (t.charCodeAt(0) === 58) aligns.push("left");
		else aligns.push("");
	}
	lineText = getLine(state, startLine).trim();
	if (lineText.indexOf("|") === -1) return false;
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	columns = escapedSplit(lineText);
	if (columns.length && columns[0] === "") columns.shift();
	if (columns.length && columns[columns.length - 1] === "") columns.pop();
	const columnCount = columns.length;
	if (columnCount === 0 || columnCount !== aligns.length) return false;
	if (silent) return true;
	const oldParentType = state.parentType;
	state.parentType = "table";
	const terminatorRules = state.md.block.ruler.getRules("blockquote");
	const token_to = state.push("table_open", "table", 1);
	const tableLines = [startLine, 0];
	token_to.map = tableLines;
	const token_tho = state.push("thead_open", "thead", 1);
	token_tho.map = [startLine, startLine + 1];
	const token_htro = state.push("tr_open", "tr", 1);
	token_htro.map = [startLine, startLine + 1];
	for (let i = 0; i < columns.length; i++) {
		const token_ho = state.push("th_open", "th", 1);
		if (aligns[i]) token_ho.attrs = [["style", `text-align:${aligns[i]}`]];
		const token_il = state.push("inline", "", 0);
		token_il.content = columns[i].trim();
		token_il.children = [];
		state.push("th_close", "th", -1);
	}
	state.push("tr_close", "tr", -1);
	state.push("thead_close", "thead", -1);
	let tbodyLines;
	let autocompletedCells = 0;
	for (nextLine = startLine + 2; nextLine < endLine; nextLine++) {
		if (state.sCount[nextLine] < state.blkIndent) break;
		let terminate = false;
		for (let i = 0, l = terminatorRules.length; i < l; i++) if (terminatorRules[i](state, nextLine, endLine, true)) {
			terminate = true;
			break;
		}
		if (terminate) break;
		lineText = getLine(state, nextLine).trim();
		if (!lineText) break;
		if (!state.md.options.allowIndentation && state.sCount[nextLine] - state.blkIndent >= 4) break;
		columns = escapedSplit(lineText);
		if (columns.length && columns[0] === "") columns.shift();
		if (columns.length && columns[columns.length - 1] === "") columns.pop();
		autocompletedCells += columnCount - columns.length;
		if (autocompletedCells > MAX_AUTOCOMPLETED_CELLS) break;
		if (nextLine === startLine + 2) {
			const token_tbo = state.push("tbody_open", "tbody", 1);
			token_tbo.map = tbodyLines = [startLine + 2, 0];
		}
		const token_tro = state.push("tr_open", "tr", 1);
		token_tro.map = [nextLine, nextLine + 1];
		for (let i = 0; i < columnCount; i++) {
			const token_tdo = state.push("td_open", "td", 1);
			if (aligns[i]) token_tdo.attrs = [["style", `text-align:${aligns[i]}`]];
			const token_il = state.push("inline", "", 0);
			token_il.content = columns[i] ? columns[i].trim() : "";
			token_il.children = [];
			state.push("td_close", "td", -1);
		}
		state.push("tr_close", "tr", -1);
	}
	if (tbodyLines) {
		state.push("tbody_close", "tbody", -1);
		tbodyLines[1] = nextLine;
	}
	state.push("table_close", "table", -1);
	tableLines[1] = nextLine;
	state.parentType = oldParentType;
	state.line = nextLine;
	return true;
}
function code(state, startLine, endLine) {
	if (state.sCount[startLine] - state.blkIndent < 4) return false;
	let nextLine = startLine + 1;
	let last = nextLine;
	while (nextLine < endLine) {
		if (state.isEmpty(nextLine)) {
			nextLine++;
			continue;
		}
		if (state.sCount[nextLine] - state.blkIndent >= 4) {
			nextLine++;
			last = nextLine;
			continue;
		}
		break;
	}
	state.line = last;
	const token = state.push("code_block", "code", 0);
	token.content = state.getLines(startLine, last, 4 + state.blkIndent, false) + "\n";
	token.map = [startLine, state.line];
	return true;
}
function fence(state, startLine, endLine, silent) {
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	let max2 = state.eMarks[startLine];
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	if (pos + 3 > max2) return false;
	const marker = state.src.charCodeAt(pos);
	if (marker !== 126 && marker !== 96) return false;
	let mem = pos;
	pos = state.skipChars(pos, marker);
	let len = pos - mem;
	if (len < 3) return false;
	const markup = state.src.slice(mem, pos);
	const params = state.src.slice(pos, max2);
	if (marker === 96) {
		if (params.indexOf(String.fromCharCode(marker)) >= 0) return false;
	}
	if (silent) return true;
	let nextLine = startLine;
	let haveEndMarker = false;
	for (;;) {
		nextLine++;
		if (nextLine >= endLine) break;
		pos = mem = state.bMarks[nextLine] + state.tShift[nextLine];
		max2 = state.eMarks[nextLine];
		if (pos < max2 && state.sCount[nextLine] < state.blkIndent) break;
		if (state.src.charCodeAt(pos) !== marker) continue;
		if (!state.md.options.allowIndentation && state.sCount[nextLine] - state.blkIndent >= 4) continue;
		pos = state.skipChars(pos, marker);
		if (pos - mem < len) continue;
		pos = state.skipSpaces(pos);
		if (pos < max2) continue;
		haveEndMarker = true;
		break;
	}
	len = state.sCount[startLine];
	state.line = nextLine + (haveEndMarker ? 1 : 0);
	const token = state.push("fence", "code", 0);
	token.info = params;
	token.content = state.getLines(startLine + 1, nextLine, len, true);
	token.markup = markup;
	token.map = [startLine, state.line];
	return true;
}
function blockquote(state, startLine, endLine, silent) {
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	let max2 = state.eMarks[startLine];
	const oldLineMax = state.lineMax;
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	if (state.src.charCodeAt(pos) !== 62) return false;
	if (silent) return true;
	const oldBMarks = [];
	const oldBSCount = [];
	const oldSCount = [];
	const oldTShift = [];
	const terminatorRules = state.md.block.ruler.getRules("blockquote");
	const oldParentType = state.parentType;
	state.parentType = "blockquote";
	let lastLineEmpty = false;
	let nextLine;
	for (nextLine = startLine; nextLine < endLine; nextLine++) {
		const isOutdented = state.sCount[nextLine] < state.blkIndent;
		pos = state.bMarks[nextLine] + state.tShift[nextLine];
		max2 = state.eMarks[nextLine];
		if (pos >= max2) break;
		if (state.src.charCodeAt(pos++) === 62 && !isOutdented) {
			let initial = state.sCount[nextLine] + 1;
			let spaceAfterMarker;
			let adjustTab;
			if (state.src.charCodeAt(pos) === 32) {
				pos++;
				initial++;
				adjustTab = false;
				spaceAfterMarker = true;
			} else if (state.src.charCodeAt(pos) === 9) {
				spaceAfterMarker = true;
				if ((state.bsCount[nextLine] + initial) % 4 === 3) {
					pos++;
					initial++;
					adjustTab = false;
				} else adjustTab = true;
			} else spaceAfterMarker = false;
			let offset = initial;
			oldBMarks.push(state.bMarks[nextLine]);
			state.bMarks[nextLine] = pos;
			while (pos < max2) {
				const ch = state.src.charCodeAt(pos);
				if (isSpace(ch)) if (ch === 9) offset += 4 - (offset + state.bsCount[nextLine] + (adjustTab ? 1 : 0)) % 4;
				else offset++;
				else break;
				pos++;
			}
			lastLineEmpty = pos >= max2;
			oldBSCount.push(state.bsCount[nextLine]);
			state.bsCount[nextLine] = state.sCount[nextLine] + 1 + (spaceAfterMarker ? 1 : 0);
			oldSCount.push(state.sCount[nextLine]);
			state.sCount[nextLine] = offset - initial;
			oldTShift.push(state.tShift[nextLine]);
			state.tShift[nextLine] = pos - state.bMarks[nextLine];
			continue;
		}
		if (lastLineEmpty) break;
		let terminate = false;
		for (let i = 0, l = terminatorRules.length; i < l; i++) if (terminatorRules[i](state, nextLine, endLine, true)) {
			terminate = true;
			break;
		}
		if (terminate) {
			state.lineMax = nextLine;
			if (state.blkIndent !== 0) {
				oldBMarks.push(state.bMarks[nextLine]);
				oldBSCount.push(state.bsCount[nextLine]);
				oldTShift.push(state.tShift[nextLine]);
				oldSCount.push(state.sCount[nextLine]);
				state.sCount[nextLine] -= state.blkIndent;
			}
			break;
		}
		oldBMarks.push(state.bMarks[nextLine]);
		oldBSCount.push(state.bsCount[nextLine]);
		oldTShift.push(state.tShift[nextLine]);
		oldSCount.push(state.sCount[nextLine]);
		state.sCount[nextLine] = -1;
	}
	const oldIndent = state.blkIndent;
	state.blkIndent = 0;
	const token_o = state.push("blockquote_open", "blockquote", 1);
	token_o.markup = ">";
	const lines = [startLine, 0];
	token_o.map = lines;
	state.md.block.tokenize(state, startLine, nextLine);
	const token_c = state.push("blockquote_close", "blockquote", -1);
	token_c.markup = ">";
	state.lineMax = oldLineMax;
	state.parentType = oldParentType;
	lines[1] = state.line;
	for (let i = 0; i < oldTShift.length; i++) {
		state.bMarks[i + startLine] = oldBMarks[i];
		state.tShift[i + startLine] = oldTShift[i];
		state.sCount[i + startLine] = oldSCount[i];
		state.bsCount[i + startLine] = oldBSCount[i];
	}
	state.blkIndent = oldIndent;
	return true;
}
function hr(state, startLine, endLine, silent) {
	const max2 = state.eMarks[startLine];
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	const marker = state.src.charCodeAt(pos++);
	if (marker !== 42 && marker !== 45 && marker !== 95) return false;
	let cnt = 1;
	while (pos < max2) {
		const ch = state.src.charCodeAt(pos++);
		if (ch !== marker && !isSpace(ch)) return false;
		if (ch === marker) cnt++;
	}
	if (cnt < 3) return false;
	if (silent) return true;
	state.line = startLine + 1;
	const token = state.push("hr", "hr", 0);
	token.map = [startLine, state.line];
	token.markup = Array(cnt + 1).join(String.fromCharCode(marker));
	return true;
}
function skipBulletListMarker(state, startLine) {
	const max2 = state.eMarks[startLine];
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	const marker = state.src.charCodeAt(pos++);
	if (marker !== 42 && marker !== 45 && marker !== 43) return -1;
	if (pos < max2) {
		if (!isSpace(state.src.charCodeAt(pos))) return -1;
	}
	return pos;
}
function skipOrderedListMarker(state, startLine) {
	const start = state.bMarks[startLine] + state.tShift[startLine];
	const max2 = state.eMarks[startLine];
	let pos = start;
	if (pos + 1 >= max2) return -1;
	let ch = state.src.charCodeAt(pos++);
	if (ch < 48 || ch > 57) return -1;
	for (;;) {
		if (pos >= max2) return -1;
		ch = state.src.charCodeAt(pos++);
		if (ch >= 48 && ch <= 57) {
			if (pos - start >= 10) return -1;
			continue;
		}
		if (ch === 41 || ch === 46) break;
		return -1;
	}
	if (pos < max2) {
		ch = state.src.charCodeAt(pos);
		if (!isSpace(ch)) return -1;
	}
	return pos;
}
function markTightParagraphs(state, idx) {
	const level = state.level + 2;
	for (let i = idx + 2, l = state.tokens.length - 2; i < l; i++) if (state.tokens[i].level === level && state.tokens[i].type === "paragraph_open") {
		state.tokens[i + 2].hidden = true;
		state.tokens[i].hidden = true;
		i += 2;
	}
}
function list(state, startLine, endLine, silent) {
	let max2, pos, start, token;
	let nextLine = startLine;
	let tight = true;
	if (!state.md.options.allowIndentation && state.sCount[nextLine] - state.blkIndent >= 4) return false;
	if (!state.md.options.allowIndentation && state.listIndent >= 0 && state.sCount[nextLine] - state.listIndent >= 4 && state.sCount[nextLine] < state.blkIndent) return false;
	let isTerminatingParagraph = false;
	if (silent && state.parentType === "paragraph") {
		if (state.sCount[nextLine] >= state.blkIndent) isTerminatingParagraph = true;
	}
	let isOrdered;
	let markerValue;
	let posAfterMarker;
	if ((posAfterMarker = skipOrderedListMarker(state, nextLine)) >= 0) {
		isOrdered = true;
		start = state.bMarks[nextLine] + state.tShift[nextLine];
		markerValue = Number(state.src.slice(start, posAfterMarker - 1));
		if (isTerminatingParagraph && markerValue !== 1) return false;
	} else if ((posAfterMarker = skipBulletListMarker(state, nextLine)) >= 0) isOrdered = false;
	else return false;
	if (isTerminatingParagraph) {
		if (state.skipSpaces(posAfterMarker) >= state.eMarks[nextLine]) return false;
	}
	if (silent) return true;
	const markerCharCode = state.src.charCodeAt(posAfterMarker - 1);
	const listTokIdx = state.tokens.length;
	if (isOrdered) {
		token = state.push("ordered_list_open", "ol", 1);
		if (markerValue !== 1) token.attrs = [["start", markerValue]];
	} else token = state.push("bullet_list_open", "ul", 1);
	const listLines = [nextLine, 0];
	token.map = listLines;
	token.markup = String.fromCharCode(markerCharCode);
	let prevEmptyEnd = false;
	const terminatorRules = state.md.block.ruler.getRules("list");
	const oldParentType = state.parentType;
	state.parentType = "list";
	while (nextLine < endLine) {
		pos = posAfterMarker;
		max2 = state.eMarks[nextLine];
		const initial = state.sCount[nextLine] + posAfterMarker - (state.bMarks[nextLine] + state.tShift[nextLine]);
		let offset = initial;
		while (pos < max2) {
			const ch = state.src.charCodeAt(pos);
			if (ch === 9) offset += 4 - (offset + state.bsCount[nextLine]) % 4;
			else if (ch === 32) offset++;
			else break;
			pos++;
		}
		const contentStart = pos;
		let indentAfterMarker;
		if (contentStart >= max2) indentAfterMarker = 1;
		else indentAfterMarker = offset - initial;
		if (!state.md.options.allowIndentation && indentAfterMarker > 4) indentAfterMarker = 1;
		const indent = initial + indentAfterMarker;
		token = state.push("list_item_open", "li", 1);
		token.markup = String.fromCharCode(markerCharCode);
		const itemLines = [nextLine, 0];
		token.map = itemLines;
		if (isOrdered) token.info = state.src.slice(start, posAfterMarker - 1);
		const oldTight = state.tight;
		const oldTShift = state.tShift[nextLine];
		const oldSCount = state.sCount[nextLine];
		const oldListIndent = state.listIndent;
		state.listIndent = state.blkIndent;
		state.blkIndent = indent;
		state.tight = true;
		state.tShift[nextLine] = contentStart - state.bMarks[nextLine];
		state.sCount[nextLine] = offset;
		if (contentStart >= max2 && state.isEmpty(nextLine + 1)) state.line = Math.min(state.line + 2, endLine);
		else state.md.block.tokenize(state, nextLine, endLine);
		if (!state.tight || prevEmptyEnd) tight = false;
		prevEmptyEnd = state.line - nextLine > 1 && state.isEmpty(state.line - 1);
		state.blkIndent = state.listIndent;
		state.listIndent = oldListIndent;
		state.tShift[nextLine] = oldTShift;
		state.sCount[nextLine] = oldSCount;
		state.tight = oldTight;
		token = state.push("list_item_close", "li", -1);
		token.markup = String.fromCharCode(markerCharCode);
		nextLine = state.line;
		itemLines[1] = nextLine;
		if (nextLine >= endLine) break;
		if (state.sCount[nextLine] < state.blkIndent) break;
		if (!state.md.options.allowIndentation && state.sCount[nextLine] - state.blkIndent >= 4) break;
		let terminate = false;
		for (let i = 0, l = terminatorRules.length; i < l; i++) if (terminatorRules[i](state, nextLine, endLine, true)) {
			terminate = true;
			break;
		}
		if (terminate) break;
		if (isOrdered) {
			posAfterMarker = skipOrderedListMarker(state, nextLine);
			if (posAfterMarker < 0) break;
			start = state.bMarks[nextLine] + state.tShift[nextLine];
		} else {
			posAfterMarker = skipBulletListMarker(state, nextLine);
			if (posAfterMarker < 0) break;
		}
		if (markerCharCode !== state.src.charCodeAt(posAfterMarker - 1)) break;
	}
	if (isOrdered) token = state.push("ordered_list_close", "ol", -1);
	else token = state.push("bullet_list_close", "ul", -1);
	token.markup = String.fromCharCode(markerCharCode);
	listLines[1] = nextLine;
	state.line = nextLine;
	state.parentType = oldParentType;
	if (tight) markTightParagraphs(state, listTokIdx);
	return true;
}
function reference(state, startLine, _endLine, silent) {
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	let max2 = state.eMarks[startLine];
	let nextLine = startLine + 1;
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	if (state.src.charCodeAt(pos) !== 91) return false;
	function getNextLine(nextLine2) {
		const endLine = state.lineMax;
		if (nextLine2 >= endLine || state.isEmpty(nextLine2)) return null;
		let isContinuation = false;
		if (!state.md.options.allowIndentation && state.sCount[nextLine2] - state.blkIndent > 3) isContinuation = true;
		if (state.sCount[nextLine2] < 0) isContinuation = true;
		if (!isContinuation) {
			const terminatorRules = state.md.block.ruler.getRules("reference");
			const oldParentType = state.parentType;
			state.parentType = "reference";
			let terminate = false;
			for (let i = 0, l = terminatorRules.length; i < l; i++) if (terminatorRules[i](state, nextLine2, endLine, true)) {
				terminate = true;
				break;
			}
			state.parentType = oldParentType;
			if (terminate) return null;
		}
		const pos2 = state.bMarks[nextLine2] + state.tShift[nextLine2];
		const max3 = state.eMarks[nextLine2];
		return state.src.slice(pos2, max3 + 1);
	}
	let str = state.src.slice(pos, max2 + 1);
	max2 = str.length;
	let labelEnd = -1;
	for (pos = 1; pos < max2; pos++) {
		const ch = str.charCodeAt(pos);
		if (ch === 91) return false;
		else if (ch === 93) {
			labelEnd = pos;
			break;
		} else if (ch === 10) {
			const lineContent = getNextLine(nextLine);
			if (lineContent !== null) {
				str += lineContent;
				max2 = str.length;
				nextLine++;
			}
		} else if (ch === 92) {
			pos++;
			if (pos < max2 && str.charCodeAt(pos) === 10) {
				const lineContent = getNextLine(nextLine);
				if (lineContent !== null) {
					str += lineContent;
					max2 = str.length;
					nextLine++;
				}
			}
		}
	}
	if (labelEnd < 0 || str.charCodeAt(labelEnd + 1) !== 58) return false;
	for (pos = labelEnd + 2; pos < max2; pos++) {
		const ch = str.charCodeAt(pos);
		if (ch === 10) {
			const lineContent = getNextLine(nextLine);
			if (lineContent !== null) {
				str += lineContent;
				max2 = str.length;
				nextLine++;
			}
		} else if (isSpace(ch)) {} else break;
	}
	const destRes = state.md.helpers.parseLinkDestination(str, pos, max2);
	if (!destRes.ok) return false;
	const href = state.md.normalizeLink(destRes.str);
	if (!state.md.validateLink(href)) return false;
	pos = destRes.pos;
	const destEndPos = pos;
	const destEndLineNo = nextLine;
	const start = pos;
	for (; pos < max2; pos++) {
		const ch = str.charCodeAt(pos);
		if (ch === 10) {
			const lineContent = getNextLine(nextLine);
			if (lineContent !== null) {
				str += lineContent;
				max2 = str.length;
				nextLine++;
			}
		} else if (isSpace(ch)) {} else break;
	}
	let titleRes = state.md.helpers.parseLinkTitle(str, pos, max2);
	while (titleRes.can_continue) {
		const lineContent = getNextLine(nextLine);
		if (lineContent === null) break;
		str += lineContent;
		pos = max2;
		max2 = str.length;
		nextLine++;
		titleRes = state.md.helpers.parseLinkTitle(str, pos, max2, titleRes);
	}
	let title;
	if (pos < max2 && start !== pos && titleRes.ok) {
		title = titleRes.str;
		pos = titleRes.pos;
	} else {
		title = "";
		pos = destEndPos;
		nextLine = destEndLineNo;
	}
	while (pos < max2) {
		if (!isSpace(str.charCodeAt(pos))) break;
		pos++;
	}
	if (pos < max2 && str.charCodeAt(pos) !== 10) {
		if (title) {
			title = "";
			pos = destEndPos;
			nextLine = destEndLineNo;
			while (pos < max2) {
				if (!isSpace(str.charCodeAt(pos))) break;
				pos++;
			}
		}
	}
	if (pos < max2 && str.charCodeAt(pos) !== 10) return false;
	const label = normalizeReference(str.slice(1, labelEnd));
	if (!label) return false;
	if (silent) return true;
	if (typeof state.env.references === "undefined") state.env.references = {};
	if (typeof state.env.references[label] === "undefined") state.env.references[label] = {
		title,
		href
	};
	const token = state.push("reference_definition", "", 0);
	token.map = [startLine, nextLine];
	token.hidden = true;
	const meta = /* @__PURE__ */ Object.create(null);
	meta.label = label;
	token.meta = meta;
	state.line = nextLine;
	return true;
}
var html_blocks_default = [
	"address",
	"article",
	"aside",
	"base",
	"basefont",
	"blockquote",
	"body",
	"caption",
	"center",
	"col",
	"colgroup",
	"dd",
	"details",
	"dialog",
	"dir",
	"div",
	"dl",
	"dt",
	"fieldset",
	"figcaption",
	"figure",
	"footer",
	"form",
	"frame",
	"frameset",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"head",
	"header",
	"hr",
	"html",
	"iframe",
	"legend",
	"li",
	"link",
	"main",
	"menu",
	"menuitem",
	"nav",
	"noframes",
	"ol",
	"optgroup",
	"option",
	"p",
	"param",
	"search",
	"section",
	"summary",
	"table",
	"tbody",
	"td",
	"tfoot",
	"th",
	"thead",
	"title",
	"tr",
	"track",
	"ul"
];
var open_tag = `<[A-Za-z][A-Za-z0-9\\-]*(?:\\s+[a-zA-Z_:][a-zA-Z0-9:._-]*(?:\\s*=\\s*(?:[^"'=<>\`\\x00-\\x20]+|'[^']*'|"[^"]*"))?)*\\s*\\/?>`;
var close_tag = "<\\/[A-Za-z][A-Za-z0-9\\-]*\\s*>";
var HTML_TAG_RE = new RegExp(`^(?:${open_tag}|${close_tag}|<!---?>|<!--(?:[^-]|-[^-]|--[^>])*-->|<[?][\\s\\S]*?[?]>|<![A-Za-z][^>]*>|<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)`);
var HTML_OPEN_CLOSE_TAG_RE = new RegExp(`^(?:${open_tag}|${close_tag})`);
var HTML_SEQUENCES = [
	[
		/^<(script|pre|style|textarea)(?=(\s|>|$))/i,
		/<\/(script|pre|style|textarea)>/i,
		true
	],
	[
		/^<!--/,
		/-->/,
		true
	],
	[
		/^<\?/,
		/\?>/,
		true
	],
	[
		/^<![A-Za-z]/,
		/>/,
		true
	],
	[
		/^<!\[CDATA\[/,
		/\]\]>/,
		true
	],
	[
		new RegExp(`^</?(${html_blocks_default.join("|")})(?=(\\s|/?>|$))`, "i"),
		/^$/,
		true
	],
	[
		new RegExp(`${HTML_OPEN_CLOSE_TAG_RE.source}\\s*$`),
		/^$/,
		false
	]
];
function html_block(state, startLine, endLine, silent) {
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	let max2 = state.eMarks[startLine];
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	if (!state.md.options.html) return false;
	if (state.src.charCodeAt(pos) !== 60) return false;
	let lineText = state.src.slice(pos, max2);
	let i = 0;
	for (; i < HTML_SEQUENCES.length; i++) if (HTML_SEQUENCES[i][0].test(lineText)) break;
	if (i === HTML_SEQUENCES.length) return false;
	if (silent) return HTML_SEQUENCES[i][2];
	let nextLine = startLine + 1;
	const endsOnBlankLine = HTML_SEQUENCES[i][1].test("");
	if (!HTML_SEQUENCES[i][1].test(lineText)) for (; nextLine < endLine; nextLine++) {
		if (state.sCount[nextLine] < state.blkIndent) {
			if (endsOnBlankLine || !state.isEmpty(nextLine)) break;
		}
		pos = state.bMarks[nextLine] + state.tShift[nextLine];
		max2 = state.eMarks[nextLine];
		lineText = state.src.slice(pos, max2);
		if (HTML_SEQUENCES[i][1].test(lineText)) {
			if (lineText.length !== 0) nextLine++;
			break;
		}
	}
	state.line = nextLine;
	const token = state.push("html_block", "", 0);
	token.map = [startLine, nextLine];
	token.content = state.getLines(startLine, nextLine, state.blkIndent, true);
	return true;
}
function heading(state, startLine, endLine, silent) {
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	let max2 = state.eMarks[startLine];
	if (!state.md.options.allowIndentation && state.sCount[startLine] - state.blkIndent >= 4) return false;
	let ch = state.src.charCodeAt(pos);
	if (ch !== 35 || pos >= max2) return false;
	let level = 1;
	ch = state.src.charCodeAt(++pos);
	while (ch === 35 && pos < max2 && level <= 6) {
		level++;
		ch = state.src.charCodeAt(++pos);
	}
	if (level > 6 || pos < max2 && !isSpace(ch)) return false;
	if (silent) return true;
	max2 = state.skipSpacesBack(max2, pos);
	const tmp = state.skipCharsBack(max2, 35, pos);
	if (tmp > pos && isSpace(state.src.charCodeAt(tmp - 1))) max2 = tmp;
	state.line = startLine + 1;
	const token_o = state.push("heading_open", `h${level}`, 1);
	token_o.markup = "########".slice(0, level);
	token_o.map = [startLine, state.line];
	const token_i = state.push("inline", "", 0);
	token_i.content = asciiTrim(state.src.slice(pos, max2));
	token_i.map = [startLine, state.line];
	token_i.children = [];
	const token_c = state.push("heading_close", `h${level}`, -1);
	token_c.markup = "########".slice(0, level);
	return true;
}
function lheading(state, startLine, endLine) {
	const terminatorRules = state.md.block.ruler.getRules("paragraph");
	if (state.sCount[startLine] - state.blkIndent >= 4) return false;
	const oldParentType = state.parentType;
	state.parentType = "paragraph";
	let level = 0;
	let marker;
	let nextLine = startLine + 1;
	for (; nextLine < endLine && !state.isEmpty(nextLine); nextLine++) {
		if (state.sCount[nextLine] - state.blkIndent > 3) continue;
		if (state.sCount[nextLine] >= state.blkIndent) {
			let pos = state.bMarks[nextLine] + state.tShift[nextLine];
			const max2 = state.eMarks[nextLine];
			if (pos < max2) {
				marker = state.src.charCodeAt(pos);
				if (marker === 45 || marker === 61) {
					pos = state.skipChars(pos, marker);
					pos = state.skipSpaces(pos);
					if (pos >= max2) {
						level = marker === 61 ? 1 : 2;
						break;
					}
				}
			}
		}
		if (state.sCount[nextLine] < 0) continue;
		let terminate = false;
		for (let i = 0, l = terminatorRules.length; i < l; i++) if (terminatorRules[i](state, nextLine, endLine, true)) {
			terminate = true;
			break;
		}
		if (terminate) break;
	}
	if (!level) {
		state.parentType = oldParentType;
		return false;
	}
	const content = asciiTrim(state.getLines(startLine, nextLine, state.blkIndent, false));
	state.line = nextLine + 1;
	const token_o = state.push("heading_open", `h${level}`, 1);
	token_o.markup = String.fromCharCode(marker);
	token_o.map = [startLine, state.line];
	const token_i = state.push("inline", "", 0);
	token_i.content = content;
	token_i.map = [startLine, state.line - 1];
	token_i.children = [];
	const token_c = state.push("heading_close", `h${level}`, -1);
	token_c.markup = String.fromCharCode(marker);
	state.parentType = oldParentType;
	return true;
}
function paragraph(state, startLine, endLine) {
	const terminatorRules = state.md.block.ruler.getRules("paragraph");
	const oldParentType = state.parentType;
	let nextLine = startLine + 1;
	state.parentType = "paragraph";
	for (; nextLine < endLine && !state.isEmpty(nextLine); nextLine++) {
		if (!state.md.options.allowIndentation && state.sCount[nextLine] - state.blkIndent > 3) continue;
		if (state.sCount[nextLine] < 0) continue;
		let terminate = false;
		for (let i = 0, l = terminatorRules.length; i < l; i++) if (terminatorRules[i](state, nextLine, endLine, true)) {
			terminate = true;
			break;
		}
		if (terminate) break;
	}
	const content = asciiTrim(state.getLines(startLine, nextLine, state.blkIndent, false));
	state.line = nextLine;
	const token_o = state.push("paragraph_open", "p", 1);
	token_o.map = [startLine, state.line];
	const token_i = state.push("inline", "", 0);
	token_i.content = content;
	token_i.map = [startLine, state.line];
	token_i.children = [];
	state.push("paragraph_close", "p", -1);
	state.parentType = oldParentType;
	return true;
}
var _rules$1 = [
	[
		"table",
		table,
		["paragraph", "reference"]
	],
	["code", code],
	[
		"fence",
		fence,
		[
			"paragraph",
			"reference",
			"blockquote",
			"list"
		]
	],
	[
		"blockquote",
		blockquote,
		[
			"paragraph",
			"reference",
			"blockquote",
			"list"
		]
	],
	[
		"hr",
		hr,
		[
			"paragraph",
			"reference",
			"blockquote",
			"list"
		]
	],
	[
		"list",
		list,
		[
			"paragraph",
			"reference",
			"blockquote"
		]
	],
	["reference", reference],
	[
		"html_block",
		html_block,
		[
			"paragraph",
			"reference",
			"blockquote"
		]
	],
	[
		"heading",
		heading,
		[
			"paragraph",
			"reference",
			"blockquote"
		]
	],
	["lheading", lheading],
	["paragraph", paragraph]
];
var ParserBlock = class {
	constructor() {
		_defineProperty(
			this,
			/**
			* {@link Ruler} instance. Keep configuration of block rules.
			*/
			"ruler",
			new Ruler()
		);
		_defineProperty(this, "State", StateBlock);
		for (let i = 0; i < _rules$1.length; i++) this.ruler.push(_rules$1[i][0], _rules$1[i][1], { alt: (_rules$1[i][2] || []).slice() });
	}
	tokenize(state, startLine, endLine) {
		const rules = this.ruler.getRules("");
		const len = rules.length;
		const maxNesting = state.md.options.maxNesting;
		let line = startLine;
		let hasEmptyLines = false;
		while (line < endLine) {
			state.line = line = state.skipEmptyLines(line);
			if (line >= endLine) break;
			if (state.sCount[line] < state.blkIndent) break;
			if (state.level >= maxNesting) {
				state.line = endLine;
				break;
			}
			const prevLine = state.line;
			let ok = false;
			for (let i = 0; i < len; i++) {
				ok = rules[i](state, line, endLine, false);
				if (ok) {
					if (prevLine >= state.line) throw new Error("block rule didn't increment state.line");
					break;
				}
			}
			if (!ok) throw new Error("none of the block rules matched");
			state.tight = !hasEmptyLines;
			if (state.isEmpty(state.line - 1)) hasEmptyLines = true;
			line = state.line;
			if (line < endLine && state.isEmpty(line)) {
				hasEmptyLines = true;
				line++;
				state.line = line;
			}
		}
	}
	/**
	* Process input string and push block tokens into `outTokens`
	*/
	parse(src, md, env, outTokens) {
		if (!src) return;
		const state = new this.State(src, md, env, outTokens);
		this.tokenize(state, state.line, state.lineMax);
	}
};
var StateInline = class {
	constructor(src, md, env, outTokens) {
		_defineProperty(this, "pos", 0);
		_defineProperty(this, "level", 0);
		_defineProperty(this, "pending", "");
		_defineProperty(this, "pendingLevel", 0);
		_defineProperty(this, "cache", {});
		_defineProperty(this, "backticks", {});
		_defineProperty(this, "backticksScanned", false);
		_defineProperty(this, "linkLevel", 0);
		_defineProperty(this, "delimiters", []);
		_defineProperty(this, "_prev_delimiters", []);
		_defineProperty(this, "Token", Token);
		this.src = src;
		this.env = env;
		this.md = md;
		this.tokens = outTokens;
		this.tokens_meta = Array(outTokens.length);
		this.posMax = this.src.length;
	}
	pushPending() {
		const token = new Token("text", "", 0);
		token.content = this.pending;
		token.level = this.pendingLevel;
		this.tokens.push(token);
		this.pending = "";
		return token;
	}
	push(type, tag, nesting) {
		if (this.pending) this.pushPending();
		const token = new Token(type, tag, nesting);
		let token_meta = void 0;
		if (nesting < 0) {
			this.level--;
			this.delimiters = this._prev_delimiters.pop();
		}
		token.level = this.level;
		if (nesting > 0) {
			this.level++;
			this._prev_delimiters.push(this.delimiters);
			this.delimiters = [];
			token_meta = { delimiters: this.delimiters };
		}
		this.pendingLevel = this.level;
		this.tokens.push(token);
		this.tokens_meta.push(token_meta);
		return token;
	}
	scanDelims(start, canSplitWord) {
		const max2 = this.posMax;
		const marker = this.src.charCodeAt(start);
		let lastChar;
		if (start === 0) lastChar = 32;
		else if (start === 1) {
			lastChar = this.src.charCodeAt(0);
			if ((lastChar & 63488) === 55296) lastChar = 65533;
		} else {
			lastChar = this.src.charCodeAt(start - 1);
			if ((lastChar & 64512) === 56320) {
				const highSurr = this.src.charCodeAt(start - 2);
				lastChar = (highSurr & 64512) === 55296 ? 65536 + (highSurr - 55296 << 10) + (lastChar - 56320) : 65533;
			} else if ((lastChar & 64512) === 55296) lastChar = 65533;
		}
		let pos = start;
		while (pos < max2 && this.src.charCodeAt(pos) === marker) pos++;
		const count = pos - start;
		let nextChar = pos < max2 ? this.src.charCodeAt(pos) : 32;
		if ((nextChar & 64512) === 55296) {
			const lowSurr = this.src.charCodeAt(pos + 1);
			nextChar = (lowSurr & 64512) === 56320 ? 65536 + (nextChar - 55296 << 10) + (lowSurr - 56320) : 65533;
		} else if ((nextChar & 64512) === 56320) nextChar = 65533;
		const isLastPunctChar = isMdAsciiPunct(lastChar) || isPunctCharCode(lastChar);
		const isNextPunctChar = isMdAsciiPunct(nextChar) || isPunctCharCode(nextChar);
		const isLastWhiteSpace = isWhiteSpace(lastChar);
		const isNextWhiteSpace = isWhiteSpace(nextChar);
		const left_flanking = !isNextWhiteSpace && (!isNextPunctChar || isLastWhiteSpace || isLastPunctChar);
		const right_flanking = !isLastWhiteSpace && (!isLastPunctChar || isNextWhiteSpace || isNextPunctChar);
		return {
			can_open: left_flanking && (canSplitWord || !right_flanking || isLastPunctChar),
			can_close: right_flanking && (canSplitWord || !left_flanking || isNextPunctChar),
			length: count
		};
	}
};
function isTerminatorChar(ch) {
	switch (ch) {
		case 10:
		case 33:
		case 35:
		case 36:
		case 37:
		case 38:
		case 42:
		case 43:
		case 45:
		case 58:
		case 60:
		case 61:
		case 62:
		case 64:
		case 91:
		case 92:
		case 93:
		case 94:
		case 95:
		case 96:
		case 123:
		case 125:
		case 126: return true;
		default: return false;
	}
}
function text(state, silent) {
	let pos = state.pos;
	while (pos < state.posMax && !isTerminatorChar(state.src.charCodeAt(pos))) pos++;
	if (pos === state.pos) return false;
	if (!silent) state.pending += state.src.slice(state.pos, pos);
	state.pos = pos;
	return true;
}
function isAsciiAlpha(code3) {
	return code3 >= 65 && code3 <= 90 || code3 >= 97 && code3 <= 122;
}
function isSchemeChar(code3) {
	return code3 >= 65 && code3 <= 90 || code3 >= 97 && code3 <= 122 || code3 >= 48 && code3 <= 57 || code3 === 43 || code3 === 45 || code3 === 46;
}
function linkify(state, silent) {
	if (!state.md.options.linkify) return false;
	if (state.linkLevel > 0) return false;
	const pos = state.pos;
	const max2 = state.posMax;
	if (pos + 3 > max2) return false;
	if (state.src.charCodeAt(pos) !== 58) return false;
	if (state.src.charCodeAt(pos + 1) !== 47) return false;
	if (state.src.charCodeAt(pos + 2) !== 47) return false;
	const protoMin = pos - Math.min(10, state.pending.length, pos);
	let protoStart = pos;
	while (protoStart > protoMin && isSchemeChar(state.src.charCodeAt(protoStart - 1))) protoStart--;
	if (protoStart === pos || !isAsciiAlpha(state.src.charCodeAt(protoStart))) return false;
	const protoLength = pos - protoStart;
	const link3 = state.md.linkify.matchAtStart(state.src.slice(protoStart));
	if (!link3) return false;
	let url = link3.url;
	if (url.length <= protoLength) return false;
	let urlEnd = url.length;
	while (urlEnd > 0 && url.charCodeAt(urlEnd - 1) === 42) urlEnd--;
	if (urlEnd !== url.length) url = url.slice(0, urlEnd);
	const fullUrl = state.md.normalizeLink(url);
	if (!state.md.validateLink(fullUrl)) return false;
	if (!silent) {
		state.pending = state.pending.slice(0, -protoLength);
		const token_o = state.push("link_open", "a", 1);
		token_o.attrs = [["href", fullUrl]];
		token_o.markup = "linkify";
		token_o.info = "auto";
		const token_t = state.push("text", "", 0);
		token_t.content = state.md.normalizeLinkText(url);
		const token_c = state.push("link_close", "a", -1);
		token_c.markup = "linkify";
		token_c.info = "auto";
	}
	state.pos += url.length - protoLength;
	return true;
}
function newline(state, silent) {
	let pos = state.pos;
	if (state.src.charCodeAt(pos) !== 10) return false;
	const pmax = state.pending.length - 1;
	const max2 = state.posMax;
	if (!silent) if (pmax >= 0 && state.pending.charCodeAt(pmax) === 32) if (pmax >= 1 && state.pending.charCodeAt(pmax - 1) === 32) {
		let ws = pmax - 1;
		while (ws >= 1 && state.pending.charCodeAt(ws - 1) === 32) ws--;
		state.pending = state.pending.slice(0, ws);
		state.push("hardbreak", "br", 0);
	} else {
		state.pending = state.pending.slice(0, -1);
		state.push("softbreak", "br", 0);
	}
	else state.push("softbreak", "br", 0);
	pos++;
	while (pos < max2 && isSpace(state.src.charCodeAt(pos))) pos++;
	state.pos = pos;
	return true;
}
var ESCAPED = [];
for (let i = 0; i < 256; i++) ESCAPED.push(0);
"\\!\"#$%&'()*+,./:;<=>?@[]^_`{|}~-".split("").forEach(function(ch) {
	ESCAPED[ch.charCodeAt(0)] = 1;
});
function escape(state, silent) {
	let pos = state.pos;
	const max2 = state.posMax;
	if (state.src.charCodeAt(pos) !== 92) return false;
	pos++;
	if (pos >= max2) return false;
	let ch1 = state.src.charCodeAt(pos);
	if (ch1 === 10) {
		if (!silent) state.push("hardbreak", "br", 0);
		pos++;
		while (pos < max2) {
			ch1 = state.src.charCodeAt(pos);
			if (!isSpace(ch1)) break;
			pos++;
		}
		state.pos = pos;
		return true;
	}
	if (ch1 === 32) {
		if (!silent) {
			const token = state.push("text_special", "", 0);
			token.content = "\\";
			token.markup = "\\";
			token.info = "escape";
		}
		state.pos = pos;
		return true;
	}
	let escapedStr = state.src[pos];
	if (ch1 >= 55296 && ch1 <= 56319 && pos + 1 < max2) {
		const ch2 = state.src.charCodeAt(pos + 1);
		if (ch2 >= 56320 && ch2 <= 57343) {
			escapedStr += state.src[pos + 1];
			pos++;
		}
	}
	const origStr = "\\" + escapedStr;
	if (!silent) {
		const token = state.push("text_special", "", 0);
		if (ch1 < 256 && ESCAPED[ch1] !== 0) token.content = escapedStr;
		else token.content = origStr;
		token.markup = origStr;
		token.info = "escape";
	}
	state.pos = pos + 1;
	return true;
}
function buildLastRuns(src) {
	const lastRuns = {};
	let pos = 0;
	while ((pos = src.indexOf("`", pos)) !== -1) {
		const start = pos;
		while (src.charCodeAt(++pos) === 96);
		lastRuns[pos - start] = start;
	}
	return lastRuns;
}
function backtick(state, silent) {
	var _state$backticks$open;
	const start = state.pos;
	if (state.src.charCodeAt(start) !== 96) return false;
	const max2 = state.posMax;
	let pos = start + 1;
	while (pos < max2 && state.src.charCodeAt(pos) === 96) pos++;
	const marker = state.src.slice(start, pos);
	const openerLength = marker.length;
	if (!state.backticksScanned) {
		state.backticks = buildLastRuns(state.src);
		state.backticksScanned = true;
	}
	if (((_state$backticks$open = state.backticks[openerLength]) !== null && _state$backticks$open !== void 0 ? _state$backticks$open : -1) >= pos) {
		let matchEnd = pos;
		let matchStart;
		while ((matchStart = state.src.indexOf("`", matchEnd)) !== -1 && matchStart < max2) {
			matchEnd = matchStart + 1;
			while (state.src.charCodeAt(matchEnd) === 96) matchEnd++;
			if (matchEnd > max2) break;
			if (matchEnd - matchStart === openerLength) {
				if (!silent) {
					const token = state.push("code_inline", "code", 0);
					token.markup = marker;
					let content = state.src.slice(pos, matchStart).replace(/\n/g, " ");
					if (content.startsWith(" ") && content.endsWith(" ") && /[^ ]/.test(content)) content = content.slice(1, -1);
					token.content = content;
				}
				state.pos = matchEnd;
				return true;
			}
		}
	}
	if (!silent) state.pending += marker;
	state.pos = pos;
	return true;
}
function strikethrough_tokenize(state, silent) {
	const start = state.pos;
	const marker = state.src.charCodeAt(start);
	if (silent) return false;
	if (marker !== 126) return false;
	const scanned = state.scanDelims(state.pos, true);
	let len = scanned.length;
	const ch = String.fromCharCode(marker);
	if (len < 2) return false;
	let token;
	if (len % 2) {
		token = state.push("text", "", 0);
		token.content = ch;
		len--;
	}
	for (let i = 0; i < len; i += 2) {
		token = state.push("text", "", 0);
		token.content = ch + ch;
		state.delimiters.push({
			marker,
			length: 0,
			token: state.tokens.length - 1,
			end: -1,
			open: scanned.can_open,
			close: scanned.can_close
		});
	}
	state.pos += scanned.length;
	return true;
}
function postProcess$1(state, delimiters) {
	let token;
	const loneMarkers = [];
	const max2 = delimiters.length;
	for (let i = 0; i < max2; i++) {
		const startDelim = delimiters[i];
		if (startDelim.marker !== 126) continue;
		if (startDelim.end === -1) continue;
		const endDelim = delimiters[startDelim.end];
		token = state.tokens[startDelim.token];
		token.type = "s_open";
		token.tag = "s";
		token.nesting = 1;
		token.markup = "~~";
		token.content = "";
		token = state.tokens[endDelim.token];
		token.type = "s_close";
		token.tag = "s";
		token.nesting = -1;
		token.markup = "~~";
		token.content = "";
		if (state.tokens[endDelim.token - 1].type === "text" && state.tokens[endDelim.token - 1].content === "~") loneMarkers.push(endDelim.token - 1);
	}
	while (loneMarkers.length) {
		const i = loneMarkers.pop();
		let j = i + 1;
		while (j < state.tokens.length && state.tokens[j].type === "s_close") j++;
		j--;
		if (i !== j) {
			token = state.tokens[j];
			state.tokens[j] = state.tokens[i];
			state.tokens[i] = token;
		}
	}
}
function strikethrough_postProcess(state) {
	const tokens_meta = state.tokens_meta;
	const max2 = state.tokens_meta.length;
	postProcess$1(state, state.delimiters);
	for (let curr = 0; curr < max2; curr++) {
		var _tokens_meta$curr;
		const delimiters = (_tokens_meta$curr = tokens_meta[curr]) === null || _tokens_meta$curr === void 0 ? void 0 : _tokens_meta$curr.delimiters;
		if (delimiters) postProcess$1(state, delimiters);
	}
}
var strikethrough_default = {
	tokenize: strikethrough_tokenize,
	postProcess: strikethrough_postProcess
};
function emphasis_tokenize(state, silent) {
	const start = state.pos;
	const marker = state.src.charCodeAt(start);
	if (silent) return false;
	if (marker !== 95 && marker !== 42) return false;
	const scanned = state.scanDelims(state.pos, marker === 42);
	for (let i = 0; i < scanned.length; i++) {
		const token = state.push("text", "", 0);
		token.content = String.fromCharCode(marker);
		state.delimiters.push({
			marker,
			length: scanned.length,
			token: state.tokens.length - 1,
			end: -1,
			open: scanned.can_open,
			close: scanned.can_close
		});
	}
	state.pos += scanned.length;
	return true;
}
function postProcess(state, delimiters) {
	const max2 = delimiters.length;
	for (let i = max2 - 1; i >= 0; i--) {
		const startDelim = delimiters[i];
		if (startDelim.marker !== 95 && startDelim.marker !== 42) continue;
		if (startDelim.end === -1) continue;
		const endDelim = delimiters[startDelim.end];
		const isStrong = i > 0 && delimiters[i - 1].end === startDelim.end + 1 && delimiters[i - 1].marker === startDelim.marker && delimiters[i - 1].token === startDelim.token - 1 && delimiters[startDelim.end + 1].token === endDelim.token + 1;
		const ch = String.fromCharCode(startDelim.marker);
		const token_o = state.tokens[startDelim.token];
		token_o.type = isStrong ? "strong_open" : "em_open";
		token_o.tag = isStrong ? "strong" : "em";
		token_o.nesting = 1;
		token_o.markup = isStrong ? ch + ch : ch;
		token_o.content = "";
		const token_c = state.tokens[endDelim.token];
		token_c.type = isStrong ? "strong_close" : "em_close";
		token_c.tag = isStrong ? "strong" : "em";
		token_c.nesting = -1;
		token_c.markup = isStrong ? ch + ch : ch;
		token_c.content = "";
		if (isStrong) {
			state.tokens[delimiters[i - 1].token].content = "";
			state.tokens[delimiters[startDelim.end + 1].token].content = "";
			i--;
		}
	}
}
function emphasis_post_process(state) {
	const tokens_meta = state.tokens_meta;
	const max2 = state.tokens_meta.length;
	postProcess(state, state.delimiters);
	for (let curr = 0; curr < max2; curr++) {
		var _tokens_meta$curr;
		const delimiters = (_tokens_meta$curr = tokens_meta[curr]) === null || _tokens_meta$curr === void 0 ? void 0 : _tokens_meta$curr.delimiters;
		if (delimiters) postProcess(state, delimiters);
	}
}
var emphasis_default = {
	tokenize: emphasis_tokenize,
	postProcess: emphasis_post_process
};
function link$1(state, silent) {
	let code3, label, res, ref;
	let href = "";
	let title = "";
	let start = state.pos;
	let parseReference = true;
	if (state.src.charCodeAt(state.pos) !== 91) return false;
	const oldPos = state.pos;
	const max2 = state.posMax;
	const labelStart = state.pos + 1;
	const labelEnd = state.md.helpers.parseLinkLabel(state, state.pos, true);
	if (labelEnd < 0) return false;
	let pos = labelEnd + 1;
	if (pos < max2 && state.src.charCodeAt(pos) === 40) {
		parseReference = false;
		pos++;
		for (; pos < max2; pos++) {
			code3 = state.src.charCodeAt(pos);
			if (!isSpace(code3) && code3 !== 10) break;
		}
		if (pos >= max2) return false;
		start = pos;
		res = state.md.helpers.parseLinkDestination(state.src, pos, state.posMax);
		if (res.ok) {
			href = state.md.normalizeLink(res.str);
			if (state.md.validateLink(href)) pos = res.pos;
			else href = "";
			start = pos;
			for (; pos < max2; pos++) {
				code3 = state.src.charCodeAt(pos);
				if (!isSpace(code3) && code3 !== 10) break;
			}
			res = state.md.helpers.parseLinkTitle(state.src, pos, state.posMax);
			if (pos < max2 && start !== pos && res.ok) {
				title = res.str;
				pos = res.pos;
				for (; pos < max2; pos++) {
					code3 = state.src.charCodeAt(pos);
					if (!isSpace(code3) && code3 !== 10) break;
				}
			}
		}
		if (pos >= max2 || state.src.charCodeAt(pos) !== 41) parseReference = true;
		pos++;
	}
	if (parseReference) {
		if (typeof state.env.references === "undefined") return false;
		if (pos < max2 && state.src.charCodeAt(pos) === 91) {
			start = pos + 1;
			pos = state.md.helpers.parseLinkLabel(state, pos);
			if (pos >= 0) label = state.src.slice(start, pos++);
			else pos = labelEnd + 1;
		} else pos = labelEnd + 1;
		if (!label) label = state.src.slice(labelStart, labelEnd);
		label = normalizeReference(label);
		ref = state.env.references[label];
		if (!ref) {
			state.pos = oldPos;
			return false;
		}
		href = ref.href;
		title = ref.title;
	}
	if (!silent) {
		state.pos = labelStart;
		state.posMax = labelEnd;
		const token_o = state.push("link_open", "a", 1);
		const attrs = [["href", href]];
		token_o.attrs = attrs;
		if (title) attrs.push(["title", title]);
		if (label) {
			const meta = /* @__PURE__ */ Object.create(null);
			meta.label = label;
			token_o.meta = meta;
		}
		state.linkLevel++;
		state.md.inline.tokenize(state);
		state.linkLevel--;
		state.push("link_close", "a", -1);
	}
	state.pos = pos;
	state.posMax = max2;
	return true;
}
function image$1(state, silent) {
	let code3, content, label, pos, ref, res, title, start;
	let href = "";
	const oldPos = state.pos;
	const max2 = state.posMax;
	if (state.src.charCodeAt(state.pos) !== 33) return false;
	if (state.src.charCodeAt(state.pos + 1) !== 91) return false;
	const labelStart = state.pos + 2;
	const labelEnd = state.md.helpers.parseLinkLabel(state, state.pos + 1, false);
	if (labelEnd < 0) return false;
	pos = labelEnd + 1;
	if (pos < max2 && state.src.charCodeAt(pos) === 40) {
		pos++;
		for (; pos < max2; pos++) {
			code3 = state.src.charCodeAt(pos);
			if (!isSpace(code3) && code3 !== 10) break;
		}
		if (pos >= max2) return false;
		start = pos;
		res = state.md.helpers.parseLinkDestination(state.src, pos, state.posMax);
		if (res.ok) {
			href = state.md.normalizeLink(res.str);
			if (state.md.validateLink(href)) pos = res.pos;
			else href = "";
		}
		start = pos;
		for (; pos < max2; pos++) {
			code3 = state.src.charCodeAt(pos);
			if (!isSpace(code3) && code3 !== 10) break;
		}
		res = state.md.helpers.parseLinkTitle(state.src, pos, state.posMax);
		if (pos < max2 && start !== pos && res.ok) {
			title = res.str;
			pos = res.pos;
			for (; pos < max2; pos++) {
				code3 = state.src.charCodeAt(pos);
				if (!isSpace(code3) && code3 !== 10) break;
			}
		} else title = "";
		if (pos >= max2 || state.src.charCodeAt(pos) !== 41) {
			state.pos = oldPos;
			return false;
		}
		pos++;
	} else {
		if (typeof state.env.references === "undefined") return false;
		if (pos < max2 && state.src.charCodeAt(pos) === 91) {
			start = pos + 1;
			pos = state.md.helpers.parseLinkLabel(state, pos);
			if (pos >= 0) label = state.src.slice(start, pos++);
			else pos = labelEnd + 1;
		} else pos = labelEnd + 1;
		if (!label) label = state.src.slice(labelStart, labelEnd);
		label = normalizeReference(label);
		ref = state.env.references[label];
		if (!ref) {
			state.pos = oldPos;
			return false;
		}
		href = ref.href;
		title = ref.title;
	}
	if (!silent) {
		content = state.src.slice(labelStart, labelEnd);
		const tokens = [];
		state.md.inline.parse(content, state.md, state.env, tokens);
		const token = state.push("image", "img", 0);
		const attrs = [["src", href], ["alt", ""]];
		token.attrs = attrs;
		token.children = tokens;
		token.content = content;
		if (title) attrs.push(["title", title]);
		if (label) {
			const meta = /* @__PURE__ */ Object.create(null);
			meta.label = label;
			token.meta = meta;
		}
	}
	state.pos = pos;
	state.posMax = max2;
	return true;
}
var EMAIL_RE = /^([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)$/;
var AUTOLINK_RE = /^([a-zA-Z][a-zA-Z0-9+.-]{1,31}):([^<>\x00-\x20]*)$/;
function autolink(state, silent) {
	let pos = state.pos;
	if (state.src.charCodeAt(pos) !== 60) return false;
	const start = state.pos;
	const max2 = state.posMax;
	for (;;) {
		if (++pos >= max2) return false;
		const ch = state.src.charCodeAt(pos);
		if (ch === 60) return false;
		if (ch === 62) break;
	}
	const url = state.src.slice(start + 1, pos);
	if (AUTOLINK_RE.test(url)) {
		const fullUrl = state.md.normalizeLink(url);
		if (!state.md.validateLink(fullUrl)) return false;
		if (!silent) {
			const token_o = state.push("link_open", "a", 1);
			token_o.attrs = [["href", fullUrl]];
			token_o.markup = "autolink";
			token_o.info = "auto";
			const token_t = state.push("text", "", 0);
			token_t.content = state.md.normalizeLinkText(url);
			const token_c = state.push("link_close", "a", -1);
			token_c.markup = "autolink";
			token_c.info = "auto";
		}
		state.pos += url.length + 2;
		return true;
	}
	if (EMAIL_RE.test(url)) {
		const fullUrl = state.md.normalizeLink(`mailto:${url}`);
		if (!state.md.validateLink(fullUrl)) return false;
		if (!silent) {
			const token_o = state.push("link_open", "a", 1);
			token_o.attrs = [["href", fullUrl]];
			token_o.markup = "autolink";
			token_o.info = "auto";
			const token_t = state.push("text", "", 0);
			token_t.content = state.md.normalizeLinkText(url);
			const token_c = state.push("link_close", "a", -1);
			token_c.markup = "autolink";
			token_c.info = "auto";
		}
		state.pos += url.length + 2;
		return true;
	}
	return false;
}
function isLinkOpen(str) {
	return /^<a[>\s]/i.test(str);
}
function isLinkClose(str) {
	return /^<\/a\s*>/i.test(str);
}
function isLetter(ch) {
	const lc = ch | 32;
	return lc >= 97 && lc <= 122;
}
function html_inline(state, silent) {
	if (!state.md.options.html) return false;
	const max2 = state.posMax;
	const pos = state.pos;
	if (state.src.charCodeAt(pos) !== 60 || pos + 2 >= max2) return false;
	const ch = state.src.charCodeAt(pos + 1);
	if (ch !== 33 && ch !== 63 && ch !== 47 && !isLetter(ch)) return false;
	const match = state.src.slice(pos).match(HTML_TAG_RE);
	if (!match) return false;
	if (!silent) {
		const token = state.push("html_inline", "", 0);
		token.content = match[0];
		if (isLinkOpen(token.content)) state.linkLevel++;
		if (isLinkClose(token.content)) state.linkLevel--;
	}
	state.pos += match[0].length;
	return true;
}
var DIGITAL_RE = /^&#((?:x[a-f0-9]{1,6}|[0-9]{1,7}));/i;
var NAMED_RE = /^&([a-z][a-z0-9]{1,31});/i;
function entity(state, silent) {
	const pos = state.pos;
	const max2 = state.posMax;
	if (state.src.charCodeAt(pos) !== 38) return false;
	if (pos + 1 >= max2) return false;
	if (state.src.charCodeAt(pos + 1) === 35) {
		const match = state.src.slice(pos).match(DIGITAL_RE);
		if (match) {
			if (!silent) {
				const code3 = match[1][0].toLowerCase() === "x" ? parseInt(match[1].slice(1), 16) : parseInt(match[1], 10);
				const token = state.push("text_special", "", 0);
				token.content = isValidEntityCode(code3) ? fromCodePoint(code3) : fromCodePoint(65533);
				token.markup = match[0];
				token.info = "entity";
			}
			state.pos += match[0].length;
			return true;
		}
	} else {
		const match = state.src.slice(pos).match(NAMED_RE);
		if (match) {
			const decoded = decodeHTMLStrict(match[0]);
			if (decoded !== match[0]) {
				if (!silent) {
					const token = state.push("text_special", "", 0);
					token.content = decoded;
					token.markup = match[0];
					token.info = "entity";
				}
				state.pos += match[0].length;
				return true;
			}
		}
	}
	return false;
}
function processDelimiters(delimiters) {
	const openersBottom = {};
	const max2 = delimiters.length;
	if (!max2) return;
	let headerIdx = 0;
	let lastTokenIdx = -2;
	const jumps = [];
	for (let closerIdx = 0; closerIdx < max2; closerIdx++) {
		const closer = delimiters[closerIdx];
		jumps.push(0);
		if (delimiters[headerIdx].marker !== closer.marker || lastTokenIdx !== closer.token - 1) headerIdx = closerIdx;
		lastTokenIdx = closer.token;
		closer.length = closer.length || 0;
		if (!closer.close) continue;
		if (!openersBottom.hasOwnProperty(closer.marker)) openersBottom[closer.marker] = [
			-1,
			-1,
			-1,
			-1,
			-1,
			-1
		];
		const minOpenerIdx = openersBottom[closer.marker][(closer.open ? 3 : 0) + closer.length % 3];
		let openerIdx = headerIdx - jumps[headerIdx] - 1;
		let newMinOpenerIdx = openerIdx;
		for (; openerIdx > minOpenerIdx; openerIdx -= jumps[openerIdx] + 1) {
			const opener = delimiters[openerIdx];
			if (opener.marker !== closer.marker) continue;
			if (opener.open && opener.end < 0) {
				let isOddMatch = false;
				if (opener.close || closer.open) {
					if ((opener.length + closer.length) % 3 === 0) {
						if (opener.length % 3 !== 0 || closer.length % 3 !== 0) isOddMatch = true;
					}
				}
				if (!isOddMatch) {
					const lastJump = openerIdx > 0 && !delimiters[openerIdx - 1].open ? jumps[openerIdx - 1] + 1 : 0;
					jumps[closerIdx] = closerIdx - openerIdx + lastJump;
					jumps[openerIdx] = lastJump;
					closer.open = false;
					opener.end = closerIdx;
					opener.close = false;
					newMinOpenerIdx = -1;
					lastTokenIdx = -2;
					break;
				}
			}
		}
		if (newMinOpenerIdx !== -1) openersBottom[closer.marker][(closer.open ? 3 : 0) + (closer.length || 0) % 3] = newMinOpenerIdx;
	}
}
function link_pairs(state) {
	const tokens_meta = state.tokens_meta;
	const max2 = state.tokens_meta.length;
	processDelimiters(state.delimiters);
	for (let curr = 0; curr < max2; curr++) {
		var _tokens_meta$curr;
		const delimiters = (_tokens_meta$curr = tokens_meta[curr]) === null || _tokens_meta$curr === void 0 ? void 0 : _tokens_meta$curr.delimiters;
		if (delimiters) processDelimiters(delimiters);
	}
}
function fragments_join(state) {
	let curr, last;
	let level = 0;
	const tokens = state.tokens;
	const max2 = state.tokens.length;
	for (curr = last = 0; curr < max2; curr++) {
		if (tokens[curr].nesting < 0) level--;
		tokens[curr].level = level;
		if (tokens[curr].nesting > 0) level++;
		if (tokens[curr].type === "text" && curr + 1 < max2 && tokens[curr + 1].type === "text") tokens[curr + 1].content = tokens[curr].content + tokens[curr + 1].content;
		else {
			if (curr !== last) tokens[last] = tokens[curr];
			last++;
		}
	}
	if (curr !== last) tokens.length = last;
}
var _rules = [
	["text", text],
	["linkify", linkify],
	["newline", newline],
	["escape", escape],
	["backticks", backtick],
	["strikethrough", strikethrough_default.tokenize],
	["emphasis", emphasis_default.tokenize],
	["link", link$1],
	["image", image$1],
	["autolink", autolink],
	["html_inline", html_inline],
	["entity", entity]
];
var _rules2 = [
	["balance_pairs", link_pairs],
	["strikethrough", strikethrough_default.postProcess],
	["emphasis", emphasis_default.postProcess],
	["fragments_join", fragments_join]
];
var ParserInline = class {
	constructor() {
		_defineProperty(
			this,
			/**
			* {@link Ruler} instance. Keep configuration of inline rules.
			*/
			"ruler",
			new Ruler()
		);
		_defineProperty(
			this,
			/**
			* {@link Ruler} instance. Second ruler used for post-processing
			* (e.g. in emphasis-like rules).
			*/
			"ruler2",
			new Ruler()
		);
		_defineProperty(this, "State", StateInline);
		for (let i = 0; i < _rules.length; i++) this.ruler.push(_rules[i][0], _rules[i][1]);
		for (let i = 0; i < _rules2.length; i++) this.ruler2.push(_rules2[i][0], _rules2[i][1]);
	}
	skipToken(state) {
		const pos = state.pos;
		const rules = this.ruler.getRules("");
		const len = rules.length;
		const maxNesting = state.md.options.maxNesting;
		const cache = state.cache;
		if (typeof cache[pos] !== "undefined") {
			state.pos = cache[pos];
			return;
		}
		let ok = false;
		if (state.level < maxNesting) for (let i = 0; i < len; i++) {
			state.level++;
			ok = rules[i](state, true);
			state.level--;
			if (ok) {
				if (pos >= state.pos) throw new Error("inline rule didn't increment state.pos");
				break;
			}
		}
		else state.pos = state.posMax;
		if (!ok) state.pos++;
		cache[pos] = state.pos;
	}
	tokenize(state) {
		const rules = this.ruler.getRules("");
		const len = rules.length;
		const end = state.posMax;
		const maxNesting = state.md.options.maxNesting;
		while (state.pos < end) {
			const prevPos = state.pos;
			let ok = false;
			if (state.level < maxNesting) for (let i = 0; i < len; i++) {
				ok = rules[i](state, false);
				if (ok) {
					if (prevPos >= state.pos) throw new Error("inline rule didn't increment state.pos");
					break;
				}
			}
			if (ok) {
				if (state.pos >= end) break;
				continue;
			}
			state.pending += state.src[state.pos++];
		}
		if (state.pending) state.pushPending();
	}
	/**
	* Process input string and push inline tokens into `outTokens`
	*/
	parse(str, md, env, outTokens) {
		const state = new this.State(str, md, env, outTokens);
		this.tokenize(state);
		const rules = this.ruler2.getRules("");
		const len = rules.length;
		for (let i = 0; i < len; i++) rules[i](state);
	}
};
var config = {
	default: {
		options: {
			html: false,
			xhtmlOut: false,
			breaks: false,
			langPrefix: "language-",
			linkify: false,
			typographer: false,
			quotes: "“”‘’",
			highlight: null,
			maxNesting: 100
		},
		components: {
			core: {},
			block: {},
			inline: {}
		}
	},
	zero: {
		options: {
			html: false,
			xhtmlOut: false,
			breaks: false,
			langPrefix: "language-",
			linkify: false,
			typographer: false,
			quotes: "“”‘’",
			highlight: null,
			maxNesting: 20
		},
		components: {
			core: { rules: [
				"normalize",
				"block",
				"strip_references",
				"inline",
				"text_join"
			] },
			block: { rules: ["paragraph"] },
			inline: {
				rules: ["text"],
				rules2: ["balance_pairs", "fragments_join"]
			}
		}
	},
	commonmark: {
		options: {
			html: true,
			xhtmlOut: true,
			breaks: false,
			langPrefix: "language-",
			linkify: false,
			typographer: false,
			quotes: "“”‘’",
			highlight: null,
			maxNesting: 20
		},
		components: {
			core: { rules: [
				"normalize",
				"block",
				"strip_references",
				"inline",
				"text_join"
			] },
			block: { rules: [
				"blockquote",
				"code",
				"fence",
				"heading",
				"hr",
				"html_block",
				"lheading",
				"list",
				"reference",
				"paragraph"
			] },
			inline: {
				rules: [
					"autolink",
					"backticks",
					"emphasis",
					"entity",
					"escape",
					"html_inline",
					"image",
					"link",
					"newline",
					"text"
				],
				rules2: [
					"balance_pairs",
					"emphasis",
					"fragments_join"
				]
			}
		}
	}
};
var BAD_PROTO_RE = /^(vbscript|javascript|file|data):/;
var GOOD_DATA_RE = /^data:image\/(gif|png|jpeg|webp);/;
var RECODE_HOSTNAME_FOR = [
	"http:",
	"https:",
	"mailto:"
];
var MarkdownIt = class {
	/**
	* Link validation function. CommonMark allows too much in links. By default
	* we disable `javascript:`, `vbscript:`, `file:` schemas, and almost all `data:...` schemas
	* except some embedded image types.
	*
	* You can change this behaviour:
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	* const md = new MarkdownIt()
	*
	* // enable everything
	* md.validateLink = function () { return true; }
	* ```
	*/
	validateLink(url) {
		const str = url.trim().toLowerCase();
		return BAD_PROTO_RE.test(str) ? GOOD_DATA_RE.test(str) : true;
	}
	/**
	* Function used to encode link url to a machine-readable format,
	* which includes url-encoding, punycode, etc.
	*/
	normalizeLink(url) {
		const parsed = parse_default(url, true);
		if (parsed.hostname) {
			if (!parsed.protocol || RECODE_HOSTNAME_FOR.indexOf(parsed.protocol) >= 0) try {
				parsed.hostname = punycode_es6_default.toASCII(parsed.hostname);
			} catch (er) {}
		}
		if (parsed.auth) parsed.auth = encode_default(parsed.auth);
		if (parsed.hostname) parsed.hostname = encode_default(parsed.hostname);
		if (parsed.pathname) parsed.pathname = encode_default(parsed.pathname);
		if (parsed.search) parsed.search = encode_default(parsed.search);
		if (parsed.hash) parsed.hash = encode_default(parsed.hash);
		return format2(parsed);
	}
	/**
	* Function used to decode link url to a human-readable format`
	*/
	normalizeLinkText(url) {
		const parsed = parse_default(url, true);
		if (parsed.hostname) {
			if (!parsed.protocol || RECODE_HOSTNAME_FOR.indexOf(parsed.protocol) >= 0) try {
				parsed.hostname = punycode_es6_default.toUnicode(parsed.hostname);
			} catch (er) {}
		}
		return decode_default(format2(parsed), decode_default.defaultChars + "%");
	}
	constructor(...args) {
		_defineProperty(
			this,
			/**
			* Instance of {@link ParserInline}. You may need it to add new rules when
			* writing plugins. For simple rules control use {@link MarkdownIt.disable}
			* and {@link MarkdownIt.enable}.
			*/
			"inline",
			new ParserInline()
		);
		_defineProperty(
			this,
			/**
			* Instance of {@link ParserBlock}. You may need it to add new rules when
			* writing plugins. For simple rules control use {@link MarkdownIt.disable}
			* and {@link MarkdownIt.enable}.
			*/
			"block",
			new ParserBlock()
		);
		_defineProperty(
			this,
			/**
			* Instance of {@link ParserCore} chain executor. You may need it to add new
			* rules when writing plugins. For simple rules control use
			* {@link MarkdownIt.disable} and {@link MarkdownIt.enable}.
			*/
			"core",
			new ParserCore()
		);
		_defineProperty(
			this,
			/**
			* Instance of {@link Renderer}. Use it to modify output look. Or to add rendering
			* rules for new token types, generated by plugins.
			*
			* See {@link Renderer} docs and
			* [source code](https://github.com/markdown-it/markdown-it/blob/master/src/renderer.ts).
			*
			* @example
			* ```javascript
			* import MarkdownIt from 'markdown-it'
			* const md = new MarkdownIt()
			*
			* function myToken(tokens, idx, options, env, self) {
			*   //...
			*   return result;
			* };
			*
			* md.renderer.rules['my_token'] = myToken
			* ```
			*/
			"renderer",
			new Renderer()
		);
		_defineProperty(
			this,
			/**
			* [linkify-it](https://github.com/markdown-it/linkify-it) instance.
			* Used by [linkify](https://github.com/markdown-it/markdown-it/blob/master/src/rules_core/linkify.ts)
			* rule.
			*/
			"linkify",
			new LinkifyIt()
		);
		_defineProperty(
			this,
			/**
			* Assorted utility functions, useful to write plugins. See details
			* [here](https://github.com/markdown-it/markdown-it/blob/master/src/common/utils.ts).
			*/
			"utils",
			utils_exports
		);
		_defineProperty(
			this,
			/**
			* Link components parser functions, useful to write plugins. See details
			* [here](https://github.com/markdown-it/markdown-it/blob/master/src/helpers).
			*/
			"helpers",
			Object.assign({}, helpers_exports)
		);
		const [presetNameOrOptions, options] = args;
		if (typeof presetNameOrOptions === "string") {
			this.configure(presetNameOrOptions);
			if (options) this.set(options);
		} else {
			this.configure("default");
			this.set(presetNameOrOptions || {});
		}
	}
	/**
	* Set parser options (in the same format as in constructor). Probably, you
	* will never need it, but you can change options after constructor call.
	*
	* __Note:__ To achieve the best possible performance, don't modify a
	* `markdown-it` instance options on the fly. If you need multiple configurations
	* it's best to create multiple instances and initialize each with separate
	* config.
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	*
	* const md = new MarkdownIt()
	*   .set({ html: true, breaks: true })
	*   .set({ typographer: true })
	* ```
	*/
	set(options) {
		Object.assign(this.options, options);
		return this;
	}
	/**
	* Batch load of all options and compenent settings. This is internal method,
	* and you probably will not need it. But if you will - see available presets
	* and data structure [here](https://github.com/markdown-it/markdown-it/tree/master/src/presets)
	*
	* We strongly recommend to use presets instead of direct config loads. That
	* will give better compatibility with next versions.
	*/
	configure(presets) {
		let p;
		if (typeof presets === "string") {
			const presetName = presets;
			p = config[presetName];
			if (!p) throw new Error(`Wrong 'markdown-it' preset "${presetName}", check name`);
		} else p = presets;
		if (!p) throw new Error("Wrong `markdown-it` preset, can't be empty");
		if (p.options) this.options = { ...p.options };
		const components = p.components;
		if (components) {
			var _components$inline;
			[
				"core",
				"block",
				"inline"
			].forEach((name) => {
				var _components$name;
				const rules = (_components$name = components[name]) === null || _components$name === void 0 ? void 0 : _components$name.rules;
				if (rules) this[name].ruler.enableOnly(rules);
			});
			const rules2 = (_components$inline = components.inline) === null || _components$inline === void 0 ? void 0 : _components$inline.rules2;
			if (rules2) this.inline.ruler2.enableOnly(rules2);
		}
		return this;
	}
	/**
	* Enable list or rules. It will automatically find appropriate components,
	* containing rules with given names. If rule not found, and `ignoreInvalid`
	* not set - throws exception.
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	*
	* const md = new MarkdownIt()
	*   .enable(['sub', 'sup'])
	*   .disable('smartquotes')
	* ```
	*/
	enable(list3, ignoreInvalid = false) {
		let result = [];
		if (!Array.isArray(list3)) list3 = [list3];
		[
			"core",
			"block",
			"inline"
		].forEach((chain) => {
			result = result.concat(this[chain].ruler.enable(list3, true));
		});
		result = result.concat(this.inline.ruler2.enable(list3, true));
		const missed = list3.filter((name) => result.indexOf(name) < 0);
		if (missed.length && !ignoreInvalid) throw new Error(`MarkdownIt. Failed to enable unknown rule(s): ${missed}`);
		return this;
	}
	/**
	* The same as {@link MarkdownIt.enable}, but turn specified rules off.
	*/
	disable(list3, ignoreInvalid = false) {
		let result = [];
		if (!Array.isArray(list3)) list3 = [list3];
		[
			"core",
			"block",
			"inline"
		].forEach((chain) => {
			result = result.concat(this[chain].ruler.disable(list3, true));
		});
		result = result.concat(this.inline.ruler2.disable(list3, true));
		const missed = list3.filter((name) => result.indexOf(name) < 0);
		if (missed.length && !ignoreInvalid) throw new Error(`MarkdownIt. Failed to disable unknown rule(s): ${missed}`);
		return this;
	}
	/**
	* Load specified plugin with given params into current parser instance.
	* It's just a sugar to call `plugin(md, params)` with curring.
	*
	* @example
	* ```javascript
	* import MarkdownIt from 'markdown-it'
	* import iterator from 'markdown-it-for-inline'
	*
	* const md = new MarkdownIt()
	*   .use(iterator, 'foo_replace', 'text', function (tokens, idx) {
	*     tokens[idx].content = tokens[idx].content.replace(/foo/g, 'bar')
	*   })
	* ```
	*/
	use(plugin5, ...params) {
		plugin5.apply(plugin5, [this, ...params]);
		return this;
	}
	/**
	* Parse input string and return list of block tokens (special token type
	* "inline" will contain list of inline tokens). You should not call this
	* method directly, until you write custom renderer (for example, to produce
	* AST).
	*
	* `env` is used to pass data between "distributed" rules and return additional
	* metadata like reference info, needed for the renderer. It also can be used to
	* inject data in specific cases. Usually, you will be ok to pass `{}`,
	* and then pass updated object to renderer.
	*/
	parse(src, env) {
		if (typeof src !== "string") throw new Error("Input data should be a String");
		const state = new this.core.State(src, this, env);
		this.core.process(state);
		return state.tokens;
	}
	/**
	* Render markdown string into html. It does all magic for you :).
	*
	* `env` can be used to inject additional metadata (`{}` by default).
	* But you will not need it with high probability. See also comment
	* in {@link MarkdownIt.parse}.
	*/
	render(src, env = {}) {
		return this.renderer.render(this.parse(src, env), this.options, env);
	}
	/**
	* The same as {@link MarkdownIt.parse} but skip all block rules. It returns
	* the block tokens list with the single `inline` element, containing parsed
	* inline tokens in `children` property. Also updates `env` object.
	*/
	parseInline(src, env) {
		const state = new this.core.State(src, this, env);
		state.inlineMode = true;
		this.core.process(state);
		return state.tokens;
	}
	/**
	* Similar to {@link MarkdownIt.render} but for single paragraph content.
	* Result will NOT be wrapped into `<p>` tags.
	*/
	renderInline(src, env = {}) {
		return this.renderer.render(this.parseInline(src, env), this.options, env);
	}
};
_defineProperty(MarkdownIt, "Token", Token);
_defineProperty(MarkdownIt, "Ruler", Ruler);
_defineProperty(MarkdownIt, "Renderer", Renderer);
_defineProperty(MarkdownIt, "ParserCore", ParserCore);
_defineProperty(MarkdownIt, "StateCore", StateCore);
_defineProperty(MarkdownIt, "ParserBlock", ParserBlock);
_defineProperty(MarkdownIt, "StateBlock", StateBlock);
_defineProperty(MarkdownIt, "ParserInline", ParserInline);
_defineProperty(MarkdownIt, "StateInline", StateInline);
var MarkdownItCallable = callable(MarkdownIt);
var { escapeHtml: escapeHtml2 } = MarkdownItCallable().utils;
var voidElements = /* @__PURE__ */ new Set([
	"area",
	"base",
	"br",
	"col",
	"embed",
	"hr",
	"img",
	"input",
	"link",
	"meta",
	"param",
	"source",
	"track",
	"wbr"
]);
var tagName = /^[a-zA-Z][^\s/>\0]*$/;
var attributeName = /^[^\s"'>/=\0]+$/;
function render(node2) {
	if (typeof node2 === "string" || typeof node2 === "number") return escapeHtml2(String(node2));
	if (Array.isArray(node2)) return node2.map(render).join("");
	if (node2 === null || typeof node2 !== "object" || !Tag.isTag(node2)) return "";
	const { name, attributes, children = [] } = node2;
	if (!name || !tagName.test(name)) return render(children);
	let output = `<${name}`;
	for (const [k, v] of Object.entries(attributes ?? {})) if (v != null && attributeName.test(k)) output += ` ${k.toLowerCase()}="${escapeHtml2(String(v))}"`;
	output += ">";
	if (voidElements.has(name)) return output;
	if (children.length) output += render(children);
	output += `</${name}>`;
	return output;
}
function tagName2(name, components) {
	return typeof name !== "string" ? name : name[0] !== name[0].toUpperCase() ? name : components instanceof Function ? components(name) : components[name];
}
function dynamic(node2, React, { components = {}, resolveTagName = tagName2 } = {}) {
	function deepRender2(value) {
		if (value == null || typeof value !== "object") return value;
		if (Array.isArray(value)) return value.map((item2) => deepRender2(item2));
		if (value.$$mdtype === "Tag") return render3(value);
		if (typeof value !== "object") return value;
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepRender2(v)]));
	}
	function render3(node3) {
		if (Array.isArray(node3)) return React.createElement(React.Fragment, null, ...node3.map(render3));
		if (node3 === null || typeof node3 !== "object" || !Tag.isTag(node3)) return node3;
		const { name, attributes: { class: className, ...attrs } = {}, children = [] } = node3;
		if (className) attrs.className = className;
		return React.createElement(resolveTagName(name, components), Object.keys(attrs).length === 0 ? null : deepRender2(attrs), ...children.map(render3));
	}
	return render3(node2);
}
function tagName3(name, components) {
	return typeof name !== "string" ? "Fragment" : name[0] !== name[0].toUpperCase() ? name : components instanceof Function ? components(name) : components[name];
}
function renderArray(children) {
	return children.map(render2).join(", ");
}
function deepRender(value) {
	if (value == null || typeof value !== "object") return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map((item2) => deepRender(item2)).join(", ")}]`;
	if (value.$$mdtype === "Tag") return render2(value);
	if (typeof value !== "object") return JSON.stringify(value);
	return `{${Object.entries(value).map(([k, v]) => [JSON.stringify(k), deepRender(v)].join(": ")).join(", ")}}`;
}
function render2(node2) {
	if (Array.isArray(node2)) return `React.createElement(React.Fragment, null, ${renderArray(node2)})`;
	if (node2 === null || typeof node2 !== "object" || !Tag.isTag(node2)) return JSON.stringify(node2);
	const { name, attributes: { class: className, ...attrs } = {}, children = [] } = node2;
	if (className) attrs.className = className;
	return `React.createElement(
    tagName(${JSON.stringify(name)}, components),
    ${Object.keys(attrs).length === 0 ? "null" : deepRender(attrs)},
    ${renderArray(children)})`;
}
function reactStatic(node2, { resolveTagName = tagName3 } = {}) {
	if (resolveTagName.name !== "tagName") throw new Error("resolveTagName must be named tagName");
	return `
  (({components = {}} = {}) => {
    ${resolveTagName}
    return ${render2(node2)};
  })
`;
}
var renderers_default = {
	html: render,
	react: dynamic,
	reactStatic
};
var schema_exports = {};
__export(schema_exports, {
	blockquote: () => blockquote2,
	code: () => code2,
	comment: () => comment,
	document: () => document,
	em: () => em,
	error: () => error2,
	fence: () => fence2,
	hardbreak: () => hardbreak,
	heading: () => heading2,
	hr: () => hr2,
	image: () => image2,
	inline: () => inline2,
	item: () => item,
	link: () => link2,
	list: () => list2,
	node: () => node,
	paragraph: () => paragraph2,
	s: () => s,
	softbreak: () => softbreak,
	strong: () => strong,
	table: () => table2,
	tbody: () => tbody,
	td: () => td,
	text: () => text2,
	th: () => th,
	thead: () => thead,
	tr: () => tr
});
var document = {
	render: "article",
	children: [
		"heading",
		"paragraph",
		"image",
		"table",
		"tag",
		"fence",
		"blockquote",
		"comment",
		"list",
		"hr"
	],
	attributes: { frontmatter: { render: false } }
};
var heading2 = {
	children: ["inline"],
	attributes: { level: {
		type: Number,
		render: false,
		required: true
	} },
	transform(node2, config2) {
		const level = node2.attributes["level"];
		if (!(Number.isInteger(level) && level >= 1 && level <= 6)) return node2.transformChildren(config2);
		return new Tag(`h${level}`, node2.transformAttributes(config2), node2.transformChildren(config2));
	}
};
var paragraph2 = {
	render: "p",
	children: ["inline"]
};
var image2 = {
	render: "img",
	attributes: {
		src: {
			type: String,
			required: true
		},
		alt: { type: String },
		title: { type: String }
	}
};
var fence2 = {
	render: "pre",
	attributes: {
		content: {
			type: String,
			render: false,
			required: true
		},
		language: {
			type: String,
			render: "data-language"
		},
		process: {
			type: Boolean,
			render: false,
			default: true
		}
	},
	transform(node2, config2) {
		return new Tag("pre", node2.transformAttributes(config2), node2.children.length ? node2.transformChildren(config2) : [node2.attributes.content]);
	}
};
var blockquote2 = {
	render: "blockquote",
	children: [
		"heading",
		"paragraph",
		"image",
		"table",
		"tag",
		"fence",
		"blockquote",
		"list",
		"hr"
	]
};
var item = {
	render: "li",
	children: [
		"inline",
		"heading",
		"paragraph",
		"image",
		"table",
		"tag",
		"fence",
		"blockquote",
		"list",
		"hr"
	]
};
var list2 = {
	children: ["item"],
	attributes: {
		ordered: {
			type: Boolean,
			render: false,
			required: true
		},
		start: { type: Number },
		marker: {
			type: String,
			render: false
		}
	},
	transform(node2, config2) {
		return new Tag(node2.attributes.ordered ? "ol" : "ul", node2.transformAttributes(config2), node2.transformChildren(config2));
	}
};
var hr2 = { render: "hr" };
var table2 = { render: "table" };
var td = {
	render: "td",
	children: [
		"inline",
		"heading",
		"paragraph",
		"image",
		"table",
		"tag",
		"fence",
		"blockquote",
		"list",
		"hr"
	],
	attributes: {
		align: { type: String },
		colspan: {
			type: Number,
			render: "colSpan"
		},
		rowspan: {
			type: Number,
			render: "rowSpan"
		}
	}
};
var th = {
	render: "th",
	attributes: {
		width: { type: String },
		align: { type: String },
		colspan: {
			type: Number,
			render: "colSpan"
		},
		rowspan: {
			type: Number,
			render: "rowSpan"
		}
	}
};
var tr = {
	render: "tr",
	children: ["th", "td"]
};
var tbody = {
	render: "tbody",
	children: ["tr", "tag"]
};
var thead = {
	render: "thead",
	children: ["tr"]
};
var strong = {
	render: "strong",
	children: [
		"em",
		"s",
		"link",
		"code",
		"text",
		"tag"
	],
	attributes: { marker: {
		type: String,
		render: false
	} }
};
var em = {
	render: "em",
	children: [
		"strong",
		"s",
		"link",
		"code",
		"text",
		"tag"
	],
	attributes: { marker: {
		type: String,
		render: false
	} }
};
var s = {
	render: "s",
	children: [
		"strong",
		"em",
		"link",
		"code",
		"text",
		"tag"
	]
};
var inline2 = { children: [
	"strong",
	"em",
	"s",
	"code",
	"text",
	"tag",
	"link",
	"image",
	"hardbreak",
	"softbreak",
	"comment"
] };
var link2 = {
	render: "a",
	children: [
		"strong",
		"em",
		"s",
		"code",
		"text",
		"tag"
	],
	attributes: {
		href: {
			type: String,
			required: true
		},
		title: { type: String }
	}
};
var code2 = {
	render: "code",
	attributes: { content: {
		type: String,
		render: false,
		required: true
	} },
	transform(node2, config2) {
		return new Tag("code", node2.transformAttributes(config2), [node2.attributes.content]);
	}
};
var text2 = {
	attributes: { content: {
		type: String,
		required: true
	} },
	transform(node2) {
		return node2.attributes.content;
	}
};
var hardbreak = { render: "br" };
var softbreak = { transform() {
	return " ";
} };
var comment = { attributes: { content: {
	type: String,
	required: true
} } };
var error2 = {};
var node = {};
var PartialFile = class {
	validate(file, config2) {
		const { partials = {} } = config2;
		if (!partials[file]) return [{
			id: "attribute-value-invalid",
			level: "error",
			message: `Partial \`${file}\` not found. The 'file' attribute must be set in \`config.partials\``
		}];
		return [];
	}
};
var tags_default = {
	else: tagElse,
	if: tagIf,
	partial: {
		inline: false,
		selfClosing: true,
		attributes: {
			file: {
				type: PartialFile,
				render: false,
				required: true
			},
			variables: {
				type: Object,
				render: false
			}
		},
		transform(node2, config2) {
			const { partials = {} } = config2;
			const { file, variables } = node2.attributes;
			const partial2 = partials[file];
			if (!partial2) return null;
			const scopedConfig = {
				...config2,
				variables: {
					...config2.variables,
					...variables,
					["$$partial:filename"]: file
				}
			};
			const transformChildren = (part) => part.resolve(scopedConfig).transformChildren(scopedConfig);
			return Array.isArray(partial2) ? partial2.flatMap(transformChildren) : transformChildren(partial2);
		}
	},
	slot: { attributes: { primary: {
		type: String,
		required: true
	} } },
	table: {
		children: ["table"],
		inline: false
	}
};
var import_tag7 = __toESM(require_tag());
function createToken(state, content, contentStart) {
	try {
		const { type, meta, nesting = 0 } = (0, import_tag7.parse)(content, {
			Variable,
			Function: Function2
		});
		const token = state.push(type, "", nesting);
		token.info = content;
		token.meta = meta;
		if (!state.delimiters) state.delimiters = [];
		return token;
	} catch (error3) {
		if (!(error3 instanceof import_tag7.SyntaxError)) throw error3;
		const { message, location: { start, end } } = error3;
		const location = contentStart ? {
			start: { offset: start.offset + contentStart },
			end: { offset: end.offset + contentStart }
		} : null;
		const token = state.push("error", "", 0);
		token.meta = { error: {
			message,
			location
		} };
		return token;
	}
}
function block2(state, startLine, _endLine, silent) {
	const start = state.bMarks[startLine] + state.tShift[startLine];
	const finish = state.eMarks[startLine];
	if (!state.src.startsWith(OPEN, start)) return false;
	const tagEnd = findTagEnd(state.src, start);
	const lastPossible = state.src.slice(0, finish).trim().length;
	if (!tagEnd || tagEnd < lastPossible - CLOSE.length) return false;
	const contentStart = start + OPEN.length;
	const lines = state.src.slice(start, tagEnd + CLOSE.length).split("\n").length;
	const text3 = state.getLines(startLine, startLine + lines, 0, false);
	const contentEnd = findTagEnd(text3);
	if (contentEnd === null) return false;
	const content = text3.slice(text3.indexOf(OPEN) + OPEN.length, contentEnd).trim();
	if (content[0] === "$") return false;
	if (silent) return true;
	const token = createToken(state, content, contentStart);
	token.map = [startLine, startLine + lines];
	state.line += lines;
	return true;
}
function inline3(state, silent) {
	if (!state.src.startsWith(OPEN, state.pos)) return false;
	const tagEnd = findTagEnd(state.src, state.pos);
	if (!tagEnd) return false;
	const content = state.src.slice(state.pos + OPEN.length, tagEnd);
	if (!silent) createToken(state, content.trim());
	state.pos = tagEnd + CLOSE.length;
	return true;
}
function core(state) {
	for (const raw of state.tokens) {
		if (raw.type !== "fence") continue;
		const token = raw;
		if (!token.map) continue;
		if (token.info.includes(OPEN)) {
			const start = token.info.indexOf(OPEN);
			const end = findTagEnd(token.info, start);
			const content = token.info.slice(start + OPEN.length, end ?? void 0);
			try {
				const { meta } = (0, import_tag7.parse)(content.trim(), {
					Variable,
					Function: Function2
				});
				token.meta = meta;
			} catch (error3) {
				if (!(error3 instanceof import_tag7.SyntaxError)) throw error3;
				if (!token.errors) token.errors = [];
				token.errors.push({
					id: "fence-tag-error",
					level: "error",
					message: `Syntax error in fence tag: ${error3.message}`
				});
			}
		}
		if (token?.meta?.attributes?.find((attr) => attr.name === "process" && !attr.value)) continue;
		token.children = parseTags(token.content, token.map[0]);
	}
}
function plugin(md) {
	md.block.ruler.before("paragraph", "annotations", block2, { alt: ["paragraph", "blockquote"] });
	md.inline.ruler.push("containers", inline3);
	md.core.ruler.push("annotations", core);
}
var OPEN2 = "<!--";
var CLOSE2 = "-->";
function block3(state, startLine, _endLine, silent) {
	const start = state.bMarks[startLine] + state.tShift[startLine];
	if (!state.src.startsWith(OPEN2, start)) return false;
	const close = state.src.indexOf(CLOSE2, start);
	if (close === -1) return false;
	if (silent) return true;
	const content = state.src.slice(start + OPEN2.length, close);
	const lines = content.split("\n").length;
	const token = state.push("comment", "", 0);
	token.content = content.trim();
	token.map = [startLine, startLine + lines];
	state.line += lines;
	return true;
}
function inline4(state, silent) {
	if (!state.src.startsWith(OPEN2, state.pos)) return false;
	const close = state.src.indexOf(CLOSE2, state.pos);
	if (close === -1) return false;
	if (silent) return true;
	const content = state.src.slice(state.pos + OPEN2.length, close);
	const token = state.push("comment", "", 0);
	token.content = content.trim();
	state.pos = close + CLOSE2.length;
	return true;
}
function plugin2(md) {
	md.block.ruler.before("table", "comment", block3, { alt: ["paragraph"] });
	md.inline.ruler.push("comment", inline4);
}
var fence3 = "---";
function getLine2(state, n) {
	return state.src.slice(state.bMarks[n], state.eMarks[n]).trim();
}
function findClose(state, endLine) {
	for (let line = 1; line < endLine; line++) if (getLine2(state, line) === fence3) return line;
}
function block4(state, startLine, endLine, silent) {
	if (startLine !== 0 || getLine2(state, 0) !== fence3) return false;
	const close = findClose(state, endLine);
	if (!close) return false;
	if (silent) return true;
	const token = state.push("frontmatter", "", 0);
	token.content = state.src.slice(state.eMarks[0], state.bMarks[close]).trim();
	token.map = [0, close];
	token.hidden = true;
	state.line = close + 1;
	return true;
}
function plugin3(md) {
	md.block.ruler.before("hr", "frontmatter", block4);
}
var INVALID_HREF_MESSAGE = "The 'href' format cannot contain Markdoc tag or variable. URLs must be static strings.";
function pushHrefError(token) {
	if (!token.errors) token.errors = [];
	token.errors.push({
		id: "href-format-invalid",
		level: "error",
		message: INVALID_HREF_MESSAGE
	});
}
function core2(state, options) {
	let token;
	for (token of state.tokens) {
		if (token.type !== "inline" || typeof token.content !== "string") continue;
		if (containsMarkdocTagInUrl(token.content, options.validatedProtocols)) pushHrefError(token);
	}
}
function plugin4(md, options) {
	md.core.ruler.push("link_url_validation", (state) => core2(state, options));
}
var Tokenizer = class {
	constructor(config2 = {}) {
		this.parser = new MarkdownItCallable(config2);
		this.parser.use(plugin);
		this.parser.use(plugin3);
		this.parser.disable(["lheading", "code"]);
		if (config2.allowComments) this.parser.use(plugin2);
		if (config2.allowLinkValidation) this.parser.use(plugin4, config2.linkValidationOptions ?? { validatedProtocols: ["http", "https"] });
	}
	tokenize(content) {
		return this.parser.parse(content.toString(), {});
	}
};
var TypeMappings = {
	String,
	Number,
	Array,
	Object,
	Boolean
};
function validateType(type, value, config2, key) {
	if (!type) return true;
	if (ast_default.isFunction(value) && config2.validation?.validateFunctions) {
		const schema = config2.functions?.[value.name];
		return !schema?.returns ? true : Array.isArray(schema.returns) ? schema.returns.find((t) => t === type) !== void 0 : schema.returns === type;
	}
	if (ast_default.isAst(value)) return true;
	if (Array.isArray(type)) return type.some((t) => validateType(t, value, config2, key));
	if (typeof type === "string") type = TypeMappings[type];
	if (typeof type === "function") {
		const instance = new type();
		if (instance.validate) return instance.validate(value, config2, key);
	}
	return value != null && value.constructor === type;
}
function typeToString(type) {
	if (typeof type === "string") return type;
	if (Array.isArray(type)) return type.map(typeToString).join(" | ");
	return type.name;
}
function validateFunction(fn, config2) {
	const schema = config2.functions?.[fn.name];
	const errors2 = [];
	if (!schema) return [{
		id: "function-undefined",
		level: "critical",
		message: `Undefined function: '${fn.name}'`
	}];
	if (schema.validate) errors2.push(...schema.validate(fn, config2));
	if (schema.parameters) for (const [key, value] of Object.entries(fn.parameters)) {
		const param = schema.parameters?.[key];
		if (!param) {
			errors2.push({
				id: "parameter-undefined",
				level: "error",
				message: `Invalid parameter: '${key}'`
			});
			continue;
		}
		if (ast_default.isAst(value) && !ast_default.isFunction(value)) continue;
		if (param.type) {
			const valid = validateType(param.type, value, config2, key);
			if (valid === false) errors2.push({
				id: "parameter-type-invalid",
				level: "error",
				message: `Parameter '${key}' of '${fn.name}' must be type of '${typeToString(param.type)}'`
			});
			else if (Array.isArray(valid)) errors2.push(...valid);
		}
	}
	for (const [key, { required }] of Object.entries(schema.parameters ?? {})) if (required && fn.parameters[key] === void 0) errors2.push({
		id: "parameter-missing-required",
		level: "error",
		message: `Missing required parameter: '${key}'`
	});
	return errors2;
}
function displayMatches(matches, n) {
	if (matches.length <= n) return JSON.stringify(matches);
	return `[${matches.slice(0, n).map((item2) => JSON.stringify(item2)).join(",")}, ... ${matches.length - n} more]`;
}
function validator(node2, config2) {
	const schema = node2.findSchema(config2);
	const errors2 = [...node2.errors || []];
	if (!schema) {
		errors2.push({
			id: node2.tag ? "tag-undefined" : "node-undefined",
			level: "critical",
			message: node2.tag ? `Undefined tag: '${node2.tag}'` : `Undefined node: '${node2.type}'`
		});
		return errors2;
	}
	if (schema.inline != null && node2.inline !== schema.inline) errors2.push({
		id: "tag-placement-invalid",
		level: "critical",
		message: `'${node2.tag}' tag should be ${schema.inline ? "inline" : "block"}`
	});
	if (schema.selfClosing && node2.children.length > 0) errors2.push({
		id: "tag-selfclosing-has-children",
		level: "critical",
		message: `'${node2.tag}' tag should be self-closing`
	});
	const attributes = {
		...globalAttributes,
		...schema.attributes
	};
	for (const key of Object.keys(node2.slots)) if (!schema.slots?.[key]) errors2.push({
		id: "slot-undefined",
		level: "error",
		message: `Invalid slot: '${key}'`
	});
	for (let [key, value] of Object.entries(node2.attributes)) {
		const attrib = Object.prototype.hasOwnProperty.call(attributes, key) ? attributes[key] : void 0;
		if (!attrib) {
			errors2.push({
				id: "attribute-undefined",
				level: "error",
				message: `Invalid attribute: '${key}'`
			});
			continue;
		}
		let { type, matches, errorLevel } = attrib;
		if (ast_default.isAst(value)) {
			if (ast_default.isFunction(value) && config2.validation?.validateFunctions) errors2.push(...validateFunction(value, config2));
			else if (ast_default.isVariable(value) && config2.variables) {
				let missing = false;
				let variables = config2.variables;
				for (const key2 of value.path) {
					if (!Object.prototype.hasOwnProperty.call(variables, key2)) {
						missing = true;
						break;
					}
					variables = variables[key2];
				}
				if (missing) errors2.push({
					id: "variable-undefined",
					level: "error",
					message: `Undefined variable: '${value.path.join(".")}'`
				});
			} else continue;
		}
		value = value;
		if (type) {
			const valid = validateType(type, value, config2, key);
			if (valid === false) errors2.push({
				id: "attribute-type-invalid",
				level: errorLevel || "error",
				message: `Attribute '${key}' must be type of '${typeToString(type)}'`
			});
			if (Array.isArray(valid)) errors2.push(...valid);
		}
		if (typeof matches === "function") matches = matches(config2);
		if (Array.isArray(matches) && !matches.includes(value)) errors2.push({
			id: "attribute-value-invalid",
			level: errorLevel || "error",
			message: `Attribute '${key}' must match one of ${displayMatches(matches, 8)}. Got '${value}' instead.`
		});
		if (matches instanceof RegExp && !matches.test(value)) errors2.push({
			id: "attribute-value-invalid",
			level: errorLevel || "error",
			message: `Attribute '${key}' must match ${matches}. Got '${value}' instead.`
		});
		if (typeof attrib.validate === "function") {
			const attribErrors = attrib.validate(value, config2, key);
			if (Array.isArray(attribErrors)) errors2.push(...attribErrors);
		}
	}
	for (const [key, { required }] of Object.entries(attributes)) if (required && (!Object.prototype.hasOwnProperty.call(node2.attributes, key) || node2.attributes[key] === void 0)) errors2.push({
		id: "attribute-missing-required",
		level: "error",
		message: `Missing required attribute: '${key}'`
	});
	if (schema.slots) {
		for (const [key, { required }] of Object.entries(schema.slots)) if (required && node2.slots[key] === void 0) errors2.push({
			id: "slot-missing-required",
			level: "error",
			message: `Missing required slot: '${key}'`
		});
	}
	for (const { type } of node2.children) if (schema.children && type !== "error" && !schema.children.includes(type)) errors2.push({
		id: "child-invalid",
		level: "warning",
		message: `Can't nest '${type}' in '${node2.tag || node2.type}'`
	});
	if (schema.validate) {
		const schemaErrors = schema.validate(node2, config2);
		if (isPromise(schemaErrors)) return schemaErrors.then((e) => errors2.concat(e));
		errors2.push(...schemaErrors);
	}
	return errors2;
}
function* walkWithParents(node2, parents = []) {
	yield [node2, parents];
	for (const child of [...Object.values(node2.slots), ...node2.children]) yield* walkWithParents(child, [...parents, node2]);
}
function hasValidLocation(error3) {
	const loc = error3.location;
	return loc != null && typeof loc.start?.line === "number" && typeof loc.end?.line === "number" && (loc.file === void 0 || typeof loc.file === "string");
}
function toValidateError(node2, error3) {
	if (hasValidLocation(error3)) return {
		type: node2.type,
		lines: [error3.location.start.line, error3.location.end.line],
		location: {
			file: node2.location?.file,
			...error3.location
		},
		error: error3
	};
	return {
		type: node2.type,
		lines: node2.lines,
		location: node2.location,
		error: error3
	};
}
function validateTree(content, config2) {
	const output = [...walkWithParents(content)].map(([node2, parents]) => {
		const errors2 = validator(node2, {
			...config2,
			validation: {
				...config2.validation,
				parents
			}
		});
		if (isPromise(errors2)) return errors2.then((e) => e.map((error3) => toValidateError(node2, error3)));
		return errors2.map((error3) => toValidateError(node2, error3));
	});
	if (output.some(isPromise)) return Promise.all(output).then((o) => o.flat());
	return output.flat();
}
var tokenizer = new Tokenizer();
function mergeConfig(config2 = {}) {
	return {
		...config2,
		tags: {
			...tags_default,
			...config2.tags
		},
		nodes: {
			...schema_exports,
			...config2.nodes
		},
		functions: {
			...functions_default,
			...config2.functions
		}
	};
}
function parse3(content, args) {
	if (typeof content === "string") content = tokenizer.tokenize(content);
	return parser(content, args);
}
function resolve2(content, config2) {
	if (Array.isArray(content)) return content.flatMap((child) => child.resolve(config2));
	return content.resolve(config2);
}
function transform2(nodes, options) {
	const config2 = mergeConfig(options);
	const content = resolve2(nodes, config2);
	if (Array.isArray(content)) return content.flatMap((child) => child.transform(config2));
	return content.transform(config2);
}
function validate(content, options) {
	return validateTree(content, mergeConfig(options));
}
function createElement(name, attributes = {}, ...children) {
	return {
		name,
		attributes,
		children
	};
}
var Markdoc = class {
	constructor(config2) {
		this.parse = parse3;
		this.resolve = (content) => resolve2(content, this.config);
		this.transform = (content) => transform2(content, this.config);
		this.validate = (content) => validate(content, this.config);
		this.config = config2;
	}
	static {
		this.nodes = schema_exports;
	}
	static {
		this.tags = tags_default;
	}
	static {
		this.functions = functions_default;
	}
	static {
		this.globalAttributes = globalAttributes;
	}
	static {
		this.renderers = renderers_default;
	}
	static {
		this.transforms = transforms_default;
	}
	static {
		this.Ast = ast_default;
	}
	static {
		this.Tag = Tag;
	}
	static {
		this.Tokenizer = Tokenizer;
	}
	static {
		this.parseTags = parseTags;
	}
	static {
		this.transformer = transformer_default;
	}
	static {
		this.validator = validator;
	}
	static {
		this.parse = parse3;
	}
	static {
		this.transform = transform2;
	}
	static {
		this.validate = validate;
	}
	static {
		this.createElement = createElement;
	}
	static {
		this.truthy = truthy;
	}
	static {
		this.format = format;
	}
};
/*! Bundled license information:

markdown-it/dist/markdown-it.mjs:
(*! markdown-it 15.0.1 https://github.com/markdown-it/markdown-it @license MIT *)
*/
// ../../packages/core/dist/text-blocks.js
/**
* Blocks in rich text (docs/adr/0053-blocks-in-rich-text.md). In the file, a block is a Markdoc tag between the
* paragraphs: its attributes are the values of the block's fields, and the text between its tags is the value of the
* block's rich-text field. A media value has its path as in `index.json`: `/media/…`.
*/
/** The key of the field whose value is between the tags. `defineSite` permits one in a block of a rich text. */
var bodyField = (fields) => Object.keys(fields).find((key) => fields[key].kind === "richText");
/** Gives the source of the tags of `text`, which Markdoc parsed: Markdoc knows the lines of a tag. */
function tagSources(text) {
	const lines = [...text.matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)].map(({ index, 1: line }) => ({
		line,
		start: index,
		end: index + line.length
	}));
	return ({ lines: at }) => {
		const [{ start }, { end }] = [lines[at[0]], lines[at.at(-1) - 1]];
		const body = at.length < 4 ? null : lines.slice(at[1], at[2]).map(({ line }) => line).join("\n");
		return {
			start,
			end,
			source: text.slice(start, end),
			body: body && trimBody(body)
		};
	};
}
/** The text between two tags. The indentation of its first line stays: in a list it has a meaning. */
var trimBody = (body) => body.trimEnd().replace(/^(?:[^\S\n]*\n)+/, "");
/**
* The permitted blocks of a rich text in their order, and what is wrong with its tags, each as a sentence. A tag that
* is not a permitted block is no problem: the website can have tags of its own.
*/
function readTextBlocks(field, text) {
	const definitions = field.definitions ?? {};
	const blocks = [];
	const problems = [];
	if (Object.keys(definitions).length === 0 || !text.includes("{%")) return {
		blocks,
		problems
	};
	let document;
	try {
		document = Markdoc.parse(text);
	} catch (error) {
		return {
			blocks,
			problems: [`Mica cannot read the tags in this text: ${error instanceof Error ? error.message : String(error)}`]
		};
	}
	const sourceOf = tagSources(text);
	for (const node of document.children) {
		if (!isTag(node) || !Object.hasOwn(definitions, node.tag)) continue;
		const { fields } = definitions[node.tag];
		const { body, ...place } = sourceOf(node);
		const values = { ...node.attributes };
		const key = bodyField(fields);
		const before = problems.length;
		if (!isPlain(values)) problems.push(`The block "${node.tag}" has a variable or a function. Mica reads only plain values.`);
		if (key !== void 0 && Object.hasOwn(values, key)) problems.push(`The block "${node.tag}" has "${key}" as an attribute. Put this text between the tags.`);
		else if (key !== void 0 && body) values[key] = body;
		else if (body) problems.push(`The block "${node.tag}" has text between its tags, but no field for it.`);
		blocks.push({
			name: node.tag,
			fields,
			values,
			...place,
			lossy: problems.length > before || node.errors.length > 0
		});
	}
	const visit = (node, top) => {
		for (const error of node.errors) problems.push(`Line ${error.location?.start?.line === void 0 ? (node.lines[0] ?? 0) + 1 : error.location.start.line + 1} has a tag that Mica cannot read: ${error.message}`);
		if (isTag(node) && !top && Object.hasOwn(definitions, node.tag)) problems.push(`The block "${node.tag}" must be on lines of its own between the paragraphs, not in a line of text, a list, a quote, a table or another tag.`);
		if (node.type !== "fence") for (const child of node.children) visit(child, false);
	};
	for (const node of document.children) visit(node, true);
	return {
		blocks,
		problems
	};
}
/** Whether a value has no Markdoc variable and no function, also in a list or an object. */
var isPlain = (value) => typeof value !== "object" || value === null || !Markdoc.Ast.isAst(value) && Object.values(value).every(isPlain);
var isTag = (node) => node.type === "tag" && node.tag !== void 0;
/** The text with spaces in the place of each permitted block. The length stays, so a position stays the same. */
function withoutTextBlocks(text, blocks) {
	return replaceBlocks(text, blocks, ({ source }) => source.replace(/[^\r\n]/g, " "));
}
function replaceBlocks(text, blocks, replace) {
	let result = "";
	let from = 0;
	for (const block of blocks) {
		result += text.slice(from, block.start) + replace(block);
		from = block.end;
	}
	return result + text.slice(from);
}
// ../../packages/core/dist/validation.js
/**
* Zod derivation.
*
* Zod is an implementation detail: the DSL is the public API because a field
* descriptor carries editorial semantics (labels, groups, widths, presets) that
* a validator cannot express. This module projects descriptors onto Zod for the
* stored shape: a media value names its file by a path, and a relation is an ID.
*/
var HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
var CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Kinds whose empty state is a value, not null. */
function neverNull(field) {
	if (field.kind === "boolean" || field.kind === "object" || field.kind === "repeater" || field.kind === "blocks" || field.kind === "tags") return true;
	return "multiple" in field && field.multiple === true;
}
/** Kinds where an empty string from a form input means "not filled in". */
function blankIsEmpty(field) {
	switch (field.kind) {
		case "text":
		case "textarea":
		case "richText":
		case "email":
		case "url":
		case "id":
		case "color":
		case "date":
		case "select": return true;
		default: return false;
	}
}
function label(field, key) {
	return field.label ?? key;
}
/** A length limit in words an editor reads, with the current length: "Title can have at most 120 characters (now 134)." */
function lengthLimit(name, limit, count) {
	const verb = limit === "least" ? "needs at least" : "can have at most";
	return (issue) => {
		const now = typeof issue.input === "string" ? ` (now ${issue.input.length})` : "";
		return `${name} ${verb} ${count} character${count === 1 ? "" : "s"}${now}.`;
	};
}
/** A list limit: "Gallery allows at most 5 items." */
function countLimit(name, limit, count, noun) {
	return `${name} ${limit === "least" ? "needs at least" : "allows at most"} ${count} ${noun}${count === 1 ? "" : "s"}.`;
}
/**
* One media value: a file in the content repository, `{ path, alt }`, or a file
* at a provider, `{ provider, id, … }`. A stored value can leave out `alt`.
*/
function mediaValue(alt, name, options, path, resolved) {
	const text = preprocess((value) => value === void 0 || typeof value === "string" && value.trim() === "" ? null : value, string({ error: `${name}: the alt text must be text.` }).trim().nullable());
	const properties = record(string(), unknown(), { error: `${name}: the properties must be an object.` }).optional();
	const word = (key) => string({ error: `${name} needs ${key}.` }).min(1, { error: `${name} needs ${key}.` });
	const size = (key) => number$1({ error: `${name}: the ${key} must be a whole number above 0.` }).int().positive().optional();
	const file = object$1({
		source: literal("file"),
		path,
		alt: text,
		properties
	});
	const external = object$1({
		source: literal("provider"),
		provider: word("a provider").refine(() => false, { error: (issue) => `${name}: Mica does not know the media provider "${String(issue.input)}".` }),
		id: word("an ID"),
		alt: text,
		url: url$1({
			protocol: /^https?$/,
			error: `${name} needs a web address that starts with http:// or https://.`
		}),
		type: word("a type"),
		width: size("width"),
		height: size("height"),
		properties
	});
	const one = preprocess((value) => isRecord(value) ? {
		...value,
		source: "provider" in value ? "provider" : "file"
	} : value, discriminatedUnion("source", [file, external], { error: `${name} must be a file: { "path": "…" }.` })).transform(({ source: _source, ...value }) => value);
	const checked = alt !== "required" || options.enforceRequired === false ? one : one.refine((value) => value["alt"] !== null, {
		message: `${name} needs alt text.`,
		path: ["alt"]
	});
	return resolved ? checked.transform((value) => "path" in value ? {
		src: value["path"],
		alt: value["alt"] ?? ""
	} : value) : checked;
}
/** Whether a value has the shape of a GeoJSON Feature with a Point. The numbers in it can still be wrong. */
function isPointFeature(value) {
	if (!isRecord(value) || value["type"] !== "Feature" || !isRecord(value["properties"])) return false;
	const geometry = value["geometry"];
	return isRecord(geometry) && geometry["type"] === "Point" && Array.isArray(geometry["coordinates"]) && geometry["coordinates"].length === 2;
}
/** A place. Another shape gives one message that names the shape; a wrong number gives its own message. */
function locationValue(name) {
	const within = (word, min, max) => {
		const range = `${name}: the ${word} must be between ${min} and ${max}.`;
		return number$1({ error: `${name}: the ${word} must be a number.` }).min(min, { error: range }).max(max, { error: range });
	};
	const shape = `${name} must be a GeoJSON Feature with a Point: { "type": "Feature", "geometry": { "type": "Point", "coordinates": [longitude, latitude] }, "properties": {} }.`;
	return custom(isPointFeature, { error: shape }).pipe(object$1({
		type: literal("Feature"),
		geometry: object$1({
			type: literal("Point"),
			coordinates: tuple([within("longitude", -180, 180), within("latitude", -90, 90)])
		}),
		properties: looseObject({ zoom: within("zoom", 0, 22).optional() })
	}));
}
/**
* One item of a `blocks()` field: `_block` names the block, whose fields the item holds. An item whose block the
* field does not permit stays as it is in a draft, so that a save loses nothing; Publish and a build refuse it.
*/
function blockItem(field, name, options) {
	const key = options.rowKeys === false ? {} : { [ROW_KEY]: string().optional().catch(void 0) };
	const known = Object.entries(field.definitions ?? {}).map(([block, def]) => fieldsSchema(def.fields, options).extend({
		...key,
		[BLOCK_KEY]: literal(block)
	}));
	const names = Object.keys(field.definitions ?? {});
	const other = object$1({
		[BLOCK_KEY]: literal(""),
		item: unknown()
	});
	return preprocess((value) => isRecord(value) && !names.includes(value["_block"]) ? {
		[BLOCK_KEY]: "",
		item: value
	} : value, discriminatedUnion(BLOCK_KEY, [other, ...known], { error: `${name} must be a list of blocks.` })).transform((value, context) => {
		if (value["_block"] !== "") return value;
		if (options.enforceRequired !== false) {
			const block = value["item"][BLOCK_KEY];
			const problem = typeof block === "string" && block !== "" ? `the block "${block}" is not permitted here` : `an item has no block name in \`${BLOCK_KEY}\``;
			context.addIssue({
				code: "custom",
				message: `${name}: ${problem}. Permitted: ${names.join(", ")}.`
			});
		}
		return value["item"];
	});
}
/** The blocks in a rich text. A draft can hold a tag that Mica cannot read, so that a save loses nothing; Publish and a build refuse it. */
function checkTextBlocks(field, text, name, options, context) {
	const { blocks, problems } = readTextBlocks(field, text);
	for (const [index, block] of blocks.entries()) {
		const result = fieldsSchema(block.fields, { enforceRequired: options.enforceRequired ?? true }).safeParse(block.values);
		for (const issue of result.error?.issues ?? []) context.addIssue({
			code: "custom",
			path: [index, ...issue.path],
			message: issue.message
		});
	}
	if (options.enforceRequired === false) return;
	for (const problem of problems) context.addIssue({
		code: "custom",
		message: `${name}: ${problem}`
	});
}
/** The inner schema for a field, before nullability and defaults are applied. */
function innerSchema(field, key, options) {
	const name = label(field, key);
	switch (field.kind) {
		case "text": {
			let schema = string({ error: `${name} must be text.` }).trim();
			if (field.minLength !== void 0) schema = schema.min(field.minLength, { error: lengthLimit(name, "least", field.minLength) });
			if (field.maxLength !== void 0) schema = schema.max(field.maxLength, { error: lengthLimit(name, "most", field.maxLength) });
			if (field.pattern) schema = schema.regex(textPattern(field.pattern), field.patternMessage ?? `${name} does not have the expected form.`);
			return schema;
		}
		case "textarea": {
			let schema = string({ error: `${name} must be text.` });
			if (field.minLength !== void 0) schema = schema.min(field.minLength, { error: lengthLimit(name, "least", field.minLength) });
			if (field.maxLength !== void 0) schema = schema.max(field.maxLength, { error: lengthLimit(name, "most", field.maxLength) });
			return schema;
		}
		case "richText": {
			let schema = string({ error: `${name} must be text.` });
			if (field.maxLength !== void 0) schema = schema.max(field.maxLength, { error: lengthLimit(name, "most", field.maxLength) });
			return field.blocks ? schema.superRefine((value, ctx) => checkTextBlocks(field, value, name, options, ctx)) : schema;
		}
		case "number": {
			let schema = number$1({ error: `${name} must be a number.` }).finite({ error: `${name} must be a number.` });
			if (field.integer) schema = schema.int({ error: `${name} must be a whole number.` });
			if (field.min !== void 0) schema = schema.min(field.min, { error: `${name} must be at least ${field.min}.` });
			if (field.max !== void 0) schema = schema.max(field.max, { error: `${name} must be at most ${field.max}.` });
			return schema;
		}
		case "boolean": return boolean$1({ error: `${name} must be yes or no.` });
		case "date": return (field.includeTime ? datetime({
			offset: true,
			error: `${name} must be an ISO 8601 timestamp.`
		}) : string().regex(CALENDAR_DATE, `${name} must be a date (YYYY-MM-DD).`)).superRefine((value, ctx) => {
			if (Number.isNaN(Date.parse(value))) {
				ctx.addIssue({
					code: "custom",
					message: `${name} is not a valid date.`
				});
				return;
			}
			if (field.min && compareDates(value, field.min) < 0) ctx.addIssue({
				code: "custom",
				message: `${name} must be on or after ${field.min}.`
			});
			if (field.max && compareDates(value, field.max) > 0) ctx.addIssue({
				code: "custom",
				message: `${name} must be on or before ${field.max}.`
			});
		});
		case "email": return string().trim().toLowerCase().email(`${name} must be a valid email address.`);
		case "url": return string().trim().url(`${name} must be a valid URL.`).refine((value) => /^https?:\/\//i.test(value), `${name} must start with http:// or https://.`);
		case "id": return string().trim().toLowerCase().max(field.maxLength ?? 96, { error: lengthLimit(name, "most", field.maxLength ?? 96) }).refine(isValidId, `${name} may only contain lowercase letters, numbers and hyphens.`);
		case "select": {
			const values = field.options.map((option) => option.value);
			const one = string().refine((value) => values.includes(value), { message: `${name} must be one of: ${values.join(", ")}.` });
			return field.multiple ? array(one, { error: `${name} must be a list.` }) : one;
		}
		case "color": return string().trim().regex(HEX_COLOR, `${name} must be a hex colour such as #1a2b3c.`);
		case "location": return locationValue(name);
		case "media": {
			const image = field.accept === "image" ? options.image?.() : void 0;
			const path = image ?? string({ error: `${name} must be a file path.` }).min(1, { error: `${name} must be a file path.` }).refine(isMediaPath, { error: `${name} must be a file in the media library, such as "/media/house.jpg".` });
			const one = mediaValue(field.alt, name, options, path, image !== void 0);
			if (!field.multiple) return one;
			let list = array(one, { error: `${name} must be a list of files.` });
			if (field.max !== void 0) list = list.max(field.max, { error: countLimit(name, "most", field.max, "file") });
			return list;
		}
		case "relation": {
			const one = string({ error: `${name} must name an entry.` }).min(1, { error: `${name} must name an entry.` });
			return field.multiple ? array(one, { error: `${name} must be a list of entries.` }) : one;
		}
		case "object": return fieldsSchema(field.fields, options);
		case "repeater": {
			let row = fieldsSchema(field.fields, options);
			if (options.rowKeys !== false && needsRowKey(field.fields)) row = row.extend({ [ROW_KEY]: string().optional().catch(void 0) });
			let list = array(row, { error: `${name} must be a list.` });
			if (field.min !== void 0) list = list.min(field.min, { error: countLimit(name, "least", field.min, "item") });
			if (field.max !== void 0) list = list.max(field.max, { error: countLimit(name, "most", field.max, "item") });
			return list;
		}
		case "blocks": {
			let list = array(blockItem(field, name, options), { error: `${name} must be a list.` });
			if (field.min !== void 0) list = list.min(field.min, { error: countLimit(name, "least", field.min, "block") });
			if (field.max !== void 0) list = list.max(field.max, { error: countLimit(name, "most", field.max, "block") });
			return list;
		}
		case "tags": {
			let one = string({ error: `${name}: a tag must be text.` }).trim().min(1, { error: `${name}: a tag cannot be empty.` });
			if (field.maxLength !== void 0) one = one.max(field.maxLength, { error: lengthLimit(`${name}: a tag`, "most", field.maxLength) });
			let list = array(one, { error: `${name} must be a list of tags.` });
			if (field.max !== void 0) list = list.max(field.max, { error: countLimit(name, "most", field.max, "tag") });
			return list.superRefine((values, ctx) => {
				const seen = /* @__PURE__ */ new Set();
				for (const value of values) {
					const key = value.toLowerCase();
					if (seen.has(key)) ctx.addIssue({
						code: "custom",
						message: `${name} has the tag "${value}" twice.`
					});
					seen.add(key);
				}
			});
		}
		default: return unknown();
	}
}
/**
* Wraps a field schema with the coercion rules shared by every kind:
* absent and blank values normalise to null, then nullability is applied.
*/
function fieldSchema(field, key, options) {
	const name = label(field, key);
	const inner = innerSchema(field, key, options);
	const normalise = (value) => {
		if (value === void 0) return null;
		if (value === null) return null;
		if (typeof value === "string" && blankIsEmpty(field) && value.trim() === "") return null;
		return value;
	};
	if (neverNull(field)) {
		const fallback = field.kind === "boolean" ? false : field.kind === "object" ? {} : [];
		const filled = field.required && options.enforceRequired !== false && field.kind !== "boolean" ? inner.refine((value) => !Array.isArray(value) || value.length > 0, { message: `${name} needs at least one ${field.kind === "tags" ? "tag" : field.kind === "repeater" ? "item" : field.kind === "blocks" ? "block" : "value"}.` }) : inner;
		return preprocess((value) => normalise(value) === null ? fallback : value, filled);
	}
	if (field.required && options.enforceRequired !== false) return preprocess(normalise, inner.nullable().refine((value) => value !== null, { message: `${name} is required.` }));
	return preprocess(normalise, inner.nullable());
}
/**
* A Zod object for a field map. Unknown keys are dropped, not rejected — so
* removing a field from the model quietly retires it from existing payloads
* instead of failing every entry written before the change.
*
* Returns a `ZodObject` rather than a bare `ZodType` so callers can `.extend`
* it; the Astro integration adds entry metadata that way.
*/
function fieldsSchema(fields, options = {}) {
	const shape = {};
	for (const [key, field] of Object.entries(fields)) shape[key] = fieldSchema(field, key, options);
	return object$1(shape).strip();
}
function toIssues(error) {
	return error.issues.map((issue) => ({
		path: issue.path.join("."),
		message: issue.message
	}));
}
/**
* Compares a date value with a bound. A bound without a time compares the
* calendar date as written; a bound with a time compares the instants, so an
* offset counts.
*/
function compareDates(value, bound) {
	if (CALENDAR_DATE.test(bound)) {
		const day = value.slice(0, 10);
		return day < bound ? -1 : day > bound ? 1 : 0;
	}
	return Math.sign(Date.parse(value) - Date.parse(bound));
}
/** Validates a payload against a field map and returns a flat issue list. */
function validateFields(fields, data, options = {}) {
	const result = fieldsSchema(fields, options).safeParse(data);
	if (result.success) return {
		ok: true,
		data: result.data
	};
	return {
		ok: false,
		issues: toIssues(result.error)
	};
}
// ../../packages/core/dist/define.js
/**
* Collection, singleton and site definition helpers.
*
* `defineSite` is where the loose descriptors become a checked model: it
* injects the names taken from the map keys and validates cross-references so
* that a typo in a relation target fails at process start rather than at the
* moment an editor opens the form.
*/
var ModelError = class extends Error {
	name = "ModelError";
};
function collection(options) {
	return {
		type: "collection",
		name: "",
		...options
	};
}
function singleton(options) {
	return {
		type: "singleton",
		name: "",
		...options
	};
}
function defineSite(options) {
	const problem = options.locales === void 0 ? null : localesProblem(options.locales, options.defaultLocale, options.fallback);
	if (problem) throw new ModelError(`The site's locales are not valid: ${problem}.`);
	const locales = options.locales === void 0 ? null : siteLocales(options);
	if (options.prefixDefaultLocale !== void 0 && typeof options.prefixDefaultLocale !== "boolean") throw new ModelError("`prefixDefaultLocale` must be true or false.");
	if (options.prefixDefaultLocale && !locales) throw new ModelError("`prefixDefaultLocale` needs `locales`.");
	const pluginProblem = options.plugins === void 0 ? null : pluginsProblem(options.plugins, Object.keys(options.collections));
	if (pluginProblem) throw new ModelError(`The site's plugins are not valid: ${pluginProblem}.`);
	const blocks = Object.fromEntries(Object.entries(options.blocks ?? {}).map(([name, def]) => [name, {
		...def,
		type: "block",
		name,
		fields: localizedFields(def.fields, locales, `blocks.${name}`)
	}]));
	const siteFields = (fields, at) => withDefinitions(localizedFields(fields, locales, at), blocks);
	const collections = {};
	for (const [name, def] of Object.entries(options.collections)) {
		const idKey = resolveIdField(def);
		if ((idKey === void 0 ? void 0 : def.fields[idKey])?.localized) throw new ModelError(`The ID field "collections.${name}.${idKey}" cannot be localized: it is the name of the entry's folder, the same in each locale.`);
		collections[name] = {
			...def,
			name,
			fields: siteFields(def.fields, `collections.${name}`)
		};
	}
	const singletons = {};
	for (const [name, def] of Object.entries(options.singletons ?? {})) singletons[name] = {
		...def,
		name,
		fields: siteFields(def.fields, `singletons.${name}`)
	};
	const site = options.root === void 0 ? {
		collections,
		singletons
	} : {
		root: options.root,
		collections,
		singletons
	};
	if (options.label !== void 0) site.label = options.label;
	if (locales) {
		site.locales = locales.locales;
		site.defaultLocale = locales.defaultLocale;
		if (Object.keys(locales.fallback).length > 0) site.fallback = locales.fallback;
		if (options.prefixDefaultLocale) site.prefixDefaultLocale = true;
	}
	if (options.groups !== void 0) {
		const problem = groupsProblem(options.groups, [...Object.keys(collections), ...Object.keys(singletons)]);
		if (problem) throw new ModelError(`The site's groups ${problem}.`);
		if (options.groups.length > 0) site.groups = options.groups.map(({ label, items }) => ({
			label,
			items: [...items]
		}));
	}
	if (options.references && Object.keys(options.references).length > 0) site.references = Object.fromEntries(Object.entries(options.references).map(([name, def]) => [name, {
		...def,
		type: "reference",
		name
	}]));
	if (Object.keys(blocks).length > 0) site.blocks = blocks;
	if (options.plugins && options.plugins.length > 0) site.plugins = options.plugins.map((plugin) => ({ ...plugin }));
	assertValidSite(site);
	return site;
}
function localizedFields(fields, locales, at) {
	try {
		return expandLocalized(fields, locales, at);
	} catch (error) {
		throw new ModelError(error.message);
	}
}
var NAME_PATTERN = /^[a-z][a-zA-Z0-9]*$/;
/**
* Names that would collide with the structure of the protocol manifest, which
* keys collections and singletons by name alongside its own metadata, or with
* the media library beside their folders. Rejected here rather than
* producing a confusing shadowing later.
*/
var RESERVED_NAMES = /* @__PURE__ */ new Set([
	"collections",
	"singletons",
	"protocolVersion",
	"generatedBy",
	"references",
	MEDIA_DIR
]);
function assertValidSite(site) {
	if (site.label !== void 0 && labelProblem(site.label)) throw new ModelError(`The site's label ${labelProblem(site.label)}.`);
	const collectionNames = new Set(Object.keys(site.collections));
	const references = site.references ?? {};
	const relationTargets = /* @__PURE__ */ new Set([...collectionNames, ...Object.keys(references)]);
	for (const [name, def] of Object.entries(references)) {
		if (!NAME_PATTERN.test(name)) throw new ModelError(`Reference set name "${name}" must be lowerCamelCase and start with a letter.`);
		if (RESERVED_NAMES.has(name)) throw new ModelError(`Reference set name "${name}" is reserved.`);
		if (collectionNames.has(name) || Object.hasOwn(site.singletons, name)) throw new ModelError(`"${name}" is a reference set and a collection or singleton. Names must be unique across all three.`);
		if (typeof def.label !== "string" || def.label === "") throw new ModelError(`Reference set "${name}" needs a label.`);
		if (typeof def.file !== "string" || def.file === "") throw new ModelError(`Reference set "${name}" needs a file.`);
	}
	const blockNames = Object.keys(site.blocks ?? {});
	for (const [name, def] of Object.entries(site.blocks ?? {})) {
		if (!NAME_PATTERN.test(name)) throw new ModelError(`Block name "${name}" must be lowerCamelCase and start with a letter.`);
		if (MARKDOC_TAGS.includes(name)) throw new ModelError(`Block name "${name}" is reserved: Markdoc has a tag with this name.`);
		if (typeof def.label !== "string" || def.label === "") throw new ModelError(`Block "${name}" needs a label.`);
		checkFields(def.fields, `blocks.${name}`, relationTargets, null);
		const [card] = cardProblems(def);
		if (card) throw new ModelError(`Block "${name}" ${card.problem}.`);
	}
	const byLowerCase = /* @__PURE__ */ new Map();
	for (const name of [...Object.keys(site.collections), ...Object.keys(site.singletons)]) {
		const other = byLowerCase.get(name.toLowerCase());
		if (other && other !== name) throw new ModelError(`"${other}" and "${name}" differ only in case. On macOS and Windows they are one folder: rename one.`);
		byLowerCase.set(name.toLowerCase(), name);
	}
	for (const [name, def] of Object.entries(site.collections)) {
		if (!NAME_PATTERN.test(name)) throw new ModelError(`Collection name "${name}" must be lowerCamelCase and start with a letter.`);
		if (RESERVED_NAMES.has(name)) throw new ModelError(`Collection name "${name}" is reserved. Reserved names: ${[...RESERVED_NAMES].join(", ")}.`);
		checkFields(def.fields, `collections.${name}`, relationTargets, blockNames);
		if (!resolveIdField(def)) throw new ModelError(`Collection "${name}" has no ID field. Add one with \`id({ from: "title" })\`, or point \`idField\` at an existing field.`);
		if (def.idField && def.fields[def.idField]?.kind !== "id") throw new ModelError(`Collection "${name}" declares idField "${def.idField}", which is not an id() field.`);
		if (def.titleField && !def.fields[def.titleField]) throw new ModelError(`Collection "${name}" declares titleField "${def.titleField}" which is not a field.`);
		const icon = iconProblem(def.icon);
		if (icon) throw new ModelError(`Collection "${name}" ${icon}.`);
		const urlProblem = def.url === void 0 ? null : pageUrlProblem(def.url, "collection", def.fields, !!site.locales);
		if (urlProblem) throw new ModelError(`Collection "${name}" has the url "${def.url}": ${urlProblem}.`);
		const sortField = def.defaultSort?.field;
		if (sortField && sortField !== "position" && !def.fields[sortField]) throw new ModelError(`Collection "${name}" sorts by "${sortField}" which is not a field. Use "position" for the order editors arrange by hand, or one of: ${Object.keys(def.fields).join(", ")}.`);
	}
	for (const [name, def] of Object.entries(site.singletons)) {
		if (!NAME_PATTERN.test(name)) throw new ModelError(`Singleton name "${name}" must be lowerCamelCase and start with a letter.`);
		if (RESERVED_NAMES.has(name)) throw new ModelError(`Singleton name "${name}" is reserved. Reserved names: ${[...RESERVED_NAMES].join(", ")}.`);
		if (collectionNames.has(name)) throw new ModelError(`"${name}" is both a collection and a singleton. Names must be unique across both.`);
		checkFields(def.fields, `singletons.${name}`, relationTargets, blockNames);
		const icon = iconProblem(def.icon);
		if (icon) throw new ModelError(`Singleton "${name}" ${icon}.`);
		const pageProblem = def.url === void 0 ? null : pageUrlProblem(def.url, "singleton", {}, !!site.locales);
		if (pageProblem) throw new ModelError(`Singleton "${name}" has the url "${def.url}": ${pageProblem}.`);
	}
}
/**
* `blocks`: the names of the site's blocks; null where no field can permit blocks. `locales`: the fields of a
* localized object, whose keys are the locales that `localesProblem` checks.
*/
function checkFields(fields, path, collectionNames, blocks, locales = false) {
	for (const [key, field] of Object.entries(fields)) {
		const here = `${path}.${key}`;
		if (!locales && !NAME_PATTERN.test(key)) throw new ModelError(`Field key "${here}" must be lowerCamelCase and start with a letter.`);
		if (field.kind === "relation" && !collectionNames.has(field.collection)) throw new ModelError(`Relation "${here}" points at unknown collection "${field.collection}". Known collections and reference sets: ${[...collectionNames].join(", ") || "(none)"}.`);
		if (field.kind === "id" && field.from && !fields[field.from]) throw new ModelError(`ID field "${here}" derives from "${field.from}", which is not a sibling field.`);
		if (field.kind === "text" && field.pattern !== void 0) {
			try {
				textPattern(field.pattern);
			} catch (error) {
				throw new ModelError(`Text field "${here}" has an invalid pattern: ${error.message}`);
			}
			const repeat = nestedRepeat(field.pattern);
			if (repeat) throw new ModelError(`Text field "${here}" has a pattern that can be very slow: ${repeat} repeats a group that repeats inside. Repeat the group or its contents, not both.`);
		}
		if (field.kind === "richText" && field.toolbar !== void 0) {
			const known = RICH_TEXT_TOOLBARS.full;
			if (!(Array.isArray(field.toolbar) ? field.toolbar.every((feature) => known.includes(feature)) : Object.hasOwn(RICH_TEXT_TOOLBARS, field.toolbar))) throw new ModelError(`Rich-text field "${here}" has an unknown toolbar. Use "minimal", "default", "full", or a list of: ${known.join(", ")}.`);
		}
		if (field.kind === "media" && field.accept !== void 0 && !isValidAccept(field.accept)) throw new ModelError(`Media field "${here}" has an unknown accept. Use "image", "document", "any", or a list of: ${MEDIA_FILE_TYPE_NAMES.join(", ")}.`);
		if (field.kind === "location" && field.map !== void 0) {
			const problem = mapProblem(field.map);
			if (problem) throw new ModelError(`Location field "${here}" has an invalid map: ${problem}.`);
		}
		if (field.kind === "select" && field.options.length === 0) throw new ModelError(`Select field "${here}" must declare at least one option.`);
		if (field.kind === "repeater" && field.itemLabel && !field.fields[field.itemLabel]) throw new ModelError(`Repeater "${here}" uses itemLabel "${field.itemLabel}", which is not a child field.`);
		if (field.kind === "blocks") {
			const problem = blocksProblem(field.blocks, blocks);
			if (problem) throw new ModelError(`Blocks field "${here}" ${problem}.`);
		}
		if (field.kind === "richText" && field.blocks !== void 0) {
			const problem = blocksProblem(field.blocks, blocks);
			if (problem) throw new ModelError(`Rich-text field "${here}" ${problem}.`);
			for (const [name, def] of Object.entries(field.definitions ?? {})) {
				const reason = textBlockProblem(def);
				if (reason) throw new ModelError(`Rich-text field "${here}" cannot permit the block "${name}": it ${reason}.`);
			}
		}
		checkRange(field, here);
		if ("default" in field && field.default !== void 0) {
			const result = validateFields({ [key]: field }, { [key]: field.default }, { enforceRequired: false });
			if (!result.ok) throw new ModelError(`The default of "${here}" is not a valid value: ${result.issues[0].message}`);
		}
		if (field.kind === "object" || field.kind === "repeater") checkFields(field.fields, here, collectionNames, field.kind === "object" ? blocks : null, isLocalizedObject(field));
	}
}
/** What is wrong with the list of a field that permits blocks, as the end of a sentence. `names`: the site's blocks; null in a block or a repeater. */
function blocksProblem(blocks, names) {
	if (!names) return "is in a block or in a repeater, and cannot permit blocks there. Use it in a collection, a singleton or an object of one";
	if (!Array.isArray(blocks) || blocks.length === 0) return "must name one block or more in `blocks`";
	const unknown = blocks.find((name) => !names.includes(name));
	if (unknown !== void 0) return `permits the unknown block "${String(unknown)}". Blocks of the site: ${names.join(", ") || "(none)"}`;
	const twice = blocks.find((name, index) => blocks.indexOf(name) !== index);
	return twice === void 0 ? null : `has the block "${String(twice)}" in its list twice`;
}
/** A group, or a list of known types without repeats. */
function isValidAccept(accept) {
	if (accept === "image" || accept === "document" || accept === "any") return true;
	return Array.isArray(accept) && accept.length > 0 && accept.every(isMediaFileType) && new Set(accept).size === accept.length;
}
/** A lower bound above the upper bound leaves no valid value. */
function checkRange(field, here) {
	const pairs = [];
	if (field.kind === "number" || field.kind === "repeater" || field.kind === "blocks") pairs.push([
		field.min,
		field.max,
		"min"
	]);
	if (field.kind === "text" || field.kind === "textarea") pairs.push([
		field.minLength,
		field.maxLength,
		"minLength"
	]);
	for (const [low, high, name] of pairs) if (typeof low === "number" && typeof high === "number" && low > high) throw new ModelError(`"${here}" has a ${name} above its upper bound: ${low} > ${high}.`);
	if (field.kind === "date" && field.min && field.max && compareDates(field.max, field.min) < 0) throw new ModelError(`"${here}" has a min date after its max date: ${field.min} > ${field.max}.`);
}
/** The field key holding the ID: the declared one, else the first `id` field. */
function resolveIdField(def) {
	if (def.idField) return def.idField;
	return Object.entries(def.fields).find(([, f]) => f.kind === "id")?.[0];
}
/**
* Orders entries the way the collection asks to be listed.
*
* `defaultSort` described this for a long time without doing it — nothing read
* the option, so a collection of news articles opened in whatever order its
* directory happened to be read in, and the wrong field name in it went
* unnoticed because the right one would not have changed anything either.
*
* Absent, the answer is `position`: the order an editor arranged by hand, and
* the only order that is theirs rather than derived.
*/
function compareEntries(def) {
	const sort = def.defaultSort;
	const byPosition = (a, b) => a.position - b.position;
	if (!sort || sort.field === "position") return sort?.direction === "desc" ? (a, b) => byPosition(b, a) : byPosition;
	const sign = sort.direction === "desc" ? -1 : 1;
	const field = def.fields[sort.field];
	return (a, b) => {
		const left = singleValue(field, a.data[sort.field]);
		const right = singleValue(field, b.data[sort.field]);
		const leftEmpty = left === null || left === void 0 || left === "";
		const rightEmpty = right === null || right === void 0 || right === "";
		if (leftEmpty || rightEmpty) {
			if (leftEmpty && rightEmpty) return byPosition(a, b);
			return leftEmpty ? 1 : -1;
		}
		if (typeof left === "number" && typeof right === "number") return (left - right) * sign || byPosition(a, b);
		if (field?.kind === "date") return (Date.parse(String(left)) - Date.parse(String(right))) * sign || byPosition(a, b);
		return TEXT_ORDER.compare(String(left), String(right)) * sign || byPosition(a, b);
	};
}
/** One collation for every machine, so a list never depends on the locale of the build. */
var TEXT_ORDER = new Intl.Collator("en");
/** Why a site label cannot be used, as the end of a sentence; null when it can. */
function labelProblem(label) {
	if (typeof label !== "string" || label.trim() === "") return "must be a text that is not empty";
	if (label.length > 60) return `must have 60 characters at most`;
	return null;
}
// model.ts
/**
* The demo in the app: the website of an illustrator who does not exist. It has each kind of field, blocks in pages and
* in texts, and two languages. `scripts/bundle.sh` writes the model two times, with English and with German labels.
*/
var t = (en, de) => globalThis.demoLanguage === "de" ? de : en;
var image = (label, more = {}) => media({
	label,
	accept: "image",
	alt: "required",
	...more
});
var sections = blocks({
	label: t("Sections", "Abschnitte"),
	blocks: [
		"opening",
		"imageText",
		"gallery",
		"projects",
		"quote",
		"steps",
		"callToAction"
	],
	addLabel: t("Add a section", "Abschnitt hinzufügen")
});
var link = object({
	label: t("Button", "Knopf"),
	fields: {
		label: text$1({
			label: t("Words on it", "Text darauf"),
			localized: true
		}),
		page: relation({
			label: t("Page", "Seite"),
			collection: "pages"
		})
	}
});
var model_default = defineSite({
	label: "Mira Solberg",
	locales: globalThis.demoLanguage === "de" ? ["de", "en"] : ["en", "de"],
	defaultLocale: globalThis.demoLanguage,
	groups: [
		{
			label: t("Pages", "Seiten"),
			items: ["home", "pages"]
		},
		{
			label: t("Content", "Inhalt"),
			items: [
				"projects",
				"posts",
				"talks",
				"people"
			]
		},
		{
			label: t("General", "Allgemein"),
			items: ["settings"]
		}
	],
	blocks: {
		opening: block$1({
			label: t("Opening", "Einstieg"),
			icon: "star",
			titleField: "heading",
			thumbnailField: "image",
			fields: {
				heading: text$1({
					label: t("Heading", "Überschrift"),
					required: true,
					localized: true
				}),
				text: textarea({
					label: "Text",
					rows: 3,
					localized: true
				}),
				image: image(t("Image", "Bild")),
				link
			}
		}),
		imageText: block$1({
			label: t("Text with an image", "Text mit Bild"),
			icon: "image",
			titleField: "heading",
			thumbnailField: "image",
			fields: {
				heading: text$1({
					label: t("Heading", "Überschrift"),
					localized: true
				}),
				text: richText({
					label: "Text",
					localized: true
				}),
				image: image(t("Image", "Bild")),
				side: select({
					label: t("Side of the image", "Seite des Bilds"),
					default: "right",
					options: [{
						value: "left",
						label: t("Left", "Links")
					}, {
						value: "right",
						label: t("Right", "Rechts")
					}]
				})
			}
		}),
		gallery: block$1({
			label: t("Gallery", "Galerie"),
			icon: "gallery",
			titleField: "heading",
			fields: {
				heading: text$1({
					label: t("Heading", "Überschrift"),
					localized: true
				}),
				images: media({
					label: t("Images", "Bilder"),
					accept: "image",
					alt: "required",
					multiple: true
				})
			}
		}),
		projects: block$1({
			label: t("Selected projects", "Ausgewählte Projekte"),
			icon: "columns",
			titleField: "heading",
			fields: {
				heading: text$1({
					label: t("Heading", "Überschrift"),
					localized: true
				}),
				projects: relation({
					label: t("Projects", "Projekte"),
					collection: "projects",
					multiple: true
				})
			}
		}),
		quote: block$1({
			label: t("Quote", "Zitat"),
			icon: "quote",
			titleField: "text",
			summaryFields: ["name"],
			fields: {
				text: textarea({
					label: "Text",
					rows: 3,
					required: true,
					localized: true
				}),
				name: text$1({ label: t("Who said it", "Wer es gesagt hat") })
			}
		}),
		steps: block$1({
			label: t("Steps", "Schritte"),
			icon: "list",
			titleField: "heading",
			fields: {
				heading: text$1({
					label: t("Heading", "Überschrift"),
					localized: true
				}),
				steps: repeater({
					label: t("Steps", "Schritte"),
					itemLabel: "title",
					min: 2,
					max: 6,
					fields: {
						title: text$1({
							label: t("Title", "Titel"),
							required: true,
							localized: true
						}),
						text: textarea({
							label: "Text",
							rows: 2,
							localized: true
						})
					}
				})
			}
		}),
		callToAction: block$1({
			label: t("Invitation", "Einladung"),
			icon: "button",
			titleField: "heading",
			fields: {
				heading: text$1({
					label: t("Heading", "Überschrift"),
					required: true,
					localized: true
				}),
				text: textarea({
					label: "Text",
					rows: 2,
					localized: true
				}),
				link
			}
		})
	},
	collections: {
		projects: collection({
			label: t("Projects", "Projekte"),
			icon: "gallery",
			labelSingular: t("Project", "Projekt"),
			sortable: true,
			url: "/{locale}/projects/{id}",
			fields: {
				title: text$1({
					label: t("Title", "Titel"),
					required: true,
					localized: true
				}),
				id: id({
					label: "ID",
					from: "title"
				}),
				cover: image(t("Cover", "Titelbild"), { required: true }),
				summary: textarea({
					label: t("Summary", "Zusammenfassung"),
					description: t("One or two sentences for the overview.", "Ein bis zwei Sätze für die Übersicht."),
					rows: 3,
					maxLength: 200,
					localized: true
				}),
				kind: select({
					label: t("Kind", "Art"),
					required: true,
					listed: true,
					options: [
						{
							value: "poster",
							label: t("Poster", "Plakat")
						},
						{
							value: "book",
							label: t("Book", "Buch")
						},
						{
							value: "identity",
							label: t("Identity", "Erscheinungsbild")
						},
						{
							value: "mural",
							label: t("Mural", "Wandbild")
						}
					]
				}),
				year: number({
					label: t("Year", "Jahr"),
					integer: true,
					listed: true
				}),
				featured: boolean({
					label: t("On the home page", "Auf der Startseite"),
					listed: "optional"
				}),
				tags: tags({
					label: t("Tags", "Schlagwörter"),
					max: 6,
					listed: "optional",
					suggestions: [
						"screen print",
						"ink",
						"music",
						"nature",
						"city"
					]
				}),
				colour: color({
					label: t("Accent colour", "Akzentfarbe"),
					description: t("The page of the project uses it.", "Die Seite des Projekts verwendet sie."),
					presets: [
						"#1f3a5f",
						"#d9572b",
						"#2f6b4f",
						"#e0a526",
						"#7a3b69"
					]
				}),
				people: relation({
					label: t("Made with", "Entstanden mit"),
					collection: "people",
					multiple: true,
					listed: "optional"
				}),
				link: url({ label: t("Website of the project", "Website des Projekts") }),
				story: richText({
					label: t("The story", "Die Geschichte"),
					toolbar: "full",
					blocks: ["quote", "gallery"],
					localized: true
				}),
				gallery: media({
					label: t("Gallery", "Galerie"),
					accept: "image",
					alt: "required",
					multiple: true,
					max: 40
				})
			}
		}),
		posts: collection({
			label: t("Journal", "Journal"),
			icon: "news",
			labelSingular: t("Post", "Beitrag"),
			defaultSort: {
				field: "date",
				direction: "desc"
			},
			url: "/{locale}/journal/{id}",
			fields: {
				title: text$1({
					label: t("Title", "Titel"),
					required: true,
					localized: true
				}),
				id: id({
					label: "ID",
					from: "title"
				}),
				date: date({
					label: t("Date", "Datum"),
					required: true,
					listed: true
				}),
				topic: select({
					label: t("Topic", "Thema"),
					listed: true,
					options: [
						{
							value: "studio",
							label: "Atelier"
						},
						{
							value: "technique",
							label: t("Technique", "Technik")
						},
						{
							value: "travel",
							label: t("On the road", "Unterwegs")
						}
					]
				}),
				cover: image(t("Cover", "Titelbild")),
				place: location({ label: t("Place on the map", "Ort auf der Karte") }),
				text: richText({
					label: "Text",
					toolbar: "full",
					blocks: [
						"quote",
						"gallery",
						"projects"
					],
					localized: true
				}),
				related: relation({
					label: t("Projects in it", "Projekte darin"),
					collection: "projects",
					multiple: true,
					listed: "optional"
				})
			}
		}),
		talks: collection({
			label: t("Talks and workshops", "Vorträge und Workshops"),
			icon: "ticket",
			labelSingular: t("Date", "Termin"),
			defaultSort: {
				field: "start",
				direction: "desc"
			},
			url: "/{locale}/talks/{id}",
			fields: {
				title: text$1({
					label: t("Title", "Titel"),
					required: true,
					localized: true
				}),
				id: id({
					label: "ID",
					from: "title"
				}),
				start: date({
					label: t("Start", "Beginn"),
					includeTime: true,
					required: true,
					listed: true
				}),
				venue: text$1({
					label: t("Venue", "Ort"),
					listed: true
				}),
				place: location({ label: t("Place on the map", "Ort auf der Karte") }),
				seats: number({
					label: t("Seats", "Plätze"),
					integer: true,
					min: 0
				}),
				price: number({
					label: t("Price", "Preis"),
					min: 0,
					unit: "CHF"
				}),
				text: richText({
					label: "Text",
					localized: true
				}),
				tickets: url({ label: "Tickets" }),
				slides: media({
					label: t("Slides", "Folien"),
					accept: "document"
				})
			}
		}),
		people: collection({
			label: t("People", "Menschen"),
			icon: "people",
			labelSingular: "Person",
			fields: {
				name: text$1({
					label: "Name",
					required: true
				}),
				id: id({
					label: "ID",
					from: "name"
				}),
				role: text$1({
					label: t("What they do", "Was sie tun"),
					listed: true,
					localized: true
				}),
				portrait: image(t("Portrait", "Porträt")),
				website: url({ label: "Website" })
			}
		}),
		pages: collection({
			label: t("Pages", "Seiten"),
			icon: "file",
			labelSingular: t("Page", "Seite"),
			sortable: true,
			url: "/{locale}/{id}",
			fields: {
				title: text$1({
					label: t("Title", "Titel"),
					required: true,
					localized: true
				}),
				id: id({
					label: "ID",
					from: "title"
				}),
				intro: textarea({
					label: t("Introduction", "Einleitung"),
					rows: 3,
					localized: true
				}),
				sections
			}
		})
	},
	singletons: {
		home: singleton({
			label: t("Home page", "Startseite"),
			icon: "home",
			url: "/{locale}",
			fields: {
				sections,
				search: object({
					label: t("In a search engine", "In der Suchmaschine"),
					collapsible: true,
					collapsed: true,
					fields: {
						title: text$1({
							label: t("Title", "Titel"),
							maxLength: 60,
							localized: true
						}),
						description: textarea({
							label: t("Description", "Beschreibung"),
							rows: 3,
							maxLength: 160,
							localized: true
						})
					}
				})
			}
		}),
		settings: singleton({
			label: t("Contact and menu", "Kontakt und Menü"),
			icon: "mail",
			fields: {
				name: text$1({
					label: "Name",
					required: true,
					group: t("About you", "Über dich")
				}),
				job: text$1({
					label: t("What you do", "Was du tust"),
					localized: true,
					group: t("About you", "Über dich")
				}),
				portrait: {
					...image(t("Portrait", "Porträt")),
					group: t("About you", "Über dich")
				},
				email: email({
					label: t("Email", "E-Mail"),
					required: true,
					group: t("Contact", "Kontakt")
				}),
				phone: text$1({
					label: t("Phone", "Telefon"),
					group: t("Contact", "Kontakt")
				}),
				studio: location({
					label: t("Studio", "Atelier"),
					group: t("Contact", "Kontakt")
				}),
				open: boolean({
					label: t("Takes new work", "Nimmt neue Aufträge an"),
					group: t("Contact", "Kontakt")
				}),
				colour: color({ label: t("Colour of the website", "Farbe der Website") }),
				menu: repeater({
					label: t("Menu", "Menü"),
					itemLabel: "label",
					max: 6,
					fields: {
						label: text$1({
							label: t("Words in the menu", "Text im Menü"),
							required: true,
							localized: true
						}),
						page: relation({
							label: t("Page", "Seite"),
							collection: "pages"
						})
					}
				}),
				social: repeater({
					label: t("Elsewhere", "Anderswo"),
					itemLabel: "label",
					fields: {
						label: text$1({
							label: "Name",
							required: true
						}),
						url: url({
							label: t("Address", "Adresse"),
							required: true
						})
					}
				})
			}
		})
	}
});
// ../../packages/astro/dist/preview/markers.js
/**
* Field markers for the live preview: invisible characters after a text value
* that name its document and its field. Only a dev server with `MICA_PREVIEW`
* adds them, so a build never has them. The preview script in the page reads
* them back from the text, and the editor opens the field that a click names.
*/
/** Starts a marker: INVISIBLE PLUS, which no text that people write has. */
var START = "⁤";
/** The digits, one for each four bits: the variation selectors VS1 to VS16, which show nothing. */
var FIRST_DIGIT = 65024;
/** Ends each part, also the last one: a marker that a template cut short has no end, and is left out. */
var SEPARATOR = "";
function encodeMarker(marker) {
	const parts = [
		marker.document,
		marker.id,
		marker.path,
		...marker.block === void 0 ? [] : [String(marker.block)]
	];
	const bytes = new TextEncoder().encode([...parts, ""].join(SEPARATOR));
	let out = START;
	for (const byte of bytes) out += String.fromCharCode(FIRST_DIGIT + (byte >> 4), FIRST_DIGIT + (byte & 15));
	return out;
}
/** A new expression each time: a global one keeps its position between calls. */
var markerPattern = () => new RegExp(`${START}([\\ufe00-\\ufe0f]+)`, "gu");
/** On a component: the field in each of its props, `[prop, document, id, path]`. A component of a package can bring it to an element of the page. */
var PASSED_ATTRIBUTE = "data-mica-props";
/** The value of `data-mica-field` on a marked element: the same in the loader's HTML and in the page's script. The field only, without a block. */
var markerKey = (marker) => JSON.stringify([
	marker.document,
	marker.id,
	marker.path
]);
/** A text without its markers, and the markers that it had. */
function splitMarkers(text) {
	if (!text.includes(START)) return {
		text,
		markers: []
	};
	return {
		text: text.replace(markerPattern(), ""),
		markers: decodeMarkers(text)
	};
}
/** The markers in a text, in order. A marker that a template cut short is left out. */
function decodeMarkers(text) {
	if (!text.includes(START)) return [];
	const found = [];
	for (const match of text.matchAll(markerPattern())) {
		const digits = match[1];
		if (digits.length % 2 !== 0) continue;
		const bytes = new Uint8Array(digits.length / 2);
		for (let index = 0; index < bytes.length; index++) bytes[index] = digits.charCodeAt(2 * index) - FIRST_DIGIT << 4 | digits.charCodeAt(2 * index + 1) - FIRST_DIGIT;
		try {
			const parts = new TextDecoder("utf-8", { fatal: true }).decode(bytes).split(SEPARATOR);
			if (parts.at(-1) !== "") continue;
			const [document, id, path, block] = parts;
			if (parts.length === 4) found.push({
				document,
				id,
				path
			});
			if (parts.length === 5 && /^\d+$/.test(block)) found.push({
				document,
				id,
				path,
				block: Number(block)
			});
		} catch {}
	}
	return found;
}
export { entryFolder as A, mapFields as B, idAtPath as C, MEDIA_DIR as D, INDEX_FILE as E, localize as F, isFieldKind as G, walkFields as H, BLOCK_KEY as I, hasRows as L, ContentPathError as M, contentPath as N, documentPath as O, withoutDefinitions as P, innerFields as R, resolveMarkdocTarget as S, FormatError as T, COMMON_OPTIONS as U, rowFields as V, FIELD_OPTIONS as W, isRowKey as _, splitMarkers as a, markdocImages as b, resolveIdField as c, validateFields as d, readTextBlocks as f, ROW_KEY as g, Markdoc as h, markerKey as i, isMediaPath as j, entryDataPath as k, blockItem as l, withoutTextBlocks as m, decodeMarkers as n, model_default as o, tagSources as p, encodeMarker as r, compareEntries as s, PASSED_ATTRIBUTE as t, fieldsSchema as u, isValidId as v, DOCUMENT_EXTENSION as w, markdocTargets as x, isWebAddress as y, isRecord as z };
