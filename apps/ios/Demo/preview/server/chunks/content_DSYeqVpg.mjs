// ../../packages/astro/dist/app-preview/contract.js
/** An image of the content, as large as the page needs it: `/_media/<path from the project>?w=…`. */
var MEDIA = "/_media/";
/** A JSON file of the content that a script of a page imports, as a module: `/_mica/<path from the project>.js`. */
var IMPORTED = "/_mica/";
// ../../packages/astro/dist/app-preview/node-path.js
/** `node:path` for the templates, with the paths of the project at `/site`: always with `/`. */
function normalize(path) {
	const isAbsolute = path.startsWith("/");
	const out = [];
	for (const part of path.split("/")) {
		if (!part || part === ".") continue;
		if (part === ".." && out.length > 0 && out.at(-1) !== "..") out.pop();
		else if (part !== ".." || !isAbsolute) out.push(part);
	}
	const end = path.endsWith("/") && out.length > 0 ? "/" : "";
	return (isAbsolute ? "/" : "") + out.join("/") + end || (path.endsWith("/") && path ? "./" : ".");
}
var join = (...parts) => normalize(parts.filter(Boolean).join("/"));
var resolve = (...parts) => normalize(parts.reduce((all, part) => part.startsWith("/") ? part : `${all}/${part}`, "/site")).replace(/(?<=.)\/$/, "");
function dirname(path) {
	const at = path.lastIndexOf("/");
	return at < 0 ? "." : at === 0 ? "/" : path.slice(0, at);
}
function basename(path, end = "") {
	const name = path.slice(path.lastIndexOf("/") + 1);
	return end && name.endsWith(end) ? name.slice(0, -end.length) : name;
}
function extname(path) {
	const name = basename(path);
	const at = name.lastIndexOf(".");
	return at > 0 ? name.slice(at) : "";
}
var isAbsolute = (path) => path.startsWith("/");
function relative(from, to) {
	const a = resolve(from).split("/").filter(Boolean);
	const b = resolve(to).split("/").filter(Boolean);
	let same = 0;
	while (same < a.length && a[same] === b[same]) same++;
	return [...a.slice(same).map(() => ".."), ...b.slice(same)].join("/");
}
function parse(path) {
	const base = basename(path);
	const ext = extname(path);
	return {
		root: isAbsolute(path) ? "/" : "",
		dir: dirname(path),
		base,
		ext,
		name: basename(path, ext)
	};
}
var format = ({ dir, base }) => join(dir, base);
var posix = {
	normalize,
	join,
	resolve,
	dirname,
	basename,
	extname,
	isAbsolute,
	relative,
	parse,
	format,
	sep: "/",
	delimiter: ":"
};
// ../../packages/astro/dist/app-preview/content.js
/** The collections, as Astro's store holds them. The renderer fills this map. */
var store = /* @__PURE__ */ new Map();
/** The size of each image of the content, by its path in the project. */
var sizes = /* @__PURE__ */ new Map();
var others = /* @__PURE__ */ new Map();
/** Astro asks for `../../media/a.jpg?…importer=content/…/index.json`. */
var images = {
	/** Takes Astro's own images: the ones of the collections that Mica does not edit are in the bundle. */
	beside(own) {
		others = own;
		return images;
	},
	get(id) {
		const [src = "", query] = id.split("?");
		const file = posix.join(posix.dirname(new URLSearchParams(query).get("importer") ?? ""), src);
		const size = sizes.get(file);
		if (!size) return others.get(id);
		return {
			src: MEDIA + file.split("/").map(encodeURIComponent).join("/"),
			...size
		};
	}
};
/** The renderer sets how a text gets its marks. */
var marks = { add: (data, _path) => data };
/** A JSON file of the content that code imports, by its path in the project: as it is now, and not as it was in the build. */
function imported(path) {
	const bytes = micaHost.read(`/site/${path}`);
	if (!bytes) throw new Error(`The content has no file ${path}.`);
	return marks.add(JSON.parse(new TextDecoder().decode(bytes)), path);
}
export { store as a, isAbsolute as c, relative as d, resolve as f, sizes as i, join as l, imported as n, dirname as o, IMPORTED as p, marks as r, extname as s, images as t, posix as u };
