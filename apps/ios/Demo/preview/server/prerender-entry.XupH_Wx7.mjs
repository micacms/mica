import { C as AstroResponseHeadersReassigned, H as InvalidGetStaticPathsEntry, I as GetStaticPathsExpectedParams, J as MiddlewareNoDataOrNextCalled, K as LocalsNotAnObject, L as GetStaticPathsInvalidRouteParam, P as ForbiddenRewrite, R as GetStaticPathsRequired, S as ActionsReturnedInvalidDataError, T as ClientAddressNotAvailable, U as InvalidGetStaticPathsReturn, Y as MiddlewareNotAResponse, _ as stripRequestBase, a as collapseDuplicateTrailingSlashes, at as PageNumberParamNotFound, b as isAstroError, c as isInternalPath, d as prependForwardSlash, dt as RewriteWithBodyUsed, et as NoManifestAvailable, ft as StaticClientAddressNotAvailable, g as slash, h as removeTrailingForwardSlash, i as collapseDuplicateSlashes, lt as ReservedSlotName, n as appendForwardSlash, o as fileExtension, ot as PrerenderClientAddressNotAvailable, p as removeLeadingForwardSlash, q as LocalsReassigned, r as collapseDuplicateLeadingSlashes, rt as NoMatchingStaticPathFound, s as hasFileExtension, st as PrerenderDynamicEndpointPathCollide, u as joinPaths, ut as ResponseSentError, v as trimSlashes, w as CacheNotEnabled, x as ActionNotFoundError, y as AstroError } from "./chunks/shorthash_Dlk6SJki.mjs";
import { A as decryptString, C as isRenderInstruction, D as s, E as isRoute500, M as normalizeCspResourceEntry, O as resolvePortableKey, T as isRoute404, a as renderPage, d as SlotString, f as createSlotValueFromString, g as renderTemplate, h as isRenderTemplateResult, j as generateCspDigest, k as decodeKey, l as chunkToString, m as renderSlotToString, n as AstroIntegrationLogger, o as renderJSX, r as astroToRuntimeLogger, s as renderComponent, t as createConsoleLogger, w as isRoute3xx, x as markHTMLString, y as isAstroComponentFactory } from "./chunks/console_Bkia3Lnl.mjs";
import { A as responseSentSymbol$1, B as quote_key, C as DEFAULT_404_COMPONENT, D as clientAddressSymbol, E as STATUS_CODE_PAGES, F as merge_operations, I as encode64, L as DevalueError, M as parse, O as fetchStateSymbol, P as default_stringify_operations, R as MAP_KEY, S as ASTRO_GENERATOR, T as REROUTABLE_STATUS_CODES, V as stringify_string, b as renderEndpoint, k as originPathnameSymbol, l as number, n as array, p as string, u as object, w as REDIRECT_STATUS_CODES, x as ASTRO_ERROR_HEADER, y as escape$1, z as format_path } from "./chunks/schemas_c6jaV4Xq.mjs";
import { a as getAssetsPrefix, i as matchOrigin, t as getInstalledRenderScope } from "./chunks/scope_B2YzrzU6.mjs";
import { A as entryFolder, B as mapFields, C as idAtPath, D as MEDIA_DIR, E as INDEX_FILE, G as isFieldKind, H as walkFields, I as BLOCK_KEY, L as hasRows, M as ContentPathError, N as contentPath, O as documentPath, P as withoutDefinitions, R as innerFields, S as resolveMarkdocTarget, T as FormatError, U as COMMON_OPTIONS, V as rowFields, W as FIELD_OPTIONS, _ as isRowKey, b as markdocImages, c as resolveIdField, d as validateFields, f as readTextBlocks, g as ROW_KEY, j as isMediaPath, k as entryDataPath, l as blockItem, m as withoutTextBlocks, o as model_default, r as encodeMarker, s as compareEntries, u as fieldsSchema, v as isValidId, x as markdocTargets, y as isWebAddress, z as isRecord$1 } from "./chunks/markers_CZmpYm6R.mjs";
import { a as store, c as isAbsolute, d as relative, f as resolve, i as sizes, l as join, n as imported, o as dirname, p as IMPORTED, r as marks, s as extname, u as posix } from "./chunks/content_DSYeqVpg.mjs";
// node_modules/astro/dist/core/middleware/noop-middleware.js
var NOOP_MIDDLEWARE_FN = async (_ctx, next) => {
	return await next();
};
// node_modules/astro/dist/core/app/manifest.js
/**
* Wraps `entryModules` so a lookup by an absolute specifier from an older integration falls back
* to the root-relative key. See {@link resolvePortableKey}.
*
* TODO(v8): remove this compatibility wrapper alongside `resolvePortableKey`.
*/
function createPortableEntryModules(entryModules) {
	return new Proxy(entryModules, {
		get(target, property, receiver) {
			if (typeof property === "string" && !Reflect.has(target, property)) {
				const found = resolvePortableKey((key) => Reflect.has(target, key), property);
				if (found !== void 0) return Reflect.get(target, found, receiver);
			}
			return Reflect.get(target, property, receiver);
		},
		has(target, property) {
			if (typeof property === "string" && !Reflect.has(target, property)) return resolvePortableKey((key) => Reflect.has(target, key), property) !== void 0;
			return Reflect.has(target, property);
		}
	});
}
/**
* A `Map` whose lookups fall back to the root-relative key when queried with an absolute
* specifier from an older integration. See {@link resolvePortableKey}.
*
* TODO(v8): remove this compatibility class alongside `resolvePortableKey`.
*/
var PortableKeyedMap = class extends Map {
	#aliases = /* @__PURE__ */ new Map();
	#resolve(key) {
		if (this.#aliases.has(key)) return this.#aliases.get(key);
		const found = resolvePortableKey((candidate) => super.has(candidate), key);
		this.#aliases.set(key, found);
		return found;
	}
	get(key) {
		const direct = super.get(key);
		if (direct !== void 0 || typeof key !== "string") return direct;
		const found = this.#resolve(key);
		return found === void 0 ? void 0 : super.get(found);
	}
	has(key) {
		if (typeof key !== "string") return super.has(key);
		return super.has(key) || this.#resolve(key) !== void 0;
	}
	set(key, value) {
		if (#aliases in this) this.#aliases.clear();
		return super.set(key, value);
	}
	delete(key) {
		this.#aliases.clear();
		return super.delete(key);
	}
	clear() {
		this.#aliases.clear();
		super.clear();
	}
};
/**
* Returns the directory that contains the server entry, or `undefined` when the entry URL
* cannot act as a base. Opaque URLs such as `blob:` or `data:` parse successfully but throw
* when a relative URL resolves against them, which happens on runtimes like workerd.
*/
function getServerBaseUrl(serverEntryUrl) {
	if (!serverEntryUrl) return void 0;
	try {
		return new URL("./", serverEntryUrl);
	} catch {
		return;
	}
}
/** Parses an absolute URL string, returning `undefined` when it is missing or not absolute. */
function parseAbsoluteDir(href) {
	if (!href || !URL.canParse(href)) return void 0;
	return new URL(href);
}
/**
* When `serverEntryUrl` is provided, relative directory paths in the manifest resolve
* against it so the build output can run from any location. When the entry URL cannot act
* as a base, the build-time absolute server directory recorded in the manifest serves as a
* fallback so the resolved directories keep their configured values on runtimes such as
* workerd.
*/
function deserializeManifest(serializedManifest, routesList, serverEntryUrl) {
	const serverBaseUrl = getServerBaseUrl(serverEntryUrl) ?? parseAbsoluteDir(serializedManifest.absoluteServerDir);
	const resolveDir = (relativePath) => {
		if (serverBaseUrl) return new URL(relativePath, serverBaseUrl);
		if (URL.canParse(relativePath)) return new URL(relativePath);
		return new URL("file:///");
	};
	const routes = [];
	if (serializedManifest.routes) for (const serializedRoute of serializedManifest.routes) routes.push({
		...serializedRoute,
		routeData: deserializeRouteData(serializedRoute.routeData)
	});
	if (routesList) for (const route of routesList?.routes) routes.push({
		file: "",
		links: [],
		scripts: [],
		styles: [],
		routeData: route
	});
	const assets = new Set(serializedManifest.assets);
	const entryModules = createPortableEntryModules(serializedManifest.entryModules);
	const componentMetadata = new PortableKeyedMap(serializedManifest.componentMetadata);
	const inlinedScripts = new PortableKeyedMap(serializedManifest.inlinedScripts);
	const clientDirectives = new Map(serializedManifest.clientDirectives);
	const key = decodeKey(serializedManifest.key);
	return {
		middleware() {
			return { onRequest: NOOP_MIDDLEWARE_FN };
		},
		...serializedManifest,
		rootDir: resolveDir(serializedManifest.rootDir),
		srcDir: resolveDir(serializedManifest.srcDir),
		publicDir: resolveDir(serializedManifest.publicDir),
		outDir: resolveDir(serializedManifest.outDir),
		cacheDir: resolveDir(serializedManifest.cacheDir),
		buildClientDir: resolveDir(serializedManifest.buildClientDir),
		buildServerDir: resolveDir(serializedManifest.buildServerDir),
		assets,
		entryModules,
		componentMetadata,
		inlinedScripts,
		clientDirectives,
		routes,
		key
	};
}
function deserializeRouteData(rawRouteData) {
	return {
		route: rawRouteData.route,
		type: rawRouteData.type,
		pattern: new RegExp(rawRouteData.pattern),
		params: rawRouteData.params,
		component: rawRouteData.component,
		pathname: rawRouteData.pathname || void 0,
		segments: rawRouteData.segments,
		prerender: rawRouteData.prerender,
		redirect: rawRouteData.redirect,
		redirectRoute: rawRouteData.redirectRoute ? deserializeRouteData(rawRouteData.redirectRoute) : void 0,
		fallbackRoutes: rawRouteData.fallbackRoutes.map((fallback) => {
			return deserializeRouteData(fallback);
		}),
		isIndex: rawRouteData.isIndex,
		origin: rawRouteData.origin,
		distURL: rawRouteData.distURL
	};
}
// \0virtual:astro:renderers
var renderers = [];
// \0virtual:astro:pages
var _page0 = () => import("./chunks/404_CUdXLmC9.mjs");
var _page1 = () => import("./chunks/_id__BraeZ-20.mjs");
var _page2 = () => import("./chunks/index_YLhJp2C8.mjs");
var _page3 = () => import("./chunks/_id__BuFVj8qx.mjs");
var _page4 = () => import("./chunks/index_D2aGAta_.mjs");
var _page5 = () => import("./chunks/_id__D4ih0AKx.mjs");
var _page6 = () => import("./chunks/index_BAeVRog-.mjs");
var _page7 = () => import("./chunks/_id__CPOTzb3o.mjs");
var _page8 = () => import("./chunks/index_jRWe8JZF.mjs");
var pageMap = /* @__PURE__ */ new Map([
	["src/pages/404.astro", _page0],
	["src/pages/[...locale]/journal/[id].astro", _page1],
	["src/pages/[...locale]/journal/index.astro", _page2],
	["src/pages/[...locale]/projects/[id].astro", _page3],
	["src/pages/[...locale]/projects/index.astro", _page4],
	["src/pages/[...locale]/talks/[id].astro", _page5],
	["src/pages/[...locale]/talks/index.astro", _page6],
	["src/pages/[...locale]/[id].astro", _page7],
	["src/pages/[...locale]/index.astro", _page8]
]);
// \0virtual:astro:manifest
var _manifest = deserializeManifest({"rootDir":"file:///site/","cacheDir":"file:///site/node_modules/.astro/","outDir":"file:///site/node_modules/.mica/preview-build/","srcDir":"file:///site/src/","publicDir":"file:///site/public/","buildClientDir":"file:///site/node_modules/.mica/preview-build/","buildServerDir":"file:///site/node_modules/.mica/preview-build/","adapterName":"","assetsDir":"_astro","routes":[{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/404","isIndex":false,"type":"page","pattern":"^\\/404\\/?$","segments":[[{"content":"404","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/404.astro","pathname":"/404","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/journal/[id]","isIndex":false,"type":"page","pattern":"^(?:\\/(.*?))?\\/journal\\/([^/]+?)\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"journal","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["...locale","id"],"component":"src/pages/[...locale]/journal/[id].astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/journal","isIndex":true,"type":"page","pattern":"^(?:\\/(.*?))?\\/journal\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"journal","dynamic":false,"spread":false}]],"params":["...locale"],"component":"src/pages/[...locale]/journal/index.astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/projects/[id]","isIndex":false,"type":"page","pattern":"^(?:\\/(.*?))?\\/projects\\/([^/]+?)\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"projects","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["...locale","id"],"component":"src/pages/[...locale]/projects/[id].astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/projects","isIndex":true,"type":"page","pattern":"^(?:\\/(.*?))?\\/projects\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"projects","dynamic":false,"spread":false}]],"params":["...locale"],"component":"src/pages/[...locale]/projects/index.astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/talks/[id]","isIndex":false,"type":"page","pattern":"^(?:\\/(.*?))?\\/talks\\/([^/]+?)\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"talks","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["...locale","id"],"component":"src/pages/[...locale]/talks/[id].astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/talks","isIndex":true,"type":"page","pattern":"^(?:\\/(.*?))?\\/talks\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"talks","dynamic":false,"spread":false}]],"params":["...locale"],"component":"src/pages/[...locale]/talks/index.astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]/[id]","isIndex":false,"type":"page","pattern":"^(?:\\/(.*?))?\\/([^/]+?)\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}],[{"content":"id","dynamic":true,"spread":false}]],"params":["...locale","id"],"component":"src/pages/[...locale]/[id].astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[{"type":"external","value":"_astro/page.DLDHaAnI.js"}],"styles":[{"type":"external","src":"_astro/Page.aVK9NxD0.css"}],"routeData":{"route":"/[...locale]","isIndex":true,"type":"page","pattern":"^(?:\\/(.*?))?\\/?$","segments":[[{"content":"...locale","dynamic":true,"spread":true}]],"params":["...locale"],"component":"src/pages/[...locale]/index.astro","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}}],"serverLike":false,"middlewareMode":"classic","site":"https://mirasolberg.example","base":"/","serverIslandRoutePrefix":"/_server-islands/","trailingSlash":"ignore","compressHTML":"jsx","componentMetadata":[["/src/pages/404.astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/[id].astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/index.astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/journal/[id].astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/journal/index.astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/projects/[id].astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/projects/index.astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/talks/[id].astro",{"propagation":"none","containsHead":true}],["/src/pages/[...locale]/talks/index.astro",{"propagation":"none","containsHead":true}]],"renderers":[],"clientDirectives":[["idle","(function(){let e=(e,t)=>{let n=async()=>{await(await e())()},r=typeof t.value==`object`?t.value:void 0,i={timeout:r==null?void 0:r.timeout};`requestIdleCallback`in window?window.requestIdleCallback(n,i):setTimeout(n,i.timeout||200)};(self.Astro||(self.Astro={})).idle=e,window.dispatchEvent(new Event(`astro:idle`))})();"],["load","(function(){let e=async e=>{await(await e())()};(self.Astro||(self.Astro={})).load=e,window.dispatchEvent(new Event(`astro:load`))})();"],["media","(function(){let e=(e,t)=>{let n=async()=>{await(await e())()};if(t.value){let e=matchMedia(t.value);e.matches?n():e.addEventListener(`change`,n,{once:!0})}};(self.Astro||(self.Astro={})).media=e,window.dispatchEvent(new Event(`astro:media`))})();"],["only","(function(){let e=async e=>{await(await e())()};(self.Astro||(self.Astro={})).only=e,window.dispatchEvent(new Event(`astro:only`))})();"],["visible","(function(){let e=(e,t,n)=>{let r=async()=>{await(await e())()},i=typeof t.value==`object`?t.value:void 0,a={rootMargin:i==null?void 0:i.rootMargin},o=new IntersectionObserver(e=>{for(let t of e)if(t.isIntersecting){o.disconnect(),r();break}},a);for(let e of n.children)o.observe(e)};(self.Astro||(self.Astro={})).visible=e,window.dispatchEvent(new Event(`astro:visible`))})();"]],"entryModules":{"astro/entrypoints/prerender":"prerender-entry.XupH_Wx7.mjs","\u0000virtual:astro:page:src/pages/404@_@astro":"chunks/404_CUdXLmC9.mjs","\u0000astro:collection-storage":"chunks/_astro_collection-storage_D8QZHt35.mjs","\u0000astro:collections-metadata":"chunks/_astro_collections-metadata_BUTDIUjM.mjs","\u0000astro:data-layer-content":"chunks/_astro_data-layer-content_B5aA70fZ.mjs","\u0000virtual:astro:page:src/pages/[...locale]/journal/[id]@_@astro":"chunks/_id__BraeZ-20.mjs","\u0000virtual:astro:page:src/pages/[...locale]/projects/[id]@_@astro":"chunks/_id__BuFVj8qx.mjs","\u0000virtual:astro:page:src/pages/[...locale]/[id]@_@astro":"chunks/_id__CPOTzb3o.mjs","\u0000virtual:astro:page:src/pages/[...locale]/talks/[id]@_@astro":"chunks/_id__D4ih0AKx.mjs","\u0000noop-middleware":"chunks/_noop-middleware_D5dhqGDj.mjs","\u0000virtual:astro:server-island-manifest":"chunks/_virtual_astro_server-island-manifest_BhTW5IeR.mjs","\u0000virtual:astro:session-driver":"chunks/_virtual_astro_session-driver_BWWe3pKI.mjs","/.astro/content-assets.mjs":"chunks/content-assets_Buo1i3Vi.mjs","/repository/packages/astro/dist/app-preview/image-service.js":"chunks/image-service_vNCf5abJ.mjs","\u0000virtual:astro:page:src/pages/[...locale]/talks/index@_@astro":"chunks/index_BAeVRog-.mjs","\u0000virtual:astro:page:src/pages/[...locale]/projects/index@_@astro":"chunks/index_D2aGAta_.mjs","\u0000virtual:astro:page:src/pages/[...locale]/journal/index@_@astro":"chunks/index_YLhJp2C8.mjs","\u0000virtual:astro:page:src/pages/[...locale]/index@_@astro":"chunks/index_jRWe8JZF.mjs","\u0000virtual:astro:actions/noop-entrypoint":"chunks/noop-entrypoint_CxXy0p4B.mjs","astro:scripts/page.js":"_astro/page.DLDHaAnI.js","astro:scripts/before-hydration.js":""},"inlinedScripts":[],"assets":["/404.html","/_astro/Page.aVK9NxD0.css","/_astro/page.DLDHaAnI.js","/_astro/page.DLDHaAnI.js"],"buildFormat":"directory","checkOrigin":false,"actionBodySizeLimit":1048576,"serverIslandBodySizeLimit":1048576,"allowedDomains":[],"key":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","image":{},"devToolbar":{"enabled":false,"debugInfoOutput":""},"logLevel":"info","shouldInjectCspMetaTags":false}, void 0, import.meta.url);
var manifestRoutes = _manifest.routes;
var manifest = Object.assign(_manifest, {
	renderers,
	actions: () => import("./chunks/noop-entrypoint_CxXy0p4B.mjs"),
	middleware: () => import("./chunks/_noop-middleware_D5dhqGDj.mjs"),
	sessionDriver: () => import("./chunks/_virtual_astro_session-driver_BWWe3pKI.mjs"),
	serverIslandMappings: () => import("./chunks/_virtual_astro_server-island-manifest_BhTW5IeR.mjs"),
	routes: manifestRoutes,
	pageMap
});
/**
* The ambient manifest: the explicitly registered one, else the virtual
* module's. Throws lazily when neither is available, so merely importing a
* module that uses this never fails — only actually handling a request does.
*/
function getAmbientManifest() {
	const manifest$1 = manifest;
	if (!manifest$1) throw new AstroError(NoManifestAvailable);
	return manifest$1;
}
// node_modules/astro/dist/core/app/render-options.js
/**
* Symbol used to attach `ResolvedRenderOptions` to a `Request` object so
* that they can flow through the `FetchHandler` signature (which only takes
* a request) into the request handler chain. This is an internal implementation
* detail between `BaseApp` and the default handler pipeline.
*/
var renderOptionsSymbol = Symbol.for("astro.renderOptions");
/**
* Reads `ResolvedRenderOptions` that were attached to a request via
* `renderOptionsSymbol`. Returns `undefined` if no options are attached.
*/
function getRenderOptions(request) {
	return Reflect.get(request, renderOptionsSymbol);
}
/**
* Attaches `ResolvedRenderOptions` to a request via `renderOptionsSymbol` so
* that downstream handlers can read them.
*/
function setRenderOptions(request, options) {
	Reflect.set(request, renderOptionsSymbol, options);
}
// node_modules/astro/dist/core/middleware/defineMiddleware.js
function defineMiddleware(fn) {
	return fn;
}
// node_modules/astro/dist/core/app/origin-check.js
/**
* Content types that can be passed when sending a request via a form
*
* https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/enctype
* @private
*/
var FORM_CONTENT_TYPES = [
	"application/x-www-form-urlencoded",
	"multipart/form-data",
	"text/plain"
];
var SAFE_METHODS = [
	"GET",
	"HEAD",
	"OPTIONS"
];
/**
* Determines whether a request should be rejected because it is a cross-site
* submission for a route rendered on demand.
*
* This encapsulates the shared logic used by both the origin-check middleware
* and the Astro Actions dispatch, so the check is applied consistently
* regardless of where the request is handled.
*
* @private
*/
function isForbiddenCrossOriginRequest(request, url, isPrerendered) {
	if (isPrerendered) return false;
	if (SAFE_METHODS.includes(request.method)) return false;
	const contentType = request.headers.get("content-type");
	if (contentType && !hasFormLikeHeader(contentType)) return false;
	switch (request.headers.get("sec-fetch-site")) {
		case "":
		case null: break;
		case "same-origin":
		case "none": return false;
		default: return true;
	}
	const origin = request.headers.get("origin");
	if (!origin) return false;
	return origin !== url.origin;
}
/**
* Builds the 403 response returned when a cross-site submission is rejected.
*
* @private
*/
function createCrossOriginForbiddenResponse(request) {
	return new Response(`Cross-site ${request.method} form submissions are forbidden`, { status: 403 });
}
/**
* Returns middleware that rejects cross-origin form submissions.
*
* @private
*/
function createOriginCheckMiddleware() {
	return defineMiddleware((context, next) => {
		const { request, url, isPrerendered } = context;
		if (isForbiddenCrossOriginRequest(request, url, isPrerendered)) return createCrossOriginForbiddenResponse(request);
		return next();
	});
}
function hasFormLikeHeader(contentType) {
	if (contentType) {
		for (const FORM_CONTENT_TYPE of FORM_CONTENT_TYPES) if (contentType.toLowerCase().includes(FORM_CONTENT_TYPE)) return true;
	}
	return false;
}
// node_modules/astro/dist/core/fetch/features.js
/**
* Bit flags for features that handler functions register as "used" when a
* custom `src/fetch.ts` fetch handler is in play. After the first request
* (dev) or at runtime (prod SSR), we compare against the manifest to warn
* about features the user configured but forgot to include in their custom
* fetch handler.
*/
var FetchFeatures = {
	redirects: 1,
	sessions: 2,
	actions: 4,
	middleware: 8,
	i18n: 16,
	cache: 32
};
/** All feature bits ORed together. Keep next to `FetchFeatures` so
*  new flags are hard to forget. */
var ALL_FETCH_FEATURES = FetchFeatures.redirects | FetchFeatures.sessions | FetchFeatures.actions | FetchFeatures.middleware | FetchFeatures.i18n | FetchFeatures.cache;
var usedFeatures = /* @__PURE__ */ new WeakMap();
/** ORs a feature bit into the manifest's used-features bitmask. */
function markFeatureUsed(manifest, feature) {
	const entry = usedFeatures.get(manifest);
	if (entry) entry.bits |= feature;
	else usedFeatures.set(manifest, { bits: feature });
}
/** The used-features bitmask for a manifest; `0` when nothing was marked. */
function getUsedFeatures(manifest) {
	return usedFeatures.get(manifest)?.bits ?? 0;
}
// node_modules/astro/dist/core/routing/invalid-encoding.js
/**
* Returns an empty `400 Bad Request` response when the request path was
* encoded too many times to fully decode, or is not valid percent-encoded
* UTF-8 (`state.invalidEncoding`), or `undefined` otherwise.
*
* Every entry point that routes the request or runs middleware calls this
* first, so composable pipelines reject the request the same way
* `handleRequest` does regardless of which handlers they include.
*/
function rejectInvalidEncoding(state) {
	if (state.invalidEncoding) return new Response(null, {
		status: 400,
		statusText: "Bad Request"
	});
}
// node_modules/devalue/src/stringify.js
/**
* Turn a value into a JSON string that can be parsed with `devalue.parse`
* @param {any} value
* @param {Record<string, (value: any) => any>} [reducers]
* @param {import('./types.js').StringifyOptions} [options]
*/
function stringify(value, reducers, options) {
	const stringified = run(false, value, reducers, options);
	return typeof stringified === "string" ? stringified : `[${stringified.join(",")}]`;
}
/**
* @param {boolean} async
* @param {any} value
* @param {Record<string, (value: any) => any>} [reducers]
* @param {import('./types.js').StringifyOptions} [options]
*/
function run(async, value, reducers, options) {
	const ops = merge_operations(default_stringify_operations, options?.operations);
	/** @type {any[]} */
	const stringified = [];
	/** @type {Map<any, number>} */
	const indexes = /* @__PURE__ */ new Map();
	/** @type {Array<{ key: string, fn: (value: any) => any }>} */
	const custom = [];
	if (reducers) for (const key of Object.getOwnPropertyNames(reducers)) custom.push({
		key,
		fn: reducers[key]
	});
	/** @type {any[]} */
	let keys = [];
	let p = 0;
	/**
	* @param {string} message
	* @param {any} thing
	* @returns {never}
	*/
	function error(message, thing) {
		const path = format_path(keys, (key) => {
			const key_type = ops.typeOf(key);
			return key_type !== "object" && key_type !== "function" && key_type !== "symbol" ? stringify_primitive(ops.toPrimitive(key)) : "...";
		});
		throw new DevalueError(message, path, thing, value);
	}
	/**
	* @param {any} thing
	* @param {number} [index]
	*/
	function flatten(thing, index) {
		const type = ops.typeOf(thing);
		if (type === "undefined") return -1;
		/** @type {number | undefined} */
		let number;
		if (type === "number") {
			number = /** @type {number} */ (ops.toPrimitive(thing));
			if (Number.isNaN(number)) return -3;
			if (number === 1e400) return -4;
			if (number === -1e400) return -5;
			if (number === 0 && 1 / number < 0) return -6;
		}
		const id = ops.identify(thing);
		if (indexes.has(id)) return indexes.get(id) /** @type {number} */;
		index ??= p++;
		indexes.set(id, index);
		for (const { key, fn } of custom) {
			const value = fn(thing);
			if (value) {
				stringified[index] = `["${key}",${flatten(value)}]`;
				return index;
			}
		}
		if (type === "function") error(`Cannot stringify a function`, thing);
		else if (type === "symbol") error(`Cannot stringify a Symbol primitive`, thing);
		/** @type {string | Promise<any>} */
		let str = "";
		if (type !== "object") str = stringify_primitive(type === "number" ? number : ops.toPrimitive(thing));
		else if (ops.isThenable(thing)) {
			if (!async) error(`Cannot stringify a Promise or thenable — use stringifyAsync instead`, thing);
			const prev_keys = keys.slice();
			str = ops.toPromise(thing).then((value) => {
				keys = prev_keys;
				const i = flatten(value, index);
				if (i < 0) stringified[index] = i;
			});
			str.catch(() => {});
		} else {
			const tag = ops.tagOf(thing);
			switch (tag) {
				case "Number":
				case "String":
				case "Boolean":
				case "BigInt":
					str = `["Object",${flatten(ops.unbox(thing))}]`;
					break;
				case "Date":
					str = `["Date","${ops.toISOString(thing)}"]`;
					break;
				case "URL":
					str = `["URL",${stringify_string(ops.toStringValue(thing))}]`;
					break;
				case "URLSearchParams":
					str = `["URLSearchParams",${stringify_string(ops.toStringValue(thing))}]`;
					break;
				case "RegExp":
					const { source, flags } = ops.regExpInfo(thing);
					str = flags ? `["RegExp",${stringify_string(source)},"${flags}"]` : `["RegExp",${stringify_string(source)}]`;
					break;
				case "Array": {
					let mostly_dense = false;
					const length = ops.lengthOf(thing);
					str = "[";
					for (let i = 0; i < length; i += 1) {
						if (i > 0) str += ",";
						if (ops.hasOwn(thing, i)) {
							keys.push(i);
							str += flatten(ops.get(thing, i));
							keys.pop();
						} else if (mostly_dense) str += -2;
						else {
							const populated_keys = ops.indicesOf(thing);
							const population = populated_keys.length;
							const d = String(length).length;
							if ((length - population) * 3 > 4 + d + population * (d + 1)) {
								str = "[-7," + length;
								for (let j = 0; j < populated_keys.length; j++) {
									const key = populated_keys[j];
									keys.push(+key);
									str += "," + key + "," + flatten(ops.get(thing, key));
									keys.pop();
								}
								break;
							} else {
								mostly_dense = true;
								str += -2;
							}
						}
					}
					str += "]";
					break;
				}
				case "Set":
					str = "[\"Set\"";
					for (const value of ops.valuesOf(thing)) str += `,${flatten(value)}`;
					str += "]";
					break;
				case "Map":
					str = "[\"Map\"";
					for (const [key, value] of ops.entriesOf(thing)) {
						keys.push(MAP_KEY, key);
						str += `,${flatten(key)},${flatten(value)}`;
						keys.pop();
						keys.pop();
					}
					str += "]";
					break;
				case "Int8Array":
				case "Uint8Array":
				case "Uint8ClampedArray":
				case "Int16Array":
				case "Uint16Array":
				case "Float16Array":
				case "Int32Array":
				case "Uint32Array":
				case "Float32Array":
				case "Float64Array":
				case "BigInt64Array":
				case "BigUint64Array": {
					const info = ops.viewInfo(thing);
					str = "[\"" + tag + "\"," + flatten(info.buffer);
					if (info.byteLength !== info.bufferByteLength) str += `,${info.byteOffset},${info.length}`;
					str += "]";
					break;
				}
				case "DataView": {
					const info = ops.viewInfo(thing);
					str = "[\"" + tag + "\"," + flatten(info.buffer);
					if (info.byteLength !== info.bufferByteLength) str += `,${info.byteOffset},${info.byteLength}`;
					str += "]";
					break;
				}
				case "ArrayBuffer":
					str = `["ArrayBuffer","${encode64(ops.toArrayBuffer(thing))}"]`;
					break;
				case "Temporal.Duration":
				case "Temporal.Instant":
				case "Temporal.PlainDate":
				case "Temporal.PlainTime":
				case "Temporal.PlainDateTime":
				case "Temporal.PlainMonthDay":
				case "Temporal.PlainYearMonth":
				case "Temporal.ZonedDateTime":
					str = `["${tag}",${stringify_string(ops.toStringValue(thing))}]`;
					break;
				default: {
					const shape = ops.shapeOf(thing);
					if (shape.kind === "not-plain") error(`Cannot stringify arbitrary non-POJOs`, thing);
					if (shape.kind === "symbol-keys") error(`Cannot stringify POJOs with symbolic keys`, thing);
					if (shape.kind === "null-proto") {
						str = "[\"null\"";
						for (const key of shape.keys) {
							if (key === "__proto__") error(`Cannot stringify objects with __proto__ keys`, thing);
							keys.push(key);
							str += `,${quote_key(key)},${flatten(ops.get(thing, key))}`;
							keys.pop();
						}
						str += "]";
					} else {
						str = "{";
						let started = false;
						for (const key of shape.keys) {
							if (key === "__proto__") error(`Cannot stringify objects with __proto__ keys`, thing);
							if (started) str += ",";
							started = true;
							keys.push(key);
							str += `${quote_key(key)}:${flatten(ops.get(thing, key))}`;
							keys.pop();
						}
						str += "}";
					}
				}
			}
		}
		stringified[index] = str;
		return index;
	}
	const index = flatten(value);
	if (index < 0) return `${index}`;
	return stringified;
}
/**
* @param {any} thing
* @returns {string}
*/
function stringify_primitive(thing) {
	const type = typeof thing;
	if (type === "string") return stringify_string(thing);
	if (thing === void 0) return (-1).toString();
	if (thing === 0 && 1 / thing < 0) return (-6).toString();
	if (type === "bigint") return `["BigInt","${thing}"]`;
	return String(thing);
}
// node_modules/astro/dist/core/build/util.js
/**
* Given the Astro configuration, it tells if a slash should be appended or not
*/
function shouldAppendForwardSlash(trailingSlash, buildFormat) {
	switch (trailingSlash) {
		case "always": return true;
		case "never": return false;
		case "ignore": switch (buildFormat) {
			case "directory": return true;
			case "preserve":
			case "file": return false;
		}
	}
}
// node_modules/astro/dist/actions/consts.js
var ACTION_QUERY_PARAMS = {
	actionName: "_action",
	actionPayload: "_astroActionPayload"
};
// node_modules/astro/dist/actions/runtime/client.js
var codeToStatusMap = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	PAYMENT_REQUIRED: 402,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	METHOD_NOT_ALLOWED: 405,
	NOT_ACCEPTABLE: 406,
	PROXY_AUTHENTICATION_REQUIRED: 407,
	REQUEST_TIMEOUT: 408,
	CONFLICT: 409,
	GONE: 410,
	LENGTH_REQUIRED: 411,
	PRECONDITION_FAILED: 412,
	CONTENT_TOO_LARGE: 413,
	URI_TOO_LONG: 414,
	UNSUPPORTED_MEDIA_TYPE: 415,
	RANGE_NOT_SATISFIABLE: 416,
	EXPECTATION_FAILED: 417,
	MISDIRECTED_REQUEST: 421,
	UNPROCESSABLE_CONTENT: 422,
	LOCKED: 423,
	FAILED_DEPENDENCY: 424,
	TOO_EARLY: 425,
	UPGRADE_REQUIRED: 426,
	PRECONDITION_REQUIRED: 428,
	TOO_MANY_REQUESTS: 429,
	REQUEST_HEADER_FIELDS_TOO_LARGE: 431,
	UNAVAILABLE_FOR_LEGAL_REASONS: 451,
	INTERNAL_SERVER_ERROR: 500,
	NOT_IMPLEMENTED: 501,
	BAD_GATEWAY: 502,
	SERVICE_UNAVAILABLE: 503,
	GATEWAY_TIMEOUT: 504,
	HTTP_VERSION_NOT_SUPPORTED: 505,
	VARIANT_ALSO_NEGOTIATES: 506,
	INSUFFICIENT_STORAGE: 507,
	LOOP_DETECTED: 508,
	NETWORK_AUTHENTICATION_REQUIRED: 511
};
var statusToCodeMap = Object.fromEntries(Object.entries(codeToStatusMap).map(([key, value]) => [value, key]));
var ActionError = class ActionError extends Error {
	type = "AstroActionError";
	code = "INTERNAL_SERVER_ERROR";
	status = 500;
	constructor(params) {
		super(params.message);
		this.code = params.code;
		this.status = ActionError.codeToStatus(params.code);
		if (params.stack) this.stack = params.stack;
	}
	static codeToStatus(code) {
		return codeToStatusMap[code];
	}
	static statusToCode(status) {
		return statusToCodeMap[status] ?? "INTERNAL_SERVER_ERROR";
	}
	static fromJson(body) {
		if (isInputError(body)) return new ActionInputError(body.issues);
		if (isActionError(body)) return new ActionError(body);
		return new ActionError({ code: "INTERNAL_SERVER_ERROR" });
	}
};
function isActionError(error) {
	return typeof error === "object" && error != null && "type" in error && error.type === "AstroActionError";
}
function isInputError(error) {
	return typeof error === "object" && error != null && "type" in error && error.type === "AstroActionInputError" && "issues" in error && Array.isArray(error.issues);
}
var ActionInputError = class extends ActionError {
	type = "AstroActionInputError";
	issues;
	fields;
	constructor(issues) {
		super({
			message: `Failed to validate: ${JSON.stringify(issues, null, 2)}`,
			code: "BAD_REQUEST"
		});
		this.issues = issues;
		this.fields = {};
		for (const issue of issues) if (issue.path.length > 0) {
			const key = issue.path[0].toString();
			this.fields[key] ??= [];
			this.fields[key]?.push(issue.message);
		}
	}
};
function deserializeActionResult(res) {
	if (res.type === "error") {
		let json;
		try {
			json = JSON.parse(res.body);
		} catch {
			return {
				data: void 0,
				error: new ActionError({
					message: res.body,
					code: "INTERNAL_SERVER_ERROR"
				})
			};
		}
		return {
			error: ActionError.fromJson(json),
			data: void 0
		};
	}
	if (res.type === "empty") return {
		data: void 0,
		error: void 0
	};
	return {
		data: parse(res.body, { URL: (href) => new URL(href) }),
		error: void 0
	};
}
function getActionQueryString(name) {
	return `?${new URLSearchParams({ [ACTION_QUERY_PARAMS.actionName]: name }).toString()}`;
}
var ENCODED_DOT = "%2E";
/**
* Encodes one key of an action path. Dots are encoded so that a key containing `.` is not
* read as a nested action. This is the only encoding the server accepts for an action path.
*/
function encodeActionPathKey(key) {
	return encodeURIComponent(key).replaceAll(".", ENCODED_DOT);
}
// node_modules/astro/dist/actions/utils.js
function hasActionPayload(locals) {
	return "_actionPayload" in locals;
}
function createGetActionResult(locals) {
	return (actionFn) => {
		if (!hasActionPayload(locals) || actionFn.toString() !== getActionQueryString(locals._actionPayload.actionName)) return;
		return deserializeActionResult(locals._actionPayload.actionResult);
	};
}
function createCallAction(context) {
	return (baseAction, input) => {
		Reflect.set(context, ACTION_API_CONTEXT_SYMBOL, true);
		return baseAction.bind(context)(input);
	};
}
// node_modules/cookie/dist/index.js
/**
* RegExp to match cookie-name in RFC 6265 sec 4.1.1
* This refers out to the obsoleted definition of token in RFC 2616 sec 2.2
* which has been replaced by the token definition in RFC 7230 appendix B.
*
* cookie-name       = token
* token             = 1*tchar
* tchar             = "!" / "#" / "$" / "%" / "&" / "'" /
*                     "*" / "+" / "-" / "." / "^" / "_" /
*                     "`" / "|" / "~" / DIGIT / ALPHA
*
* Note: Allowing more characters - https://github.com/jshttp/cookie/issues/191
* Allow same range as cookie value, except `=`, which delimits end of name.
*/
var cookieNameRegExp = /^[\u0021-\u003A\u003C\u003E-\u007E]+$/;
/**
* RegExp to match cookie-value in RFC 6265 sec 4.1.1
*
* cookie-value      = *cookie-octet / ( DQUOTE *cookie-octet DQUOTE )
* cookie-octet      = %x21 / %x23-2B / %x2D-3A / %x3C-5B / %x5D-7E
*                     ; US-ASCII characters excluding CTLs,
*                     ; whitespace DQUOTE, comma, semicolon,
*                     ; and backslash
*
* Allowing more characters: https://github.com/jshttp/cookie/issues/191
* Comma, backslash, and DQUOTE are not part of the parsing algorithm.
*/
var cookieValueRegExp = /^[\u0021-\u003A\u003C-\u007E]*$/;
/**
* RegExp to match invalid cookie values to be encoded, including `%` for roundtrip safety.
*/
var cookieOctetInvalidRegExp = /[\u0000-\u0020\u007F-\uFFFF",;\\%]/;
/**
* RegExp to match domain-value in RFC 6265 sec 4.1.1
*
* domain-value      = <subdomain>
*                     ; defined in [RFC1034], Section 3.5, as
*                     ; enhanced by [RFC1123], Section 2.1
* <subdomain>       = <label> | <subdomain> "." <label>
* <label>           = <let-dig> [ [ <ldh-str> ] <let-dig> ]
*                     Labels must be 63 characters or less.
*                     'let-dig' not 'letter' in the first char, per RFC1123
* <ldh-str>         = <let-dig-hyp> | <let-dig-hyp> <ldh-str>
* <let-dig-hyp>     = <let-dig> | "-"
* <let-dig>         = <letter> | <digit>
* <letter>          = any one of the 52 alphabetic characters A through Z in
*                     upper case and a through z in lower case
* <digit>           = any one of the ten digits 0 through 9
*
* Keep support for leading dot: https://github.com/jshttp/cookie/issues/173
*
* > (Note that a leading %x2E ("."), if present, is ignored even though that
* character is not permitted, but a trailing %x2E ("."), if present, will
* cause the user agent to ignore the attribute.)
*/
var domainValueRegExp = /^([.]?[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
/**
* RegExp to match path-value in RFC 6265 sec 4.1.1
*
* path-value        = <any CHAR except CTLs or ";">
* CHAR              = %x01-7F
*                     ; defined in RFC 5234 appendix B.1
*/
var pathValueRegExp = /^[\u0020-\u003A\u003D-\u007E]*$/;
var NullObject = /* @__PURE__ */ (() => {
	const C = function() {};
	C.prototype = Object.create(null);
	return C;
})();
/**
* Parse a `Cookie` header.
*
* Parse the given cookie header string into an object
* The object has the various cookies as keys(names) => values
*/
function parseCookie(str, options) {
	const obj = new NullObject();
	const len = str.length;
	if (len < 2) return obj;
	const dec = options?.decode ?? defaultDecode;
	let index = 0;
	do {
		const eqIdx = eqIndex(str, index, len);
		if (eqIdx === len) break;
		const endIdx = endIndex(str, index, len);
		if (eqIdx > endIdx) {
			index = str.lastIndexOf(";", eqIdx - 1) + 1;
			continue;
		}
		const key = valueSlice(str, index, eqIdx);
		if (obj[key] === void 0) obj[key] = dec(valueSlice(str, eqIdx + 1, endIdx));
		index = endIdx + 1;
	} while (index < len);
	return obj;
}
/**
* Serialize data into a cookie header.
*
* Serialize a name value pair into a cookie string suitable for
* http headers. An optional options object specifies cookie parameters.
*
* stringifySetCookie({ name: 'foo', value: 'bar', httpOnly: true })
*   => "foo=bar; HttpOnly"
*/
function stringifySetCookie(cookie, options) {
	const enc = options?.encode ?? defaultEncode;
	if (!cookieNameRegExp.test(cookie.name)) throw new TypeError(`cookie name is invalid: ${cookie.name}`);
	const value = cookie.value == null ? "" : enc(cookie.value);
	if (enc !== defaultEncode && !cookieValueRegExp.test(value)) throw new TypeError(`cookie value is invalid: ${cookie.value}`);
	let str = cookie.name + "=" + value;
	if (cookie.maxAge !== void 0) {
		if (!Number.isSafeInteger(cookie.maxAge)) throw new TypeError(`cookie maxAge is invalid: ${cookie.maxAge}`);
		str += "; Max-Age=" + cookie.maxAge;
	}
	if (cookie.domain) {
		if (!domainValueRegExp.test(cookie.domain)) throw new TypeError(`cookie domain is invalid: ${cookie.domain}`);
		str += "; Domain=" + cookie.domain;
	}
	if (cookie.path) {
		if (!pathValueRegExp.test(cookie.path)) throw new TypeError(`cookie path is invalid: ${cookie.path}`);
		str += "; Path=" + cookie.path;
	}
	if (cookie.expires) {
		const year = cookie.expires.getUTCFullYear();
		if (!(year >= 1601 && year <= 9999)) throw new TypeError(`cookie expires is invalid: ${cookie.expires}`);
		str += "; Expires=" + cookie.expires.toUTCString();
	}
	if (cookie.httpOnly) str += "; HttpOnly";
	if (cookie.secure) str += "; Secure";
	if (cookie.partitioned) str += "; Partitioned";
	if (cookie.priority) switch (typeof cookie.priority === "string" ? cookie.priority.toLowerCase() : void 0) {
		case "low":
			str += "; Priority=Low";
			break;
		case "medium":
			str += "; Priority=Medium";
			break;
		case "high":
			str += "; Priority=High";
			break;
		default: throw new TypeError(`cookie priority is invalid: ${cookie.priority}`);
	}
	if (cookie.sameSite) switch (typeof cookie.sameSite === "string" ? cookie.sameSite.toLowerCase() : cookie.sameSite) {
		case true:
		case "strict":
			str += "; SameSite=Strict";
			break;
		case "lax":
			str += "; SameSite=Lax";
			break;
		case "none":
			str += "; SameSite=None";
			break;
		default: throw new TypeError(`cookie sameSite is invalid: ${cookie.sameSite}`);
	}
	return str;
}
/**
* Find the next `;` character, or return `len`.
*/
function endIndex(str, min, len) {
	const index = str.indexOf(";", min);
	return index === -1 ? len : index;
}
/**
* Find the next `=` character, or return `len`.
*/
function eqIndex(str, min, len) {
	const index = str.indexOf("=", min);
	return index === -1 ? len : index;
}
/**
* Slice out a value between startPod to max.
*/
function valueSlice(str, min, max) {
	if (min === max) return "";
	let start = min;
	let end = max;
	do {
		const code = str.charCodeAt(start);
		if (code !== 32 && code !== 9) break;
	} while (++start < end);
	while (end > start) {
		const code = str.charCodeAt(end - 1);
		if (code !== 32 && code !== 9) break;
		end--;
	}
	return str.slice(start, end);
}
/**
* URL-decode string value. Optimized to skip native call when no %.
*/
function defaultDecode(str) {
	if (str.indexOf("%") === -1) return str;
	try {
		return decodeURIComponent(str);
	} catch (e) {
		return str;
	}
}
/**
* URL-encode string value. Optimized to skip native call for roundtrip-safe cookie-octet values.
*/
function defaultEncode(str) {
	return cookieOctetInvalidRegExp.test(str) ? encodeURIComponent(str) : str;
}
// node_modules/astro/dist/core/cookies/cookies.js
var DELETED_EXPIRATION = /* @__PURE__ */ new Date(0);
var DELETED_VALUE = "deleted";
var responseSentSymbol = Symbol.for("astro.responseSent");
var identity = (value) => value;
var AstroCookie = class {
	value;
	constructor(value) {
		this.value = value;
	}
	json() {
		if (this.value === void 0) throw new Error(`Cannot convert undefined to an object.`);
		return JSON.parse(this.value);
	}
	number() {
		return Number(this.value);
	}
	boolean() {
		if (this.value === "false") return false;
		if (this.value === "0") return false;
		return Boolean(this.value);
	}
};
var AstroCookies = class {
	#request;
	#requestValues;
	#outgoing;
	#consumed;
	#logger;
	constructor(request, logger) {
		this.#request = request;
		this.#requestValues = null;
		this.#outgoing = null;
		this.#consumed = false;
		this.#logger = logger;
	}
	/**
	* Astro.cookies.delete(key) is used to delete a cookie. Using this method will result
	* in a Set-Cookie header added to the response.
	* @param key The cookie to delete
	* @param options Options related to this deletion, such as the path of the cookie.
	*/
	delete(key, options) {
		this.#ensureOutgoingMap().set(key, [
			DELETED_VALUE,
			stringifySetCookie({
				...options,
				name: key,
				value: DELETED_VALUE,
				expires: DELETED_EXPIRATION,
				maxAge: void 0
			}),
			false
		]);
	}
	/**
	* Astro.cookies.get(key) is used to get a cookie value. The cookie value is read from the
	* request. If you have set a cookie via Astro.cookies.set(key, value), the value will be taken
	* from that set call, overriding any values already part of the request.
	* @param key The cookie to get.
	* @returns An object containing the cookie value as well as convenience methods for converting its value.
	*/
	get(key, options = void 0) {
		if (this.#outgoing?.has(key)) {
			let [serializedValue, , isSetValue] = this.#outgoing.get(key);
			if (isSetValue) return new AstroCookie(serializedValue);
			else return;
		}
		const decode = options?.decode ?? decodeURIComponent;
		const values = this.#ensureParsed();
		if (key in values) {
			const value = values[key];
			if (value !== void 0) {
				let decodedValue;
				try {
					decodedValue = decode(value);
				} catch (_error) {
					decodedValue = value;
				}
				return new AstroCookie(decodedValue);
			}
		}
	}
	/**
	* Astro.cookies.has(key) returns a boolean indicating whether this cookie is either
	* part of the initial request or set via Astro.cookies.set(key)
	* @param key The cookie to check for.
	* @param _options This parameter is no longer used.
	* @returns
	*/
	has(key, _options) {
		if (this.#outgoing?.has(key)) {
			let [, , isSetValue] = this.#outgoing.get(key);
			return isSetValue;
		}
		return this.#ensureParsed()[key] !== void 0;
	}
	/**
	* Astro.cookies.set(key, value) is used to set a cookie's value. If provided
	* an object it will be stringified via JSON.stringify(value). Additionally you
	* can provide options customizing how this cookie will be set, such as setting httpOnly
	* in order to prevent the cookie from being read in client-side JavaScript.
	* @param key The name of the cookie to set.
	* @param value A value, either a string or other primitive or an object.
	* @param options Options for the cookie, such as the path and security settings.
	*/
	set(key, value, options) {
		if (this.#consumed) this.#logger.warn("SKIP_FORMAT", "Astro.cookies.set() was called after the cookies had already been sent to the browser.\nThis may have happened if this method was called in an imported component.\nPlease make sure that Astro.cookies.set() is only called in the frontmatter of the main page.");
		let serializedValue;
		if (typeof value === "string") serializedValue = value;
		else {
			let toStringValue = value.toString();
			if (toStringValue === Object.prototype.toString.call(value)) serializedValue = JSON.stringify(value);
			else serializedValue = toStringValue;
		}
		const { encode, ...attributes } = options ?? {};
		this.#ensureOutgoingMap().set(key, [
			serializedValue,
			stringifySetCookie({
				...attributes,
				name: key,
				value: serializedValue
			}, { encode }),
			true
		]);
		if (this.#request[responseSentSymbol]) throw new AstroError({ ...ResponseSentError });
	}
	/**
	* Merges a new AstroCookies instance into the current instance. Any new cookies
	* will be added to the current instance, overwriting any existing cookies with the same name.
	*/
	merge(cookies) {
		const outgoing = cookies.#outgoing;
		if (outgoing) for (const [key, value] of outgoing) this.#ensureOutgoingMap().set(key, value);
	}
	/**
	* Astro.cookies.header() returns an iterator for the cookies that have previously
	* been set by either Astro.cookies.set() or Astro.cookies.delete().
	* This method is primarily used by adapters to set the header on outgoing responses.
	* @returns
	*/
	*headers() {
		if (this.#outgoing == null) return;
		for (const [, value] of this.#outgoing) yield value[1];
	}
	/**
	* Marks the cookies as consumed and returns the header values.
	* After consumption, any subsequent `set()` calls will warn.
	*/
	consume() {
		this.#consumed = true;
		return this.headers();
	}
	/**
	* @deprecated Use the instance method `cookies.consume()` instead.
	* Kept for backward compatibility with adapters.
	*/
	static consume(cookies) {
		return cookies.consume();
	}
	#ensureParsed() {
		if (!this.#requestValues) this.#parse();
		if (!this.#requestValues) this.#requestValues = Object.create(null);
		return this.#requestValues;
	}
	#ensureOutgoingMap() {
		if (!this.#outgoing) this.#outgoing = /* @__PURE__ */ new Map();
		return this.#outgoing;
	}
	#parse() {
		const raw = this.#request.headers.get("cookie");
		if (!raw) return;
		this.#requestValues = parseCookie(raw, { decode: identity });
	}
};
// node_modules/astro/dist/core/cookies/response.js
var astroCookiesSymbol = Symbol.for("astro.cookies");
function attachCookiesToResponse(response, cookies) {
	Reflect.set(response, astroCookiesSymbol, cookies);
}
function getCookiesFromResponse(response) {
	let cookies = Reflect.get(response, astroCookiesSymbol);
	if (cookies != null) return cookies;
	else return;
}
function* getSetCookiesFromResponse(response) {
	const cookies = getCookiesFromResponse(response);
	if (!cookies) return [];
	for (const headerValue of cookies.consume()) yield headerValue;
	return [];
}
// node_modules/astro/dist/i18n/path.js
function pathHasLocale(path, locales) {
	const segments = path.split("/").map(normalizeThePath);
	for (const segment of segments) for (const locale of locales) if (typeof locale === "string") {
		if (normalizeTheLocale(segment) === normalizeTheLocale(locale)) return true;
	} else if (segment === locale.path) return true;
	return false;
}
/**
*
* Given a locale, this function:
* - replaces the `_` with a `-`;
* - transforms all letters to be lowercase;
*/
function normalizeTheLocale(locale) {
	return locale.replaceAll("_", "-").toLowerCase();
}
/**
*
* Given a path or path segment, this function:
* - removes the `.html` extension if it exists
*/
function normalizeThePath(path) {
	return path.endsWith(".html") ? path.slice(0, -5) : path;
}
// node_modules/astro/dist/i18n/error-routes.js
function isLocalizedErrorRoute(route, status, locales) {
	if (!locales) return false;
	const suffix = `/${status}`;
	if (!route.endsWith(suffix)) return false;
	const localeSegment = route.slice(0, -suffix.length);
	if (!localeSegment || localeSegment.includes("/", 1)) return false;
	return pathHasLocale(localeSegment, locales);
}
function getErrorRoutePath(pathname, status, routes, locales, appendTrailingSlash = false) {
	const suffix = appendTrailingSlash ? "/" : "";
	if (locales) {
		const firstSegment = pathname.split("/").find(Boolean);
		if (firstSegment && pathHasLocale(`/${firstSegment}`, locales)) {
			const localized = `/${firstSegment}/${status}`;
			if (routes.some((route) => route.route === localized)) return `${localized}${suffix}`;
		}
	}
	return `/${status}${suffix}`;
}
// node_modules/astro/dist/core/routing/helpers.js
/**
* Function guard that checks if a route is redirect. If so, `RouteData.redirectRoute` and
* `RouteData.redirect` aren't `undefined` anymore
* @param route
*/
function routeIsRedirect(route) {
	return route?.type === "redirect";
}
/**
* True if the route represents a fallback entry.
*/
function routeIsFallback(route) {
	return route?.type === "fallback";
}
/**
* Give a route, it returns its fallback routes from a `list` of `RouteInfo[]`.
*
* It throws an error if no fallback routes were found. This means there's an error
* when we construct the list of routes
* @param route
* @param routeList
*/
function getFallbackRoute(route, routeList) {
	const fallbackRoute = routeList.find((r) => {
		if (route.route === "/" && r.routeData.route === "/") return true;
		return r.routeData.fallbackRoutes.find((f) => {
			return f.route === route.route;
		});
	});
	if (!fallbackRoute) throw new Error(`No fallback route found for route ${route.route}`);
	return fallbackRoute.routeData;
}
/**
* Return a user-provided 404 route if one exists.
*/
function getCustom404Route(manifestData) {
	return manifestData.routes.find((r) => isRoute404(r.route));
}
/**
* Return a user-provided 500 route if one exists.
*/
function getCustom500Route(manifestData) {
	return manifestData.routes.find((r) => isRoute500(r.route));
}
/**
* Whether `pathname` reached `routeData` through one of its i18n fallback
* routes rather than through the route's own pattern.
*/
function isFallbackRouteMatch(routeData, pathname) {
	if (routeData.pattern.test(pathname)) return false;
	return routeData.fallbackRoutes.some((fallbackRoute) => fallbackRoute.pattern.test(pathname));
}
/**
* Computes the default HTTP status code a route renders with:
* `302` for i18n fallback matches, `404`/`500` for (possibly localized)
* error routes, `200` otherwise.
*/
function getDefaultStatusCode(manifest, routeData, pathname) {
	if (isFallbackRouteMatch(routeData, pathname)) return 302;
	const route = removeTrailingForwardSlash(routeData.route);
	const locales = manifest.i18n?.locales;
	if (isRoute404(route) || isLocalizedErrorRoute(route, 404, locales)) return 404;
	if (isRoute500(route) || isLocalizedErrorRoute(route, 500, locales)) return 500;
	return 200;
}
/**
* Returns true if the route definition contains `.html` as a static segment part,
* as is the case for routes like `[slug].html.astro`. Used to avoid stripping the
* `.html` suffix from pathnames that intentionally include it.
*/
function routeHasHtmlExtension(route) {
	return route.segments.some((segment) => segment.some((part) => !part.dynamic && part.content.includes(".html")));
}
// node_modules/astro/dist/core/redirects/component.js
var RedirectComponentInstance = { default() {
	return new Response(null, { status: 301 });
} };
var RedirectSinglePageBuiltModule = {
	page: () => Promise.resolve(RedirectComponentInstance),
	onRequest: (_, next) => next()
};
// node_modules/astro/dist/core/render/ssr-element.js
var URL_PARSE_BASE = "https://astro.build";
function splitAssetPath(path) {
	const parsed = new URL(path, URL_PARSE_BASE);
	return {
		pathname: !URL.canParse(path) && !path.startsWith("/") ? parsed.pathname.slice(1) : parsed.pathname,
		suffix: `${parsed.search}${parsed.hash}`
	};
}
function appendQueryParams(path, queryParams) {
	const queryString = queryParams.toString();
	if (!queryString) return path;
	const hashIndex = path.indexOf("#");
	const basePath = hashIndex === -1 ? path : path.slice(0, hashIndex);
	const hash = hashIndex === -1 ? "" : path.slice(hashIndex);
	return `${basePath}${basePath.includes("?") ? "&" : "?"}${queryString}${hash}`;
}
function createAssetLink(href, base, assetsPrefix, queryParams) {
	const { pathname, suffix } = splitAssetPath(href);
	let url = "";
	if (assetsPrefix) {
		const pf = getAssetsPrefix(fileExtension(pathname), assetsPrefix);
		url = joinPaths(pf, slash(pathname)) + suffix;
	} else if (base) url = prependForwardSlash(joinPaths(base, slash(pathname))) + suffix;
	else url = href;
	if (queryParams) url = appendQueryParams(url, queryParams);
	return url;
}
function createStylesheetElement(stylesheet, base, assetsPrefix, queryParams) {
	if (stylesheet.type === "inline") return {
		props: {},
		children: stylesheet.content
	};
	else return {
		props: {
			rel: "stylesheet",
			href: createAssetLink(stylesheet.src, base, assetsPrefix, queryParams)
		},
		children: ""
	};
}
function createStylesheetElementSet(stylesheets, base, assetsPrefix, queryParams) {
	return new Set(stylesheets.map((s) => createStylesheetElement(s, base, assetsPrefix, queryParams)));
}
function createModuleScriptElement(script, base, assetsPrefix, queryParams) {
	if (script.type === "external") return createModuleScriptElementWithSrc(script.value, base, assetsPrefix, queryParams);
	else return {
		props: { type: "module" },
		children: script.value
	};
}
function createModuleScriptElementWithSrc(src, base, assetsPrefix, queryParams) {
	return {
		props: {
			type: "module",
			src: createAssetLink(src, base, assetsPrefix, queryParams)
		},
		children: ""
	};
}
// node_modules/astro/dist/core/manifest/memo.js
function createManifestMemo(derive) {
	const cache = /* @__PURE__ */ new WeakMap();
	return {
		get(manifest) {
			if (cache.has(manifest)) return cache.get(manifest);
			const value = derive(manifest);
			cache.set(manifest, value);
			return value;
		},
		has(manifest) {
			return cache.has(manifest);
		},
		set(manifest, value) {
			cache.set(manifest, value);
		},
		invalidate(manifest) {
			cache.delete(manifest);
		}
	};
}
/**
* Caches the PROMISE (single-flight: concurrent callers share one derivation).
* On rejection the entry is DELETED so the next call retries a failed lazy
* resolve instead of caching the failure forever.
*
* A caller that joins an existing derivation and sees it fail drops that entry
* and derives once more itself, so the second failure is the one it receives.
*/
function createAsyncManifestMemo(derive) {
	const cache = /* @__PURE__ */ new WeakMap();
	const start = (manifest) => {
		const promise = derive(manifest);
		cache.set(manifest, promise);
		promise.catch(() => {
			if (cache.get(manifest) === promise) cache.delete(manifest);
		});
		return promise;
	};
	return {
		get(manifest) {
			const shared = cache.get(manifest);
			if (!shared) return start(manifest);
			return shared.catch(() => {
				if (cache.get(manifest) === shared) cache.delete(manifest);
				return start(manifest);
			});
		},
		invalidate(manifest) {
			cache.delete(manifest);
		}
	};
}
// node_modules/astro/dist/core/request-body.js
/**
* Shared utility for reading request bodies with a size limit.
* Used by both Actions and Server Islands to enforce `security.actionBodySizeLimit`
* and `security.serverIslandBodySizeLimit` respectively.
*/
/**
* Read the request body as a `Uint8Array`, enforcing a maximum size limit.
* Checks the `Content-Length` header for early rejection, then streams the body
* and tracks bytes received.
*
* @throws {BodySizeLimitError} if the body exceeds the configured limit
*/
async function readBodyWithLimit(request, limit) {
	const contentLengthHeader = request.headers.get("content-length");
	if (contentLengthHeader) {
		const contentLength = Number.parseInt(contentLengthHeader, 10);
		if (Number.isFinite(contentLength) && contentLength > limit) throw new BodySizeLimitError(limit);
	}
	if (!request.body) return /* @__PURE__ */ new Uint8Array();
	const reader = request.body.getReader();
	const chunks = [];
	let received = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		if (value) {
			received += value.byteLength;
			if (received > limit) throw new BodySizeLimitError(limit);
			chunks.push(value);
		}
	}
	const buffer = new Uint8Array(received);
	let offset = 0;
	for (const chunk of chunks) {
		buffer.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return buffer;
}
var BodySizeLimitError = class extends Error {
	limit;
	constructor(limit) {
		super(`Request body exceeds the configured limit of ${limit} bytes`);
		this.name = "BodySizeLimitError";
		this.limit = limit;
	}
};
// node_modules/astro/dist/core/routing/pattern.js
function getPattern(segments, base, addTrailingSlash) {
	const pathname = segments.map((segment) => {
		if (segment.length === 1 && segment[0].spread) return "(?:\\/(.*?))?";
		else return "\\/" + segment.map((part) => {
			if (part.spread) return "(.*?)";
			else if (part.dynamic) return "([^/]+?)";
			else return part.content.normalize().replace(/\?/g, "%3F").replace(/#/g, "%23").replace(/%5B/g, "[").replace(/%5D/g, "]").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		}).join("");
	}).join("");
	const trailing = addTrailingSlash && segments.length ? getTrailingSlashPattern(addTrailingSlash) : "$";
	let initial = "\\/";
	if (addTrailingSlash === "never" && base !== "/" && pathname !== "") initial = "";
	return new RegExp(`^${pathname || initial}${trailing}`);
}
function getTrailingSlashPattern(addTrailingSlash) {
	if (addTrailingSlash === "always") return "\\/$";
	if (addTrailingSlash === "never") return "$";
	return "\\/?$";
}
// node_modules/astro/dist/core/server-islands/endpoint.js
var SERVER_ISLAND_COMPONENT = "_server-islands.astro";
function getServerIslandRoute(prefix) {
	return `${prefix}[name]`;
}
function badRequest(reason) {
	return new Response(null, {
		status: 400,
		statusText: "Bad request: " + reason
	});
}
var DEFAULT_BODY_SIZE_LIMIT = 1048576;
async function getRequestData(request, bodySizeLimit = DEFAULT_BODY_SIZE_LIMIT) {
	switch (request.method) {
		case "GET": {
			const params = new URL(request.url).searchParams;
			if (!params.has("s") || !params.has("e") || !params.has("p")) return badRequest("Missing required query parameters.");
			const encryptedSlots = params.get("s");
			return {
				encryptedComponentExport: params.get("e"),
				encryptedProps: params.get("p"),
				encryptedSlots
			};
		}
		case "POST": try {
			const body = await readBodyWithLimit(request, bodySizeLimit);
			const raw = new TextDecoder().decode(body);
			const data = JSON.parse(raw);
			if (Object.hasOwn(data, "slots") && typeof data.slots === "object") return badRequest("Plaintext slots are not allowed. Slots must be encrypted.");
			if (Object.hasOwn(data, "componentExport") && typeof data.componentExport === "string") return badRequest("Plaintext componentExport is not allowed. componentExport must be encrypted.");
			return data;
		} catch (e) {
			if (e instanceof BodySizeLimitError) return new Response(null, {
				status: 413,
				statusText: e.message
			});
			if (e instanceof SyntaxError) return badRequest("Request format is invalid.");
			throw e;
		}
		default: return new Response(null, { status: 405 });
	}
}
function createEndpoint(manifest) {
	const page = async (result) => {
		const params = result.params;
		if (!params.name) return new Response(null, {
			status: 400,
			statusText: "Bad request"
		});
		const componentId = params.name;
		const data = await getRequestData(result.request, manifest.serverIslandBodySizeLimit);
		if (data instanceof Response) return data;
		let imp = (await (await manifest.serverIslandMappings?.())?.serverIslandMap)?.get(componentId);
		if (!imp) return new Response(null, {
			status: 404,
			statusText: "Not found"
		});
		const key = await manifest.key;
		let componentExport;
		try {
			componentExport = await decryptString(key, data.encryptedComponentExport, `export:${componentId}`);
		} catch (_e) {
			return badRequest("Encrypted componentExport value is invalid.");
		}
		const encryptedProps = data.encryptedProps;
		let props = {};
		if (encryptedProps !== "") try {
			const propString = await decryptString(key, encryptedProps, `props:${componentId}`);
			props = JSON.parse(propString);
		} catch (_e) {
			return badRequest("Encrypted props value is invalid.");
		}
		let decryptedSlots = {};
		const encryptedSlots = data.encryptedSlots;
		if (encryptedSlots !== "") try {
			const slotsString = await decryptString(key, encryptedSlots, `slots:${componentId}`);
			decryptedSlots = JSON.parse(slotsString);
		} catch (_e) {
			return badRequest("Encrypted slots value is invalid.");
		}
		let Component = (await imp())[componentExport];
		const slots = {};
		for (const prop in decryptedSlots) slots[prop] = createSlotValueFromString(decryptedSlots[prop]);
		result.response.headers.set("X-Robots-Tag", "noindex");
		if (isAstroComponentFactory(Component)) {
			const ServerIsland = Component;
			Component = function(...args) {
				return ServerIsland.apply(this, args);
			};
			Object.assign(Component, ServerIsland);
			Component.propagation = "self";
		}
		result._metadata.routeHasPropagation = true;
		const renderPropagatedHead = () => markHTMLString(result._metadata.extraHead.join(""));
		return renderTemplate`${renderPropagatedHead}${renderComponent(result, "Component", Component, props, slots)}`;
	};
	page.isAstroComponentFactory = true;
	return {
		default: page,
		partial: true
	};
}
// node_modules/astro/dist/template/4xx.js
/** Display all errors */
function template({ title, pathname, statusCode = 404, tabTitle, body }) {
	return `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8">
		<title>${tabTitle}</title>
		<style>
			:root {
				--gray-10: hsl(258, 7%, 10%);
				--gray-20: hsl(258, 7%, 20%);
				--gray-30: hsl(258, 7%, 30%);
				--gray-40: hsl(258, 7%, 40%);
				--gray-50: hsl(258, 7%, 50%);
				--gray-60: hsl(258, 7%, 60%);
				--gray-70: hsl(258, 7%, 70%);
				--gray-80: hsl(258, 7%, 80%);
				--gray-90: hsl(258, 7%, 90%);
				--black: #13151A;
				--accent-light: #E0CCFA;
			}

			* {
				box-sizing: border-box;
			}

			html {
				background: var(--black);
				color-scheme: dark;
				accent-color: var(--accent-light);
			}

			body {
				background-color: var(--gray-10);
				color: var(--gray-80);
				font-family: ui-monospace, Menlo, Monaco, "Cascadia Mono", "Segoe UI Mono", "Roboto Mono", "Oxygen Mono", "Ubuntu Monospace", "Source Code Pro", "Fira Mono", "Droid Sans Mono", "Courier New", monospace;
				line-height: 1.5;
				margin: 0;
			}

			a {
				color: var(--accent-light);
			}

			.center {
				display: flex;
				flex-direction: column;
				justify-content: center;
				align-items: center;
				height: 100vh;
				width: 100vw;
			}

			h1 {
				margin-bottom: 8px;
				color: white;
				font-family: system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol";
				font-weight: 700;
				margin-top: 1rem;
				margin-bottom: 0;
			}

			.statusCode {
				color: var(--accent-light);
			}

			.astro-icon {
				height: 124px;
				width: 124px;
			}

			pre, code {
				padding: 2px 8px;
				background: rgba(0,0,0, 0.25);
				border: 1px solid rgba(255,255,255, 0.25);
				border-radius: 4px;
				font-size: 1.2em;
				margin-top: 0;
				max-width: 60em;
			}
		</style>
	</head>
	<body>
		<main class="center">
			<svg class="astro-icon" xmlns="http://www.w3.org/2000/svg" width="64" height="80" viewBox="0 0 64 80" fill="none"> <path d="M20.5253 67.6322C16.9291 64.3531 15.8793 57.4632 17.3776 52.4717C19.9755 55.6188 23.575 56.6157 27.3035 57.1784C33.0594 58.0468 38.7122 57.722 44.0592 55.0977C44.6709 54.7972 45.2362 54.3978 45.9045 53.9931C46.4062 55.4451 46.5368 56.9109 46.3616 58.4028C45.9355 62.0362 44.1228 64.8429 41.2397 66.9705C40.0868 67.8215 38.8669 68.5822 37.6762 69.3846C34.0181 71.8508 33.0285 74.7426 34.403 78.9491C34.4357 79.0516 34.4649 79.1541 34.5388 79.4042C32.6711 78.5705 31.3069 77.3565 30.2674 75.7604C29.1694 74.0757 28.6471 72.2121 28.6196 70.1957C28.6059 69.2144 28.6059 68.2244 28.4736 67.257C28.1506 64.8985 27.0406 63.8425 24.9496 63.7817C22.8036 63.7192 21.106 65.0426 20.6559 67.1268C20.6215 67.2865 20.5717 67.4446 20.5218 67.6304L20.5253 67.6322Z" fill="white"/> <path d="M20.5253 67.6322C16.9291 64.3531 15.8793 57.4632 17.3776 52.4717C19.9755 55.6188 23.575 56.6157 27.3035 57.1784C33.0594 58.0468 38.7122 57.722 44.0592 55.0977C44.6709 54.7972 45.2362 54.3978 45.9045 53.9931C46.4062 55.4451 46.5368 56.9109 46.3616 58.4028C45.9355 62.0362 44.1228 64.8429 41.2397 66.9705C40.0868 67.8215 38.8669 68.5822 37.6762 69.3846C34.0181 71.8508 33.0285 74.7426 34.403 78.9491C34.4357 79.0516 34.4649 79.1541 34.5388 79.4042C32.6711 78.5705 31.3069 77.3565 30.2674 75.7604C29.1694 74.0757 28.6471 72.2121 28.6196 70.1957C28.6059 69.2144 28.6059 68.2244 28.4736 67.257C28.1506 64.8985 27.0406 63.8425 24.9496 63.7817C22.8036 63.7192 21.106 65.0426 20.6559 67.1268C20.6215 67.2865 20.5717 67.4446 20.5218 67.6304L20.5253 67.6322Z" fill="url(#paint0_linear_738_686)"/> <path d="M0 51.6401C0 51.6401 10.6488 46.4654 21.3274 46.4654L29.3786 21.6102C29.6801 20.4082 30.5602 19.5913 31.5538 19.5913C32.5474 19.5913 33.4275 20.4082 33.7289 21.6102L41.7802 46.4654C54.4274 46.4654 63.1076 51.6401 63.1076 51.6401C63.1076 51.6401 45.0197 2.48776 44.9843 2.38914C44.4652 0.935933 43.5888 0 42.4073 0H20.7022C19.5206 0 18.6796 0.935933 18.1251 2.38914C18.086 2.4859 0 51.6401 0 51.6401Z" fill="white"/> <defs> <linearGradient id="paint0_linear_738_686" x1="31.554" y1="75.4423" x2="39.7462" y2="48.376" gradientUnits="userSpaceOnUse"> <stop stop-color="#D83333"/> <stop offset="1" stop-color="#F041FF"/> </linearGradient> </defs> </svg>
			<h1>${statusCode ? `<span class="statusCode">${statusCode}: </span> ` : ""}<span class="statusMessage">${title}</span></h1>
			${body || `
				<pre>Path: ${escape$1(pathname)}</pre>
			`}
			</main>
	</body>
</html>`;
}
// node_modules/astro/dist/core/routing/internal/astro-designed-error-pages.js
var DEFAULT_404_ROUTE = {
	component: DEFAULT_404_COMPONENT,
	params: [],
	pattern: /^\/404\/?$/,
	prerender: false,
	pathname: "/404",
	segments: [[{
		content: "404",
		dynamic: false,
		spread: false
	}]],
	type: "page",
	route: "/404",
	fallbackRoutes: [],
	isIndex: false,
	origin: "internal",
	distURL: []
};
async function default404Page({ pathname }) {
	return new Response(template({
		statusCode: 404,
		title: "Not found",
		tabTitle: "404: Not Found",
		pathname
	}), {
		status: 404,
		headers: { "Content-Type": "text/html" }
	});
}
default404Page.isAstroComponentFactory = true;
var default404Instance = { default: default404Page };
// node_modules/astro/dist/core/routing/default.js
function createDefaultRoutes(manifest) {
	const root = manifest.rootDir;
	return [{
		instance: default404Instance,
		matchesComponent: (filePath) => filePath.href === new URL(DEFAULT_404_COMPONENT, root).href,
		route: DEFAULT_404_ROUTE.route,
		component: DEFAULT_404_COMPONENT
	}, {
		instance: createEndpoint(manifest),
		matchesComponent: (filePath) => filePath.href === new URL(SERVER_ISLAND_COMPONENT, root).href,
		route: getServerIslandRoute(manifest.serverIslandRoutePrefix),
		component: SERVER_ISLAND_COMPONENT
	}];
}
var defaultRoutesMemo = createManifestMemo(createDefaultRoutes);
/** The built-in internal routes for a manifest, derived once per manifest. */
function getDefaultRoutes(manifest) {
	return defaultRoutesMemo.get(manifest);
}
// node_modules/astro/dist/core/logger/manifest-logger.js
var loggers = /* @__PURE__ */ new WeakMap();
/**
* One identity-stable logger per manifest. Created on first access as a
* console logger at `manifest.logLevel`.
*
* The instance is never replaced: `getResolvedLogger` swaps the
* destination in place via `AstroLogger.setDestination`, so every holder
* (state-captured logger, adapterLogger's retained options) writes to the
* new destination immediately.
*/
function getLogger(manifest) {
	let logger = loggers.get(manifest);
	if (!logger) {
		logger = createConsoleLogger({ level: manifest.logLevel });
		loggers.set(manifest, logger);
	}
	return logger;
}
var resolvedLogger = createAsyncManifestMemo(async (manifest) => {
	const logger = getLogger(manifest);
	try {
		const destination = (await manifest.logger?.())?.default;
		if (destination) logger.setDestination(destination);
	} catch (error) {
		logger.error("config", "Failed to load the configured logger destination; continuing with the console logger.\n" + (error instanceof Error ? error.stack ?? error.message : String(error)));
	}
	return logger;
});
/**
* The manifest's logger with the user-configured destination (the
* `manifest.logger` thunk) resolved and applied via `setDestination` on the
* identity-stable logger. Memoized single-flight; awaited at request entry.
*
* Never rejects: a destination that fails to load is reported through the
* unswapped (console) logger, which stays in place — a broken custom
* destination cannot fail a request. Because the derivation always resolves,
* the memo's delete-on-rejection retry path never triggers: the thunk runs
* at most once per manifest.
*/
function getResolvedLogger(manifest) {
	return resolvedLogger.get(manifest);
}
// node_modules/astro/dist/core/routing/rewrite-validate.js
/**
* Creates the check `findRouteToRewrite` runs on a dynamic route whose
* `distURL` is empty. Returns `true` when `getStaticPaths()` produces the
* pathname, `false` when it throws `NoMatchingStaticPathFound`, and rethrows
* any other error so a broken `getStaticPaths()` is not hidden as a 404.
*/
function createRewriteRouteValidator(manifest, getComponentByRoute) {
	return async (route, pathname) => {
		try {
			await getProps({
				mod: await getComponentByRoute(manifest, route),
				routeData: route,
				routeCache: getRouteCache(manifest),
				pathname,
				logger: getLogger(manifest),
				serverLike: manifest.serverLike,
				base: manifest.base,
				trailingSlash: manifest.trailingSlash
			});
			return true;
		} catch (e) {
			if (isAstroError(e) && e.title === NoMatchingStaticPathFound.title) return false;
			throw e;
		}
	};
}
// node_modules/astro/dist/core/request.js
/**
* Used by astro internals to create a web standard request object.
*
* The user of this function may provide the data in a runtime-agnostic way.
*
* This is used by the static build to create fake requests for prerendering, and by the dev server to convert node requests into the standard request object.
*/
function createRequest({ url, headers, method = "GET", body = void 0, logger, isPrerendered = false, routePattern, init }) {
	const headersObj = isPrerendered ? void 0 : headers instanceof Headers ? headers : new Headers(Object.entries(headers).filter(([name]) => !name.startsWith(":")));
	if (typeof url === "string") url = new URL(url);
	if (isPrerendered) url.search = "";
	const request = new Request(url, {
		method,
		headers: headersObj,
		body: isPrerendered ? null : body,
		...init
	});
	if (isPrerendered) {
		let _headers = request.headers;
		const { value, writable, ...headersDesc } = Object.getOwnPropertyDescriptor(request, "headers") || {};
		Object.defineProperty(request, "headers", {
			...headersDesc,
			get() {
				logger.warn(null, `\`Astro.request.headers\` was used when rendering the route \`${routePattern}'\`. \`Astro.request.headers\` is not available on prerendered pages. If you need access to request headers, make sure that the page is server-rendered using \`export const prerender = false;\` or by setting \`output\` to \`"server"\` in your Astro config to make all your pages server-rendered by default.`);
				return _headers;
			},
			set(newHeaders) {
				_headers = newHeaders;
			}
		});
	}
	return request;
}
// node_modules/astro/dist/core/util/pathname.js
/**
* Thrown when a URL path is encoded so many times that we give up decoding it
* (see {@link validateAndDecodePathname}). When this happens we reject the
* request with a `400` instead of guessing the path. If we let a half-decoded
* path through, your middleware might check one path while Astro routes to a
* different one.
*/
var MultiLevelEncodingError = class extends Error {
	constructor() {
		super("URL encoding depth exceeded the maximum number of decode iterations");
		this.name = "MultiLevelEncodingError";
	}
};
/**
* How many times {@link validateAndDecodePathname} will decode a path before
* giving up. A normal URL is encoded once, or at most twice — for example a
* `[` (`%5B`) can arrive as `%255B` when a link is built from a value that was
* already encoded. A path that is still encoded after this many tries is
* almost certainly an attack, so we reject it instead of decoding again.
*/
var MAX_DECODE_ITERATIONS = 10;
/**
* Decodes a URL path over and over until it stops changing, so a path that was
* encoded several times ends up as a single, final path. This stops someone
* from sneaking a path like `/admin` past middleware by encoding it multiple
* times — middleware always sees the real, decoded path.
*
* @param pathname - The path to decode
* @returns The final, fully decoded path
* @throws Error if the path has broken encoding that can't be decoded at all
*   (for example a lone `%` that isn't followed by two hex digits)
* @throws MultiLevelEncodingError if the path is still changing after
*   {@link MAX_DECODE_ITERATIONS} tries (it was encoded too many times).
*   Handing back a half-decoded path here would bring back the security hole
*   this function exists to close.
*/
function validateAndDecodePathname(pathname) {
	let decoded;
	try {
		decoded = decodeURI(pathname);
	} catch (_e) {
		throw new Error("Invalid URL encoding");
	}
	let iterations = 0;
	while (decoded !== pathname) {
		if (iterations >= MAX_DECODE_ITERATIONS) throw new MultiLevelEncodingError();
		pathname = decoded;
		try {
			decoded = decodeURI(pathname);
		} catch {
			break;
		}
		iterations++;
	}
	return decoded;
}
// node_modules/astro/dist/core/routing/rewrite.js
/**
* Shared logic to retrieve the rewritten route. It returns a tuple that represents:
* 1. The new `Request` object. It contains `base`
* 2.
*/
async function findRouteToRewrite({ payload, routes, request, trailingSlash, buildFormat, base, outDir, validate }) {
	let newUrl = void 0;
	if (payload instanceof URL) newUrl = payload;
	else if (payload instanceof Request) newUrl = new URL(payload.url);
	else newUrl = new URL(collapseDuplicateSlashes(payload), new URL(request.url).origin);
	const { pathname, resolvedUrlPathname } = normalizeRewritePathname(newUrl.pathname, base, trailingSlash, buildFormat);
	newUrl.pathname = resolvedUrlPathname;
	const decodedPathname = validateAndDecodePathname(pathname);
	if (isRoute404(decodedPathname)) {
		const errorRoute = routes.find((route) => isRoute404(route.route));
		if (errorRoute) return {
			routeData: errorRoute,
			newUrl,
			pathname: decodedPathname
		};
	}
	if (isRoute500(decodedPathname)) {
		const errorRoute = routes.find((route) => isRoute500(route.route));
		if (errorRoute) return {
			routeData: errorRoute,
			newUrl,
			pathname: decodedPathname
		};
	}
	let foundRoute;
	let firstValidationError = null;
	for (const route of routes) if (route.pattern.test(decodedPathname)) {
		if (route.params && route.params.length !== 0) {
			if (route.distURL && route.distURL.length !== 0) {
				if (!route.distURL.find((url) => url.href.replace(outDir.toString(), "").replace(/(?:\/index\.html|\.html)$/, "") === trimSlashes(pathname))) continue;
			} else {
				let ownsPathname;
				try {
					ownsPathname = await validate(route, decodedPathname);
				} catch (error) {
					firstValidationError ??= error;
					continue;
				}
				if (!ownsPathname) continue;
			}
		}
		foundRoute = route;
		break;
	}
	if (foundRoute) return {
		routeData: foundRoute,
		newUrl,
		pathname: decodedPathname
	};
	else if (firstValidationError) throw firstValidationError;
	else {
		const custom404 = routes.find((route) => isRoute404(route.route));
		if (custom404) return {
			routeData: custom404,
			newUrl,
			pathname
		};
		else return {
			routeData: DEFAULT_404_ROUTE,
			newUrl,
			pathname
		};
	}
}
/**
* Utility function that creates a new `Request` with a new URL from an old `Request`.
*
* @param newUrl The new `URL`
* @param oldRequest The old `Request`
* @param isPrerendered It needs to be the flag of the previous routeData, before the rewrite
* @param logger
* @param routePattern
*/
function copyRequest(newUrl, oldRequest, isPrerendered, logger, routePattern) {
	const canHaveBody = oldRequest.method !== "GET" && oldRequest.method !== "HEAD";
	if (canHaveBody && oldRequest.bodyUsed) throw new AstroError(RewriteWithBodyUsed);
	return createRequest({
		url: newUrl,
		method: oldRequest.method,
		body: canHaveBody ? oldRequest.body : void 0,
		isPrerendered,
		logger,
		headers: isPrerendered ? {} : oldRequest.headers,
		routePattern,
		init: {
			referrer: oldRequest.referrer,
			referrerPolicy: oldRequest.referrerPolicy,
			mode: oldRequest.mode,
			credentials: oldRequest.credentials,
			cache: oldRequest.cache,
			redirect: oldRequest.redirect,
			integrity: oldRequest.integrity,
			signal: oldRequest.signal,
			keepalive: oldRequest.keepalive,
			duplex: "half"
		}
	});
}
function setOriginPathname(request, pathname, trailingSlash, buildFormat) {
	if (!pathname) pathname = "/";
	const shouldAppendSlash = shouldAppendForwardSlash(trailingSlash, buildFormat);
	let finalPathname;
	if (pathname === "/") finalPathname = "/";
	else if (shouldAppendSlash) finalPathname = appendForwardSlash(pathname);
	else finalPathname = removeTrailingForwardSlash(pathname);
	Reflect.set(request, originPathnameSymbol, encodeURIComponent(finalPathname));
}
function getOriginPathname(request) {
	const origin = Reflect.get(request, originPathnameSymbol);
	if (origin) return decodeURIComponent(origin);
	return new URL(request.url).pathname;
}
/**
* Pure function that normalizes a rewrite target pathname by stripping the base,
* handling trailing slashes, removing `.html` suffixes, and computing the final
* full URL pathname (with base re-prepended).
*/
function normalizeRewritePathname(urlPathname, base, trailingSlash, buildFormat) {
	let pathname = collapseDuplicateSlashes(urlPathname);
	const shouldAppendSlash = shouldAppendForwardSlash(trailingSlash, buildFormat);
	if (base !== "/") {
		if (urlPathname === base || urlPathname === removeTrailingForwardSlash(base)) pathname = "/";
		else if (urlPathname.startsWith(base)) {
			pathname = shouldAppendSlash ? appendForwardSlash(urlPathname) : removeTrailingForwardSlash(urlPathname);
			pathname = pathname.slice(base.length);
		}
	}
	pathname = prependForwardSlash(pathname);
	if (buildFormat === "file") pathname = pathname.replace(/\.html$/, "");
	let resolvedUrlPathname;
	if (base !== "/" && (pathname === "" || pathname === "/") && !shouldAppendSlash) resolvedUrlPathname = removeTrailingForwardSlash(base);
	else resolvedUrlPathname = joinPaths(...[base, pathname].filter(Boolean));
	return {
		pathname,
		resolvedUrlPathname
	};
}
// node_modules/astro/dist/core/environment/production.js
async function getModuleForRoute(manifest, route) {
	for (const defaultRoute of getDefaultRoutes(manifest)) if (route.component === defaultRoute.component) return { page: () => Promise.resolve(defaultRoute.instance) };
	let routeToProcess = route;
	if (routeIsRedirect(route)) {
		if (route.redirectRoute) routeToProcess = route.redirectRoute;
		else return RedirectSinglePageBuiltModule;
	} else if (routeIsFallback(route)) routeToProcess = getFallbackRoute(route, manifest.routes);
	if (manifest.pageMap) {
		const importComponentInstance = manifest.pageMap.get(routeToProcess.component);
		if (!importComponentInstance) throw new Error(`Unexpectedly unable to find a component instance for route ${route.route}`);
		return await importComponentInstance();
	} else if (manifest.pageModule) return manifest.pageModule;
	throw new Error("Astro couldn't find the correct page to render, probably because it wasn't correctly mapped for SSR usage. This is an internal error, please file an issue.");
}
async function getComponentByRoute(manifest, routeData) {
	return (await getModuleForRoute(manifest, routeData)).page();
}
/**
* The production / bundled environment — the default when nothing is
* registered. A stateless module constant derived from the manifest alone.
*/
var productionEnvironment = {
	name: "production",
	runtimeMode: "production",
	defaultStreaming: () => true,
	async resolve(manifest, specifier) {
		if (!(specifier in manifest.entryModules)) throw new Error(`Unable to resolve [${specifier}]`);
		const bundlePath = manifest.entryModules[specifier];
		if (bundlePath.startsWith("data:") || bundlePath.length === 0) return bundlePath;
		else return createAssetLink(bundlePath, manifest.base, manifest.assetsPrefix);
	},
	async headElements(manifest, routeData) {
		const { assetsPrefix, base } = manifest;
		const routeInfo = manifest.routes.find((route) => route.routeData.route === routeData.route);
		const links = /* @__PURE__ */ new Set();
		const scripts = /* @__PURE__ */ new Set();
		const styles = createStylesheetElementSet(routeInfo?.styles ?? [], base, assetsPrefix);
		for (const script of routeInfo?.scripts ?? []) if ("stage" in script) {
			if (script.stage === "head-inline") scripts.add({
				props: {},
				children: script.children
			});
		} else scripts.add(createModuleScriptElement(script, base, assetsPrefix));
		return {
			links,
			styles,
			scripts
		};
	},
	componentMetadata() {},
	getComponentByRoute,
	getModuleForRoute,
	async tryRewrite(manifest, payload, request) {
		const { newUrl, pathname, routeData } = await findRouteToRewrite({
			payload,
			request,
			routes: manifest.routes.map((r) => r.routeData),
			trailingSlash: manifest.trailingSlash,
			buildFormat: manifest.buildFormat,
			base: manifest.base,
			outDir: manifest.serverLike ? manifest.buildClientDir : manifest.outDir,
			validate: createRewriteRouteValidator(manifest, getComponentByRoute)
		});
		return {
			newUrl,
			pathname,
			componentInstance: await getComponentByRoute(manifest, routeData),
			routeData
		};
	},
	getRenderers(manifest) {
		return manifest.renderers;
	},
	errorStrategy: "default",
	rendersRedirectPage: () => false,
	injectCspMetaTagsOnErrorPages: false,
	logsStreamErrors: true,
	logRequest() {}
};
// node_modules/astro/dist/core/environment/index.js
var environments = /* @__PURE__ */ new WeakMap();
/**
* The environment for a manifest. Defaults to the production (bundled)
* implementation, which is derivable from the manifest alone — so a bare
* `new FetchState(request)` in a bundled worker needs no registration.
*/
function getEnvironment(manifest) {
	return environments.get(manifest) ?? productionEnvironment;
}
// node_modules/astro/dist/core/routing/generator.js
/**
* Sanitizes the parameters object by normalizing string values and replacing certain characters with their URL-encoded equivalents.
* @param {Record<string, string | number>} params - The parameters object to be sanitized.
* @returns {Record<string, string | number>} The sanitized parameters object.
*/
function sanitizeParams(params) {
	return Object.fromEntries(Object.entries(params).map(([key, value]) => {
		if (typeof value === "string") return [key, value.normalize().replace(/#/g, "%23").replace(/\?/g, "%3F")];
		return [key, value];
	}));
}
function getParameter(part, params) {
	if (part.spread) return params[part.content.slice(3)] ?? "";
	if (part.dynamic) {
		if (params[part.content] === void 0) throw new TypeError(`Missing parameter: ${part.content}`);
		return params[part.content];
	}
	return part.content.normalize().replace(/\?/g, "%3F").replace(/#/g, "%23").replace(/%5B/g, "[").replace(/%5D/g, "]");
}
function getSegment(segment, params) {
	const segmentPath = segment.map((part) => getParameter(part, params)).join("");
	return segmentPath ? collapseDuplicateLeadingSlashes("/" + segmentPath) : "";
}
function getRouteGenerator(segments, addTrailingSlash) {
	return (params = {}) => {
		const sanitizedParams = sanitizeParams(params ?? {});
		let trailing = "";
		if (addTrailingSlash === "always" && segments.length) trailing = "/";
		return segments.map((segment) => getSegment(segment, sanitizedParams)).join("") + trailing || "/";
	};
}
// node_modules/astro/dist/core/routing/internal/validation.js
var VALID_PARAM_TYPES = ["string", "undefined"];
/** Throws error for invalid parameter in getStaticPaths() response */
function validateGetStaticPathsParameter([key, value], route) {
	if (!VALID_PARAM_TYPES.includes(typeof value)) throw new AstroError({
		...GetStaticPathsInvalidRouteParam,
		message: GetStaticPathsInvalidRouteParam.message(key, value, typeof value),
		location: { file: route }
	});
}
// node_modules/astro/dist/core/routing/params.js
/**
* given a route's Params object, validate parameter
* values and create a stringified key for the route
* that can be used to match request routes
*/
function stringifyParams(params, route, trailingSlash) {
	if (route.type === "endpoint" && hasFileExtension(route.route)) trailingSlash = "never";
	const validatedParams = {};
	for (const [key, value] of Object.entries(params)) {
		validateGetStaticPathsParameter([key, value], route.component);
		if (value !== void 0) validatedParams[key] = trimSlashes(value);
	}
	return getRouteGenerator(route.segments, trailingSlash)(validatedParams);
}
// node_modules/astro/dist/core/routing/validation.js
/** Error for deprecated or malformed route components */
function validateDynamicRouteModule(mod, { ssr, route }) {
	if ((!ssr || route.prerender) && route.origin !== "internal" && !mod.getStaticPaths) throw new AstroError({
		...GetStaticPathsRequired,
		location: { file: route.component }
	});
}
/** Throw error and log warnings for malformed getStaticPaths() response */
function validateGetStaticPathsResult(result, route) {
	if (!Array.isArray(result)) throw new AstroError({
		...InvalidGetStaticPathsReturn,
		message: InvalidGetStaticPathsReturn.message(typeof result),
		location: { file: route.component }
	});
	result.forEach((pathObject) => {
		if (typeof pathObject === "object" && Array.isArray(pathObject) || pathObject === null) throw new AstroError({
			...InvalidGetStaticPathsEntry,
			message: InvalidGetStaticPathsEntry.message(Array.isArray(pathObject) ? "array" : typeof pathObject)
		});
		if (pathObject.params === void 0 || pathObject.params === null || pathObject.params && Object.keys(pathObject.params).length === 0) throw new AstroError({
			...GetStaticPathsExpectedParams,
			location: { file: route.component }
		});
	});
}
// node_modules/astro/dist/core/render/paginate.js
function generatePaginateFunction(routeMatch, base, trailingSlash) {
	return function paginateUtility(data, args = {}) {
		const generate = getRouteGenerator(routeMatch.segments, trailingSlash);
		let { pageSize: _pageSize, params: _params, props: _props, format: _format } = args;
		const pageSize = _pageSize || 10;
		const paramName = "page";
		const additionalParams = _params || {};
		const additionalProps = _props || {};
		const formatUrl = _format || ((url) => url);
		let includesFirstPageNumber;
		if (routeMatch.params.includes(`...${paramName}`)) includesFirstPageNumber = false;
		else if (routeMatch.params.includes(`${paramName}`)) includesFirstPageNumber = true;
		else throw new AstroError({
			...PageNumberParamNotFound,
			message: PageNumberParamNotFound.message(paramName)
		});
		const lastPage = Math.max(1, Math.ceil(data.length / pageSize));
		return [...Array(lastPage).keys()].map((num) => {
			const pageNum = num + 1;
			const start = pageSize === Number.POSITIVE_INFINITY ? 0 : (pageNum - 1) * pageSize;
			const end = Math.min(start + pageSize, data.length);
			const params = {
				...additionalParams,
				[paramName]: includesFirstPageNumber || pageNum > 1 ? String(pageNum) : void 0
			};
			const current = formatUrl(addRouteBase(generate({ ...params }), base));
			const next = pageNum === lastPage ? void 0 : formatUrl(addRouteBase(generate({
				...params,
				page: String(pageNum + 1)
			}), base));
			const prev = pageNum === 1 ? void 0 : formatUrl(addRouteBase(generate({
				...params,
				page: !includesFirstPageNumber && pageNum - 1 === 1 ? void 0 : String(pageNum - 1)
			}), base));
			const first = pageNum === 1 ? void 0 : formatUrl(addRouteBase(generate({
				...params,
				page: includesFirstPageNumber ? "1" : void 0
			}), base));
			const last = pageNum === lastPage ? void 0 : formatUrl(addRouteBase(generate({
				...params,
				page: String(lastPage)
			}), base));
			return {
				params,
				props: {
					...additionalProps,
					page: {
						data: data.slice(start, end),
						start,
						end: end - 1,
						size: pageSize,
						total: data.length,
						currentPage: pageNum,
						lastPage,
						url: {
							current,
							next,
							prev,
							first,
							last
						}
					}
				}
			};
		});
	};
}
function addRouteBase(route, base) {
	let routeWithBase = joinPaths(base, route);
	if (routeWithBase === "") routeWithBase = "/";
	return routeWithBase;
}
// node_modules/astro/dist/core/render/route-cache.js
async function callGetStaticPaths({ mod, route, routeCache, ssr, base, trailingSlash }) {
	const cached = routeCache.get(route);
	if (!mod) throw new Error("This is an error caused by Astro and not your code. Please file an issue.");
	if (cached?.staticPaths && cached.mod === mod) return cached.staticPaths;
	validateDynamicRouteModule(mod, {
		ssr,
		route
	});
	if (ssr && !route.prerender || route.origin === "internal") {
		const entry = Object.assign([], { keyed: /* @__PURE__ */ new Map() });
		routeCache.set(route, {
			...cached,
			mod,
			staticPaths: entry
		});
		return entry;
	}
	const keyedStaticPaths = await computeStaticPaths(mod, route, base, trailingSlash);
	routeCache.set(route, {
		mod,
		staticPaths: keyedStaticPaths
	});
	return keyedStaticPaths;
}
/** Replaces a partial entry with the full result, sharing one `getStaticPaths()` call between concurrent misses. */
function completeStaticPaths({ route, routeCache, base, trailingSlash }) {
	const cached = routeCache.get(route);
	if (!cached?.partial) return void 0;
	cached.complete ??= computeStaticPaths(cached.mod, route, base, trailingSlash).then((staticPaths) => {
		routeCache.set(route, {
			mod: cached.mod,
			staticPaths
		});
		return staticPaths;
	});
	return cached.complete;
}
async function computeStaticPaths(mod, route, base, trailingSlash) {
	let staticPaths = [];
	if (!mod.getStaticPaths) throw new Error("Unexpected Error.");
	staticPaths = await mod.getStaticPaths({
		paginate: generatePaginateFunction(route, base, trailingSlash),
		routePattern: route.route
	});
	validateGetStaticPathsResult(staticPaths, route);
	const keyedStaticPaths = Object.assign(staticPaths.slice(), { keyed: /* @__PURE__ */ new Map() });
	for (const sp of keyedStaticPaths) {
		const paramsKey = stringifyParams(sp.params, route, trailingSlash);
		keyedStaticPaths.keyed.set(paramsKey, sp);
	}
	return keyedStaticPaths;
}
/**
* Manage the route cache, responsible for caching data related to each route,
* including the result of calling getStaticPaths(). This gives route matching,
* params/props resolution, and prerender generation a shared static-path table.
*
* In dev, this cache intentionally survives requests. It is invalidated by route
* module identity changes after HMR or by explicit cache clears from content data
* changes, not by each request. Dev route matching can call getStaticPaths()
* before rendering, and render-time props resolution may ask for it again.
*/
var RouteCache = class {
	logger;
	cache = {};
	runtimeMode;
	constructor(logger, runtimeMode = "production") {
		this.logger = logger;
		this.runtimeMode = runtimeMode;
	}
	/** Clear the cache. */
	clearAll() {
		this.cache = {};
	}
	set(route, entry) {
		const key = this.key(route);
		const existing = this.cache[key];
		if (this.runtimeMode === "production" && existing?.staticPaths && !existing.partial) this.logger.warn(null, `Internal Warning: route cache overwritten. (${key})`);
		this.cache[key] = entry;
	}
	get(route) {
		return this.cache[this.key(route)];
	}
	key(route) {
		return `${route.route}_${route.component}`;
	}
};
var routeCaches = createManifestMemo((manifest) => new RouteCache(getLogger(manifest), getEnvironment(manifest).runtimeMode));
/**
* The `RouteCache` for a manifest. Cleared via
* `getRouteCache(manifest).clearAll()` on dev `astro:content-changed`.
*/
function getRouteCache(manifest) {
	return routeCaches.get(manifest);
}
function findPathItemByKey(staticPaths, params, route, logger, trailingSlash) {
	const paramsKey = stringifyParams(params, route, trailingSlash);
	const matchedStaticPath = staticPaths.keyed.get(paramsKey);
	if (matchedStaticPath) return matchedStaticPath;
	logger.debug("router", `findPathItemByKey() - Unexpected cache miss looking for ${paramsKey}`);
}
// node_modules/astro/dist/core/render/params-and-props.js
async function getProps(opts) {
	const { logger, mod, routeData: route, routeCache, pathname, serverLike, base, trailingSlash } = opts;
	if (!route || route.pathname) return {};
	if (routeIsRedirect(route) || routeIsFallback(route) || route.component === "astro-default-404.astro") return {};
	const getStaticPathsOptions = {
		mod,
		route,
		routeCache,
		ssr: serverLike,
		base,
		trailingSlash
	};
	const staticPaths = await callGetStaticPaths(getStaticPathsOptions);
	const params = getParams(route, pathname);
	let matchedStaticPath = findPathItemByKey(staticPaths, params, route, logger, trailingSlash);
	if (!matchedStaticPath) {
		const allStaticPaths = await completeStaticPaths(getStaticPathsOptions);
		if (allStaticPaths) matchedStaticPath = findPathItemByKey(allStaticPaths, params, route, logger, trailingSlash);
	}
	if (!matchedStaticPath && route.origin !== "internal" && (serverLike ? route.prerender : true)) throw new AstroError({
		...NoMatchingStaticPathFound,
		message: NoMatchingStaticPathFound.message(pathname),
		hint: NoMatchingStaticPathFound.hint([route.component])
	});
	if (mod) validatePrerenderEndpointCollision(route, mod, params);
	return matchedStaticPath?.props ? { ...matchedStaticPath.props } : {};
}
/**
* When given a route with the pattern `/[x]/[y]/[z]/svelte`, and a pathname `/a/b/c/svelte`,
* returns the params object: { x: "a", y: "b", z: "c" }.
*/
function getParams(route, pathname) {
	if (!route.params.length) return {};
	const hasHtmlSuffix = pathname.endsWith(".html") && !routeHasHtmlExtension(route);
	const path = hasHtmlSuffix && route.type === "page" ? pathname.slice(0, -5) : pathname;
	const allPatterns = [route, ...route.fallbackRoutes].map((r) => r.pattern);
	let paramsMatch = allPatterns.map((pattern) => pattern.exec(path)).find((x) => x);
	if (!paramsMatch && hasHtmlSuffix && route.type !== "page") {
		const strippedPath = pathname.endsWith("/index.html") ? pathname.slice(0, -11) || "/" : pathname.slice(0, -5);
		paramsMatch = allPatterns.map((pattern) => pattern.exec(strippedPath)).find((x) => x);
	}
	if (!paramsMatch) return {};
	const params = {};
	route.params.forEach((key, i) => {
		if (key.startsWith("...")) params[key.slice(3)] = paramsMatch[i + 1] ? paramsMatch[i + 1] : void 0;
		else params[key] = paramsMatch[i + 1];
	});
	return params;
}
/**
* If we have an endpoint at `src/pages/api/[slug].ts` that's prerendered, and the `slug`
* is `undefined`, throw an error as we can't generate the `/api` file and `/api` directory
* at the same time. Using something like `[slug].json.ts` instead will work.
*/
function validatePrerenderEndpointCollision(route, mod, params) {
	if (route.type === "endpoint" && mod.getStaticPaths) {
		const lastSegment = route.segments[route.segments.length - 1];
		const paramValues = Object.values(params);
		const lastParam = paramValues[paramValues.length - 1];
		if (lastSegment.length === 1 && lastSegment[0].dynamic && lastParam === void 0) throw new AstroError({
			...PrerenderDynamicEndpointPathCollide,
			message: PrerenderDynamicEndpointPathCollide.message(route.route),
			hint: PrerenderDynamicEndpointPathCollide.hint(route.component),
			location: { file: route.component }
		});
	}
}
// node_modules/@astrojs/runtime/dist/internal/core/render/slots.js
function getFunctionExpression(slot) {
	if (!slot) return;
	const expressions = slot?.expressions?.filter((e) => isRenderInstruction(e) === false || isRenderTemplateResult(e));
	if (expressions?.length !== 1) return;
	const expression = expressions[0];
	if (isRenderTemplateResult(expression)) return getFunctionExpression(expression);
	return expression;
}
var Slots = class {
	#result;
	#slots;
	#logger;
	constructor(result, slots, logger) {
		this.#result = result;
		this.#slots = slots;
		this.#logger = logger;
		if (slots) for (const key of Object.keys(slots)) {
			if (this[key] !== void 0) throw new AstroError({
				...ReservedSlotName,
				message: ReservedSlotName.message(key)
			});
			Object.defineProperty(this, key, {
				get() {
					return true;
				},
				enumerable: true
			});
		}
	}
	has(name) {
		if (!this.#slots) return false;
		return Boolean(this.#slots[name]);
	}
	async render(name, args = []) {
		if (!this.#slots || !this.has(name)) return;
		const result = this.#result;
		if (!Array.isArray(args)) this.#logger.warn(null, `Expected second parameter to be an array, received a ${typeof args}. If you're trying to pass an array as a single argument and getting unexpected results, make sure you're passing your array as an item of an array. Ex: Astro.slots.render('default', [["Hello", "World"]])`);
		else if (args.length > 0) {
			const slotValue = this.#slots[name];
			const component = typeof slotValue === "function" ? await slotValue(result) : await slotValue;
			const expression = getFunctionExpression(component);
			if (expression) {
				const slot = async () => typeof expression === "function" ? expression(...args) : expression;
				return await renderSlotToString(result, slot).then((res) => {
					return res;
				});
			}
			if (typeof component === "function") return await renderJSX(result, component(...args)).then((res) => res instanceof SlotString ? chunkToString(result, res) : res != null ? String(res) : res);
		}
		const content = await renderSlotToString(result, this.#slots[name]);
		return chunkToString(result, content);
	}
};
// node_modules/astro/dist/core/csp/runtime.js
/**
* `existingDirective` is something like `img-src 'self'`. Same as `newDirective`.
*
* Returns `undefined` if no directive has been deduped
* @param existingDirective
* @param newDirective
*/
function deduplicateDirectiveValues(existingDirective, newDirective) {
	const [directiveName, ...existingValues] = existingDirective.split(/\s+/).filter(Boolean);
	const [newDirectiveName, ...newValues] = newDirective.split(/\s+/).filter(Boolean);
	if (directiveName !== newDirectiveName) return;
	return `${directiveName} ${Array.from(/* @__PURE__ */ new Set([...existingValues, ...newValues])).join(" ")}`;
}
function pushDirective(directives, newDirective) {
	if (directives.length === 0) return [newDirective];
	const finalDirectives = [];
	let matched = false;
	for (const directive of directives) {
		if (matched) {
			finalDirectives.push(directive);
			continue;
		}
		const result = deduplicateDirectiveValues(directive, newDirective);
		if (result) {
			finalDirectives.push(result);
			matched = true;
		} else finalDirectives.push(directive);
	}
	if (!matched) finalDirectives.push(newDirective);
	return finalDirectives;
}
// node_modules/astro/dist/i18n/fallback.js
/**
* Compute fallback route for failed responses.
* Pure function - no APIContext, no Response objects, no URL objects.
*
* This function determines whether a failed request should be redirected or rewritten
* to a fallback locale based on the i18n configuration.
*/
function computeFallbackRoute(options) {
	const { pathname, responseStatus, fallback, fallbackType, locales, defaultLocale, strategy } = options;
	if (responseStatus !== 404) return { type: "none" };
	if (!fallback || Object.keys(fallback).length === 0) return { type: "none" };
	const segments = pathname.split("/");
	const urlLocale = segments.find((segment) => {
		for (const locale of locales) if (typeof locale === "string") {
			if (locale === segment) return true;
		} else if (locale.path === segment) return true;
		return false;
	});
	if (!urlLocale) return { type: "none" };
	if (!Object.keys(fallback).includes(urlLocale)) return { type: "none" };
	const pathFallbackLocale = fallback[urlLocale];
	const localeIndex = segments.indexOf(urlLocale);
	let newPathname;
	if (pathFallbackLocale === defaultLocale && strategy === "pathname-prefix-other-locales") {
		segments.splice(localeIndex, 1);
		newPathname = segments.join("/") || "/";
	} else {
		segments[localeIndex] = pathFallbackLocale;
		newPathname = segments.join("/");
	}
	return {
		type: fallbackType,
		pathname: newPathname
	};
}
// node_modules/astro/dist/i18n/router.js
/**
* Router for i18n routing strategy decisions.
* Determines whether to continue, redirect, or return 404 based on pathname and locale.
*
* This is a pure class that returns decision objects (not HTTP Responses).
* The middleware layer is responsible for converting decisions to HTTP responses.
*/
var I18nRouter = class {
	#strategy;
	#defaultLocale;
	#locales;
	#base;
	#serverIslandRoutePrefix;
	#domains;
	constructor(options) {
		this.#strategy = options.strategy;
		this.#defaultLocale = options.defaultLocale;
		this.#locales = options.locales;
		this.#base = options.base === "/" ? "/" : removeTrailingForwardSlash(options.base || "");
		this.#serverIslandRoutePrefix = `${this.#base === "/" ? "" : this.#base}${options.serverIslandRoutePrefix ?? "/_server-islands/"}`;
		this.#domains = options.domains;
	}
	/**
	* Evaluate routing strategy for a pathname.
	* Returns decision object (not HTTP Response).
	*/
	match(pathname, context) {
		if (this.shouldSkipProcessing(pathname, context)) return { type: "continue" };
		switch (this.#strategy) {
			case "manual": return { type: "continue" };
			case "pathname-prefix-always": return this.matchPrefixAlways(pathname, context);
			case "domains-prefix-always":
				if (this.localeHasntDomain(context.currentLocale, context.currentDomain)) return { type: "continue" };
				return this.matchPrefixAlways(pathname, context);
			case "pathname-prefix-other-locales": return this.matchPrefixOtherLocales(pathname, context);
			case "domains-prefix-other-locales":
				if (this.localeHasntDomain(context.currentLocale, context.currentDomain)) return { type: "continue" };
				return this.matchPrefixOtherLocales(pathname, context);
			case "pathname-prefix-always-no-redirect": return this.matchPrefixAlwaysNoRedirect(pathname, context);
			case "domains-prefix-always-no-redirect":
				if (this.localeHasntDomain(context.currentLocale, context.currentDomain)) return { type: "continue" };
				return this.matchPrefixAlwaysNoRedirect(pathname, context);
			default: return { type: "continue" };
		}
	}
	/**
	* Check if i18n processing should be skipped for this request
	*/
	shouldSkipProcessing(pathname, context) {
		for (const page of STATUS_CODE_PAGES) if (pathname.includes(page)) return true;
		if (pathname.startsWith(this.#serverIslandRoutePrefix)) return true;
		if (context.isReroute) return true;
		if (context.routeType && context.routeType !== "page" && context.routeType !== "fallback") return true;
		return false;
	}
	/**
	* Strategy: pathname-prefix-always
	* All locales must have a prefix, including the default locale.
	*/
	matchPrefixAlways(pathname, context) {
		if (pathname === this.#base + "/" || pathname === this.#base) return {
			type: "redirect",
			location: `${this.#base === "/" ? "" : this.#base}/${this.#defaultLocale}`
		};
		if (!context.allowUnprefixedPath && !pathHasLocale(pathname, this.#locales)) return { type: "notFound" };
		return { type: "continue" };
	}
	/**
	* Strategy: pathname-prefix-other-locales
	* Default locale has no prefix, other locales must have a prefix.
	*/
	matchPrefixOtherLocales(pathname, _context) {
		let pathnameContainsDefaultLocale = false;
		for (const segment of pathname.split("/")) if (normalizeTheLocale(segment) === normalizeTheLocale(this.#defaultLocale)) {
			pathnameContainsDefaultLocale = true;
			break;
		}
		if (pathnameContainsDefaultLocale) return {
			type: "notFound",
			location: pathname.replace(`/${this.#defaultLocale}`, "")
		};
		return { type: "continue" };
	}
	/**
	* Strategy: pathname-prefix-always-no-redirect
	* Like prefix-always but allows root to serve instead of redirecting
	*/
	matchPrefixAlwaysNoRedirect(pathname, context) {
		if (pathname === this.#base + "/" || pathname === this.#base) return { type: "continue" };
		if (!context.allowUnprefixedPath && !pathHasLocale(pathname, this.#locales)) return { type: "notFound" };
		return { type: "continue" };
	}
	/**
	* Check if the current locale doesn't belong to the configured domain.
	* Used for domain-based routing strategies.
	*/
	localeHasntDomain(currentLocale, currentDomain) {
		if (!this.#domains || !currentDomain) return false;
		if (!currentLocale) return false;
		const localesForDomain = this.#domains[currentDomain];
		if (!localesForDomain) return true;
		return !localesForDomain.includes(currentLocale);
	}
};
// node_modules/astro/dist/core/i18n/handler.js
/**
* Pure compile from explicit values — used by `astro:i18n`'s manual-mode
* middleware wrapper (`src/i18n/middleware.ts`), which receives the values as
* arguments rather than reading a manifest.
*/
function compileI18n(i18n, base, trailingSlash, format, serverIslandRoutePrefix) {
	return {
		config: i18n,
		base,
		trailingSlash,
		format,
		router: new I18nRouter({
			strategy: i18n.strategy,
			defaultLocale: i18n.defaultLocale,
			locales: i18n.locales,
			base,
			serverIslandRoutePrefix,
			domains: i18n.domainLookupTable ? Object.keys(i18n.domainLookupTable).reduce((acc, domain) => {
				const locale = i18n.domainLookupTable[domain];
				if (!acc[domain]) acc[domain] = [];
				acc[domain].push(locale);
				return acc;
			}, {}) : void 0
		})
	};
}
var i18nMemo = createManifestMemo((manifest) => {
	const config = manifest.i18n;
	return config && config.strategy !== "manual" ? compileI18n(config, manifest.base, manifest.trailingSlash, manifest.buildFormat, manifest.serverIslandRoutePrefix) : null;
});
/**
* The compiled i18n post-processor for a manifest, or `null` when i18n is
* unset or the routing strategy is `manual`.
*/
function getI18n(manifest) {
	return i18nMemo.get(manifest);
}
/**
* Post-processes a rendered `Response` against the compiled i18n
* configuration, as an explicit step in `handleRequest` after the middleware
* chain returns. The manual-strategy public API (`astro:i18n.middleware(...)`)
* wraps this in a middleware-shaped closure.
*/
async function finalizeI18n(compiled, state, response) {
	markFeatureUsed(state.manifest, FetchFeatures.i18n);
	const i18n = compiled.config;
	if (state.skipErrorReroute && typeof i18n.fallback === "undefined") return response;
	if (state.responseRouteType !== "page" && state.responseRouteType !== "fallback") return response;
	const url = state.url;
	const currentLocale = state.computeCurrentLocale();
	const routeData = state.routeData;
	const isPrerendered = routeData.prerender;
	const routerContext = {
		currentLocale,
		currentDomain: url.hostname,
		routeType: state.responseRouteType,
		isReroute: false,
		allowUnprefixedPath: routeData.origin === "external" && !routeData.segments?.[0]?.some((part) => part.dynamic)
	};
	const routeDecision = compiled.router.match(url.pathname, routerContext);
	switch (routeDecision.type) {
		case "redirect": {
			let location = routeDecision.location;
			if (shouldAppendForwardSlash(compiled.trailingSlash, compiled.format)) location = appendForwardSlash(location);
			return new Response(null, {
				status: routeDecision.status ?? 302,
				headers: { Location: location }
			});
		}
		case "notFound": {
			if (isPrerendered) {
				const prerenderedRes = new Response(response.body, {
					status: 404,
					headers: response.headers
				});
				state.skipErrorReroute = true;
				if (routeDecision.location) prerenderedRes.headers.set("Location", routeDecision.location);
				return prerenderedRes;
			}
			const headers = new Headers();
			if (routeDecision.location) headers.set("Location", routeDecision.location);
			return new Response(null, {
				status: 404,
				headers
			});
		}
	}
	if (i18n.fallback && i18n.fallbackType) {
		const effectiveStatus = isMissingLocalePage(state, routeData, response) ? 404 : response.status;
		const fallbackDecision = computeFallbackRoute({
			pathname: url.pathname,
			responseStatus: effectiveStatus,
			currentLocale,
			fallback: i18n.fallback,
			fallbackType: i18n.fallbackType,
			locales: i18n.locales,
			defaultLocale: i18n.defaultLocale,
			strategy: i18n.strategy,
			base: compiled.base
		});
		switch (fallbackDecision.type) {
			case "redirect": return new Response(null, {
				status: 302,
				headers: { Location: fallbackDecision.pathname + url.search }
			});
			case "rewrite": try {
				return await state.rewrite(fallbackDecision.pathname + url.search);
			} catch {
				break;
			}
		}
	}
	return response;
}
/**
* Whether the render pipeline signals that the page does not exist in the
* requested locale. Two signals exist:
*
* - the fallback sentinel (`X-Astro-Route-Type: fallback`, status 500) for
*   routes of type `fallback`;
* - an on-demand page reached through one of its `fallbackRoutes`, which
*   renders with the `302` that `getDefaultStatusCode` assigns to such
*   matches and no `Location` (#18473; the status stopped being consumed
*   in #15704). A page that took over the response (an explicit redirect or
*   status) is not a missing page and is served as is.
*/
function isMissingLocalePage(state, routeData, response) {
	if (state.responseRouteType === "fallback") return true;
	return isFallbackRouteMatch(routeData, state.pathname) && response.status === 302 && !response.headers.has("Location");
}
// node_modules/astro/dist/i18n/index.js
/**
* Returns an array of only locales, by picking the `code`
* @param locales
*/
function getAllCodes(locales) {
	const result = [];
	for (const loopLocale of locales) if (typeof loopLocale === "string") result.push(loopLocale);
	else result.push(...loopLocale.codes);
	return result;
}
// node_modules/astro/dist/i18n/utils.js
/**
* Parses the value of the `Accept-Language` header:
*
* More info: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Accept-Language
*
* Complex example: `fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7, *;q=0.5`
*
*/
function parseLocale(header) {
	if (header === "*") return [{
		locale: header,
		qualityValue: void 0
	}];
	const result = [];
	const localeValues = header.split(",").map((str) => str.trim());
	for (const localeValue of localeValues) {
		const split = localeValue.split(";").map((str) => str.trim());
		const localeName = split[0];
		const qualityValue = split[1];
		if (!split) continue;
		if (qualityValue && qualityValue.startsWith("q=")) {
			const qualityValueAsFloat = Number.parseFloat(qualityValue.slice(2));
			if (Number.isNaN(qualityValueAsFloat) || qualityValueAsFloat > 1) result.push({
				locale: localeName,
				qualityValue: void 0
			});
			else result.push({
				locale: localeName,
				qualityValue: qualityValueAsFloat
			});
		} else result.push({
			locale: localeName,
			qualityValue: void 0
		});
	}
	return result;
}
function sortAndFilterLocales(browserLocaleList, locales) {
	const normalizedLocales = getAllCodes(locales).map(normalizeTheLocale);
	return browserLocaleList.filter((browserLocale) => {
		if (browserLocale.locale !== "*") return normalizedLocales.includes(normalizeTheLocale(browserLocale.locale));
		return true;
	}).sort((a, b) => {
		const qa = a.locale === "*" ? a.qualityValue ?? 0 : a.qualityValue ?? 1;
		return (b.locale === "*" ? b.qualityValue ?? 0 : b.qualityValue ?? 1) - qa;
	});
}
/**
* Set the current locale by parsing the value passed from the `Accept-Header`.
*
* If multiple locales are present in the header, they are sorted by their quality value and the highest is selected as current locale.
*
*/
function computePreferredLocale(request, locales) {
	const acceptHeader = request.headers.get("Accept-Language");
	let result = void 0;
	if (acceptHeader) {
		const firstResult = sortAndFilterLocales(parseLocale(acceptHeader), locales).at(0);
		if (firstResult && firstResult.locale !== "*") {
			outer: for (const currentLocale of locales) if (typeof currentLocale === "string") {
				if (normalizeTheLocale(currentLocale) === normalizeTheLocale(firstResult.locale)) {
					result = currentLocale;
					break;
				}
			} else for (const currentCode of currentLocale.codes) if (normalizeTheLocale(currentCode) === normalizeTheLocale(firstResult.locale)) {
				result = currentCode;
				break outer;
			}
		}
	}
	return result;
}
function computePreferredLocaleList(request, locales) {
	const acceptHeader = request.headers.get("Accept-Language");
	let result = [];
	if (acceptHeader) {
		const browserLocaleList = sortAndFilterLocales(parseLocale(acceptHeader), locales);
		if (browserLocaleList.length === 1 && browserLocaleList.at(0).locale === "*") return getAllCodes(locales);
		else if (browserLocaleList.length > 0) {
			for (const browserLocale of browserLocaleList) for (const loopLocale of locales) if (typeof loopLocale === "string") {
				if (normalizeTheLocale(loopLocale) === normalizeTheLocale(browserLocale.locale)) result.push(loopLocale);
			} else for (const code of loopLocale.codes) if (normalizeTheLocale(code) === normalizeTheLocale(browserLocale.locale)) result.push(code);
		}
	}
	return result;
}
function computeCurrentLocale(pathname, locales, defaultLocale) {
	for (const segment of pathname.split("/").map(normalizeThePath)) for (const locale of locales) if (typeof locale === "string") {
		if (!segment.includes(locale)) continue;
		if (normalizeTheLocale(locale) === normalizeTheLocale(segment)) return locale;
	} else if (locale.path === segment) return locale.codes.at(0);
	else for (const code of locale.codes) if (normalizeTheLocale(code) === normalizeTheLocale(segment)) return code;
	for (const locale of locales) if (typeof locale === "string") {
		if (locale === defaultLocale) return locale;
	} else if (locale.path === defaultLocale) return locale.codes.at(0);
}
/**
* Check if any of the route's resolved param values match a configured locale.
* This handles dynamic routes like `[locale]` or `[...path]` where the locale
* isn't in a static segment of the route pathname.
*/
function computeCurrentLocaleFromParams(params, locales) {
	const byNormalizedCode = /* @__PURE__ */ new Map();
	const byPath = /* @__PURE__ */ new Map();
	for (const locale of locales) if (typeof locale === "string") byNormalizedCode.set(normalizeTheLocale(locale), locale);
	else {
		byPath.set(locale.path, locale.codes[0]);
		for (const code of locale.codes) byNormalizedCode.set(normalizeTheLocale(code), code);
	}
	for (const value of Object.values(params)) {
		if (!value) continue;
		const pathMatch = byPath.get(value);
		if (pathMatch) return pathMatch;
		const codeMatch = byNormalizedCode.get(normalizeTheLocale(value));
		if (codeMatch) return codeMatch;
	}
}
// node_modules/astro/dist/core/app/prepare-response.js
/**
* Appends cookies written via `Astro.cookie.set()` to the `Set-Cookie` header
* and marks the response as sent.
*
* This is a pure function with no dependencies on the app; it is shared by
* `handleRequest` and the various error handlers.
*/
function prepareResponse(response, { addCookieHeader }) {
	if (addCookieHeader) for (const setCookieHeaderValue of getSetCookiesFromResponse(response)) response.headers.append("set-cookie", setCookieHeaderValue);
	Reflect.set(response, responseSentSymbol$1, true);
}
// node_modules/astro/dist/core/pages/handler.js
var EMPTY_SLOTS = Object.freeze({});
/**
* Handles dispatch of a matched route (endpoint / redirect / page / fallback)
* at the bottom of the middleware chain. This is a pure dispatch layer — it
* renders whatever route the `FetchState` currently points to without any
* rewrite logic. Rewrites are handled upstream: `executeRewrite()` for
* `Astro.rewrite()` and `handleMiddleware` for `next(payload)`.
*
* `handlePages` is the `next` callback that `handleMiddleware` invokes at
* the end of the middleware chain. Error handlers and the container also
* use it directly for the same dispatch behavior.
*/
async function handlePages(state, ctx) {
	const { logger, streaming } = state;
	state.resetResponseMetadata();
	let response;
	const componentInstance = await state.loadComponentInstance();
	switch (state.routeData.type) {
		case "endpoint":
			response = await renderEndpoint(componentInstance, ctx, state.routeData.prerender, logger, state);
			break;
		case "page": {
			const props = await state.getProps();
			const actionApiContext = state.getActionAPIContext();
			const result = await state.createResult(componentInstance, actionApiContext);
			try {
				response = await renderPage(result, componentInstance?.default, props, state.slots ?? EMPTY_SLOTS, streaming, state.routeData);
			} catch (e) {
				result.cancelled = true;
				throw e;
			}
			state.responseRouteType = "page";
			if (isRoute404(state.routeData.route) || isRoute500(state.routeData.route)) state.skipErrorReroute = true;
			break;
		}
		case "redirect": return new Response(null, {
			status: 404,
			headers: { [ASTRO_ERROR_HEADER]: "true" }
		});
		case "fallback":
			state.responseRouteType = "fallback";
			return new Response(null, { status: 500 });
	}
	const responseCookies = getCookiesFromResponse(response);
	if (responseCookies) state.cookies.merge(responseCookies);
	state.response = response;
	return response;
}
// node_modules/astro/dist/core/routing/match.js
/** Find matching route from pathname */
function matchRoute$1(pathname, manifest) {
	if (isRoute404(pathname)) {
		const errorRoute = manifest.routes.find((route) => isRoute404(route.route));
		if (errorRoute) return errorRoute;
	}
	if (isRoute500(pathname)) {
		const errorRoute = manifest.routes.find((route) => isRoute500(route.route));
		if (errorRoute) return errorRoute;
	}
	return manifest.routes.find((route) => {
		return route.pattern.test(pathname) || route.fallbackRoutes.some((fallbackRoute) => fallbackRoute.pattern.test(pathname));
	});
}
/**
* Determines if the given route matches a 404 or 500 error page.
*
* @param {RouteData} route - The route data to check.
* @returns {boolean} `true` if the route matches a 404 or 500 error page; otherwise, `false`.
*/
function isRoute404or500(route) {
	return isRoute404(route.route) || isRoute500(route.route);
}
/**
* Determines if a given route is associated with the server island component.
*
* @param {RouteData} route - The route data object to evaluate.
* @return {boolean} Returns true if the route's component is the server island component; otherwise, false.
*/
function isRouteServerIsland(route) {
	return route.component === SERVER_ISLAND_COMPONENT;
}
// node_modules/astro/dist/core/routing/astro-designed-error-pages.js
function ensure404Route(manifest) {
	if (!manifest.routes.some((route) => isRoute404(route.route))) manifest.routes.push(DEFAULT_404_ROUTE);
	return manifest;
}
// node_modules/astro/dist/core/routing/priority.js
/**
* Comparator for sorting routes in resolution order.
*
* The routes are sorted in by the following rules in order, following the first rule that
* applies:
* - More specific routes are sorted before less specific routes. Here, "specific" means
*   the number of segments in the route, so a parent route is always sorted after its children.
*   For example, `/foo/bar` is sorted before `/foo`.
*   Index routes, originating from a file named `index.astro`, are considered to have one more
*   segment than the URL they represent.
* - Static routes are sorted before dynamic routes.
*   For example, `/foo/bar` is sorted before `/foo/[bar]`.
* - Dynamic routes with single parameters are sorted before dynamic routes with rest parameters.
*   For example, `/foo/[bar]` is sorted before `/foo/[...bar]`.
* - Prerendered routes are sorted before non-prerendered routes.
* - Endpoints are sorted before pages.
*   For example, a file `/foo.ts` is sorted before `/bar.astro`.
* - If both routes are equal regarding all previous conditions, they are sorted alphabetically.
*   For example, `/bar` is sorted before `/foo`.
*   The definition of "alphabetically" is dependent on the default locale of the running system.
*/
function routeComparator(a, b) {
	const commonLength = Math.min(a.segments.length, b.segments.length);
	for (let index = 0; index < commonLength; index++) {
		const aSegment = a.segments[index];
		const bSegment = b.segments[index];
		const aIsStatic = aSegment.every((part) => !part.dynamic && !part.spread);
		const bIsStatic = bSegment.every((part) => !part.dynamic && !part.spread);
		if (aIsStatic && bIsStatic) {
			const aContent = aSegment.map((part) => part.content).join("");
			const bContent = bSegment.map((part) => part.content).join("");
			if (aContent !== bContent) return aContent.localeCompare(bContent);
		}
		if (aIsStatic !== bIsStatic) return aIsStatic ? -1 : 1;
		const aAllDynamic = aSegment.every((part) => part.dynamic);
		if (aAllDynamic !== bSegment.every((part) => part.dynamic)) return aAllDynamic ? 1 : -1;
		const aHasSpread = aSegment.some((part) => part.spread);
		if (aHasSpread !== bSegment.some((part) => part.spread)) return aHasSpread ? 1 : -1;
	}
	const aLength = a.segments.length;
	const bLength = b.segments.length;
	if (aLength !== bLength) {
		const aEndsInRest = a.segments.at(-1)?.some((part) => part.spread);
		const bEndsInRest = b.segments.at(-1)?.some((part) => part.spread);
		if (aEndsInRest !== bEndsInRest && Math.abs(aLength - bLength) === 1) {
			if (aLength > bLength && aEndsInRest) return 1;
			if (bLength > aLength && bEndsInRest) return -1;
		}
		return aLength > bLength ? -1 : 1;
	}
	if (a.type === "endpoint" !== (b.type === "endpoint")) return a.type === "endpoint" ? -1 : 1;
	return a.route.localeCompare(b.route);
}
// node_modules/astro/dist/core/routing/router.js
/**
* Matches request pathnames against a route list with base and trailing slash rules.
*/
var Router = class {
	#routes;
	#base;
	#baseWithoutTrailingSlash;
	#buildFormat;
	#trailingSlash;
	constructor(routes, options) {
		this.#routes = [...routes].sort(routeComparator);
		this.#base = normalizeBase(options.base);
		this.#baseWithoutTrailingSlash = removeTrailingForwardSlash(this.#base);
		this.#buildFormat = options.buildFormat;
		this.#trailingSlash = options.trailingSlash;
	}
	/**
	* Match an input pathname against the route list.
	* If allowWithoutBase is true, a non-base-prefixed path is still considered.
	*/
	match(inputPathname, { allowWithoutBase = false } = {}) {
		const normalized = getRedirectForPathname(inputPathname);
		if (normalized.redirect) return {
			type: "redirect",
			location: normalized.redirect,
			status: 301
		};
		if (this.#base !== "/") {
			const baseWithSlash = `${this.#baseWithoutTrailingSlash}/`;
			if (this.#trailingSlash === "always" && (normalized.pathname === this.#baseWithoutTrailingSlash || normalized.pathname === this.#base)) return {
				type: "redirect",
				location: baseWithSlash,
				status: 301
			};
			if (this.#trailingSlash === "never" && normalized.pathname === baseWithSlash) return {
				type: "redirect",
				location: this.#baseWithoutTrailingSlash,
				status: 301
			};
		}
		const baseResult = stripBase(normalized.pathname, this.#base, this.#baseWithoutTrailingSlash, this.#trailingSlash);
		if (!baseResult) {
			if (!allowWithoutBase) return {
				type: "none",
				reason: "outside-base"
			};
		}
		let pathname = baseResult ?? normalized.pathname;
		if (this.#buildFormat === "file") pathname = normalizeFileFormatPathname(pathname);
		const route = this.#routes.find((candidate) => {
			if (candidate.pattern.test(pathname)) return true;
			return candidate.fallbackRoutes.some((fallbackRoute) => fallbackRoute.pattern.test(pathname));
		});
		if (!route) return {
			type: "none",
			reason: "no-match"
		};
		return {
			type: "match",
			route,
			params: getParams(route, pathname),
			pathname
		};
	}
	/**
	* Returns all routes that match the given pathname, in priority order.
	* Used when the first match (e.g. a prerendered route) cannot serve
	* the request and subsequent matches need to be tried.
	*/
	matchAll(inputPathname, { allowWithoutBase = false } = {}) {
		const normalized = getRedirectForPathname(inputPathname);
		if (normalized.redirect) return [];
		const baseResult = stripBase(normalized.pathname, this.#base, this.#baseWithoutTrailingSlash, this.#trailingSlash);
		if (!baseResult && !allowWithoutBase) return [];
		let pathname = baseResult ?? normalized.pathname;
		if (this.#buildFormat === "file") pathname = normalizeFileFormatPathname(pathname);
		return this.#routes.filter((candidate) => {
			if (candidate.pattern.test(pathname)) return true;
			return candidate.fallbackRoutes.some((fallbackRoute) => fallbackRoute.pattern.test(pathname));
		});
	}
};
/**
* Normalize a base path to a leading-slash form.
*/
function normalizeBase(base) {
	if (!base) return "/";
	if (base === "/") return base;
	return prependForwardSlash(base);
}
/**
* Provide a redirect target for pathnames that need correction.
* - Ensures a leading slash.
* - Collapses multiple leading slashes into a single slash redirect.
*/
function getRedirectForPathname(pathname) {
	let value = prependForwardSlash(pathname);
	if (value.startsWith("//")) return {
		pathname: value,
		redirect: `/${value.replace(/^\/+/, "")}`
	};
	return { pathname: value };
}
/**
* Strip the configured base from the pathname and account for trailing slash policies.
* Returns null if the pathname is outside the base or should be redirected elsewhere.
*/
function stripBase(pathname, base, baseWithoutTrailingSlash, trailingSlash) {
	if (base === "/") return pathname;
	const baseWithSlash = `${baseWithoutTrailingSlash}/`;
	if (pathname === baseWithoutTrailingSlash || pathname === base) return trailingSlash === "always" ? null : "/";
	if (pathname === baseWithSlash) return trailingSlash === "never" ? null : "/";
	if (pathname.startsWith(baseWithSlash)) return pathname.slice(baseWithoutTrailingSlash.length);
	return null;
}
/**
* Normalize file-format pathnames by removing .html and /index.html suffixes.
*/
function normalizeFileFormatPathname(pathname) {
	if (pathname.endsWith("/index.html")) {
		const trimmed = pathname.slice(0, -11);
		return trimmed === "" ? "/" : trimmed;
	}
	if (pathname.endsWith(".html")) {
		const trimmed = pathname.slice(0, -5);
		return trimmed === "" ? "/" : trimmed;
	}
	return pathname;
}
// node_modules/astro/dist/core/routing/route-table.js
function compileRouteTable(manifest, routes) {
	const routesList = ensure404Route({ routes });
	const router = new Router(routesList.routes, {
		base: manifest.base,
		trailingSlash: manifest.trailingSlash,
		buildFormat: manifest.buildFormat
	});
	return {
		routes: routesList.routes,
		router
	};
}
var routeTables = createManifestMemo((manifest) => compileRouteTable(manifest, (manifest.routes ?? []).map((route) => route.routeData)));
/**
* The route table for a manifest: the derived route list (with the default
* 404 ensured) and the compiled router. All route reads — matching, rewrites,
* custom-404 fallbacks, `manifestData` accessors — go through this single
* entry so dev HMR updates are visible to every consumer at once.
*/
function getRouteTable(manifest) {
	return routeTables.get(manifest);
}
/**
* Atomically replaces the route table for a manifest (dev `astro:routes-updated`).
* Runs `ensure404Route` on the new list, compiles a fresh `Router`, and swaps
* the memo entry in one step, so no consumer can observe a half-updated table.
*/
function updateRouteTable(manifest, routes) {
	routeTables.set(manifest, compileRouteTable(manifest, [...routes]));
}
/**
* Low-level route matching against the manifest routes. Returns the matched
* `RouteData` or `undefined`. Does not filter prerendered routes or check
* public assets — use the app-level match for that.
*/
function matchRoute(manifest, pathname) {
	const match = getRouteTable(manifest).router.match(pathname, { allowWithoutBase: true });
	if (match.type !== "match") return void 0;
	return match.route;
}
/**
* Returns all routes matching the given pathname, in priority order. Used when
* the first match cannot serve the request (e.g. a prerendered dynamic route
* that doesn't cover this specific path) and the caller needs to try
* subsequent matches.
*/
function matchAllRoutes(manifest, pathname) {
	return getRouteTable(manifest).router.matchAll(pathname, { allowWithoutBase: true });
}
// node_modules/astro/dist/core/cache/provider.js
var cacheProviderMemo = createAsyncManifestMemo(async (manifest) => {
	if (manifest.cacheProvider) {
		const factory = (await manifest.cacheProvider())?.default || null;
		return factory ? factory(manifest.cacheConfig?.options) : null;
	}
	return null;
});
/** Resolves the cache provider from the manifest, `null` when none. */
function getCacheProvider(manifest) {
	return cacheProviderMemo.get(manifest);
}
// node_modules/astro/dist/core/cache/runtime/utils.js
/**
* Generate default cache response headers from CacheOptions.
* Used when the provider doesn't supply its own `setHeaders()`.
*/
function defaultSetHeaders(options) {
	const headers = new Headers();
	const directives = [];
	if (options.maxAge !== void 0) directives.push(`max-age=${options.maxAge}`);
	if (options.swr !== void 0) directives.push(`stale-while-revalidate=${options.swr}`);
	if (directives.length > 0) headers.set("CDN-Cache-Control", directives.join(", "));
	if (options.tags && options.tags.length > 0) headers.set("Cache-Tag", options.tags.join(", "));
	if (options.lastModified) headers.set("Last-Modified", options.lastModified.toUTCString());
	if (options.etag) headers.set("ETag", options.etag);
	return headers;
}
function isLiveDataEntry(value) {
	return value != null && typeof value === "object" && "id" in value && "data" in value && "cacheHint" in value;
}
// node_modules/astro/dist/core/cache/runtime/cache.js
var APPLY_HEADERS = Symbol.for("astro:cache:apply");
var IS_ACTIVE = Symbol.for("astro:cache:active");
var AstroCache = class {
	#options = {};
	#tags = /* @__PURE__ */ new Set();
	#disabled = false;
	#provider;
	enabled = true;
	constructor(provider) {
		this.#provider = provider;
	}
	set(input) {
		if (input === false) {
			this.#disabled = true;
			this.#tags.clear();
			this.#options = {};
			return;
		}
		this.#disabled = false;
		let options;
		if (isLiveDataEntry(input)) {
			if (!input.cacheHint) return;
			options = input.cacheHint;
		} else options = input;
		if ("maxAge" in options && options.maxAge !== void 0) this.#options.maxAge = options.maxAge;
		if ("swr" in options && options.swr !== void 0) this.#options.swr = options.swr;
		if ("etag" in options && options.etag !== void 0) this.#options.etag = options.etag;
		if (options.lastModified !== void 0) {
			if (!this.#options.lastModified || options.lastModified > this.#options.lastModified) this.#options.lastModified = options.lastModified;
		}
		if (options.tags) for (const tag of options.tags) this.#tags.add(tag);
	}
	get tags() {
		return [...this.#tags];
	}
	/**
	* Get the current cache options (read-only snapshot).
	* Includes all accumulated options: maxAge, swr, tags, etag, lastModified.
	*/
	get options() {
		return {
			...this.#options,
			tags: this.tags
		};
	}
	async invalidate(input) {
		if (!this.#provider) throw new AstroError(CacheNotEnabled);
		let options;
		if (isLiveDataEntry(input)) options = { tags: input.cacheHint?.tags ?? [] };
		else options = input;
		return this.#provider.invalidate(options);
	}
	/** @internal */
	[APPLY_HEADERS](response, request) {
		if (this.#disabled) return;
		const finalOptions = {
			...this.#options,
			tags: this.tags
		};
		if (finalOptions.maxAge === void 0 && !finalOptions.tags?.length) return;
		const headers = this.#provider?.setHeaders?.(finalOptions, request) ?? defaultSetHeaders(finalOptions);
		for (const [key, value] of headers) response.headers.set(key, value);
		if (!response.headers.has("Cache-Control") && !response.headers.has("Expires") && (response.headers.has("Last-Modified") || response.headers.has("ETag"))) response.headers.set("Cache-Control", "no-cache");
	}
	/** @internal */
	get [IS_ACTIVE]() {
		return !this.#disabled && (this.#options.maxAge !== void 0 || this.#tags.size > 0);
	}
};
/**
* Apply cache headers to a response.
*/
function applyCacheHeaders(cache, response, request) {
	if (APPLY_HEADERS in cache) cache[APPLY_HEADERS](response, request);
}
// node_modules/astro/dist/core/cache/runtime/noop.js
/**
* A no-op cache implementation used in dev mode when cache is configured.
* The API is available so user code doesn't need conditional checks,
* but nothing is actually cached.
*/
var EMPTY_OPTIONS = Object.freeze({ tags: [] });
var NoopAstroCache = class {
	enabled = false;
	set() {}
	get tags() {
		return [];
	}
	get options() {
		return EMPTY_OPTIONS;
	}
	async invalidate() {}
};
var hasWarned = false;
/**
* A no-op cache used when cache is not configured.
* Logs a warning on first use instead of throwing, so libraries
* can call cache methods without needing try/catch.
* `invalidate()` still throws since it implies the caller
* expects purging to actually work.
*/
var DisabledAstroCache = class {
	enabled = false;
	#logger;
	constructor(logger) {
		this.#logger = logger;
	}
	#warn() {
		if (!hasWarned) {
			hasWarned = true;
			this.#logger?.warn("cache", "`cache.set()` was called but caching is not enabled. Configure a cache provider in your Astro config under `cache` to enable caching.");
		}
	}
	set() {
		this.#warn();
	}
	get tags() {
		return [];
	}
	get options() {
		return EMPTY_OPTIONS;
	}
	async invalidate() {
		throw new AstroError(CacheNotEnabled);
	}
};
// node_modules/astro/dist/core/routing/parts.js
var ROUTE_DYNAMIC_SPLIT = /\[(.+?\(.+?\)|.+?)\]/;
var ROUTE_SPREAD = /^\.{3}.+$/;
function getParts(part, file) {
	const result = [];
	part.split(ROUTE_DYNAMIC_SPLIT).map((str, i) => {
		if (!str) return;
		const dynamic = i % 2 === 1;
		const [, content] = dynamic ? /([^(]+)$/.exec(str) || [null, null] : [null, str];
		if (!content || dynamic && !/^(?:\.\.\.)?[\w$]+$/.test(content)) throw new Error(`Invalid route ${file} — parameter name must match /^[a-zA-Z0-9_$]+$/`);
		result.push({
			content,
			dynamic,
			spread: dynamic && ROUTE_SPREAD.test(content)
		});
	});
	return result;
}
// node_modules/astro/dist/core/cache/runtime/route-matching.js
/**
* Compile config-level cache route patterns into RegExps.
* The result is memoized on the pipeline — this function is only called once,
* on the first request that needs route matching.
* Returns compiled patterns sorted by Astro's standard route priority (most specific first).
*/
function compileCacheRoutes(routes, base, trailingSlash) {
	const compiled = Object.entries(routes).map(([path, options]) => {
		const segments = removeLeadingForwardSlash(path).split("/").filter(Boolean).map((s) => getParts(s, path));
		return {
			pattern: getPattern(segments, base, trailingSlash),
			options,
			segments,
			route: path
		};
	});
	compiled.sort((a, b) => routeComparator({
		segments: a.segments,
		route: a.route,
		type: "page"
	}, {
		segments: b.segments,
		route: b.route,
		type: "page"
	}));
	return compiled;
}
/**
* Called per-request to find the first matching cache rule for a given pathname.
*/
function matchCacheRoute(pathname, compiledRoutes) {
	for (const route of compiledRoutes) if (route.pattern.test(pathname)) return route.options;
	return null;
}
// node_modules/astro/dist/core/cache/handler.js
var CACHE_KEY = "cache";
/**
* Registers a cache provider on the given `FetchState`. When
* `state.resolve('cache')` is first called, the appropriate cache
* implementation is created (disabled, noop for dev, or real).
*
* Returns synchronously when cache is not configured or in dev mode.
*/
function provideCache(state) {
	const manifest = state.manifest;
	if (!manifest.cacheConfig) {
		state.provide(CACHE_KEY, { create: () => new DisabledAstroCache(state.logger) });
		return;
	}
	if (getEnvironment(manifest).runtimeMode === "development") {
		state.provide(CACHE_KEY, { create: () => new NoopAstroCache() });
		return;
	}
	return provideCacheAsync(state, manifest);
}
async function provideCacheAsync(state, manifest) {
	const cacheProvider = await getCacheProvider(manifest);
	state.provide(CACHE_KEY, { create() {
		const cache = new AstroCache(cacheProvider);
		if (manifest.cacheConfig?.routes) {
			const matched = matchCacheRoute(state.pathname, getCompiledCacheRoutes(manifest));
			if (matched) cache.set(matched);
		}
		return cache;
	} });
}
/**
* Wraps a render callback with cache provider logic. Handles both
* runtime caching (onRequest) and CDN-based providers (headers only).
*
* - When a cache provider with `onRequest` is configured, the callback
*   is wrapped so the provider can serve from cache or fall through.
* - When only CDN headers are needed, the callback runs directly and
*   cache headers are applied to the response.
* - When no cache provider is configured, the callback runs as-is.
*
* Cache headers (`CDN-Cache-Control`, `Cache-Tag`) are stripped from
* the final response after the runtime provider has read them.
*/
async function handleCache(state, next) {
	markFeatureUsed(state.manifest, FetchFeatures.cache);
	if (!state.manifest.cacheProvider) return next();
	const cache = state.resolve(CACHE_KEY);
	const cacheProvider = await getCacheProvider(state.manifest);
	if (cacheProvider?.onRequest) {
		const response = await cacheProvider.onRequest({
			request: state.request,
			url: new URL(state.request.url),
			waitUntil: state.renderOptions.waitUntil,
			logger: {
				info(msg) {
					state.logger.info("cache", msg);
				},
				warn(msg) {
					state.logger.warn("cache", msg);
				},
				error(msg) {
					state.logger.error("cache", msg);
				}
			}
		}, async () => {
			const res = await next();
			applyCacheHeaders(cache, res, state.request);
			return res;
		});
		response.headers.delete("CDN-Cache-Control");
		response.headers.delete("Cache-Tag");
		return response;
	}
	const response = await next();
	applyCacheHeaders(cache, response, state.request);
	return response;
}
var compiledCacheRoutesMemo = createManifestMemo((manifest) => manifest.cacheConfig?.routes ? compileCacheRoutes(manifest.cacheConfig.routes, manifest.base, manifest.trailingSlash) : []);
/**
* Config-level cache routes compiled from `manifest.cacheConfig`, derived
* lazily on the first cache-seeded request.
*/
function getCompiledCacheRoutes(manifest) {
	return compiledCacheRoutesMemo.get(manifest);
}
// node_modules/astro/dist/core/session/provider-disabled.js
function provideSession(state) {
	markFeatureUsed(state.manifest, FetchFeatures.sessions);
}
// node_modules/astro/dist/core/app/validate-headers.js
/**
* Parses a potentially comma-separated multi-value header (as produced by
* proxy chains) and returns the first value, trimmed of whitespace.
* Returns `undefined` when the header is absent or empty.
*/
function getFirstForwardedValue(multiValueHeader) {
	return multiValueHeader?.toString().split(",").map((e) => e.trim())[0];
}
/**
* A host is a hostname (DNS name or IPv4 address) with an optional port. Anything else,
* such as userinfo (`user@`), path, query or fragment characters, whitespace or
* percent-encoding, is not a valid `Host`/`X-Forwarded-Host` value.
*/
var HOST_RE = /^[\w-]+(?:\.[\w-]+)*(?::\d{1,5})?$/;
/**
* Returns the host only if it is a plain `hostname[:port]`, otherwise `undefined`.
*/
function sanitizeHost(host) {
	if (!host) return void 0;
	if (!HOST_RE.test(host)) return void 0;
	return host;
}
/**
* Parses a `Host`/`X-Forwarded-Host` value into its hostname and port. Returns
* `undefined` for anything that isn't a plain `hostname[:port]`.
*/
function parseHost(host) {
	const sanitized = sanitizeHost(host);
	if (!sanitized) return void 0;
	const [hostname, port] = sanitized.split(":");
	const urlString = `http://${sanitized}`;
	if (!URL.canParse(urlString)) return void 0;
	const url = new URL(urlString);
	if (url.username !== "" || url.password !== "" || url.hostname !== hostname.toLowerCase()) return;
	return {
		host: sanitized,
		hostname: url.hostname,
		port
	};
}
/**
* Whether a single entry allows this protocol, hostname and port together, using the same
* rules as image `remotePatterns` (see `matchOrigin`).
*
* - `port` is the port of the host (e.g. from `example.com:8080`).
* - `forwardedPort` is the `X-Forwarded-Port` value. It is only allowed by an entry that
*   lists it explicitly.
*/
function matchesEntry(entry, protocol, host, forwardedPort) {
	const url = {
		protocol: `${protocol}:`,
		hostname: host.hostname,
		port: host.port ?? ""
	};
	if (forwardedPort !== void 0) return Boolean(entry.port) && matchOrigin({
		...url,
		port: forwardedPort
	}, entry);
	return matchOrigin(url, entry);
}
function matchesAnyEntry(allowedDomains, protocol, host, forwardedPort) {
	return allowedDomains.some((entry) => matchesEntry(entry, protocol, host, forwardedPort));
}
/**
* Validate a host against allowedDomains.
* Returns the host only if it matches an allowed pattern; otherwise, undefined.
* This prevents SSRF attacks by ensuring the Host header is trusted.
*/
function validateHost(host, protocol, allowedDomains) {
	if (!allowedDomains || allowedDomains.length === 0) return void 0;
	const parsed = parseHost(host);
	if (!parsed) return void 0;
	return matchesAnyEntry(allowedDomains, protocol, parsed) ? parsed.host : void 0;
}
/** A protocol value such as `https`, without the trailing colon. */
var PROTOCOL_RE = /^[a-z][a-z0-9+.-]*$/i;
/**
* Validate forwarded headers (proto, host, port) against allowedDomains.
*
* Protocol, host and port are validated together against each entry, never one at a time:
* - The forwarded host is accepted if an entry allows it with the forwarded protocol, or
*   with `fallback.protocol` (the protocol the server would otherwise use).
* - The forwarded protocol is accepted only if an entry for the host in use (the accepted
*   forwarded host, or else `fallback.host`) allows it. If no entry matches that host, the
*   forwarded protocol is not trusted.
* - The forwarded port is accepted only if the entry for the host in use lists it.
*
* Returns the values to apply. Values that aren't returned must not be applied.
*
* @param fallback What the server would use without forwarded headers: the protocol of the
*   connection or platform request, and the `Host` header or request URL host.
*/
function validateForwardedHeaders(forwardedProtocol, forwardedHost, forwardedPort, allowedDomains, fallback) {
	if (!allowedDomains || allowedDomains.length === 0) return {};
	const protocol = forwardedProtocol && PROTOCOL_RE.test(forwardedProtocol) ? forwardedProtocol.toLowerCase() : void 0;
	const port = forwardedPort && /^\d{1,5}$/.test(forwardedPort) ? forwardedPort : void 0;
	const protocols = protocol ? [protocol, fallback.protocol] : [fallback.protocol];
	/**
	* Finds the first protocol that an entry allows for this host, and whether the forwarded
	* port is allowed with it. A forwarded port that isn't listed for the host is dropped
	* rather than rejecting the host.
	*/
	const resolve = (host, candidates) => {
		for (const candidate of candidates) {
			if (port !== void 0 && matchesAnyEntry(allowedDomains, candidate, host, port)) return {
				protocol: candidate,
				port
			};
			if (matchesAnyEntry(allowedDomains, candidate, host)) return {
				protocol: candidate,
				port: void 0
			};
		}
	};
	const result = {};
	const parsedForwardedHost = parseHost(forwardedHost);
	const forwardedMatch = parsedForwardedHost && resolve(parsedForwardedHost, protocols);
	if (parsedForwardedHost && forwardedMatch) {
		result.host = parsedForwardedHost.host;
		if (protocol !== void 0 && forwardedMatch.protocol === protocol) result.protocol = protocol;
		if (forwardedMatch.port !== void 0) result.port = forwardedMatch.port;
		return result;
	}
	const parsedFallbackHost = parseHost(fallback.host);
	const fallbackMatch = parsedFallbackHost && resolve(parsedFallbackHost, protocols);
	if (fallbackMatch) {
		if (protocol !== void 0 && fallbackMatch.protocol === protocol) result.protocol = protocol;
		if (fallbackMatch.port !== void 0) result.port = fallbackMatch.port;
	}
	return result;
}
// node_modules/astro/dist/core/output-filename.js
function getOutputFilename(buildFormat, name, routeData) {
	if (routeData.type === "endpoint") return name;
	if (name === "/" || name === "") return name === "" ? "index.html" : "/index.html";
	if (buildFormat === "file" || STATUS_CODE_PAGES.has(name)) return `${removeTrailingForwardSlash(name || "index")}.html`;
	if (buildFormat === "preserve" && !routeData.isIndex) return `${removeTrailingForwardSlash(name || "index")}.html`;
	return `${removeTrailingForwardSlash(name)}/index.html`;
}
// node_modules/astro/dist/core/errors/default-handler.js
/**
* The default error strategy used in production SSR. Attempts to render the
* matching error route (404.astro / 500.astro), falling back to a plain
* response with the given status. Handles prerendered error pages via
* `prerenderedErrorPageFetch`.
*
* @param streaming Whether to stream the rendered error page. When `undefined`,
*   the environment default (`defaultStreaming`) applies.
*/
async function renderDefaultError(manifest, request, { status, response: originalResponse, skipMiddleware = false, error, pathname, ...resolvedRenderOptions }, streaming) {
	const resolvedPathname = pathname ?? new FetchState(manifest, request).pathname;
	const routeTable = getRouteTable(manifest);
	const errorRouteData = matchRoute$1(getErrorRoutePath(resolvedPathname, status, routeTable.routes, manifest.i18n?.locales, manifest.trailingSlash === "always"), routeTable);
	const url = new URL(request.url);
	if (errorRouteData) {
		if (errorRouteData.prerender) {
			const allowedDomains = manifest.allowedDomains;
			const safeOrigin = validateHost(url.host, url.protocol.replace(":", ""), allowedDomains) ? url.origin : `${url.protocol}//localhost`;
			const statusURL = new URL(`${removeTrailingForwardSlash(manifest.base)}${getOutputFilename(manifest.buildFormat, errorRouteData.route, errorRouteData)}`, safeOrigin);
			if (statusURL.toString() !== request.url && resolvedRenderOptions.prerenderedErrorPageFetch) try {
				const newResponse = mergeResponses(await resolvedRenderOptions.prerenderedErrorPageFetch(statusURL.toString()), originalResponse, {
					status,
					removeContentEncodingHeaders: true
				});
				prepareResponse(newResponse, resolvedRenderOptions);
				return newResponse;
			} catch {
				const response = mergeResponses(new Response(null, { status }), originalResponse);
				prepareResponse(response, resolvedRenderOptions);
				return response;
			}
		}
		const mod = await getEnvironment(manifest).getComponentByRoute(manifest, errorRouteData);
		const errorState = new FetchState(manifest, request);
		if (streaming !== void 0) errorState.streaming = streaming;
		errorState.skipMiddleware = skipMiddleware;
		errorState.clientAddress = resolvedRenderOptions.clientAddress;
		errorState.routeData = errorRouteData;
		errorState.pathname = resolvedPathname;
		errorState.status = status;
		errorState.componentInstance = mod;
		errorState.locals = resolvedRenderOptions.locals ?? {};
		errorState.initialProps = { error };
		try {
			await provideSession(errorState);
			await provideCache(errorState);
			const response = await handleMiddleware(errorState, handlePages);
			if (rewroteToEmptyErrorResponse(skipMiddleware, errorRouteData, errorState.routeData, response)) return renderDefaultError(manifest, request, {
				...resolvedRenderOptions,
				status,
				error,
				response: originalResponse,
				skipMiddleware: true,
				pathname: resolvedPathname
			}, streaming);
			const newResponse = mergeResponses(response, originalResponse);
			prepareResponse(newResponse, resolvedRenderOptions);
			return newResponse;
		} catch {
			if (skipMiddleware === false) return renderDefaultError(manifest, request, {
				...resolvedRenderOptions,
				status,
				error,
				response: originalResponse,
				skipMiddleware: true,
				pathname: resolvedPathname
			}, streaming);
		} finally {
			await errorState.finalizeAll();
		}
	}
	const response = mergeResponses(new Response(null, { status }), originalResponse);
	prepareResponse(response, resolvedRenderOptions);
	return response;
}
function mergeResponses(newResponse, originalResponse, override) {
	let newResponseHeaders = newResponse.headers;
	if (override?.removeContentEncodingHeaders) {
		newResponseHeaders = new Headers(newResponseHeaders);
		newResponseHeaders.delete("Content-Encoding");
		newResponseHeaders.delete("Content-Length");
	}
	if (!originalResponse) {
		if (override !== void 0) return new Response(newResponse.body, {
			status: override.status,
			statusText: newResponse.statusText,
			headers: newResponseHeaders
		});
		return newResponse;
	}
	const status = override?.status ? override.status : originalResponse.status === 200 ? newResponse.status : originalResponse.status;
	try {
		originalResponse.headers.delete("Content-type");
		originalResponse.headers.delete("Content-Length");
		originalResponse.headers.delete("Transfer-Encoding");
	} catch {}
	const newHeaders = new Headers();
	const seen = /* @__PURE__ */ new Set();
	for (const [name, value] of originalResponse.headers) {
		newHeaders.append(name, value);
		seen.add(name.toLowerCase());
	}
	for (const [name, value] of newResponseHeaders) {
		const lower = name.toLowerCase();
		if (!seen.has(lower) || lower === "set-cookie") newHeaders.append(name, value);
	}
	const mergedResponse = new Response(newResponse.body, {
		status,
		statusText: status === 200 ? newResponse.statusText : originalResponse.statusText,
		headers: newHeaders
	});
	const originalCookies = getCookiesFromResponse(originalResponse);
	const newCookies = getCookiesFromResponse(newResponse);
	if (originalCookies) {
		if (newCookies) originalCookies.merge(newCookies);
		attachCookiesToResponse(mergedResponse, originalCookies);
	} else if (newCookies) attachCookiesToResponse(mergedResponse, newCookies);
	return mergedResponse;
}
// node_modules/astro/dist/core/errors/build-handler.js
/**
* The error strategy used during static build / prerendering.
*
* - For 500 errors, returns the original response if present, otherwise
*   throws so the build surfaces the underlying error to the developer.
* - For other errors (e.g. 404), delegates to `renderDefaultError` with
*   `prerenderedErrorPageFetch` cleared (the build pipeline can't fetch
*   prerendered pages the way production SSR can).
*/
async function renderBuildError(manifest, request, options) {
	if (options.status === 500) {
		if (options.response) return options.response;
		throw options.error;
	}
	return renderDefaultError(manifest, request, {
		...options,
		prerenderedErrorPageFetch: void 0
	});
}
// node_modules/astro/dist/core/errors/dev-handler.js
/**
* The dev-server error strategy. Renders custom 404/500 routes if the user
* has them, otherwise throws so Vite's dev overlay is shown. Shared between
* the Vite dev server and the non-runnable dev pipeline; only
* `shouldInjectCspMetaTags` differs between them (carried by the
* environment record's `injectCspMetaTagsOnErrorPages` static).
*/
async function renderDevError(manifest, request, { skipMiddleware = false, error, status, response: _response, pathname, ...resolvedRenderOptions }, { shouldInjectCspMetaTags }) {
	if (isAstroError(error) && [MiddlewareNoDataOrNextCalled.name, MiddlewareNotAResponse.name].includes(error.name)) throw error;
	const resolvedPathname = pathname ?? new FetchState(manifest, request).pathname;
	const renderRoute = async (routeData) => {
		try {
			const preloadedComponent = await getEnvironment(manifest).getComponentByRoute(manifest, routeData);
			const errorState = new FetchState(manifest, request);
			errorState.skipMiddleware = skipMiddleware;
			errorState.clientAddress = resolvedRenderOptions.clientAddress;
			errorState.shouldInjectCspMetaTags = shouldInjectCspMetaTags ? !!manifest.csp : false;
			errorState.routeData = routeData;
			errorState.pathname = resolvedPathname;
			errorState.status = status;
			errorState.componentInstance = preloadedComponent;
			errorState.locals = resolvedRenderOptions.locals ?? {};
			errorState.initialProps = { error };
			await provideCache(errorState);
			const response = await handleMiddleware(errorState, handlePages);
			if (rewroteToEmptyErrorResponse(skipMiddleware, routeData, errorState.routeData, response)) return renderDevError(manifest, request, {
				...resolvedRenderOptions,
				status,
				error,
				skipMiddleware: true,
				pathname: resolvedPathname
			}, { shouldInjectCspMetaTags });
			if (error) getLogger(manifest).error("router", error.stack || error.message);
			return response;
		} catch (_err) {
			if (skipMiddleware === false) return renderDevError(manifest, request, {
				...resolvedRenderOptions,
				status: 500,
				skipMiddleware: true,
				error: _err,
				pathname: resolvedPathname
			}, { shouldInjectCspMetaTags });
			throw _err;
		}
	};
	if (status === 404) {
		const custom404 = getCustom404Route(getRouteTable(manifest));
		if (custom404) return renderRoute(custom404);
	}
	const custom500 = getCustom500Route(getRouteTable(manifest));
	if (!custom500) throw error;
	else return renderRoute(custom500);
}
// node_modules/astro/dist/core/errors/handler.js
/**
* Renders the error page (404.astro / 500.astro or a plain response) for a
* request, dispatching to the strategy the manifest's environment selects:
* production/container default, dev (overlay + custom error routes, with or
* without CSP meta-tag injection), or build (500s throw so the build fails).
*
* @param streaming The app's streaming flag for the production default
*   strategy. When `undefined`, the environment default applies.
*/
function renderErrorPage(manifest, request, options, streaming) {
	const env = getEnvironment(manifest);
	switch (env.errorStrategy) {
		case "dev": return renderDevError(manifest, request, options, { shouldInjectCspMetaTags: env.injectCspMetaTagsOnErrorPages });
		case "build": return renderBuildError(manifest, request, options);
		case "default": return renderDefaultError(manifest, request, options, streaming);
	}
}
/**
* Dispatches an internal error render for a request flowing through the
* handler chain: through the facade's late-bound `renderError` hook when the
* state was built by `BaseApp.render`'s fast path (preserving instance
* overrides/reassignments, e.g. cloudflare's prerender-error propagation),
* else through the environment's strategy via {@link renderErrorPage}.
*/
function renderErrorFromState(state, request, options) {
	if (state.renderError) return state.renderError(request, options);
	return renderErrorPage(state.manifest, request, options);
}
/**
* Whether a middleware rewrite (`ctx.rewrite()` / `next(payload)`) issued while
* rendering the error page dead-ended in another empty reroutable (404/500)
* response. The rewrite swaps the state's routeData away from the error route,
* so returning that render as-is would produce a blank page; the error handler
* should instead retry rendering the error page without middleware.
*
* @param skipMiddleware Whether middleware was already skipped for this render.
* @param errorRouteData The error route matched before middleware ran.
* @param renderedRouteData The route data on the state after middleware ran.
* @param response The response produced by the middleware-driven render.
*/
function rewroteToEmptyErrorResponse(skipMiddleware, errorRouteData, renderedRouteData, response) {
	return skipMiddleware === false && renderedRouteData !== errorRouteData && response.body === null && REROUTABLE_STATUS_CODES.includes(response.status);
}
// node_modules/astro/dist/core/middleware/callMiddleware.js
/**
* Utility function that is in charge of calling the middleware.
*
* It accepts a `R` generic, which usually is the `Response` returned.
* It is a generic because endpoints can return a different payload.
*
* When calling a middleware, we provide a `next` function, this function might or
* might not be called.
*
* A middleware, to behave correctly, can:
* - return a `Response`;
* - call `next`;
*
* Failing doing so will result an error. A middleware can call `next` and do not return a
* response. A middleware cannot call `next` and return a new `Response` from scratch (maybe with a redirect).
*
* ```js
* const onRequest = async (context, next) => {
*   const response = await next(context);
*   return response;
* }
* ```
*
* ```js
* const onRequest = async (context, next) => {
*   context.locals = "foo";
*   next();
* }
* ```
*
* @param onRequest The function called which accepts a `context` and a `resolve` function
* @param apiContext The API context
* @param responseFunction A callback function that should return a promise with the response
*/
async function callMiddleware(onRequest, apiContext, responseFunction) {
	let nextCalled = false;
	let responseFunctionPromise = void 0;
	const next = async (payload) => {
		nextCalled = true;
		responseFunctionPromise = responseFunction(apiContext, payload);
		return responseFunctionPromise;
	};
	const middlewarePromise = onRequest(apiContext, next);
	return await Promise.resolve(middlewarePromise).then(async (value) => {
		if (nextCalled) {
			/**
			* Then we check if a value is returned. If so, we need to return the value returned by the
			* middleware.
			* e.g.
			* ```js
			* 	const response = await next();
			* 	const new Response(null, { status: 500, headers: response.headers });
			* ```
			*/
			if (typeof value !== "undefined") {
				if (value instanceof Response === false) throw new AstroError(MiddlewareNotAResponse);
				return value;
			} else 
			/**
			* Here we handle the case where `next` was called and returned nothing.
			*/
			if (responseFunctionPromise) return responseFunctionPromise;
			else throw new AstroError(MiddlewareNotAResponse);
		} else if (typeof value === "undefined")
 /**
		* There might be cases where `next` isn't called and the middleware **must** return
		* something.
		*
		* If not thing is returned, then we raise an Astro error.
		*/
		throw new AstroError(MiddlewareNoDataOrNextCalled);
		else if (value instanceof Response === false) throw new AstroError(MiddlewareNotAResponse);
		else return value;
	});
}
// node_modules/astro/dist/core/middleware/sequence.js
/**
*
* It accepts one or more middleware handlers and makes sure that they are run in sequence.
*/
function sequence(...handlers) {
	const filtered = handlers.filter((h) => !!h);
	const length = filtered.length;
	if (!length) return defineMiddleware((_context, next) => {
		return next();
	});
	return defineMiddleware((context, next) => {
		/**
		* This variable is used to carry the rerouting payload across middleware functions.
		*/
		let carriedPayload = void 0;
		return applyHandle(0, context);
		function applyHandle(i, handleContext) {
			return (0, filtered[i])(handleContext, async (payload) => {
				if (i < length - 1) {
					if (payload) {
						const oldPathname = handleContext.url.pathname;
						const state = Reflect.get(handleContext, fetchStateSymbol);
						if (!state) throw new Error("FetchState not found on APIContext. `next(payload)` rewrites require a context created through Astro's request pipeline.");
						const manifest = state.manifest;
						const { routeData, pathname } = await getEnvironment(manifest).tryRewrite(manifest, payload, handleContext.request);
						let newRequest;
						if (payload instanceof Request) newRequest = payload;
						else {
							const request = handleContext.request.method === "GET" || handleContext.request.method === "HEAD" ? handleContext.request : handleContext.request.clone();
							newRequest = copyRequest(payload instanceof URL ? payload : new URL(payload, handleContext.url.origin), request, false, state.logger, routeData.route);
						}
						if (manifest.serverLike === true && handleContext.isPrerendered === false && routeData.prerender === true) throw new AstroError({
							...ForbiddenRewrite,
							message: ForbiddenRewrite.message(handleContext.url.pathname, pathname, routeData.component),
							hint: ForbiddenRewrite.hint(routeData.component)
						});
						carriedPayload = payload;
						handleContext.request = newRequest;
						handleContext.url = new URL(newRequest.url);
						handleContext.params = getParams(routeData, pathname);
						handleContext.routePattern = routeData.route;
						setOriginPathname(handleContext.request, oldPathname, manifest.trailingSlash, manifest.buildFormat);
					}
					return applyHandle(i + 1, handleContext);
				} else return next(payload ?? carriedPayload);
			});
		}
	});
}
// node_modules/astro/dist/core/middleware/load.js
var resolvedMiddleware = /* @__PURE__ */ new WeakMap();
var middlewareMemo = createAsyncManifestMemo(async (manifest) => {
	let handler;
	if (manifest.middleware) {
		const internalMiddlewares = [(await manifest.middleware()).onRequest ?? NOOP_MIDDLEWARE_FN];
		if (manifest.checkOrigin) internalMiddlewares.unshift(createOriginCheckMiddleware());
		handler = sequence(...internalMiddlewares);
	} else handler = NOOP_MIDDLEWARE_FN;
	resolvedMiddleware.set(manifest, handler);
	return handler;
});
/**
* Resolves the middleware from the manifest and returns the `onRequest`
* function (prefixed with the origin-check middleware when configured). If
* `onRequest` isn't there, it returns a no-op function.
*/
function getMiddleware(manifest) {
	return middlewareMemo.get(manifest);
}
// node_modules/astro/dist/core/middleware/astro-middleware.js
/**
* Runs Astro's middleware chain (origin check + user `onRequest`) for a
* single render, reading the composed middleware from the manifest and
* per-request data (componentInstance, slots, props, API contexts) off the
* supplied `FetchState`. The actual route dispatch (endpoint / redirect /
* page / fallback) is supplied by the caller as `renderRouteCallback` —
* typically `handlePages`.
*/
async function handleMiddleware(state, renderRouteCallback) {
	markFeatureUsed(state.manifest, FetchFeatures.middleware);
	await state.getProps();
	const apiContext = state.getAPIContext();
	state.counter++;
	if (state.counter === 4) return new Response("Loop Detected", {
		status: 508,
		statusText: "Astro detected a loop where you tried to call the rewriting logic more than four times."
	});
	const next = async (ctx, payload) => {
		if (payload) {
			state.logger.debug("router", "Called rewriting to:", payload);
			applyRewriteToState(state, payload, await getEnvironment(state.manifest).tryRewrite(state.manifest, payload, state.request));
		}
		return renderRouteCallback(state, ctx);
	};
	let response;
	if (state.skipMiddleware) response = await next(apiContext);
	else response = await callMiddleware(sequence(await getMiddleware(state.manifest)), apiContext, next);
	attachCookiesToResponse(response, state.cookies);
	state.response = response;
	return response;
}
// node_modules/astro/dist/core/util/normalized-url.js
/**
* Creates a normalized URL from a request URL string.
* Decodes and validates the pathname, collapses duplicate slashes.
*/
function createNormalizedUrl(requestUrl) {
	return normalizeUrl(new URL(requestUrl));
}
/**
* Assigns `url.pathname` only when the value differs.
* The setter re-parses the whole URL, so a no-op write is still expensive.
*/
function setPathname(url, pathname) {
	if (url.pathname !== pathname) url.pathname = pathname;
}
/**
* Normalizes an already-parsed URL in place: decodes and validates the
* pathname, collapses duplicate slashes. Returns the same URL object.
*
* Collapse runs after the decode is written back: the pathname setter
* rewrites `\` to `/`, so a decoded backslash only becomes `//` once assigned.
*/
function normalizeUrl(url) {
	try {
		setPathname(url, validateAndDecodePathname(url.pathname));
	} catch {
		try {
			setPathname(url, decodeURI(url.pathname));
		} catch {}
	}
	setPathname(url, collapseDuplicateSlashes(url.pathname));
	return url;
}
// node_modules/astro/dist/core/rewrites/handler.js
/**
* Validates and applies a rewrite target to the given `FetchState`.
*
* - Validates that SSR→prerender rewrites are not attempted (except
*   for i18n fallback routes).
* - Mutates `state` to reflect the new route: request, URL, cookies,
*   params, pathname, component instance, etc.
* - Invalidates cached API contexts so they're re-derived from the
*   new route.
*
* Called by both `executeRewrite()` (user-triggered `Astro.rewrite`)
* and `handleMiddleware` (middleware `next(payload)`).
*/
function applyRewriteToState(state, payload, { routeData, componentInstance, newUrl, pathname }, { mergeCookies = false } = {}) {
	const oldPathname = state.pathname;
	const isI18nFallback = routeData.fallbackRoutes && routeData.fallbackRoutes.length > 0;
	if (state.manifest.serverLike && !state.routeData.prerender && routeData.prerender && !isI18nFallback) throw new AstroError({
		...ForbiddenRewrite,
		message: ForbiddenRewrite.message(state.pathname, pathname, routeData.component),
		hint: ForbiddenRewrite.hint(routeData.component)
	});
	state.routeData = routeData;
	state.componentInstance = componentInstance;
	if (payload instanceof Request) state.request = payload;
	else state.request = copyRequest(newUrl, state.request, routeData.prerender, state.logger, state.routeData.route);
	state.url = createNormalizedUrl(state.request.url);
	if (mergeCookies) {
		const newCookies = new AstroCookies(state.request, state.logger);
		if (state.cookies) newCookies.merge(state.cookies);
		state.cookies = newCookies;
	}
	state.params = getParams(routeData, pathname);
	state.pathname = pathname;
	state.isRewriting = true;
	state.status = 200;
	setOriginPathname(state.request, oldPathname, state.manifest.trailingSlash, state.manifest.buildFormat);
	state.invalidateContexts();
}
/**
* Executes a user-triggered rewrite (`Astro.rewrite(...)` /
* `ctx.rewrite(...)`) against a `FetchState`. Resolves the rewrite
* target via the environment's `tryRewrite`, validates it, mutates the
* `FetchState` to reflect the new route, and re-runs the middleware
* and page dispatch to produce the new response.
*/
async function executeRewrite(state, payload) {
	state.logger.debug("router", "Calling rewrite: ", payload);
	applyRewriteToState(state, payload, await getEnvironment(state.manifest).tryRewrite(state.manifest, payload, state.request), { mergeCookies: true });
	state.resetRenderResult();
	return handleMiddleware(state, handlePages);
}
// node_modules/astro/dist/core/i18n/domain.js
/**
* For domain-based i18n routing strategies, derives the locale-prefixed
* pathname from the request's `Host` header rather than its URL. For example,
* a request for `/foo` served from `https://example.fr` resolves to `/fr/foo`.
*
* Returns `undefined` when the strategy isn't domain-based or the host isn't
* mapped to a locale — in which case normal pathname routing applies.
*
*/
function computePathnameFromDomain(request, url, i18n, base, trailingSlash, allowedDomains, logger, pathnameFromRequest) {
	let pathname = void 0;
	if (i18n && (i18n.strategy === "domains-prefix-always" || i18n.strategy === "domains-prefix-other-locales" || i18n.strategy === "domains-prefix-always-no-redirect")) {
		const requestHost = request.headers.get("Host") ?? void 0;
		const validated = validateForwardedHeaders(getFirstForwardedValue(request.headers.get("X-Forwarded-Proto") ?? void 0), getFirstForwardedValue(request.headers.get("X-Forwarded-Host") ?? void 0), getFirstForwardedValue(request.headers.get("X-Forwarded-Port") ?? void 0), allowedDomains, {
			protocol: url.protocol.slice(0, -1),
			host: requestHost ?? url.host
		});
		const protocol = validated.protocol ? `${validated.protocol}:` : url.protocol;
		const validatedRequestHost = allowedDomains?.length ? validateHost(requestHost, protocol.slice(0, -1), allowedDomains) : requestHost;
		const host = validated.host ?? validatedRequestHost;
		if (host && protocol) try {
			let locale;
			const hostAsUrl = new URL(`${protocol}//${host}`);
			if (hostAsUrl.username || hostAsUrl.password) return;
			hostAsUrl.port = "";
			for (const [domainKey, localeValue] of Object.entries(i18n.domainLookupTable)) {
				const domainKeyAsUrl = new URL(domainKey);
				if (hostAsUrl.host === domainKeyAsUrl.host && hostAsUrl.protocol === domainKeyAsUrl.protocol) {
					locale = localeValue;
					break;
				}
			}
			if (locale) {
				const requestPathname = pathnameFromRequest ?? stripRequestBase(url.pathname, base);
				pathname = prependForwardSlash(joinPaths(normalizeTheLocale(locale), requestPathname));
				if (trailingSlash === "always") pathname = appendForwardSlash(pathname);
				else if (trailingSlash === "never") pathname = removeTrailingForwardSlash(pathname);
				else if (url.pathname.endsWith("/")) pathname = appendForwardSlash(pathname);
			}
		} catch (e) {
			logger.error("router", `Astro tried to parse ${protocol}//${host} as an URL, but it threw a parsing error. Check the X-Forwarded-Host and X-Forwarded-Proto headers.`);
			logger.error("router", `Error: ${e}`);
		}
	}
	return pathname;
}
// node_modules/astro/dist/core/manifest/derived.js
var sites = createManifestMemo((manifest) => manifest.site ? new URL(manifest.site) : void 0);
/** The manifest's `site` as a `URL` (used for `Astro.site`). */
function getSite(manifest) {
	return sites.get(manifest);
}
// node_modules/astro/dist/core/server-islands/mappings.js
/**
* The server-island mappings for a manifest. Deliberately NOT memoized: the
* manifest thunk is a module import, which is cheap.
*/
async function getServerIslands(manifest) {
	if (manifest.serverIslandMappings) return manifest.serverIslandMappings();
	return {
		serverIslandMap: /* @__PURE__ */ new Map(),
		serverIslandNameMap: /* @__PURE__ */ new Map()
	};
}
// node_modules/astro/dist/core/fetch/fetch-state.js
var slotValuesSymbol = Symbol("astro.slotValues");
/** Captures the body of each `<script>` element in an HTML string. */
var INLINE_SCRIPT_RE = /<script\b[^>]*>([\s\S]*?)<\/script>/g;
/**
* Retrieves the `FetchState` stashed on an `APIContext` by
* `FetchState.getAPIContext()`. Throws if not found — this indicates
* the context was not created through Astro's request pipeline.
*/
function getFetchStateFromAPIContext(context) {
	const state = context[fetchStateSymbol];
	if (!state) throw new Error("FetchState not found on APIContext. This is an internal error — the context was not created through Astro's request pipeline.");
	return state;
}
/**
* External `<link href>` / `<script src>` entries are stored with empty
* `children`. Hashing that empty string puts the SHA of `''` in CSP and
* disables `'unsafe-inline'` for that directive.
*/
function isInlineCspHeadContent(element) {
	if (!element.children) return false;
	const props = element.props ?? {};
	return props.href == null && props.src == null;
}
/**
* Holds per-request state as it flows through the handler pipeline.
*
* **This class is user-facing** via `astro/fetch` and `astro/hono`.
* The {@link AstroFetchState} interface defines the stable public
* surface. Members not on that interface are internal and
* may change without notice.
*
* Performance note: fields on this class are plain properties — ES
* private fields (`#foo`) have a non-zero per-access cost in V8
* which is measurable on the hot render path, so `#` is used only
* for rarely-accessed memoized caches and Maps.
*/
var FetchState = class {
	/** The manifest — the single ambient source of static, build-time data. */
	manifest;
	/** The manifest's identity-stable logger, captured once at construction. */
	logger;
	/**
	* Whether page renders stream. From the facade hooks on the fast path,
	* else the environment's default.
	*/
	streaming;
	/**
	* Internal facade hook: late-bound `app.renderError` dispatch. Undefined on
	* bare and custom-handler paths — those fall through to the environment's
	* error strategy (`renderErrorPage`).
	*/
	renderError;
	/**
	* Internal facade hook: late-bound `app.logThisRequest` dispatch. Undefined
	* on bare and custom-handler paths — those fall through to the
	* environment's `logRequest` behavior.
	*/
	logRequest;
	/**
	* The request to render. Mutated during rewrites so subsequent renders
	* see the rewritten URL.
	*/
	request;
	routeData;
	/**
	* The pathname to use for routing and rendering. Starts out as the raw,
	* base-stripped, decoded pathname from the request. May be further
	* normalized by `handleRequest` after routeData is known (in dev, when
	* the matched route has no `.html` extension, `.html` / `/index.html`
	* suffixes are stripped).
	*/
	pathname;
	/** Resolved render options (addCookieHeader, clientAddress, locals, etc.). */
	renderOptions;
	/** When the request started, used to log duration. */
	timeStart;
	/**
	* The route's loaded component module. Set before middleware runs; may
	* be swapped during in-flight rewrites from inside the middleware chain.
	*/
	componentInstance;
	/**
	* Slot overrides supplied by the container API. `undefined` for HTTP
	* requests — `PagesHandler` coalesces to `{}` on read so we don't
	* allocate an empty object per request.
	*/
	slots;
	/**
	* The `Response` produced by handlers, if any. Set after page
	* rendering or middleware completes.
	*/
	response;
	/** Explicitly assigned status; `undefined` until a caller sets one. */
	#status;
	/**
	* Default HTTP status for the rendered response. Callers override
	* before rendering runs (e.g. `handleRequest` sets this from
	* `BaseApp.getDefaultStatusCode`; error handlers set `404` / `500`).
	* Reads `200` until assigned.
	*/
	get status() {
		return this.#status ?? 200;
	}
	set status(value) {
		this.#status = value;
	}
	/**
	* Sets `status` from the matched route (see `getDefaultStatusCode`)
	* unless a caller already assigned one.
	*/
	applyDefaultStatus() {
		if (this.#status === void 0 && this.routeData) this.#status = getDefaultStatusCode(this.manifest, this.routeData, this.pathname);
	}
	/** Whether user middleware should be skipped for this request. */
	skipMiddleware = false;
	/**
	* Set to `true` when the request path was encoded too many times to fully
	* decode, or is not valid percent-encoded UTF-8 (see
	* {@link validateAndDecodePathname}). These requests are rejected with a
	* `400` before middleware or routing run.
	*/
	invalidEncoding = false;
	/** A flag that tells the render content if the rewriting was triggered. */
	isRewriting = false;
	/** A safety net in case of loops (rewrite counter). */
	counter = 0;
	/** Cookies for this request. Created lazily on first access. */
	cookies;
	/** Route params derived from routeData + pathname. Computed lazily. */
	#params;
	get params() {
		if (!this.#params && this.routeData) this.#params = getParams(this.routeData, this.pathname);
		return this.#params;
	}
	set params(value) {
		this.#params = value;
	}
	/** Normalized URL for this request. */
	url;
	/** Client address for this request. */
	clientAddress;
	/** Whether this is a partial render (container API). */
	partial;
	/** Internal metadata about the current response route type. */
	responseRouteType;
	/** Internal flag to prevent rerouting this response to an error page. */
	skipErrorReroute = false;
	/** Whether to inject CSP meta tags. */
	shouldInjectCspMetaTags;
	/** Request-scoped locals object, shared with user middleware. */
	locals = {};
	/**
	* Memoized `props` (see `getProps`). `null` means "not yet computed"
	* — using `null` (rather than `undefined`) keeps the hidden class
	* stable and distinct from a valid-but-empty result.
	*/
	props = null;
	/** Memoized `ActionAPIContext` (see `getActionAPIContext`). */
	actionApiContext = null;
	/** Memoized `APIContext` (see `getAPIContext`). */
	apiContext = null;
	/** Registered context providers keyed by name. Lazy-initialized on first provide(). */
	#providers;
	/** Cached values from resolved providers. Lazy-initialized on first resolve(). */
	#providersResolvedValues;
	/** Cached promise for lazy component instance loading. */
	#componentInstancePromise;
	/** SSR result for the current page render. */
	result;
	/**
	* CSP operations called before the SSR result exists (e.g. from middleware before
	* `next()`). They are replayed on every result created by `createResult`.
	*/
	#pendingCspOperations = [];
	/** Initial props (from container/error handler). */
	initialProps = {};
	/** Memoized Astro page partial. */
	#astroPagePartial;
	/**
	* Locale-prefixed pathname derived from the Host header for domain-based
	* i18n routing (e.g. `/en/boats/1/foo`), or `undefined` when the request
	* isn't served from a locale-mapped domain. When set, `this.pathname` is
	* derived from it so locale/param resolution match the route pattern.
	*/
	#domainPathname;
	/** Memoized current locale. */
	#currentLocale;
	/** Memoized preferred locale. */
	#preferredLocale;
	/** Memoized preferred locale list. */
	#preferredLocaleList;
	constructor(manifest, request, options, hooks) {
		this.manifest = manifest;
		this.logger = getLogger(manifest);
		this.streaming = hooks?.streaming ?? getEnvironment(manifest).defaultStreaming(manifest);
		this.renderError = hooks?.renderError;
		this.logRequest = hooks?.logRequest;
		this.request = request;
		options ??= getRenderOptions(request);
		this.routeData = options?.routeData;
		const self = this;
		this.renderOptions = {
			...options ?? {
				addCookieHeader: false,
				clientAddress: void 0,
				prerenderedErrorPageFetch: fetch,
				routeData: void 0,
				waitUntil: void 0
			},
			get locals() {
				return self.locals;
			}
		};
		this.componentInstance = void 0;
		this.slots = void 0;
		const url = new URL(request.url);
		const publicPathname = this.#normalizePathname(url.pathname);
		const pathname = this.#computePathname(publicPathname);
		setPathname(url, publicPathname);
		setPathname(url, collapseDuplicateSlashes(url.pathname));
		const domainPathname = computePathnameFromDomain(request, url, manifest.i18n, manifest.base, manifest.trailingSlash, manifest.allowedDomains, this.logger, pathname);
		if (domainPathname) {
			this.#domainPathname = domainPathname;
			this.pathname = domainPathname;
		} else this.pathname = pathname;
		this.timeStart = performance.now();
		this.clientAddress = options?.clientAddress;
		this.locals = options?.locals ?? {};
		this.url = url;
		this.cookies = new AstroCookies(request, this.logger);
		if (manifest.allowedDomains && manifest.allowedDomains.length > 0 && !this.routeData?.prerender) this.#applyForwardedHeaders();
		if (!Reflect.get(this.request, originPathnameSymbol)) setOriginPathname(this.request, this.pathname, manifest.trailingSlash, manifest.buildFormat);
		this.#resolveRouteData();
	}
	/**
	* Triggers a rewrite. Delegates to the rewrites handler module.
	*/
	rewrite(payload) {
		return executeRewrite(this, payload);
	}
	/**
	* Creates the SSR result for the current page render.
	*/
	async createResult(mod, ctx) {
		const manifest = this.manifest;
		const env = getEnvironment(manifest);
		const { clientDirectives, inlinedScripts, compressHTML } = manifest;
		const renderers = env.getRenderers(manifest);
		const resolve = (specifier) => env.resolve(manifest, specifier);
		const routeData = this.routeData;
		const { links, scripts, styles } = await env.headElements(manifest, routeData);
		const extraStyleHashes = [];
		const extraScriptHashes = [];
		const shouldInjectCspMetaTags = this.shouldInjectCspMetaTags ?? manifest.shouldInjectCspMetaTags;
		const cspAlgorithm = manifest.csp?.algorithm ?? "SHA-256";
		if (shouldInjectCspMetaTags) {
			for (const style of styles) {
				if (!isInlineCspHeadContent(style)) continue;
				extraStyleHashes.push(await generateCspDigest(style.children, cspAlgorithm));
			}
			for (const script of scripts) {
				if (!isInlineCspHeadContent(script)) continue;
				extraScriptHashes.push(await generateCspDigest(script.children, cspAlgorithm));
			}
			for (const renderer of renderers) {
				const hydrationScript = renderer.ssr.renderHydrationScript?.();
				if (!hydrationScript) continue;
				for (const [, content] of hydrationScript.matchAll(INLINE_SCRIPT_RE)) if (content) extraScriptHashes.push(await generateCspDigest(content, cspAlgorithm));
			}
		}
		const componentMetadata = await env.componentMetadata(manifest, routeData) ?? manifest.componentMetadata;
		const headers = new Headers({ "Content-Type": "text/html" });
		const partial = typeof this.partial === "boolean" ? this.partial : Boolean(mod.partial);
		const actionResult = hasActionPayload(this.locals) ? deserializeActionResult(this.locals._actionPayload.actionResult) : void 0;
		const status = this.status;
		const response = {
			status: actionResult?.error ? actionResult?.error.status : status,
			statusText: actionResult?.error ? actionResult?.error.type : "OK",
			get headers() {
				return headers;
			},
			set headers(_) {
				throw new AstroError(AstroResponseHeadersReassigned);
			}
		};
		const state = this;
		const result = {
			base: manifest.base,
			serverIslandRoutePrefix: manifest.serverIslandRoutePrefix,
			userAssetsBase: manifest.userAssetsBase,
			cancelled: false,
			clientDirectives,
			inlinedScripts,
			componentMetadata,
			compressHTML,
			cookies: this.cookies,
			createAstro: (props, slots) => state.createAstro(result, props, slots, ctx),
			links,
			params: this.params,
			partial,
			pathname: this.pathname,
			logger: env.logsStreamErrors ? astroToRuntimeLogger(this.logger) : void 0,
			renderers,
			resolve,
			response,
			request: this.request,
			scripts,
			styles,
			actionResult,
			async getServerIslandNameMap() {
				return (await getServerIslands(manifest)).serverIslandNameMap ?? /* @__PURE__ */ new Map();
			},
			key: manifest.key,
			trailingSlash: manifest.trailingSlash,
			_metadata: {
				hasHydrationScript: false,
				rendererSpecificHydrationScripts: /* @__PURE__ */ new Set(),
				hasRenderedHead: false,
				renderedScripts: /* @__PURE__ */ new Set(),
				hasDirectives: /* @__PURE__ */ new Set(),
				hasRenderedServerIslandRuntime: false,
				headInTree: false,
				extraHead: [],
				extraStyleHashes,
				extraScriptHashes,
				propagators: /* @__PURE__ */ new Set(),
				routeHasPropagation: false,
				pendingSlotEvaluations: [],
				templateDepth: 0
			},
			cspDestination: manifest.csp?.cspDestination ?? (routeData.prerender ? "meta" : "header"),
			shouldInjectCspMetaTags,
			cspAlgorithm,
			directives: manifest.csp?.directives ? [...manifest.csp.directives] : [],
			scriptHashes: manifest.csp?.scriptHashes ? [...manifest.csp.scriptHashes] : [],
			scriptResources: manifest.csp?.scriptResources ? [...manifest.csp.scriptResources] : [],
			styleHashes: manifest.csp?.styleHashes ? [...manifest.csp.styleHashes] : [],
			styleResources: manifest.csp?.styleResources ? [...manifest.csp.styleResources] : [],
			isStrictDynamic: manifest.csp?.isStrictDynamic ?? false,
			scriptDirective: {
				resources: manifest.csp?.scriptDirective ? [...manifest.csp.scriptDirective.resources] : [],
				hashes: manifest.csp?.scriptDirective ? [...manifest.csp.scriptDirective.hashes] : [],
				strictDynamic: manifest.csp?.scriptDirective?.strictDynamic ?? false
			},
			styleDirective: {
				resources: manifest.csp?.styleDirective ? [...manifest.csp.styleDirective.resources] : [],
				hashes: manifest.csp?.styleDirective ? [...manifest.csp.styleDirective.hashes] : []
			},
			speculationRulesContent: manifest.csp?.speculationRulesContent,
			importMapContent: manifest.csp?.importMapContent,
			internalFetchHeaders: manifest.internalFetchHeaders
		};
		for (const operation of this.#pendingCspOperations) operation(result);
		this.result = result;
		return result;
	}
	/**
	* Creates the Astro global object for a component render.
	*/
	createAstro(result, props, slotValues, apiContext) {
		let astroPagePartial;
		if (this.isRewriting) this.#astroPagePartial = this.createAstroPagePartial(result, apiContext);
		this.#astroPagePartial ??= this.createAstroPagePartial(result, apiContext);
		astroPagePartial = this.#astroPagePartial;
		const Astro = Object.create(astroPagePartial);
		Astro.props = props;
		Astro.self = null;
		Astro[slotValuesSymbol] = slotValues;
		return Astro;
	}
	/**
	* Creates the Astro page-level partial (prototype for Astro global).
	*/
	createAstroPagePartial(result, apiContext) {
		const state = this;
		const { cookies, locals, params, logger, url } = this;
		const { response } = result;
		const redirect = (path, status = 302) => {
			if (state.request[responseSentSymbol$1]) throw new AstroError({ ...ResponseSentError });
			return new Response(null, {
				status,
				headers: { Location: path }
			});
		};
		const rewrite = async (reroutePayload) => {
			return await state.rewrite(reroutePayload);
		};
		const callAction = createCallAction(apiContext);
		const partial = {
			generator: ASTRO_GENERATOR,
			routePattern: this.routeData.route,
			isPrerendered: this.routeData.prerender,
			cookies,
			get slots() {
				const slotsByAstro = result._metadata.slotsByAstro ??= /* @__PURE__ */ new WeakMap();
				let slots = slotsByAstro.get(this);
				if (slots === void 0) {
					slots = new Slots(result, this[slotValuesSymbol] ?? null, logger);
					slotsByAstro.set(this, slots);
				}
				return slots;
			},
			get clientAddress() {
				return state.getClientAddress();
			},
			get currentLocale() {
				return state.computeCurrentLocale();
			},
			params,
			get preferredLocale() {
				return state.computePreferredLocale();
			},
			get preferredLocaleList() {
				return state.computePreferredLocaleList();
			},
			locals,
			redirect,
			rewrite,
			request: this.request,
			response,
			site: getSite(this.manifest),
			getActionResult: createGetActionResult(locals),
			get callAction() {
				return callAction;
			},
			url,
			get originPathname() {
				return getOriginPathname(state.request);
			},
			get csp() {
				return state.getCsp();
			},
			get logger() {
				return astroToRuntimeLogger(logger);
			}
		};
		this.defineProviderGetters(partial);
		return partial;
	}
	getClientAddress() {
		const { clientAddress } = this;
		const routeData = this.routeData;
		if (routeData.prerender) throw new AstroError({
			...PrerenderClientAddressNotAvailable,
			message: PrerenderClientAddressNotAvailable.message(routeData.component)
		});
		if (clientAddress) return clientAddress;
		if (this.manifest.adapterName) throw new AstroError({
			...ClientAddressNotAvailable,
			message: ClientAddressNotAvailable.message(this.manifest.adapterName)
		});
		throw new AstroError(StaticClientAddressNotAvailable);
	}
	getCookies() {
		return this.cookies;
	}
	getCsp() {
		const state = this;
		if (!this.manifest.csp) {
			if (getEnvironment(this.manifest).runtimeMode === "production") this.logger.warn("csp", `context.csp was used when rendering the route ${s.green(state.routeData.route)}, but CSP was not configured. For more information, see https://docs.astro.build/en/reference/configuration-reference/#securitycsp`);
			return;
		}
		const warnedFallback = /* @__PURE__ */ new Set();
		const warnFallback = (result, family, kind) => {
			if (kind === "default") return;
			const defaultResources = (family === "script" ? result.scriptDirective : result.styleDirective).resources.map(normalizeCspResourceEntry).filter((entry) => entry.kind === "default").map((entry) => entry.resource);
			if (defaultResources.length === 0) return;
			const key = `${family}:${kind}`;
			if (warnedFallback.has(key)) return;
			warnedFallback.add(key);
			const general = `${family}-src`;
			const specific = `${general}-${kind === "element" ? "elem" : "attr"}`;
			state.logger.warn("csp", `A resource was added to \`${specific}\`, but \`${general}\` also defines custom resources (${defaultResources.join(" ")}). Because \`${specific}\` overrides \`${general}\` for its scope (browsers do not fall back), those resources will not apply there. Add them to \`${specific}\` as well if needed.`);
		};
		const apply = (operation) => {
			if (state.result) operation(state.result);
			else state.#pendingCspOperations.push(operation);
		};
		return {
			insertDirective(payload) {
				apply((result) => {
					result.directives = pushDirective(result.directives, payload);
				});
			},
			insertScriptResource(payload) {
				apply((result) => {
					warnFallback(result, "script", normalizeCspResourceEntry(payload).kind);
					result.scriptDirective.resources.push(payload);
				});
			},
			insertStyleResource(payload) {
				apply((result) => {
					warnFallback(result, "style", normalizeCspResourceEntry(payload).kind);
					result.styleDirective.resources.push(payload);
				});
			},
			insertStyleHash(payload) {
				apply((result) => result.styleDirective.hashes.push(payload));
			},
			insertScriptHash(payload) {
				apply((result) => result.scriptDirective.hashes.push(payload));
			}
		};
	}
	computeCurrentLocale() {
		const { url, manifest: { i18n }, routeData } = this;
		if (!i18n || !routeData) return;
		const { defaultLocale, locales, strategy } = i18n;
		const fallbackTo = strategy === "pathname-prefix-other-locales" || strategy === "domains-prefix-other-locales" ? defaultLocale : void 0;
		if (this.#currentLocale) return this.#currentLocale;
		let computedLocale;
		if (isRouteServerIsland(routeData)) {
			let referer = this.request.headers.get("referer");
			if (referer) {
				if (URL.canParse(referer)) referer = new URL(referer).pathname;
				computedLocale = computeCurrentLocale(referer, locales, defaultLocale);
			}
		} else {
			let pathname = routeData.pathname;
			if (this.#domainPathname) pathname = this.pathname;
			else if (url && !routeData.pattern.test(url.pathname)) {
				for (const fallbackRoute of routeData.fallbackRoutes) if (fallbackRoute.pattern.test(url.pathname)) {
					pathname = fallbackRoute.pathname;
					break;
				}
			}
			pathname = pathname && !isRoute404or500(routeData) ? pathname : url.pathname ?? this.pathname;
			computedLocale = computeCurrentLocale(pathname, locales, defaultLocale);
			if (routeData.params.length > 0) {
				const localeFromParams = computeCurrentLocaleFromParams(this.params, locales);
				if (localeFromParams) computedLocale = localeFromParams;
			}
		}
		this.#currentLocale = computedLocale ?? fallbackTo;
		return this.#currentLocale;
	}
	computePreferredLocale() {
		const { manifest: { i18n }, request } = this;
		if (!i18n) return;
		return this.#preferredLocale ??= computePreferredLocale(request, i18n.locales);
	}
	computePreferredLocaleList() {
		const { manifest: { i18n }, request } = this;
		if (!i18n) return;
		return this.#preferredLocaleList ??= computePreferredLocaleList(request, i18n.locales);
	}
	/**
	* Lazily loads the route's component module. Returns the cached
	* instance if already loaded. The promise is cached so concurrent
	* callers share the same load.
	*/
	async loadComponentInstance() {
		if (this.componentInstance) return this.componentInstance;
		if (this.#componentInstancePromise) return this.#componentInstancePromise;
		this.#componentInstancePromise = getEnvironment(this.manifest).getComponentByRoute(this.manifest, this.routeData).then((mod) => {
			this.componentInstance = mod;
			return mod;
		});
		return this.#componentInstancePromise;
	}
	/**
	* Registers a context provider under the given key. Handlers call
	* this to contribute values to the request context (e.g. sessions).
	* The `create` factory is called lazily on the first `resolve(key)`.
	*/
	provide(key, provider) {
		(this.#providers ??= /* @__PURE__ */ new Map()).set(key, provider);
	}
	/**
	* Lazily resolves a provider registered under `key`. Calls
	* `provider.create()` on first access and caches the result.
	* Returns `undefined` if no provider was registered for the key.
	*/
	resolve(key) {
		if (this.#providersResolvedValues?.has(key)) return this.#providersResolvedValues.get(key);
		const provider = this.#providers?.get(key);
		if (!provider) return void 0;
		const value = provider.create();
		(this.#providersResolvedValues ??= /* @__PURE__ */ new Map()).set(key, value);
		return value;
	}
	/**
	* Runs all registered `finalize` callbacks. Should be called after
	* the response is produced, typically in a `finally` block.
	*
	* Returns synchronously (no promise allocation) when nothing needs
	* finalizing — important for the hot path where sessions are not used.
	*/
	finalizeAll() {
		if (!this.#providersResolvedValues || this.#providersResolvedValues.size === 0) return;
		let chain;
		for (const [key, provider] of this.#providers) if (provider.finalize && this.#providersResolvedValues.has(key)) {
			const result = provider.finalize(this.#providersResolvedValues.get(key));
			if (result) chain = chain ? chain.then(() => result) : result;
		}
		return chain;
	}
	/**
	* Adds lazy getters to `target` for each registered provider key.
	* Used by context creation (APIContext, Astro global) so that
	* provider values like `session` and `cache` appear as properties
	* without hard-coding the keys.
	*
	* Always defines a `session` getter (returning `undefined` when no
	* provider is registered) so `ctx.session` / `Astro.session` is a
	* present property regardless of whether the sessions handler was
	* included in the pipeline.
	*/
	defineProviderGetters(target) {
		const state = this;
		if (this.#providers) for (const key of this.#providers.keys()) Object.defineProperty(target, key, {
			get: () => state.resolve(key),
			enumerable: true,
			configurable: true
		});
		if (!this.#providers?.has("session")) {
			let warned = false;
			Object.defineProperty(target, "session", {
				get() {
					if (!warned) {
						warned = true;
						state.logger.warn("session", "`Astro.session` was accessed but no session storage is configured. Either configure the storage manually or use an adapter that provides session storage. For more information, see https://docs.astro.build/en/guides/sessions/");
					}
				},
				enumerable: true,
				configurable: true
			});
		}
	}
	/**
	* Resolves the route to use for this request and stores it on
	* `this.routeData`. If the adapter (or the dev server) provided a
	* `routeData` via render options it's already set and this is a
	* no-op. Otherwise we use the app's synchronous route matcher and
	* fall back to a `404.astro` route so middleware can still run.
	*
	* Called eagerly from the constructor so individual handlers
	* (actions, pages, middleware, etc.) always see a resolved route
	* without the caller needing an extra setup step.
	*
	* Once routeData is known, finalizes `this.pathname`: in dev, if the
	* matched route has no `.html` extension, strip `.html` / `/index.html`
	* suffixes so the rendering pipeline sees the canonical pathname.
	*/
	/**
	* Strip `.html` / `/index.html` suffixes from the pathname so the
	* rendering pipeline sees the canonical route path. Only applies to
	* page routes where `.html` is framework-injected. Endpoint routes
	* preserve `.html` because any such suffix is user-provided (e.g.
	* from `getStaticPaths` params). Skipped when the matched route
	* itself has an `.html` extension in its definition.
	*/
	#stripHtmlExtension() {
		if (this.routeData && this.routeData.type === "page" && !routeHasHtmlExtension(this.routeData)) {
			const original = this.pathname;
			this.pathname = this.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
			if (this.manifest.trailingSlash === "always" && this.pathname !== "" && !this.pathname.endsWith("/")) this.pathname += "/";
			if (this.pathname !== original && this.routeData.pattern.test(original) && !this.routeData.pattern.test(this.pathname)) this.pathname = original;
		}
	}
	#resolveRouteData() {
		if (this.routeData) {
			this.#stripHtmlExtension();
			return;
		}
		const matched = matchRoute(this.manifest, this.pathname);
		if (matched && matched.prerender && this.manifest.serverLike) {
			if (matched.params.length > 0) {
				const allMatches = matchAllRoutes(this.manifest, this.pathname);
				this.routeData = allMatches.find((r) => !r.prerender);
			} else this.routeData = void 0;
		} else this.routeData = matched;
		this.logger.debug("router", "Astro matched the following route for " + this.request.url);
		this.logger.debug("router", "RouteData:\n" + this.routeData);
		if (!this.routeData) {
			const custom404 = getCustom404Route(getRouteTable(this.manifest));
			if (custom404 && !custom404.prerender) this.routeData = custom404;
		}
		if (!this.routeData) {
			this.logger.debug("router", "Astro hasn't found routes that match " + this.request.url);
			this.logger.debug("router", "Here's the available routes:\n", getRouteTable(this.manifest));
			return;
		}
		this.#stripHtmlExtension();
	}
	/**
	* Strips the manifest's base from a normalized request pathname and prepends
	* a forward slash.
	*
	* Mirrors `BaseApp.removeBase`: the router matches against this stripped path
	* while middleware reads the un-stripped `context.url.pathname`, so both must
	* strip the base identically.
	*/
	#computePathname(normalizedPathname) {
		return prependForwardSlash(stripRequestBase(normalizedPathname, this.manifest.base));
	}
	/**
	* Decodes and normalizes the public request pathname before deriving the
	* separate pathname used for route matching.
	*/
	#normalizePathname(pathname) {
		try {
			pathname = validateAndDecodePathname(pathname);
		} catch {
			this.invalidEncoding = true;
		}
		return collapseDuplicateSlashes(pathname);
	}
	/**
	* Reads X-Forwarded-Proto, X-Forwarded-Host, and X-Forwarded-Port
	* from the request headers, validates them against the manifest's
	* `allowedDomains`, and updates `this.url` accordingly. Also resolves
	* `clientAddress` from X-Forwarded-For when the host is trusted.
	*
	* Only called when `allowedDomains` is configured — without it,
	* forwarded headers are never trusted.
	*/
	#applyForwardedHeaders() {
		const headers = this.request.headers;
		const allowedDomains = this.manifest.allowedDomains;
		const validated = validateForwardedHeaders(getFirstForwardedValue(headers.get("x-forwarded-proto") ?? void 0), getFirstForwardedValue(headers.get("x-forwarded-host") ?? void 0), getFirstForwardedValue(headers.get("x-forwarded-port") ?? void 0), allowedDomains, {
			protocol: this.url.protocol.slice(0, -1),
			host: this.url.host
		});
		if (!validated.protocol && !validated.host && !validated.port) return;
		if (validated.protocol) this.url.protocol = validated.protocol + ":";
		if (validated.host) {
			const forwardedUrl = new URL(`${this.url.protocol}//${validated.host}`);
			this.url.hostname = forwardedUrl.hostname;
			this.url.port = forwardedUrl.port;
		}
		if (validated.port) this.url.port = validated.port;
		if (validated.host !== void 0 && !this.clientAddress) {
			const forwardedFor = getFirstForwardedValue(this.request.headers.get("x-forwarded-for") ?? void 0);
			if (forwardedFor) this.clientAddress = forwardedFor;
		}
		this.request = new Request(this.url, this.request);
	}
	/**
	* Returns the resolved `props` for this render, computing them lazily
	* from the route + component module on first access. If the
	* `initialProps` already carries user-supplied props (e.g. the
	* container API) those are used verbatim.
	*/
	async getProps() {
		if (this.props !== null) return this.props;
		if (Object.keys(this.initialProps).length > 0) {
			this.props = this.initialProps;
			return this.props;
		}
		const mod = await this.loadComponentInstance();
		this.props = await getProps({
			mod,
			routeData: this.routeData,
			routeCache: getRouteCache(this.manifest),
			pathname: this.pathname,
			logger: this.logger,
			serverLike: this.manifest.serverLike,
			base: this.manifest.base,
			trailingSlash: this.manifest.trailingSlash
		});
		return this.props;
	}
	/**
	* Returns the `ActionAPIContext` for this render, creating it lazily.
	* Used by middleware, actions, and page dispatch.
	*/
	getActionAPIContext() {
		if (this.actionApiContext !== null) return this.actionApiContext;
		const state = this;
		const ctx = {
			get cookies() {
				return state.cookies;
			},
			routePattern: this.routeData.route,
			isPrerendered: this.routeData.prerender,
			get clientAddress() {
				return state.getClientAddress();
			},
			get currentLocale() {
				return state.computeCurrentLocale();
			},
			generator: ASTRO_GENERATOR,
			get locals() {
				return state.locals;
			},
			set locals(_) {
				throw new AstroError(LocalsReassigned);
			},
			params: this.params,
			get preferredLocale() {
				return state.computePreferredLocale();
			},
			get preferredLocaleList() {
				return state.computePreferredLocaleList();
			},
			request: this.request,
			site: getSite(this.manifest),
			url: this.url,
			get originPathname() {
				return getOriginPathname(state.request);
			},
			get csp() {
				return state.getCsp();
			},
			get logger() {
				return astroToRuntimeLogger(state.logger);
			}
		};
		this.defineProviderGetters(ctx);
		this.actionApiContext = ctx;
		return this.actionApiContext;
	}
	/**
	* Returns the `APIContext` for this render, creating it lazily from
	* the memoized props + action context.
	*
	* Called before `getProps()` has resolved, the context carries
	* `props: null` and is not memoized; the next call after `getProps()`
	* fills in `props` on the same object. Callers that read `props`
	* must await `getProps()` first.
	*/
	getAPIContext() {
		if (this.apiContext !== null) return this.apiContext;
		const actionApiContext = this.getActionAPIContext();
		const state = this;
		const redirect = (path, status = 302) => new Response(null, {
			status,
			headers: { Location: path }
		});
		const rewrite = async (reroutePayload) => {
			return await state.rewrite(reroutePayload);
		};
		actionApiContext[fetchStateSymbol] = this;
		const apiContext = Object.assign(actionApiContext, {
			props: this.props,
			redirect,
			rewrite,
			getActionResult: createGetActionResult(actionApiContext.locals),
			callAction: createCallAction(actionApiContext)
		});
		if (this.props !== null) this.apiContext = apiContext;
		return apiContext;
	}
	/**
	* Invalidates the cached `APIContext` so the next `getAPIContext()`
	* call re-derives it from the (possibly mutated) state. Used
	* after an in-flight rewrite swaps the route / request / params.
	*/
	invalidateContexts() {
		this.props = null;
		this.actionApiContext = null;
		this.apiContext = null;
	}
	/**
	* Drops the current SSR result and any queued CSP operations. Used when
	* a user-triggered rewrite re-runs middleware, so the second pass queues
	* its `context.csp` calls against the render of the new route.
	*/
	resetRenderResult() {
		this.result = void 0;
		this.#pendingCspOperations = [];
	}
	resetResponseMetadata() {
		this.responseRouteType = void 0;
		this.skipErrorReroute = false;
	}
};
// node_modules/@astrojs/internal-helpers/dist/object.js
/**
* Keys that must be rejected when traversing object paths (e.g. dot-separated
* property lookups) to prevent prototype-pollution attacks.
*/
var FORBIDDEN_PATH_KEYS = /* @__PURE__ */ new Set([
	"__proto__",
	"constructor",
	"prototype"
]);
// node_modules/astro/dist/actions/noop-actions.js
var NOOP_ACTIONS_MOD = { server: {} };
// node_modules/astro/dist/actions/load.js
var actionsMemo = createAsyncManifestMemo(async (manifest) => manifest.actions ? await manifest.actions() : NOOP_ACTIONS_MOD);
/** Resolves the actions module from the manifest (a no-op module when none). */
function getActions(manifest) {
	return actionsMemo.get(manifest);
}
/**
* Looks up a single action handler by its dot-separated path.
*
* Each key of `path` must be encoded exactly as {@link encodeActionPathKey} encodes it.
*
* @throws {AstroError} `ActionNotFoundError` when no action exists at `path`, or when `path`
*   is not in that exact encoding.
* @throws {URIError} when a key is not valid percent-encoding.
*/
async function getAction(manifest, path) {
	const pathKeys = path.split(".").map((key) => decodeURIComponent(key));
	if (pathKeys.map(encodeActionPathKey).join(".") !== path) throw new AstroError({
		...ActionNotFoundError,
		message: ActionNotFoundError.message(path)
	});
	let { server } = await getActions(manifest);
	if (!server || !(typeof server === "object")) throw new TypeError(`Expected \`server\` export in actions file to be an object. Received ${typeof server}.`);
	for (const key of pathKeys) {
		if (typeof server === "function") throw new AstroError({
			...ActionNotFoundError,
			message: ActionNotFoundError.message(pathKeys.join("."))
		});
		if (FORBIDDEN_PATH_KEYS.has(key)) throw new AstroError({
			...ActionNotFoundError,
			message: ActionNotFoundError.message(pathKeys.join("."))
		});
		if (!Object.hasOwn(server, key)) throw new AstroError({
			...ActionNotFoundError,
			message: ActionNotFoundError.message(pathKeys.join("."))
		});
		server = server[key];
	}
	if (typeof server !== "function") throw new TypeError(`Expected handler for action ${pathKeys.join(".")} to be a function. Received ${typeof server}.`);
	return server;
}
// node_modules/astro/dist/actions/runtime/server.js
/**
* Access information about Action requests from middleware.
*/
function getActionContext(context) {
	const callerInfo = getCallerInfo(context);
	const actionResultAlreadySet = Boolean(context.locals._actionPayload);
	let action = void 0;
	if (callerInfo && context.request.method === "POST" && !actionResultAlreadySet) {
		const { manifest } = getFetchStateFromAPIContext(context);
		const actionName = shouldAppendForwardSlash(manifest.trailingSlash, manifest.buildFormat) ? removeTrailingForwardSlash(callerInfo.name) : callerInfo.name;
		action = {
			calledFrom: callerInfo.from,
			name: actionName,
			handler: async () => {
				let baseAction;
				try {
					baseAction = await getAction(manifest, actionName);
				} catch (error) {
					if (error instanceof Error && "name" in error && typeof error.name === "string" && error.name === ActionNotFoundError.name) return {
						data: void 0,
						error: new ActionError({ code: "NOT_FOUND" })
					};
					if (error instanceof URIError) return {
						data: void 0,
						error: new ActionError({ code: "NOT_FOUND" })
					};
					throw error;
				}
				const bodySizeLimit = manifest.actionBodySizeLimit;
				let input;
				try {
					input = await parseRequestBody(context.request, bodySizeLimit);
				} catch (e) {
					if (e instanceof ActionError) return {
						data: void 0,
						error: e
					};
					if (e instanceof TypeError) return {
						data: void 0,
						error: new ActionError({ code: "UNSUPPORTED_MEDIA_TYPE" })
					};
					if (e instanceof SyntaxError) return {
						data: void 0,
						error: new ActionError({
							code: "BAD_REQUEST",
							message: "Invalid JSON request body"
						})
					};
					throw e;
				}
				const omitKeys = [
					"props",
					"getActionResult",
					"callAction",
					"redirect"
				];
				const actionAPIContext = Object.create(Object.getPrototypeOf(context), Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(context)).filter(([key]) => !omitKeys.includes(key))));
				Reflect.set(actionAPIContext, ACTION_API_CONTEXT_SYMBOL, true);
				return baseAction.bind(actionAPIContext)(input);
			}
		};
	}
	function setActionResult(actionName, actionResult) {
		context.locals._actionPayload = {
			actionResult,
			actionName
		};
	}
	return {
		action,
		setActionResult,
		serializeActionResult,
		deserializeActionResult
	};
}
function getCallerInfo(ctx) {
	if (ctx.routePattern === "/_actions/[...path]") return {
		from: "rpc",
		name: new URL(ctx.request.url).pathname.replace(/^.*\/_actions\//, "")
	};
	const queryParam = ctx.url.searchParams.get(ACTION_QUERY_PARAMS.actionName);
	if (queryParam) return {
		from: "form",
		name: queryParam
	};
}
async function parseRequestBody(request, bodySizeLimit) {
	const contentType = request.headers.get("content-type");
	const contentLengthHeader = request.headers.get("content-length");
	const contentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : void 0;
	const hasContentLength = typeof contentLength === "number" && Number.isFinite(contentLength);
	if (!contentType) return void 0;
	if (hasContentLength && contentLength > bodySizeLimit) throw new ActionError({
		code: "CONTENT_TOO_LARGE",
		message: `Request body exceeds ${bodySizeLimit} bytes`
	});
	try {
		if (hasContentType(contentType, formContentTypes)) {
			if (!hasContentLength) {
				const body = await readBodyWithLimit(request.clone(), bodySizeLimit);
				return await new Request(request.url, {
					method: request.method,
					headers: request.headers,
					body: toArrayBuffer(body)
				}).formData();
			}
			return await request.clone().formData();
		}
		if (hasContentType(contentType, ["application/json"])) {
			if (contentLength === 0) return void 0;
			if (!hasContentLength) {
				const body = await readBodyWithLimit(request.clone(), bodySizeLimit);
				if (body.byteLength === 0) return void 0;
				return JSON.parse(new TextDecoder().decode(body));
			}
			return await request.clone().json();
		}
	} catch (e) {
		if (e instanceof BodySizeLimitError) throw new ActionError({
			code: "CONTENT_TOO_LARGE",
			message: `Request body exceeds ${bodySizeLimit} bytes`
		});
		throw e;
	}
	throw new TypeError("Unsupported content type");
}
var ACTION_API_CONTEXT_SYMBOL = Symbol.for("astro.actionAPIContext");
var formContentTypes = ["application/x-www-form-urlencoded", "multipart/form-data"];
function hasContentType(contentType, expected) {
	const type = contentType.split(";")[0].toLowerCase();
	return expected.some((t) => type === t);
}
function serializeActionResult(res) {
	if (res.error) {
		let body;
		if (res.error instanceof ActionInputError) body = {
			type: res.error.type,
			issues: res.error.issues,
			fields: res.error.fields
		};
		else body = {
			...res.error,
			message: res.error.message
		};
		return {
			type: "error",
			status: res.error.status,
			contentType: "application/json",
			body: JSON.stringify(body)
		};
	}
	if (res.data === void 0) return {
		type: "empty",
		status: 204
	};
	let body;
	try {
		body = stringify(res.data, { URL: (value) => value instanceof URL && value.href });
	} catch (e) {
		let hint = ActionsReturnedInvalidDataError.hint;
		if (res.data instanceof Response) hint = REDIRECT_STATUS_CODES.includes(res.data.status) ? "If you need to redirect when the action succeeds, trigger a redirect where the action is called. See the Actions guide for server and client redirect examples: https://docs.astro.build/en/guides/actions." : "If you need to return a Response object, try using a server endpoint instead. See https://docs.astro.build/en/guides/endpoints/#server-endpoints-api-routes";
		throw new AstroError({
			...ActionsReturnedInvalidDataError,
			message: ActionsReturnedInvalidDataError.message(String(e)),
			hint
		});
	}
	return {
		type: "data",
		status: 200,
		contentType: "application/json+devalue",
		body
	};
}
function toArrayBuffer(buffer) {
	const copy = new Uint8Array(buffer.byteLength);
	copy.set(buffer);
	return copy.buffer;
}
// node_modules/astro/dist/actions/handler.js
/**
* Handles Astro Action requests in both modes:
*
* - **RPC**: POST requests to `/_actions/<name>` (originating from the
*   generated JS client). Runs the action and returns the serialized result
*   as the response, so the caller can short-circuit rendering.
* - **Form**: POST requests with `?_action=<name>` targeting a page route
*   (originating from an HTML `<form action={actions.foo}>`). Runs the
*   action, stashes the result into `locals._actionPayload`, and returns
*   `undefined` so the caller continues to render the page.
*
* Non-action requests are a no-op (`undefined`).
*
* This handler is invoked at the bottom of the middleware chain, before
* page dispatch. That placement preserves the existing behavior where
* user middleware sees action requests and response finalization (cookies,
* sessions, etc.) runs around the action response.
*
* Expects the APIContext that is already being used by the render pipeline.
* Returns a `Response` when the action fully handles the request (RPC),
* or `undefined` when the caller should continue processing the request
* (form actions or non-action requests).
*/
function handleAction(apiContext, state) {
	markFeatureUsed(state.manifest, FetchFeatures.actions);
	const invalidEncodingResponse = rejectInvalidEncoding(state);
	if (invalidEncodingResponse) return Promise.resolve(invalidEncodingResponse);
	if (apiContext.isPrerendered) return;
	const { action, setActionResult } = getActionContext(apiContext);
	if (!action) return;
	if (state.manifest.checkOrigin && isForbiddenCrossOriginRequest(apiContext.request, apiContext.url, apiContext.isPrerendered)) return Promise.resolve(createCrossOriginForbiddenResponse(apiContext.request));
	return executeAction(action, setActionResult);
}
async function executeAction(action, setActionResult) {
	const serialized = serializeActionResult(await action.handler());
	if (action.calledFrom === "rpc") {
		if (serialized.type === "empty") return new Response(null, { status: serialized.status });
		return new Response(serialized.body, {
			status: serialized.status,
			headers: { "Content-Type": serialized.contentType }
		});
	}
	setActionResult(action.name, serialized);
}
// node_modules/astro/dist/core/routing/3xx.js
/**
* Generates a minimal HTML redirect page used for SSR redirects.
*/
function redirectTemplate({ status, absoluteLocation, relativeLocation, from }) {
	const delay = status === 302 ? 2 : 0;
	const rel = escape$1(String(relativeLocation));
	return `<!doctype html>
<title>Redirecting to: ${rel}</title>
<meta http-equiv="refresh" content="${delay};url=${rel}">
<meta name="robots" content="noindex">
<link rel="canonical" href="${escape$1(String(absoluteLocation))}">
<body>
	<a href="${rel}">Redirecting ${from ? `from <code>${escape$1(from)}</code> ` : ""}to <code>${rel}</code></a>
</body>`;
}
// node_modules/astro/dist/core/routing/trailing-slash-handler.js
/**
* Handles trailing-slash normalization for incoming requests. If the
* request's pathname does not match the manifest's configured
* `trailingSlash` policy, a redirect `Response` is returned. Otherwise,
* returns `undefined` so the caller can continue processing the request.
* Paths encoded too many times to decode get a 400 instead of a redirect.
*/
function handleTrailingSlash(state) {
	const invalidEncodingResponse = rejectInvalidEncoding(state);
	if (invalidEncodingResponse) return invalidEncodingResponse;
	const url = new URL(state.request.url);
	const redirect = redirectTrailingSlash(state.manifest.trailingSlash, url.pathname);
	if (redirect === url.pathname) return;
	const addCookieHeader = state.renderOptions.addCookieHeader;
	const status = state.request.method === "GET" ? 301 : 308;
	const location = redirect + url.search;
	const response = new Response(redirectTemplate({
		status,
		relativeLocation: location,
		absoluteLocation: location,
		from: state.request.url
	}), {
		status,
		headers: { location }
	});
	prepareResponse(response, { addCookieHeader });
	return response;
}
function redirectTrailingSlash(trailingSlash, pathname) {
	if (pathname === "/" || isInternalPath(pathname)) return pathname;
	const path = collapseDuplicateTrailingSlashes(pathname, trailingSlash !== "never");
	if (path !== pathname) return path;
	if (trailingSlash === "ignore") return pathname;
	if (trailingSlash === "always" && !hasFileExtension(pathname)) return appendForwardSlash(pathname);
	if (trailingSlash === "never") return removeTrailingForwardSlash(pathname);
	return pathname;
}
// node_modules/astro/dist/core/errors/not-found.js
/**
* Renders the 404 error page when no route matched the request, or returns
* `undefined` when a route matched. Returns an empty `400` when the request
* path is over-encoded.
*
* `FetchState` only falls back to an SSR `404.astro`, so this renders a
* prerendered (or absent) custom 404 page: through
* `renderOptions.prerenderedErrorPageFetch` in production, or by rendering
* the page source in dev.
*/
function handleNotFound(state) {
	const invalidEncodingResponse = rejectInvalidEncoding(state);
	if (invalidEncodingResponse) return Promise.resolve(invalidEncodingResponse);
	if (state.routeData) return;
	return renderErrorFromState(state, state.request, {
		...state.renderOptions,
		status: 404,
		pathname: state.pathname
	});
}
// node_modules/astro/dist/core/redirects/render.js
function isExternalURL(url) {
	return url.startsWith("http://") || url.startsWith("https://") || url.startsWith("//");
}
function redirectIsExternal(redirect) {
	if (typeof redirect === "string") return isExternalURL(redirect);
	else return isExternalURL(redirect.destination);
}
/**
* Computes the HTTP status code for a redirect response.
*
* - If the route has a `redirectRoute` and an explicit numeric status, that status is used.
* - Otherwise: GET → 301, non-GET (e.g. POST) → 308.
*/
function computeRedirectStatus(method, redirect, redirectRoute) {
	return redirectRoute && typeof redirect === "object" ? redirect.status : method === "GET" ? 301 : 308;
}
/**
* Resolves the final redirect target URL by substituting dynamic params into
* the redirect string (e.g. `/[slug]/page` → `/hello/page`).
*
* When `redirectRoute` is provided its route generator is used; otherwise params
* are substituted manually into the string redirect target.
*/
function resolveRedirectTarget(params, redirect, redirectRoute, trailingSlash) {
	if (typeof redirectRoute !== "undefined") return getRouteGenerator(redirectRoute.segments, trailingSlash)(params) || redirectRoute?.pathname || "/";
	else if (typeof redirect === "string") {
		if (redirectIsExternal(redirect)) return redirect;
		else {
			let target = redirect;
			for (const param of Object.keys(params)) {
				const paramValue = params[param];
				target = target.replace(`[${param}]`, () => paramValue).replace(`[...${param}]`, () => paramValue);
			}
			return target;
		}
	} else if (typeof redirect === "undefined") return "/";
	return redirect.destination;
}
async function renderRedirect(state) {
	markFeatureUsed(state.manifest, FetchFeatures.redirects);
	const { redirect, redirectRoute } = state.routeData;
	const status = computeRedirectStatus(state.request.method, redirect, redirectRoute);
	const headers = { location: encodeURI(resolveRedirectTarget(state.params, redirect, redirectRoute, state.manifest.trailingSlash)) };
	if (redirect && redirectIsExternal(redirect)) {
		if (typeof redirect === "string") return Response.redirect(redirect, status);
		else return Response.redirect(redirect.destination, status);
	}
	return new Response(null, {
		status,
		headers
	});
}
// node_modules/astro/dist/core/routing/redirect-page.js
/** The delay Astro's built-in redirect page uses for `status`. */
function redirectDelayFor(status) {
	return status === 302 ? 2 : 0;
}
/**
* Renders the project's `src/pages/3xx.astro` as the body of a redirect,
* returning its HTML.
*
* Returns `undefined` when the project has no `3xx.astro`, or when rendering it
* fails — the caller falls back to Astro's built-in redirect page so a broken
* custom page degrades to a working redirect instead of failing the build.
*
* Middleware is skipped: it already ran for the request that produced the
* redirect, and re-running it around a template render would let a middleware
* that redirects recurse.
*/
async function renderRedirectPage(manifest, request, props) {
	const route = getRouteTable(manifest).routes.find((candidate) => isRoute3xx(candidate.route));
	if (!route) return;
	const state = new FetchState(manifest, request);
	try {
		state.skipMiddleware = true;
		state.routeData = route;
		state.pathname = route.route;
		state.status = 200;
		state.componentInstance = await getEnvironment(manifest).getComponentByRoute(manifest, route);
		state.initialProps = { ...props };
		return await (await handleMiddleware(state, handlePages)).text();
	} catch (err) {
		state.logger.error("redirects", `Failed to render \`src/pages/3xx.astro\` for the redirect from \`${props.from}\` to \`${props.to}\`. Falling back to the built-in redirect page.\n${err instanceof Error ? err.stack ?? err.message : String(err)}`);
		return;
	} finally {
		try {
			const finalize = state.finalizeAll();
			if (finalize) await finalize;
		} catch (err) {
			state.logger.error("redirects", `Failed to finalize the \`src/pages/3xx.astro\` render for the redirect from \`${props.from}\` to \`${props.to}\`.\n${err instanceof Error ? err.stack ?? err.message : String(err)}`);
		}
	}
}
// node_modules/astro/dist/core/routing/handler.js
/**
* Dispatches request logging: through the facade's late-bound
* `logThisRequest` hook when the state was built by `BaseApp.render`'s fast
* path (preserving subclass overrides), else through the environment's
* `logRequest` behavior (dev request lines; prod/build/container no-op).
*/
function logRequestFromState(state, payload) {
	if (state.logRequest) state.logRequest(payload);
	else getEnvironment(state.manifest).logRequest(state.manifest, payload);
}
/**
* Runs actions then pages — the callback at the bottom of the middleware
* chain. A module-level function so passing it by reference costs zero
* per-request allocation.
*/
function actionsAndPages(state, ctx) {
	if (!state.skipMiddleware) {
		const actionResult = handleAction(ctx, state);
		if (actionResult) return actionResult.then((response) => response ?? handlePages(state, ctx));
	}
	return handlePages(state, ctx);
}
/**
* Swaps a bodiless redirect response for one carrying the project's rendered
* `src/pages/3xx.astro`.
*
* Only the build environment opts in (see `RenderEnvironment.rendersRedirectPage`):
* a static site has no `Location` header to follow, so the HTML body is the
* redirect. Responses that already carry a body — the trailing-slash
* normalizer's, or a page that rendered its own — are left alone.
*/
async function withRedirectPageBody(state, response) {
	const status = response.status;
	if (status < 300 || status >= 400 || response.body !== null) return response;
	if (!getEnvironment(state.manifest).rendersRedirectPage()) return response;
	const to = response.headers.get("location");
	if (!to) return response;
	const html = await renderRedirectPage(state.manifest, state.request, {
		from: state.pathname,
		to,
		status,
		delay: redirectDelayFor(status)
	});
	if (html === void 0) return response;
	const headers = new Headers(response.headers);
	if (!headers.has("content-type")) headers.set("content-type", "text/html");
	return new Response(html, {
		status,
		statusText: response.statusText,
		headers
	});
}
/**
* The composite "batteries-included" handler that wires up every request
* feature internally; `astro(state)` (astro/fetch) delegates here, as does
* `BaseApp.render`'s default-handler fast path.
*/
async function handleRequest(state) {
	await getResolvedLogger(state.manifest);
	markFeatureUsed(state.manifest, ALL_FETCH_FEATURES);
	const invalidEncodingResponse = rejectInvalidEncoding(state);
	if (invalidEncodingResponse) return invalidEncodingResponse;
	const trailingSlashRedirect = handleTrailingSlash(state);
	if (trailingSlashRedirect) return trailingSlashRedirect;
	const notFoundResponse = handleNotFound(state);
	if (notFoundResponse) return notFoundResponse;
	return render$1(state);
}
/**
* Renders a response for the given `FetchState`. Assumes trailing-slash
* redirects and routeData resolution have already run.
*
* User-triggered rewrites (`Astro.rewrite` / `ctx.rewrite`) go through
* `executeRewrite` on the current `FetchState` — they mutate the existing
* state in place and re-run middleware + page dispatch.
*/
async function render$1(state) {
	const routeData = state.routeData;
	const pathname = state.pathname;
	const request = state.request;
	const { addCookieHeader } = state.renderOptions;
	state.status = getDefaultStatusCode(state.manifest, routeData, pathname);
	let response;
	let finalizeError;
	try {
		const sessionP = state.manifest.sessionConfig ? provideSession(state) : void 0;
		const cacheP = provideCache(state);
		if (sessionP || cacheP) await Promise.all([sessionP, cacheP]);
		markFeatureUsed(state.manifest, FetchFeatures.sessions);
		if (routeData.type === "redirect") {
			const redirectResponse = await withRedirectPageBody(state, await renderRedirect(state));
			logRequestFromState(state, {
				pathname,
				method: request.method,
				statusCode: redirectResponse.status,
				isRewrite: false,
				timeStart: state.timeStart
			});
			prepareResponse(redirectResponse, { addCookieHeader });
			state.logger.flush();
			return redirectResponse;
		}
		const i18n = getI18n(state.manifest);
		if (!state.manifest.cacheProvider) {
			markFeatureUsed(state.manifest, FetchFeatures.cache);
			response = await handleMiddleware(state, actionsAndPages);
			if (i18n) response = await finalizeI18n(i18n, state, response);
		} else {
			const runPipeline = async () => {
				let res = await handleMiddleware(state, actionsAndPages);
				if (i18n) res = await finalizeI18n(i18n, state, res);
				return res;
			};
			response = await handleCache(state, runPipeline);
		}
		logRequestFromState(state, {
			pathname,
			method: request.method,
			statusCode: response.status,
			isRewrite: state.isRewriting,
			timeStart: state.timeStart
		});
	} catch (err) {
		state.logger.error(null, err.stack || err.message || String(err));
		return renderErrorFromState(state, request, {
			...state.renderOptions,
			status: 500,
			error: err,
			pathname: state.pathname
		});
	} finally {
		try {
			const finalize = state.finalizeAll();
			if (finalize) await finalize;
		} catch (err) {
			finalizeError = err;
			state.logger.error(null, err.stack || err.message || String(err));
		}
	}
	if (finalizeError) return renderErrorFromState(state, request, {
		...state.renderOptions,
		status: 500,
		error: finalizeError,
		pathname: state.pathname
	});
	if (REROUTABLE_STATUS_CODES.includes(response.status) && response.body === null && !state.skipErrorReroute) return renderErrorFromState(state, request, {
		...state.renderOptions,
		response,
		status: response.status,
		error: response.status === 500 ? null : void 0,
		pathname: state.pathname
	});
	response = await withRedirectPageBody(state, response);
	prepareResponse(response, { addCookieHeader });
	state.logger.flush();
	return response;
}
// node_modules/astro/dist/core/fetch/default-handler.js
/**
* The default request handler for `BaseApp`. Stateless: builds the
* per-request `FetchState` from the manifest and delegates to
* `handleRequest`.
*
* The export path (`astro/app/fetch/default-handler`), the class name, and
* no-arg constructibility are baked into generated builds
* (`core/fetch/vite-plugin.ts` emits `new DefaultFetchHandler()`), so all
* three survive.
*/
var DefaultFetchHandler = class {
	#manifest;
	/**
	* `BaseApp` passes itself so states resolve that app's manifest ahead of
	* the ambient one; generated builds construct the handler with no
	* arguments and use the ambient manifest.
	*/
	constructor(app) {
		this.#manifest = app?.manifest;
	}
	fetch = (request) => {
		const options = getRenderOptions(request);
		return handleRequest(new FetchState(this.#manifest ?? getAmbientManifest(), request, options));
	};
};
// \0virtual:astro:fetchable
var _virtual_astro_fetchable_default = new DefaultFetchHandler();
// node_modules/astro/dist/core/routing/match-request.js
/**
* Fully decodes a pathname, falling back to a single decode and then the raw pathname
* when validation fails. Matching runs before `render()`, so it must not throw for
* request input that render-time validation handles.
*/
function safeDecodePathname(manifest, pathname) {
	try {
		return validateAndDecodePathname(pathname);
	} catch (e) {
		new AstroIntegrationLogger(getLogger(manifest).options, manifest.adapterName).debug(e.toString());
		try {
			return decodeURI(pathname);
		} catch {
			return pathname;
		}
	}
}
/**
* Given a `Request`, returns the `RouteData` that matches its pathname — the
* appless, purely functional body of `BaseApp.match()`. By default, prerendered
* routes aren't returned, even if they are matched; when
* `allowPrerenderedRoutes` is `true`, matched prerendered routes are returned
* too.
*/
function matchRequest(manifest, request, allowPrerenderedRoutes = false) {
	const url = new URL(request.url);
	if (manifest.assets.has(url.pathname)) return void 0;
	let pathname = computePathnameFromDomain(request, url, manifest.i18n, manifest.base, manifest.trailingSlash, manifest.allowedDomains, getLogger(manifest));
	if (!pathname) pathname = prependForwardSlash(stripRequestBase(url.pathname, manifest.base));
	pathname = safeDecodePathname(manifest, pathname);
	const routeData = matchRoute(manifest, pathname);
	if (!routeData) return void 0;
	if (allowPrerenderedRoutes) return routeData;
	if (routeData.prerender) {
		if (routeData.params.length > 0) return matchAllRoutes(manifest, pathname).find((r) => !r.prerender);
		return;
	}
	return routeData;
}
// node_modules/astro/dist/core/app/base.js
var BaseApp = class BaseApp {
	manifest;
	#adapterLogger;
	baseWithoutTrailingSlash;
	/**
	* The streaming flag passed to the constructor, surfaced through the
	* protected `resolveStreaming()` hook and fed into the internal
	* `FetchState` facade hooks on the fast path.
	*/
	#streaming;
	/**
	* The handler that turns incoming `Request` objects into `Response`s.
	* Defaults to a `DefaultFetchHandler` pinned to this app and can be
	* overridden via `setFetchHandler` — typically by the bundled
	* entrypoint after importing `virtual:astro:fetchable`.
	*/
	#fetchHandler;
	#errorHandler;
	/**
	* Whether a custom fetch handler (from `src/fetch.ts`) has been set
	* via `setFetchHandler`. When false, the `DefaultFetchHandler` is
	* in use and all features are implicitly active.
	*/
	#hasCustomFetchHandler = false;
	/**
	* Whether the missing-feature check has already run. We only want
	* to warn once — after the first request in dev, or at build end.
	*/
	#featureCheckDone = false;
	get logger() {
		return getLogger(this.manifest);
	}
	/**
	* Route data derived from the manifest, used for route matching. Reads and
	* writes go through the single per-manifest route table, so HMR updates are
	* visible to every consumer at once.
	*/
	get manifestData() {
		return getRouteTable(this.manifest);
	}
	set manifestData(routesList) {
		updateRouteTable(this.manifest, routesList.routes);
	}
	get adapterLogger() {
		const currentOptions = this.logger.options;
		if (!this.#adapterLogger || this.#adapterLogger.options !== currentOptions) this.#adapterLogger = new AstroIntegrationLogger(currentOptions, this.manifest.adapterName);
		return this.#adapterLogger;
	}
	constructor(manifest, streaming = true) {
		this.manifest = manifest;
		this.baseWithoutTrailingSlash = removeTrailingForwardSlash(manifest.base);
		this.#streaming = streaming;
		getRouteTable(manifest);
		getLogger(manifest);
		this.#fetchHandler = new DefaultFetchHandler(this);
		this.#errorHandler = this.createErrorHandler();
	}
	/**
	* Resolves the user-configured logger destination from the manifest and
	* returns the logger. Lazy and only resolves once; safe to call before
	* the first render (adapters use this to log startup messages through
	* the configured destination).
	*/
	getLogger() {
		return getResolvedLogger(this.manifest);
	}
	/**
	* The streaming flag fed into the internal `FetchState` facade hooks on
	* the fast path. Returns the constructor flag by
	* default; `BuildApp` overrides this to return `undefined` so streaming
	* falls through to the environment default (`manifest.serverLike`).
	*/
	resolveStreaming() {
		return this.#streaming;
	}
	/**
	* Override the fetch handler used to dispatch requests. Entrypoints
	* call this with the default export of `virtual:astro:fetchable` to
	* plug in a user-authored handler from `src/fetch.ts`.
	*/
	setFetchHandler(handler) {
		this.#fetchHandler = handler;
		this.#hasCustomFetchHandler = !(handler instanceof DefaultFetchHandler);
	}
	/**
	* Returns the error handler used by this app. The default is a thin
	* bridge over the functional error API — strategy selection (production
	* default / dev / build) is environment-driven inside `renderErrorPage`.
	* External subclasses can override this to customize error rendering.
	*/
	createErrorHandler() {
		return { renderError: (request, options) => renderErrorPage(this.manifest, request, options, this.resolveStreaming()) };
	}
	/**
	* Resets the cached adapter logger so it picks up a new logger instance.
	* Used by BuildApp when the logger is replaced via setOptions().
	*/
	resetAdapterLogger() {
		this.#adapterLogger = void 0;
	}
	getAllowedDomains() {
		return this.manifest.allowedDomains;
	}
	matchesAllowedDomains(forwardedHost, protocol) {
		return BaseApp.validateForwardedHost(forwardedHost, this.manifest.allowedDomains, protocol);
	}
	static validateForwardedHost(forwardedHost, allowedDomains, protocol) {
		return validateHost(forwardedHost, protocol || "https", allowedDomains) !== void 0;
	}
	set setManifestData(newManifestData) {
		updateRouteTable(this.manifest, newManifestData.routes);
	}
	removeBase(pathname) {
		return stripRequestBase(pathname, this.manifest.base);
	}
	/**
	* Fully decodes a pathname, falling back to a single decode and then the raw pathname
	* when validation fails. Adapter matching runs before `render()`, so it must not throw
	* for request input that render-time validation handles.
	*/
	safeDecodePathname(pathname) {
		try {
			return validateAndDecodePathname(pathname);
		} catch (e) {
			this.adapterLogger.debug(e.toString());
			try {
				return decodeURI(pathname);
			} catch {
				return pathname;
			}
		}
	}
	/**
	* Extracts the base-stripped, decoded pathname from a request.
	* Used by adapters to compute the pathname for dev-mode route matching.
	*/
	getPathnameFromRequest(request) {
		const url = new URL(request.url);
		const pathname = prependForwardSlash(this.removeBase(url.pathname));
		return this.safeDecodePathname(pathname);
	}
	/**
	* Given a `Request`, it returns the `RouteData` that matches its `pathname`. By default, prerendered
	* routes aren't returned, even if they are matched.
	*
	* When `allowPrerenderedRoutes` is `true`, the function returns matched prerendered routes too.
	* @param request
	* @param allowPrerenderedRoutes
	*/
	match(request, allowPrerenderedRoutes = false) {
		return matchRequest(this.manifest, request, allowPrerenderedRoutes);
	}
	/**
	* A matching route function to use in the development server.
	* Contrary to the `.match` function, this function resolves props and params, returning the correct
	* route based on the priority, segments. It also returns the correct, resolved pathname.
	* @param pathname
	*/
	devMatch(pathname) {}
	computePathnameFromDomain(request) {
		return computePathnameFromDomain(request, new URL(request.url), this.manifest.i18n, this.manifest.base, this.manifest.trailingSlash, this.manifest.allowedDomains, this.logger);
	}
	async render(request, { addCookieHeader = false, clientAddress = Reflect.get(request, clientAddressSymbol), locals, prerenderedErrorPageFetch = fetch, routeData, waitUntil } = {}) {
		await getResolvedLogger(this.manifest);
		if (routeData) {
			this.logger.debug("router", "The adapter " + this.manifest.adapterName + " provided a custom RouteData for ", request.url);
			this.logger.debug("router", "RouteData");
			this.logger.debug("router", routeData);
		}
		if (locals) {
			if (typeof locals !== "object") {
				const error = new AstroError(LocalsNotAnObject);
				this.logger.error(null, error.stack);
				return this.renderError(request, {
					addCookieHeader,
					clientAddress,
					prerenderedErrorPageFetch,
					locals: void 0,
					routeData,
					waitUntil,
					status: 500,
					error
				});
			}
		}
		if (!routeData) {
			const domainPathname = this.computePathnameFromDomain(request);
			if (domainPathname) routeData = matchRoute(this.manifest, this.safeDecodePathname(domainPathname));
		}
		const resolvedOptions = {
			addCookieHeader,
			clientAddress,
			prerenderedErrorPageFetch,
			locals,
			routeData,
			waitUntil
		};
		let response;
		if (this.#fetchHandler instanceof DefaultFetchHandler) response = await handleRequest(new FetchState(this.manifest, request, resolvedOptions, {
			streaming: this.resolveStreaming(),
			renderError: (req, opts) => this.renderError(req, opts),
			logRequest: (payload) => this.logThisRequest(payload)
		}));
		else {
			setRenderOptions(request, resolvedOptions);
			response = await this.#fetchHandler.fetch(request);
		}
		this.#warnMissingFeatures();
		if (response.headers.get("X-Astro-Error")) {
			response.headers.delete(ASTRO_ERROR_HEADER);
			return this.renderError(request, {
				addCookieHeader,
				clientAddress,
				prerenderedErrorPageFetch,
				locals,
				routeData,
				waitUntil,
				response,
				status: response.status,
				error: response.status === 500 ? null : void 0
			});
		}
		return response;
	}
	setCookieHeaders(response) {
		return getSetCookiesFromResponse(response);
	}
	/**
	* Reads all the cookies written by `Astro.cookie.set()` onto the passed response.
	* For example,
	* ```ts
	* for (const cookie_ of App.getSetCookieFromResponse(response)) {
	*     const cookie: string = cookie_
	* }
	* ```
	* @param response The response to read cookies from.
	* @returns An iterator that yields key-value pairs as equal-sign-separated strings.
	*/
	static getSetCookieFromResponse = getSetCookiesFromResponse;
	/**
	* If it is a known error code, try sending the according page (e.g. 404.astro / 500.astro).
	* This also handles pre-rendered /404 or /500 routes.
	*
	* Delegates to the app's configured `ErrorHandler`. To customize behavior
	* for a specific environment, override `createErrorHandler()` rather than
	* this method.
	*/
	async renderError(request, options) {
		return this.#errorHandler.renderError(request, options);
	}
	/**
	* One-shot check: after the first request with a custom `src/fetch.ts`,
	* compare `usedFeatures` against the manifest and warn about any
	* configured features the user's pipeline doesn't call.
	*/
	#warnMissingFeatures() {
		if (this.#featureCheckDone || !this.#hasCustomFetchHandler) return;
		this.#featureCheckDone = true;
		const manifest = this.manifest;
		const missing = [];
		const used = getUsedFeatures(this.manifest);
		if (manifest.routes.some((r) => r.routeData.type === "redirect") && !(used & FetchFeatures.redirects)) missing.push("redirects");
		if (manifest.sessionConfig && !(used & FetchFeatures.sessions)) missing.push("sessions");
		if (manifest.actions && !(used & FetchFeatures.actions)) missing.push("actions");
		if (manifest.middleware && !(used & FetchFeatures.middleware)) missing.push("middleware");
		if (manifest.i18n && manifest.i18n.strategy !== "manual" && !(used & FetchFeatures.i18n)) missing.push("i18n");
		if (manifest.cacheConfig && !(used & FetchFeatures.cache)) missing.push("cache");
		for (const feature of missing) this.logger.warn("router", `Your project uses ${feature}, but your custom src/fetch.ts does not call the ${feature}() handler. This feature will not work unless your fetch handler calls it.`);
	}
	getDefaultStatusCode(routeData, pathname) {
		return getDefaultStatusCode(this.manifest, routeData, pathname);
	}
	getManifest() {
		return this.manifest;
	}
	logThisRequest({ pathname, method, statusCode, isRewrite, timeStart }) {
		const timeEnd = performance.now();
		this.logRequest({
			pathname,
			method,
			statusCode,
			isRewrite,
			reqTime: timeEnd - timeStart
		});
	}
};
// node_modules/astro/dist/core/app/app.js
var App = class extends BaseApp {
	isDev() {
		return false;
	}
	logRequest(_options) {}
};
// node_modules/astro/dist/core/app/entrypoints/virtual/prod.js
var createApp$1 = ({ streaming } = {}) => {
	const app = new App(manifest, streaming);
	app.setFetchHandler(_virtual_astro_fetchable_default);
	return app;
};
// node_modules/astro/dist/core/app/entrypoints/virtual/index.js
var createApp = createApp$1;
// node_modules/@astrojs/runtime/dist/internal/core/render-scope/collect.js
var warnedNoScope = false;
/**
* Runs `fn` inside a fresh per-render collectors store and returns its value
* together with a snapshot of everything recorded while it ran.
*
* When no render scope is installed, collection degrades to *not collecting*:
* warn once per process (when a `logger` is given), run `fn` bare, and return
* `metadata: undefined` ("not tracked") — never wrong attribution.
*
* Invariant: `fn` must not resolve until all recordable work is done — in
* practice, until the response body is fully buffered inside `fn`. The
* snapshot is taken by copy when `fn` resolves, so a late-arriving record (a
* floating promise carrying the async context past buffering) mutates only the
* abandoned store, never the returned metadata.
*/
async function collectPrerenderMetadata(fn, logger, options = {}) {
	const scope = getInstalledRenderScope();
	if (!scope) {
		if (logger && !warnedNoScope) {
			warnedNoScope = true;
			logger.warn("build", "A prerenderer collected metadata but no render scope is installed; install one with `installRenderScope` from `astro/app` — optimized images and incremental metadata will not be collected for prerendered paths.");
		}
		return {
			value: await fn(),
			metadata: void 0
		};
	}
	const store = {
		contentEntries: /* @__PURE__ */ new Set(),
		staticImages: options.staticImages === false ? void 0 : [],
		referencedImages: /* @__PURE__ */ new Set()
	};
	return {
		value: await scope.run(store, fn),
		metadata: {
			contentEntryKeys: [...store.contentEntries],
			staticImages: [...new Map(store.staticImages?.map((image) => [`${image.originalPath}\0${image.hash}`, image])).values()],
			referencedImages: [...store.referencedImages]
		}
	};
}
// node_modules/astro/dist/runtime/prerender/static-paths.js
/**
* Collects all static paths for prerendering.
* Handles calling getStaticPaths on each route and populating the route cache.
*/
var StaticPaths = class {
	#app;
	constructor(app) {
		this.#app = app;
	}
	/**
	* Get all static paths for prerendering with their associated routes.
	* This avoids needing to re-match routes later, which can be incorrect due to route priority.
	*/
	async getAll() {
		const allPaths = [];
		const manifest = this.#app.manifest;
		const routesToGenerate = [];
		for (const { routeData } of manifest.routes) {
			if (!routeData.prerender) continue;
			if (routeIsRedirect(routeData)) {
				routesToGenerate.push(routeData);
				continue;
			}
			if (routeIsFallback(routeData) && manifest.i18n?.fallback) {
				routesToGenerate.push(routeData);
				continue;
			}
			routesToGenerate.push(routeData);
		}
		for (const route of routesToGenerate) for (const currentRoute of eachRouteInRouteData(route)) {
			const paths = await this.#getPathsForRoute(currentRoute);
			for (const path of paths) allPaths.push(path);
		}
		return allPaths;
	}
	/**
	* Like `getAll()`, but also returns the images used while computing the paths
	* (e.g. by calling `getImage()` in `getStaticPaths()`), so Astro can generate them.
	*
	* A custom prerenderer can return this result from its own `getStaticPaths()`.
	*/
	async getAllWithMetadata(options = {}) {
		const { value: paths, metadata } = await collectPrerenderMetadata(() => this.getAll(), void 0, options);
		return {
			paths,
			metadata: metadata && {
				staticImages: metadata.staticImages,
				referencedImages: metadata.referencedImages,
				...metadata.contentEntryKeys.length > 0 ? { contentEntryKeys: metadata.contentEntryKeys } : {}
			}
		};
	}
	/**
	* Get paths for a single route.
	* Note: Does not filter duplicates - that's handled by generate.ts with conflict detection.
	*/
	async #getPathsForRoute(route) {
		const paths = [];
		const manifest = this.#app.manifest;
		const routeCache = this.#app.routeCache ?? getRouteCache(manifest);
		if (route.pathname) {
			let cacheKey;
			if (manifest.incrementalBuild && route.origin !== "internal" && (route.type === "page" || route.type === "endpoint")) {
				const componentInstance = this.#app.getComponentByRoute ? await this.#app.getComponentByRoute(route) : await getEnvironment(manifest).getComponentByRoute(manifest, route);
				if (typeof componentInstance.getCacheKey === "function") {
					const rawKey = await componentInstance.getCacheKey();
					if (rawKey !== void 0) cacheKey = String(rawKey);
				}
			}
			paths.push({
				pathname: route.pathname,
				route,
				cacheKey
			});
			return paths;
		}
		const staticPaths = await callGetStaticPaths({
			mod: this.#app.getComponentByRoute ? await this.#app.getComponentByRoute(route) : await getEnvironment(manifest).getComponentByRoute(manifest, route),
			route: (routeIsRedirect(route) ? route.redirectRoute : routeIsFallback(route) ? getFallbackRoute(route, manifest.routes) : route) ?? route,
			routeCache,
			ssr: manifest.serverLike,
			base: manifest.base,
			trailingSlash: manifest.trailingSlash
		});
		for (const staticPath of staticPaths) {
			const pathname = stringifyParams(staticPath.params, route, manifest.trailingSlash);
			paths.push({
				pathname,
				route,
				cacheKey: staticPath.cacheKey === void 0 ? void 0 : String(staticPath.cacheKey)
			});
		}
		return paths;
	}
};
/**
* Yields the route and its fallback routes
*/
function* eachRouteInRouteData(route) {
	yield route;
	for (const fallbackRoute of route.fallbackRoutes) yield fallbackRoute;
}
// ../../packages/core/dist/defaults.js
/**
* Empty values and defaults.
*
* The editor needs a fully-populated object before it can bind inputs — a
* missing key would make a control uncontrolled. A read fills a missing value
* with the field's empty value. A default fills a field only when an entry is
* created (#221): a changed default never changes stored entries unseen, and a
* cleared field stays cleared.
*/
/** The value of a field that holds nothing. */
function emptyValue(field) {
	switch (field.kind) {
		case "boolean": return false;
		case "repeater":
		case "blocks":
		case "tags": return [];
		case "object": return emptyValues(field.fields);
		case "select":
		case "media":
		case "relation": return field.multiple ? [] : null;
		default: return null;
	}
}
function emptyValues(fields) {
	return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, emptyValue(field)]));
}
/**
* `data` with every field of the model: a missing value is empty, never a
* default, and a key that the model does not declare is left out. The stored
* file keeps such a key (`serializeEntry`).
*/
function withEmptyValues(fields, data) {
	const source = data ?? {};
	const result = {};
	for (const [key, field] of Object.entries(fields)) {
		const value = source[key];
		if (value === void 0) {
			result[key] = emptyValue(field);
			continue;
		}
		if (field.kind === "object") {
			result[key] = withEmptyValues(field.fields, value ?? {});
			continue;
		}
		if (field.kind === "repeater") {
			result[key] = (Array.isArray(value) ? value : []).map((row) => {
				const record = row;
				const filled = withEmptyValues(field.fields, record);
				return isRowKey(record?.["_key"]) ? {
					[ROW_KEY]: record[ROW_KEY],
					...filled
				} : filled;
			});
			continue;
		}
		if (field.kind === "blocks") {
			result[key] = (Array.isArray(value) ? value : []).map((item) => {
				const inner = rowFields(field, item);
				if (!inner || !isRecord$1(item)) return item;
				return {
					...isRowKey(item["_key"]) ? { [ROW_KEY]: item[ROW_KEY] } : {},
					[BLOCK_KEY]: item[BLOCK_KEY],
					...withEmptyValues(inner, item)
				};
			});
			continue;
		}
		result[key] = value;
	}
	return result;
}
// ../../packages/core/dist/parse.js
/**
* Repository files → entry payload.
*
* The inverse of `serializeEntry`. Deliberately tolerant: content in Git can be
* edited by hand, by a script, or by an older version of Mica, so parsing
* repairs what it can — a missing value is empty, and a key that the model does
* not declare is left out of the payload — and refuses only what it cannot
* interpret at all.
*
* Validation is a separate step. `parseEntry` answers "what does this entry
* say"; `validateFields` answers "may it be published".
*/
function parseEntry(fields, files) {
	const data = withEmptyValues(fields, parseJson(files.data));
	for (const [name, contents] of Object.entries(files.documents ?? {})) place$1(fields, data, documentPath(name), contents.replace(/\n$/, ""));
	return data;
}
function parseJson(text) {
	let value;
	try {
		value = JSON.parse(text);
	} catch (error) {
		throw new FormatError(`Content is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
	}
	if (value === null || typeof value !== "object" || Array.isArray(value)) throw new FormatError("Content must be a JSON object.");
	return value;
}
/**
* Writes one rich-text document back into the payload at its dotted path.
*
* Walks the model in step with the data so that a path is only followed where
* the model agrees it leads somewhere — `sections.k3f9a2.body` has to pass
* through a repeater called `sections`, a row with that key, and land on a
* rich-text field called `body`.
*/
function place$1(fields, data, path, contents) {
	const [head = "", ...rest] = path;
	const field = fields[head];
	if (!field) return;
	if (rest.length === 0) {
		if (field.kind === "richText") data[head] = contents;
		return;
	}
	if (field.kind === "object") {
		const child = data[head];
		if (child === null || typeof child !== "object" || Array.isArray(child)) return;
		place$1(field.fields, child, rest, contents);
		return;
	}
	if (hasRows(field)) {
		const [segment, ...tail] = rest;
		const rows = data[head];
		if (!Array.isArray(rows)) return;
		const row = rows.find((item) => item !== null && typeof item === "object" && item["_key"] === segment);
		if (row === null || typeof row !== "object" || Array.isArray(row)) return;
		const inner = rowFields(field, row);
		if (inner) place$1(inner, row, tail, contents);
	}
}
// ../../packages/core/dist/references.js
/**
* The index of a reference set: the id and title of each item, which the Astro
* loader writes to `.mica/references/<name>.json` beside the model. Mica reads
* the index, never the website's file, so the self-hosted Mica needs nothing
* but the content repository.
*/
var REFERENCES_DIR = ".mica/references";
var referenceIndexPath = (name) => `${REFERENCES_DIR}/${name}.json`;
/** One item on each line, so that a changed item is one changed line in a diff. */
function serializeReferenceIndex(items) {
	if (items.length === 0) return "[]\n";
	return `[\n${items.map((item) => `  ${JSON.stringify({
		id: item.id,
		title: item.title
	})}`).join(",\n")}\n]\n`;
}
/** The items of an index file. Throws for a file that is not one. */
function parseReferenceIndex(text) {
	const raw = JSON.parse(text);
	if (!Array.isArray(raw)) throw new Error("A reference index is a list of { id, title }.");
	return raw.map((item, index) => {
		const { id, title } = item ?? {};
		if (typeof id !== "string" || typeof title !== "string") throw new Error(`Item ${index + 1} of a reference index needs a text id and title.`);
		return {
			id,
			title
		};
	});
}
/** The index of a reference set, or null when it is not in the content. */
async function readReferenceIndex(source, name) {
	const text = await source.read(referenceIndexPath(name));
	return text === null ? null : parseReferenceIndex(text);
}
// ../../packages/core/dist/links.js
/**
* The links of a document, by one rule: relations, media fields, and the
* images and links in its rich text. The reference check, the media uses, the
* removal check, the Publish needs and `mica check` all read them here.
*/
/** Every link of a document, nested fields included. */
function documentLinks(fields, data) {
	const found = [];
	walkFields(fields, data, (field, value, at) => {
		const here = at.join(".");
		if (field.kind === "relation" || field.kind === "media") (Array.isArray(value) ? value : value == null ? [] : [value]).forEach((item, index) => {
			const name = field.multiple ? `${here}.${index}` : here;
			const target = field.kind === "media" ? isRecord$1(item) ? item["path"] : void 0 : item;
			if (typeof target !== "string" || target === "") return;
			found.push(field.kind === "relation" ? {
				kind: "relation",
				field: name,
				collection: field.collection,
				id: target
			} : {
				kind: "media",
				field: name,
				path: target.replace(/^\//, ""),
				...altOf(isRecord$1(item) && item["alt"])
			});
		});
		else if (field.kind === "richText" && typeof value === "string") {
			const { blocks } = readTextBlocks(field, value);
			found.push(...richTextLinks(withoutTextBlocks(value, blocks.filter((block) => !block.lossy)), here));
			for (const [index, block] of blocks.entries()) for (const link of documentLinks(block.fields, block.values)) found.push({
				...link,
				field: `${here}.${index}.${link.field}`
			});
		}
	});
	return found;
}
var altOf = (alt) => typeof alt === "string" && alt.trim() !== "" ? { alt } : {};
/**
* The images and links of one rich-text value. A web address is none. Every
* target counts as a link, also one in code: a file that the text names is in use.
*/
function richTextLinks(text, field) {
	const images = markdocImages(text).filter(({ target }) => !isWebAddress(target));
	const found = images.map(({ target, alt }) => ({
		kind: "image",
		field,
		target,
		path: resolveMarkdocTarget(target),
		...altOf(alt)
	}));
	const imageTargets = new Set(images.map(({ target }) => target));
	for (const target of markdocTargets(text)) {
		if (imageTargets.has(target)) continue;
		const path = resolveMarkdocTarget(target);
		if (path !== null) found.push({
			kind: "link",
			field,
			target,
			path
		});
		if (isMediaPath(target) && target.slice(1) !== path) found.push({
			kind: "link",
			field,
			target,
			path: target.slice(1)
		});
	}
	return found;
}
// ../../packages/core/dist/read.js
/**
* Entry discovery.
*
* Turns a content directory into payloads, using the layout rules `layout.ts`
* defines. Nothing here decides where a file belongs, so a directory written by
* the editor and a directory written by hand are read the same way — and the
* Astro build and the Mica server read them identically, because they run this
* same code over different sources.
*/
/**
* Optional manual ordering for a collection, listing IDs in the order an
* editor arranged them.
*
* A separate file rather than a field on each entry, because order is a
* property of the collection: writing it into the entries would make a single
* drag rewrite every one of them, and the resulting Git diff would say nothing
* about what changed.
*/
var ORDER_FILE = "_order.json";
/** Raised with the offending path attached, which a bare parse error lacks. */
var ContentReadError = class extends Error {
	path;
	name = "ContentReadError";
	constructor(message, path, options) {
		super(message, options);
		this.path = path;
	}
};
async function readCollection(source, def, name) {
	const ordered = await applyOrder(source, name, await collectionIds(source, name));
	return entriesOf(def, ordered, await mapLimit(ordered, 8, (id) => readEntry(source, def.fields, entryFolder(name, id))));
}
function entriesOf(def, ordered, read) {
	const entries = [];
	ordered.forEach((id, position) => {
		const data = read[position];
		if (data) entries.push({
			id,
			position,
			data: withId(def, data, id)
		});
	});
	return entries;
}
/**
* A collection's manual order as its `_order.json` lists it, or null when there
* is none. Throws `ContentReadError` for a file that is not a JSON array.
*/
async function readOrder(source, name) {
	const path = `${name}/${ORDER_FILE}`;
	const raw = await source.read(path);
	if (raw === null) return null;
	let listed;
	try {
		listed = JSON.parse(raw);
	} catch (error) {
		throw new ContentReadError(`${path} is not valid JSON.`, path, { cause: error });
	}
	if (!Array.isArray(listed)) throw new ContentReadError(`${path} must be an array of IDs.`, path);
	return listed;
}
/**
* `fn` over `items`, at most `limit` at a time, with the results in order.
* After a failure no new item starts, and the error of the first failing item
* in list order is thrown, so the same broken entry is named every time.
*/
async function mapLimit(items, limit, fn) {
	const results = new Array(items.length);
	const errors = /* @__PURE__ */ new Map();
	let next = 0;
	const worker = async () => {
		while (next < items.length && errors.size === 0) {
			const index = next++;
			try {
				results[index] = await fn(items[index]);
			} catch (error) {
				errors.set(index, error);
			}
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	if (errors.size > 0) throw errors.get(Math.min(...errors.keys()));
	return results;
}
/** The entry's ID is its folder name: the ID field says the same, whatever the file holds. */
function withId(def, data, id) {
	const key = resolveIdField(def);
	return key ? {
		...data,
		[key]: id
	} : data;
}
/**
* One entry of a collection, or null when the source has no such entry.
*
* Reading a single document matters where the neighbours must not: comparing
* a pending change against the repository has to work even when an unrelated
* entry in the same collection is malformed.
*/
async function readCollectionEntry(source, def, name, id) {
	const data = await readEntry(source, def.fields, entryFolder(name, id));
	return data && withId(def, data, id);
}
/**
* The IDs of a collection: its folders, from one listing, without reading
* any entry. A folder without an `index.json` (an upload for an entry that is
* not saved yet, or one that a discard left empty) is listed too: check the
* data file before counting it. Files, such as the order file or a README, are
* skipped, because a content repository belongs to its owner and may hold
* things Mica did not put there.
*/
async function collectionIds(source, name) {
	return (await source.list(name)).filter((item) => item.type === "directory" && isValidId(item.name)).map((item) => item.name).sort(byCodeUnits);
}
/**
* The order of IDs without `_order.json`: by UTF-16 code unit, as Git lists
* files, the same on every machine and in every source.
*/
function byCodeUnits(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
/**
* Reorders IDs to match `_order.json`.
*
* Tolerant in both directions: an ID the file does not mention goes after the
* ones it does, and an ID the file mentions but which no longer exists is
* dropped. Either happens routinely when someone adds or deletes an entry in
* Git without touching the order file.
*/
async function applyOrder(source, name, ids) {
	const listed = await readOrder(source, name);
	if (listed === null) return ids;
	const available = new Set(ids);
	return [...listed.filter((id) => typeof id === "string" && available.delete(id)), ...ids.filter((id) => available.has(id))];
}
/**
* A singleton's payload, or null when the repository has no file for it yet.
*
* Null rather than an error: a site is normally deployed before every settings
* form has been filled in, and the collection schema is a better place to
* report a missing required value than the reader is.
*/
async function readSingleton(source, def, name) {
	return readEntry(source, def.fields, entryFolder(name));
}
/** An entry's data from its folder, or null when the folder has no `index.json`. */
async function readEntry(source, fields, folder) {
	const dataPath = `${folder}/${INDEX_FILE}`;
	const data = await source.read(dataPath);
	if (data === null) return null;
	const documents = await readDocuments(source, folder);
	let parsed;
	try {
		parsed = parseEntry(fields, {
			data,
			documents
		});
	} catch (error) {
		if (error instanceof FormatError) throw new ContentReadError(`${dataPath}: ${error.message}`, dataPath, { cause: error });
		throw error;
	}
	return parsed;
}
async function readDocuments(source, base) {
	const documents = {};
	for (const item of await source.list(base)) {
		if (item.type !== "file" || !item.name.endsWith(".mdoc")) continue;
		const contents = await source.read(`${base}/${item.name}`);
		if (contents !== null) documents[item.name] = contents;
	}
	return documents;
}
/**
* Finds the relations and media paths of a document that point at nothing in
* `source`. Caches what it reads, so one check per build or per publication
* reads each target once. `knownIds` gives the IDs of a collection that the
* caller has already read.
*/
function createReferenceCheck(site, source, knownIds = () => void 0) {
	const entries = /* @__PURE__ */ new Map();
	const directories = /* @__PURE__ */ new Map();
	const entryExists = (collection, id) => {
		const known = knownIds(collection);
		if (known) return Promise.resolve(known.has(id));
		const key = `${collection}/${id}`;
		if (!entries.has(key)) entries.set(key, source.read(entryDataPath(collection, id)).then((data) => data !== null, () => false));
		return entries.get(key);
	};
	/** The ids of a reference set's index; null when the index is missing or broken. */
	const referenceIds = /* @__PURE__ */ new Map();
	const idsOf = (name) => {
		if (!referenceIds.has(name)) referenceIds.set(name, readReferenceIndex(source, name).then((items) => items ? new Set(items.map((item) => item.id)) : null, () => null));
		return referenceIds.get(name);
	};
	const fileExists = async (path) => {
		const slash = path.lastIndexOf("/");
		const directory = slash === -1 ? "" : path.slice(0, slash);
		if (!directories.has(directory)) {
			const names = source.list(directory).then((items) => new Set(items.map((item) => item.name)), () => /* @__PURE__ */ new Set());
			directories.set(directory, names);
		}
		return (await directories.get(directory)).has(path.slice(slash + 1));
	};
	/** Another `/path` is no problem: it can be a file of the website, such as one in Astro's `public/` folder. */
	const imageIssue = async (link) => {
		if (link.path !== null) return await fileExists(link.path) ? null : {
			path: link.field,
			message: `The image "/${link.path}" does not exist.`
		};
		if (link.target.startsWith("/")) return null;
		return {
			path: link.field,
			message: `The image "${link.target}" is not in the media library. Its path must start with "/media/".`
		};
	};
	const relationIssue = async (link) => {
		const target = site.collections[link.collection];
		const set = site.references?.[link.collection];
		if (target && !await entryExists(link.collection, link.id)) return {
			path: link.field,
			message: `Links to "${link.id}" in ${target.label}, which does not exist.`
		};
		if (!set) return null;
		const ids = await idsOf(set.name);
		if (!ids) return {
			path: link.field,
			message: `${set.label} has no index in ${referenceIndexPath(set.name)}. Build the website, and commit the file.`
		};
		return ids.has(link.id) ? null : {
			path: link.field,
			message: `Links to "${link.id}" in ${set.label}, which does not exist.`
		};
	};
	return {
		/** The images of the document's rich text: those whose file exists, and the problems. */
		async richTextImages(fields, data) {
			const found = [];
			const issues = [];
			for (const link of documentLinks(fields, data)) {
				if (link.kind !== "image") continue;
				const issue = await imageIssue(link);
				if (issue) issues.push(issue);
				else if (link.path !== null) found.push({
					target: link.target,
					path: link.path
				});
			}
			return {
				found,
				issues
			};
		},
		/**
		* One issue for each broken relation and missing file, at the field's path.
		* With `images`, also each image in rich text that is missing, or that is not in the media library.
		* A link in rich text is not checked: `/about` can be a page of the website.
		*/
		async issues(fields, data, { images = false } = {}) {
			const links = documentLinks(fields, data);
			const issues = [];
			if (images) for (const link of links) {
				const issue = link.kind === "image" ? await imageIssue(link) : null;
				if (issue) issues.push(issue);
			}
			for (const link of links) if (link.kind === "relation") {
				const issue = await relationIssue(link);
				if (issue) issues.push(issue);
			} else if (link.kind === "media" && !await fileExists(link.path)) issues.push({
				path: link.field,
				message: `The file "/${link.path}" does not exist.`
			});
			return issues;
		}
	};
}
/**
* Where the manifest lives, relative to the content root. The Astro build writes it, the developer
* commits it, and Mica reads it like content: nothing to mount, and a model change shows in a diff.
* Below the content root because Mica reads nothing above it; hidden because it is build output.
*/
var MANIFEST_PATH = ".mica/schema.json";
/** The definitions with only the names of the blocks in each `blocks()` field: `readManifest` puts the blocks back. */
function plain(defs) {
	return Object.fromEntries(Object.entries(defs).map(([name, def]) => [name, {
		...def,
		fields: withoutDefinitions(def.fields)
	}]));
}
function createManifest(site, generatedBy) {
	return {
		protocolVersion: 1,
		contentVersion: 1,
		generatedBy,
		...site.label !== void 0 ? { label: site.label } : {},
		...site.locales ? {
			locales: site.locales,
			defaultLocale: site.defaultLocale
		} : {},
		...site.fallback ? { fallback: site.fallback } : {},
		...site.prefixDefaultLocale ? { prefixDefaultLocale: true } : {},
		collections: plain(site.collections),
		singletons: plain(site.singletons),
		...site.groups ? { groups: site.groups } : {},
		...site.references ? { references: site.references } : {},
		...site.blocks ? { blocks: site.blocks } : {},
		...site.plugins ? { plugins: site.plugins } : {}
	};
}
// ../../packages/core/dist/manifest.js
/** Each field kind and option that this build does not know, as `"path" (kind)` or `"path" (option name)`. */
function unknownFieldParts(fields, at = []) {
	return Object.entries(fields).flatMap(([key, field]) => {
		const here = [...at, key].join(".");
		if (!isFieldKind(field.kind)) return [`"${here}" (${String(field.kind)})`];
		const known = [...COMMON_OPTIONS, ...FIELD_OPTIONS[field.kind]];
		const options = Object.keys(field).filter((option) => !known.includes(option)).map((option) => `"${here}" (option ${option})`);
		if (field.kind === "blocks" || field.kind === "richText") {
			const inBlocks = Object.entries(field.definitions ?? {}).flatMap(([name, block]) => unknownFieldParts(block.fields, [
				...at,
				key,
				name
			]));
			return [...options, ...inBlocks];
		}
		const nested = field.kind === "object" || field.kind === "repeater" ? unknownFieldParts(field.fields, [...at, key]) : [];
		return [...options, ...nested];
	});
}
// ../../packages/astro/dist/app-preview/node-fs.js
var text$1 = new TextDecoder();
/** As a `Buffer`, as far as templates use one. */
var Bytes = class extends Uint8Array {
	toString(kind) {
		if (kind !== "base64") return text$1.decode(this);
		let raw = "";
		for (let at = 0; at < this.length; at += 8192) raw += String.fromCharCode(...this.subarray(at, at + 8192));
		return btoa(raw);
	}
};
var place = (path) => path instanceof URL ? decodeURIComponent(path.pathname) : String(path);
function readFileSync(path, options) {
	const found = micaHost.read(place(path));
	if (!found) throw Object.assign(/* @__PURE__ */ new Error(`ENOENT: no such file or directory, open '${place(path)}'`), { code: "ENOENT" });
	return (typeof options === "string" ? options : options?.encoding) ? text$1.decode(found) : new Bytes(found);
}
function readdirSync(path, options) {
	const { withFileTypes = false, recursive = false } = typeof options === "object" && options ? options : {};
	const folder = place(path).replace(/\/+$/, "");
	const names = (start) => micaHost.list(`${folder}/${start}`.replace(/\/$/, "")).flatMap((name) => [start + name, ...recursive && statSync(`${folder}/${start}${name}`).isDirectory() ? names(`${start}${name}/`) : []]);
	if (!withFileTypes) return names("");
	return names("").map((name) => {
		const at = `${folder}/${name}`, end = at.lastIndexOf("/");
		return {
			name: at.slice(end + 1),
			parentPath: at.slice(0, end),
			isFile: () => statSync(at).isFile(),
			isDirectory: () => statSync(at).isDirectory(),
			isSymbolicLink: () => false
		};
	});
}
function statSync(path, options) {
	const at = place(path);
	if (!micaHost.exists(at)) {
		if (options?.throwIfNoEntry === false) return void 0;
		throw Object.assign(/* @__PURE__ */ new Error(`ENOENT: no such file or directory, stat '${at}'`), { code: "ENOENT" });
	}
	const found = micaHost.read(at);
	return {
		size: found?.length ?? 0,
		isFile: () => found !== null,
		isDirectory: () => found === null
	};
}
var readFile = async (path, options) => readFileSync(path, options);
var readdir = async (path, options) => readdirSync(path, options);
var no$4 = (name) => () => {
	throw new Error(`The preview cannot use node:fs (${name}).`);
}, writeFileSync = no$4("writeFileSync"), mkdirSync = no$4("mkdirSync"), realpathSync = no$4("realpathSync"), unlinkSync = no$4("unlinkSync"), mkdir = no$4("mkdir"), writeFile = no$4("writeFile");
// \0mica-node:url
var no$3 = (n) => new Proxy(function() {}, {
	apply() {
		throw new Error("The preview cannot use node:url (" + n + ").");
	},
	construct() {
		throw new Error("The preview cannot use node:url (" + n + ").");
	}
});
var real$3 = /* @__PURE__ */ globalThis.process?.getBuiltinModule?.("node:url");
real$3?.Url;
real$3?.parse;
real$3?.resolve;
real$3?.resolveObject;
real$3?.format;
real$3?.URL;
real$3?.URLPattern;
real$3?.URLSearchParams;
real$3?.domainToASCII;
real$3?.domainToUnicode;
real$3?.pathToFileURL;
var _fileURLToPath = real$3?.fileURLToPath ?? /* @__PURE__ */ no$3("fileURLToPath");
real$3?.fileURLToPathBuffer;
real$3?.urlToHttpOptions;
// ../../packages/astro/dist/app-preview/node-crypto.js
/** `node:crypto` for the templates: only the hashes that name a file. The one of a web view is not immediate. */
var text = new TextEncoder();
var rotate = (value, by) => value >>> by | value << 32 - by;
/** The message in blocks of 16 words, with its end and its length. */
function words(bytes) {
	const all = new Uint32Array(((bytes.length + 8 >> 6) + 1) * 16);
	bytes.forEach((byte, at) => all[at >> 2] |= byte << 24 - (at & 3) * 8);
	all[bytes.length >> 2] |= 128 << 24 - (bytes.length & 3) * 8;
	all[all.length - 1] = bytes.length * 8;
	all[all.length - 2] = Math.floor(bytes.length / 536870912);
	return all;
}
function sha1(bytes) {
	const all = words(bytes);
	const state = [
		0x67452301,
		0xefcdab89,
		0x98badcfe,
		271733878,
		0xc3d2e1f0
	];
	const w = /* @__PURE__ */ new Uint32Array(80);
	for (let at = 0; at < all.length; at += 16) {
		for (let i = 0; i < 80; i++) w[i] = i < 16 ? all[at + i] : rotate(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 31);
		let [a, b, c, d, e] = state;
		for (let i = 0; i < 80; i++) {
			const [f, k] = i < 20 ? [b & c | ~b & d, 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [b & c | b & d | c & d, 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
			const next = rotate(a, 27) + f + e + k + w[i] | 0;
			[e, d, c, b, a] = [
				d,
				c,
				rotate(b, 2),
				a,
				next
			];
		}
		[
			a,
			b,
			c,
			d,
			e
		].forEach((value, i) => state[i] = state[i] + value >>> 0);
	}
	return state;
}
/** The first bits of the roots of the first primes, which SHA-256 uses. */
var primes = [];
for (let next = 2; primes.length < 64; next++) if (primes.every((prime) => next % prime !== 0)) primes.push(next);
var bits = (value) => (value - Math.floor(value)) * 4294967296 >>> 0;
function sha256(bytes) {
	const all = words(bytes);
	const state = primes.slice(0, 8).map((prime) => bits(Math.sqrt(prime)));
	const k = primes.map((prime) => bits(Math.cbrt(prime)));
	const w = /* @__PURE__ */ new Uint32Array(64);
	for (let at = 0; at < all.length; at += 16) {
		for (let i = 0; i < 64; i++) {
			const [x, y] = [w[i - 15] ?? 0, w[i - 2] ?? 0];
			w[i] = i < 16 ? all[at + i] : w[i - 16] + (rotate(x, 7) ^ rotate(x, 18) ^ x >>> 3) + w[i - 7] + (rotate(y, 17) ^ rotate(y, 19) ^ y >>> 10);
		}
		let [a, b, c, d, e, f, g, h] = state;
		for (let i = 0; i < 64; i++) {
			const one = h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + (e & f ^ ~e & g) + k[i] + w[i] | 0;
			const two = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
			[h, g, f, e, d, c, b, a] = [
				g,
				f,
				e,
				d + one | 0,
				c,
				b,
				a,
				one + two | 0
			];
		}
		[
			a,
			b,
			c,
			d,
			e,
			f,
			g,
			h
		].forEach((value, i) => state[i] = state[i] + value >>> 0);
	}
	return state;
}
/** For a phone. */
function ownHash(name) {
	const make = {
		sha1,
		sha256
	}[name.replace("-", "").toLowerCase()];
	if (!make) throw new Error(`The preview has no hash ${name}.`);
	const parts = [];
	const me = {
		update(data) {
			parts.push(typeof data === "string" ? text.encode(data) : data);
			return me;
		},
		digest(kind) {
			const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
			parts.reduce((at, part) => (all.set(part, at), at + part.length), 0);
			const hex = make(all).map((word) => word.toString(16).padStart(8, "0")).join("");
			if (kind === "hex") return hex;
			const raw = btoa(hex.replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16))));
			return kind === "base64url" ? raw.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : raw;
		}
	};
	return me;
}
/** Node's own module, on a host with Node. A phone has only the hashes above. */
var real$2 = globalThis.process?.getBuiltinModule?.("node:crypto");
var createHash = real$2?.createHash ?? ownHash;
real$2?.randomBytes;
real$2?.createHmac;
real$2?.timingSafeEqual;
real$2?.createCipheriv;
real$2?.createDecipheriv;
// \0mica-node:os
var no$1 = (n) => new Proxy(function() {}, {
	apply() {
		throw new Error("The preview cannot use node:os (" + n + ").");
	},
	construct() {
		throw new Error("The preview cannot use node:os (" + n + ").");
	}
});
var real$1 = /* @__PURE__ */ globalThis.process?.getBuiltinModule?.("node:os");
real$1?.arch;
real$1?.availableParallelism;
real$1?.cpus;
real$1?.endianness;
real$1?.freemem;
real$1?.getPriority;
real$1?.homedir;
real$1?.hostname;
real$1?.loadavg;
real$1?.networkInterfaces;
real$1?.platform;
real$1?.release;
real$1?.setPriority;
var _tmpdir = real$1?.tmpdir ?? /* @__PURE__ */ no$1("tmpdir");
real$1?.totalmem;
real$1?.type;
real$1?.userInfo;
real$1?.uptime;
real$1?.version;
real$1?.machine;
real$1?.constants;
real$1?.EOL;
real$1?.devNull;
// ../../packages/core/dist/node.js
/**
* @micacms/core/node — the parts that need a filesystem.
*
* A separate entry point because the main one is bundled into the editor, which
* runs in a browser. A `node:fs` import in that graph is at best dead weight and
* at worst a build failure, so the boundary is drawn here rather than left to a
* bundler to work out.
*/
/**
* Reads a content directory in a checked-out repository.
*
* A missing file is not an error: an entry with no rich text has no `.mdoc`
* beside it, and a collection an editor has not filled in yet is an empty
* directory. Refusing to build over either would be wrong. Anything else — a
* permission problem, a path that escapes the root — is raised, because it
* means the content that was asked for is not there.
*/
function fileSystemSource(root) {
	const base = resolve(root);
	return {
		origin: base,
		async read(path) {
			try {
				return await readFile(within(base, path, { allowRoot: true }), "utf8");
			} catch (error) {
				if (isMissing(error)) return null;
				throw error;
			}
		},
		async list(path) {
			let items;
			try {
				items = await readdir(within(base, path, { allowRoot: true }), { withFileTypes: true });
			} catch (error) {
				if (isMissing(error)) return [];
				throw error;
			}
			return items.filter((item) => item.isFile() || item.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).map((item) => ({
				name: item.name,
				type: item.isFile() ? "file" : "directory"
			}));
		}
	};
}
/**
* Resolves `path` inside `base`, or refuses.
*
* Exported because every filesystem-backed implementation needs exactly this
* check, and it is the boundary where a traversal would become a real read or
* a real write. The root itself is refused unless `allowRoot` is set, so that a
* write or a delete can never name the whole content root.
*/
function within(base, path, options = {}) {
	if (isAbsolute(path)) throw new ContentPathError(`Content path "${path}" must be relative to the content root.`);
	const relative = contentPath(path, options);
	const root = resolve(base);
	const full = resolve(root, relative);
	if (full !== root && !full.startsWith(root + "/")) throw new ContentPathError(`Content path "${path}" escapes the content root.`);
	return full;
}
/** ENOENT, and ENOTDIR for a path whose parent turned out to be a file. */
function isMissing(error) {
	const code = error?.code;
	return code === "ENOENT" || code === "ENOTDIR";
}
/**
* Where the marker of a content root is: a file in the system's temp folder,
* named by the content root's real path. Never in the repository, so no
* `.gitignore` is needed and it never shows as a change.
*/
function devServerMarkerPath(contentRoot) {
	let real = resolve(contentRoot);
	try {
		real = realpathSync(real);
	} catch {}
	return join(_tmpdir(), "mica", `dev-server-${createHash("sha256").update(real).digest("hex").slice(0, 16)}.json`);
}
var real = /* @__PURE__ */ globalThis.process?.getBuiltinModule?.("node:util");
real?._errnoException;
real?._exceptionWithHostPort;
real?._extend;
real?.callbackify;
real?.convertProcessSignalToExitCode;
real?.debug;
real?.debuglog;
real?.deprecate;
real?.format;
real?.styleText;
real?.formatWithOptions;
real?.getCallSites;
real?.getSystemErrorMap;
real?.getSystemErrorName;
real?.getSystemErrorMessage;
real?.inherits;
real?.inspect;
real?.isArray;
real?.isDeepStrictEqual;
real?.promisify;
real?.stripVTControlCharacters;
real?.toUSVString;
real?.transferableAbortSignal;
real?.transferableAbortController;
real?.aborted;
real?.types;
real?.parseEnv;
real?.parseArgs;
real?.TextDecoder;
real?.TextEncoder;
real?.MIMEType;
real?.MIMEParams;
real?.diff;
real?.setTraceSigInt;
// ../../packages/astro/dist/built-commit.js
/** The loader and `micaPreview()` can load as two copies of this module, in Astro's two module graphs, so this is on `globalThis`. */
var ROOT$1 = Symbol.for("@micacms/astro/built-content-root");
var holder$1 = globalThis;
/** From the loader, which knows the content root. */
var contentIsBuiltFrom = (root) => void (holder$1[ROOT$1] = root);
// ../../packages/astro/dist/dev-server.js
/**
* Tells the local editor that `astro dev` runs for a content root, so that it
* can offer "Preview": the dev server reads the saved drafts. A file in the
* system's temp folder, never in the repository; the process deletes it when
* it stops, also on Ctrl+C, and the editor ignores a file of a process that is
* gone. Two dev servers of one content root share the file: when the other one
* stops and deletes it, this one writes it again.
*/
/** How often a dev server looks whether its marker is still there. */
var MARKER_CHECK_MS = 2e3;
var STATE$1 = Symbol.for("@micacms/astro/dev-server");
function state() {
	const holder = globalThis;
	return holder[STATE$1] ??= {
		markers: /* @__PURE__ */ new Map(),
		stopHooked: false,
		watching: false,
		stopping: false
	};
}
/**
* The address from the config, or with the port that the server listens on.
* Astro takes another port when the config's port is busy; only an
* integration learns it, so without `micaPreview()` the config's port stays.
*/
function devServerAddress(config, port = config?.server?.port ?? 4321) {
	return `http://localhost:${port}${(config?.base ?? "/").replace(/\/+$/, "")}`;
}
function write(path, config, port) {
	const marker = {
		pid: process.pid,
		address: devServerAddress(config, port),
		confirmed: port !== void 0
	};
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${JSON.stringify(marker)}\n`, "utf8");
}
/** Deletes the marker if it is still this process's: another dev server of the same content root can have written it since. */
function remove(path) {
	try {
		if (JSON.parse(readFileSync(path, "utf8")).pid === process.pid) unlinkSync(path);
	} catch {}
}
/** Whether a process runs. `EPERM` means it runs, under another user. */
function runs(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}
/** The marker's file names no dev server that runs: it is gone, cannot be read, or its process ended. */
function free(path) {
	try {
		const marker = JSON.parse(readFileSync(path, "utf8"));
		return !Number.isInteger(marker.pid) || !runs(marker.pid);
	} catch {
		return true;
	}
}
/**
* Writes a marker again when it is free. A marker of another dev server that
* runs stays: two dev servers never take it from each other in turns.
*/
function watch(current) {
	if (current.watching) return;
	current.watching = true;
	setInterval(() => {
		if (current.stopping) return;
		current.markers.forEach((config, path) => {
			try {
				if (free(path)) write(path, config, current.port);
			} catch {}
		});
	}, MARKER_CHECK_MS).unref();
}
/** Neither Astro nor Vite handles SIGINT, so Ctrl+C ends the process without its `exit` event. */
function hookStop(current) {
	if (current.stopHooked) return;
	current.stopHooked = true;
	const removeAll = () => {
		current.stopping = true;
		current.markers.forEach((_, path) => remove(path));
	};
	process.once("exit", removeAll);
	for (const signal of [
		"SIGINT",
		"SIGTERM",
		"SIGHUP"
	]) process.prependOnceListener(signal, () => {
		removeAll();
		if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
	});
}
/** Writes the marker of this process. Returns a function that deletes it. */
function announceDevServer(contentRoot, config) {
	const path = devServerMarkerPath(contentRoot);
	const current = state();
	write(path, config, current.port);
	current.markers.set(path, config);
	hookStop(current);
	watch(current);
	return () => {
		current.markers.delete(path);
		remove(path);
	};
}
// ../../packages/astro/dist/images.js
/**
* Image fields reach Astro through its own `image()`, which resolves a path
* against the entry's file, optimizes the image and gives `ImageMetadata`. A
* site then needs no helper: `<Image {...entry.data.cover} />`, which is `{ src, alt }`.
*/
/**
* Rewrites the paths of `media({ accept: "image" })` fields, such as
* `/media/house.jpg`, to paths from the entry's data file.
*/
function imagePathsFromEntry(fields, data, dataFile) {
	const from = posix.dirname(dataFile);
	const relative = (path) => {
		if (typeof path !== "string" || path === "") return path;
		return posix.relative(from, contentPath(path));
	};
	const one = (value) => isRecord$1(value) && "path" in value ? {
		...value,
		path: relative(value["path"])
	} : value;
	return mapFields(fields, data, (field, value) => {
		if (field.kind !== "media" || field.accept !== "image") return value;
		return Array.isArray(value) ? value.map(one) : one(value);
	});
}
/**
* The images of an entry's rich text whose files exist, each as Markdoc writes
* it (`path`) and as a path from the entry's data file (`src`), which `image()`
* resolves. `found` comes from the reference check of `@micacms/core`.
*/
function richTextImageSources(found, dataFile) {
	const folder = posix.dirname(dataFile);
	const sources = /* @__PURE__ */ new Map();
	for (const { target, path } of found) sources.set(target, posix.relative(folder, path));
	return [...sources].map(([path, src]) => ({
		path,
		src
	}));
}
/** The definitions of the blocks that the rich texts of a document permit, by name. */
var textBlockDefinitions = (fields) => Object.assign({}, ...Object.values(fields).map((field) => field.kind === "richText" ? field.definitions : Object.assign({}, ...innerFields(field).map(textBlockDefinitions))));
/**
* The blocks in an entry's rich text: each tag as written (`source`), and its values with the image paths from the
* entry's data file, which `image()` resolves. The check of the rich text reports a block that is not valid.
*/
function richTextBlocks(fields, data, dataFile) {
	const found = /* @__PURE__ */ new Map();
	walkFields(fields, data, (field, text) => {
		if (field.kind !== "richText" || typeof text !== "string") return;
		for (const block of readTextBlocks(field, text).blocks) if (validateFields(block.fields, block.values).ok) found.set(block.source, {
			[BLOCK_KEY]: block.name,
			...imagePathsFromEntry(block.fields, block.values, dataFile)
		});
	});
	return [...found].map(([source, block]) => ({
		source,
		block
	}));
}
// ../../packages/astro/dist/manifest.js
/** The protocol manifest this project publishes; the loaders write it. */
/**
* Mica holds no model of its own. The Astro project is the only place a
* collection is defined, and this is how it says so.
*/
function manifestFor(site) {
	return createManifest(site, "@micacms/astro");
}
// ../../packages/astro/dist/preview/mark.js
/** The loader's side of the field markers: which values get one, and when. */
/** A path, an anchor or an address with a scheme: a template puts it in `href`, where a marker breaks the link. */
var ADDRESS = /^(\/|#|[a-z][a-z0-9+.-]*:)\S*$/i;
/** A phone number: a template makes a `tel:` link of it. */
var PHONE = /^\+?[\d\s()./-]{6,}$/;
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
/**
* An image with alt text, `{ src, alt }`, with the marker in its alt text: the
* page writes it into `alt`. The `src` is not touched: in the content store it
* is a reference that Astro resolves when the page renders.
*/
function markImage(image, marker) {
	return isRecord(image) && typeof image["alt"] === "string" ? {
		...image,
		alt: image["alt"] + encodeMarker(marker)
	} : image;
}
/**
* Adds a marker to each text and textarea value that a page shows as text, to
* each rich text (`renderRichText` takes it off again and marks each block),
* and to each image of a media field with alt text, with its place in a gallery.
*/
function markFields(fields, data, document, id) {
	return mapFields(fields, data, (field, value, path) => {
		const marker = {
			document,
			id,
			path: path.join(".")
		};
		if (field.kind === "media") return Array.isArray(value) ? value.map((item, block) => markImage(item, {
			...marker,
			block
		})) : markImage(value, marker);
		if (typeof value !== "string" || value === "") return value;
		if (field.kind === "richText" || (field.kind === "text" || field.kind === "textarea") && !ADDRESS.test(value) && !PHONE.test(value)) return value + encodeMarker(marker);
		return value;
	});
}
/** Markers only in `astro dev`, and only for the preview's dev server. */
var previewMarkersEnabled = (dev) => dev && ["1", "true"].includes(process.env["MICA_PREVIEW"] ?? "");
// ../../packages/astro/dist/preview/imported.js
/**
* The JSON files of the content that code imports itself, such as the words of
* a filter: `import words from "../content/labels/index.json"`. They do not go
* through a loader, so the preview's dev server marks their texts when Vite reads them.
*/
/** The loader and `micaPreview()` can load as two copies of this module, in Astro's two module graphs, so this is on `globalThis`. */
var STATE = Symbol.for("@micacms/astro/preview-models");
var holder = globalThis;
/** The loader tells the model of a content root. */
function previewModel(root, site) {
	(holder[STATE] ??= /* @__PURE__ */ new Map()).set(realpathSync(root), site);
}
// ../../packages/astro/dist/references.js
/**
* The index of each reference set: the loader reads the website's file and
* writes the id and title of each item to `.mica/references/<name>.json`, which
* the repository carries to Mica beside the model. In CI it only checks it.
*/
/** The rows of a CSV text with a header row: comma or semicolon, quotes as in RFC 4180. */
function parseCsv(text) {
	const firstLine = text.slice(0, text.search(/\r?\n|$/));
	const delimiter = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
	const rows = [];
	let row = [];
	let cell = "";
	let quoted = false;
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (quoted) {
			if (char === "\"" && text[index + 1] === "\"") cell += "\"", index++;
			else if (char === "\"") quoted = false;
			else cell += char;
		} else if (char === "\"" && cell === "") quoted = true;
		else if (char === delimiter) row.push(cell), cell = "";
		else if (char === "\n" || char === "\r") {
			if (char === "\r" && text[index + 1] === "\n") index++;
			row.push(cell), rows.push(row), row = [], cell = "";
		} else cell += char;
	}
	if (cell !== "" || row.length > 0) row.push(cell), rows.push(row);
	const [header, ...body] = rows.filter((line) => line.some((value) => value !== ""));
	if (!header) return [];
	const keys = header.map((key) => key.replace(/^﻿/, "").trim());
	return body.map((line) => Object.fromEntries(keys.map((key, column) => [key, line[column] ?? ""])));
}
/** The items of a JSON file: a list of objects, or an object whose keys are the ids. */
function jsonRows(text, idKey) {
	const raw = JSON.parse(text);
	if (Array.isArray(raw)) return raw;
	if (raw !== null && typeof raw === "object") return Object.entries(raw).map(([id, value]) => ({
		[idKey]: id,
		...value
	}));
	throw new Error("must be a list of objects, or an object by id");
}
/** The id and title of each item of a reference set's file. */
async function readReferenceItems(set, projectRoot) {
	const file = resolve(projectRoot, set.file);
	const text = await readFile(file, "utf8");
	const idKey = set.id ?? "id";
	const titleKey = set.title ?? "title";
	const rows = extname(file).toLowerCase() === ".csv" ? parseCsv(text) : jsonRows(text, idKey);
	const seen = /* @__PURE__ */ new Set();
	const items = [];
	for (const [index, row] of rows.entries()) {
		const id = row[idKey];
		if (typeof id !== "string" && typeof id !== "number") throw new Error(`${set.file}: item ${index + 1} has no "${idKey}".`);
		const key = String(id);
		if (seen.has(key)) throw new Error(`${set.file}: the id "${key}" is there twice.`);
		seen.add(key);
		const title = row[titleKey];
		items.push({
			id: key,
			title: typeof title === "string" && title !== "" ? title : typeof title === "number" ? String(title) : key
		});
	}
	return items;
}
/**
* Writes the index of each reference set when it differs. In CI, fails when the
* committed index is not the one of the file, as for the model. A content root
* that cannot be written, such as the read-only one of a self-hosted preview,
* gets a warning, as for the model.
*/
async function publishReferences(references, contentRoot, projectRoot, ci, logger) {
	for (const set of Object.values(references)) {
		const target = join(contentRoot, referenceIndexPath(set.name));
		const contents = serializeReferenceIndex(await readReferenceItems(set, projectRoot));
		if (await readFile(target, "utf8").catch(() => null) === contents) continue;
		if (ci) throw new Error(`The index of "${set.label}" in ${referenceIndexPath(set.name)} is not the one of ${set.file}. Run astro dev or astro build, and commit the file.`);
		try {
			await mkdir(dirname(target), { recursive: true });
			await writeFile(target, contents, "utf8");
			logger.info(`Wrote the index of "${set.label}" to ${referenceIndexPath(set.name)} — commit it for Mica to read.`);
		} catch (error) {
			logger.warn(`Could not write the index of "${set.label}": ${error instanceof Error ? error.message : String(error)}`);
		}
	}
}
function resolveContentRoot(root, projectRoot) {
	const configured = root ?? "./content";
	if (isAbsolute(configured)) return configured;
	if (!projectRoot) return resolve(configured);
	const base = projectRoot.href.endsWith("/") ? projectRoot.href : `${projectRoot.href}/`;
	return _fileURLToPath(new URL(configured, base));
}
// ../../packages/astro/dist/index.js
/**
* @micacms/astro — a Git repository as an Astro content source.
*
*   // src/content.config.ts — the model is in src/mica.ts
*   import { micaCollections } from "@micacms/astro";
*   import { site } from "./mica";
*
*   export const collections = micaCollections(site);
*
* From there the website uses ordinary Astro APIs — `getCollection("projects")`
* — and knows nothing about how the content arrived.
*
* There is no CMS in this path. The loaders read files that are already in the
* working tree, so a build needs a checkout and nothing else: no running
* server, no token, no network. That is the point of the Git-native design.
* Publishing is a commit, and CI builds the commit.
*/
/** Astro's `image()` resolves each `src`, as it does for an image field. */
var imagesSchema = (image) => array(object({
	path: string(),
	src: image()
}));
/** What the rich text of a document needs on a page. */
var textSchema = (fields, image) => object({
	images: imagesSchema(image),
	blocks: array(object({
		source: string(),
		block: blockItem({ definitions: textBlockDefinitions(fields) }, "blocks", {
			image,
			rowKeys: false
		})
	}))
});
function micaCollections(site, options = {}) {
	assertKnownFields(site);
	assertOneId(site);
	/**
	* Everything below is resolved on first load rather than here, because the
	* Astro project root is something only a loader is told — and it is what
	* turns `./content` into a directory. Memoised: one root and one source,
	* however many collections and however many reloads.
	*/
	let root;
	let source;
	const rootFor = (context) => {
		if (root === void 0) {
			root = resolveContentRoot(site.root, context.config?.root);
			contentIsBuiltFrom(root);
		}
		return root;
	};
	const sourceFor = (context) => source ??= options.source ?? fileSystemSource(rootFor(context));
	/** Published once per process; a model change restarts the dev server. */
	let publishing;
	/** In `astro dev` only, which is when Astro passes a watcher: the local editor's "Preview" reads it. */
	let announced = false;
	const announce = (context) => {
		if (announced || !context.watcher || options.source) return;
		announced = true;
		if (markers(context)) previewModel(rootFor(context), site);
		try {
			announceDevServer(rootFor(context), context.config);
		} catch (error) {
			context.logger.warn(`The local editor cannot offer a preview: ${describe(error)}`);
		}
	};
	/** The live preview's field markers: after the schema, so that they count for no length rule. */
	const markers = (context) => !options.source && previewMarkersEnabled(!!context.watcher);
	const projectRootOf = (context) => context.config?.root ? _fileURLToPath(context.config.root) : process.cwd();
	const publish = (context) => publishing ??= options.publishModel === false || options.source ? Promise.resolve() : publishModel(site, rootFor(context), context.logger).then(() => site.references ? publishReferences(site.references, rootFor(context), projectRootOf(context), isCi(), context.logger) : void 0);
	/** An entry's data file, from the content root and, outside tests, from the project root. */
	const entryFile = (context, name, id) => {
		const inContent = entryDataPath(name, id);
		const project = context.config?.root;
		return {
			inContent,
			inProject: project && !options.source ? relative(_fileURLToPath(project), join(rootFor(context), inContent)).split("/").join("/") : void 0
		};
	};
	/** The collections whose last check found a problem, such as a missing file. */
	const incomplete = /* @__PURE__ */ new Set();
	/** Warns about broken relations and missing files, or fails the build with `strict`. */
	/** The images of a document's rich text whose files exist, for `image()`. */
	const imagesOf = async (check, fields, data, dataFile) => richTextImageSources((await check.richTextImages(fields, data)).found, dataFile);
	const checkReferences = async (context, name, check, documents) => {
		const problems = [];
		for (const { label, fields, data } of documents) for (const issue of await check.issues(fields, data, { images: true })) problems.push(`${label}: ${issue.path}: ${issue.message}`);
		if (problems.length === 0) return;
		incomplete.add(name);
		if (options.strict) throw new Error(`Broken references:\n  ${problems.join("\n  ")}`);
		for (const problem of problems) context.logger.warn(problem);
	};
	/** Collections whose watcher is already registered, so a reload adds none. */
	const watching = /* @__PURE__ */ new Set();
	let watchingModel = false;
	/**
	* Astro reloads the content config when that file changes, not when a file
	* that it imports does (Astro 7.3), and Mica cannot make it reload. So a
	* change to the model says how to load it.
	*/
	const watchModel = (context) => {
		const watcher = context.watcher;
		const project = context.config?.root && _fileURLToPath(context.config.root);
		if (!watcher || !project || watchingModel) return;
		watchingModel = true;
		const models = [
			".ts",
			".mts",
			".js",
			".mjs"
		].map((extension) => join(project, "src", `mica${extension}`));
		const sources = Object.values(site.references ?? {}).map((set) => resolve(project, set.file));
		for (const source of sources) watcher.add(source);
		watcher.on("change", (path) => {
			if (sources.includes(path) && site.references && options.publishModel !== false) {
				publishReferences(site.references, rootFor(context), project, false, context.logger).catch((error) => context.logger.error(`Could not write the index of a reference set: ${describe(error)}`));
				return;
			}
			if (!models.includes(path)) return;
			context.logger.warn(`${relative(project, path)} changed. Astro does not load a new content model by itself: save src/content.config.ts, or restart \`astro dev\`.`);
		});
	};
	const watch = (context, name, reload) => {
		const watcher = context.watcher;
		if (!watcher || options.source || watching.has(name)) return;
		watching.add(name);
		watchModel(context);
		const base = rootFor(context);
		watcher.add(base);
		const prefix = join(base, name);
		const library = join(base, MEDIA_DIR) + "/";
		const mine = (path) => path.startsWith(prefix + "/");
		let timer;
		/** The paths of the burst, relative to the collection's folder. */
		const changed = /* @__PURE__ */ new Set();
		/** One reload at a time: a second one waits, so the store never gets an older read last. */
		let running = Promise.resolve();
		const onChange = (path) => {
			if (path.endsWith(".mica/schema.json")) return;
			if (mine(path)) changed.add(relative(prefix, path));
			else if (path.startsWith(library) && incomplete.delete(name)) changed.add("");
			else return;
			if (timer) clearTimeout(timer);
			timer = setTimeout(() => {
				const paths = [...changed];
				changed.clear();
				running = running.then(() => reload(paths)).catch((error) => {
					context.logger.error(`Could not reload content: ${describe(error)}`);
				});
			}, options.debounceMs ?? 100);
			timer.unref?.();
		};
		watcher.on("change", onChange);
		watcher.on("add", onChange);
		watcher.on("unlink", onChange);
	};
	const collections = {};
	for (const [name, def] of Object.entries(site.collections)) {
		/**
		* The collection as the last reload left it, in dev: the entries as read,
		* their place in the editor's order, and what `parseData` made of them. A
		* save then parses only the entries that it changed.
		*/
		let loaded = null;
		const documentOf = (entry) => ({
			label: `${name}/${entry.id}`,
			fields: def.fields,
			data: entry.data
		});
		const parse = async (context, check, entry, position) => {
			const file = entryFile(context, name, entry.id);
			const meta = {
				position,
				images: await imagesOf(check, def.fields, entry.data, file.inContent),
				blocks: richTextBlocks(def.fields, entry.data, file.inContent)
			};
			return draftTolerant(context, `${name}/${entry.id}`, () => context.parseData({
				id: entry.id,
				data: {
					...imagePathsFromEntry(def.fields, entry.data, file.inContent),
					_mica: meta
				},
				...file.inProject ? { filePath: file.inProject } : {}
			}));
		};
		/** Stores a parsed entry at its place in the order. Only `_mica.position` changes when only the place does. */
		const put = (context, id, parsed, position) => {
			const file = entryFile(context, name, id);
			const data = {
				...parsed,
				_mica: {
					...parsed["_mica"],
					position
				}
			};
			const shown = markers(context) ? markFields(def.fields, data, name, id) : data;
			context.store.set({
				id,
				data: shown,
				digest: context.generateDigest(shown),
				...file.inProject ? { filePath: file.inProject } : {}
			});
		};
		const readAll = async (context) => {
			const source = sourceFor(context);
			const check = createReferenceCheck(site, source);
			const entries = await guard(context, source, () => readCollection(source, def, name));
			const sorted = [...entries].sort(compareEntries(def));
			const parsed = /* @__PURE__ */ new Map();
			context.store.clear();
			for (const [position, entry] of sorted.entries()) {
				const data = await parse(context, check, entry, position);
				if (data === void 0) continue;
				parsed.set(entry.id, data);
				put(context, entry.id, data, position);
			}
			loaded = {
				entries: new Map(entries.map((entry) => [entry.id, entry])),
				positions: new Map(sorted.map((entry, position) => [entry.id, position])),
				parsed
			};
			await checkReferences(context, name, check, sorted.map(documentOf));
			context.logger.info(`Loaded ${entries.length} ${entries.length === 1 ? "entry" : "entries"} of "${def.label}"`);
		};
		/**
		* After a change in dev. A save changes the data and the rich text of one
		* entry: only that entry is read and parsed again, and the others whose
		* place in the order moved get their new position. Anything else reads the
		* whole collection: a new, deleted or renamed entry, or the order file.
		*/
		const reload = async (context, paths) => {
			const ids = /* @__PURE__ */ new Set();
			for (const path of paths) {
				if (TEMPORARY_FILE.test(path)) continue;
				const [id, ...inside] = path.split("/");
				if (!id || inside.length === 0 || !isValidId(id)) return readAll(context);
				ids.add(id);
			}
			if (ids.size === 0) return;
			try {
				await reloadEntries(context, ids);
			} catch (error) {
				loaded = null;
				throw error;
			}
		};
		const reloadEntries = async (context, ids) => {
			const state = loaded;
			if (!state || !context.store.delete || [...ids].some((id) => !state.entries.has(id))) return readAll(context);
			const source = sourceFor(context);
			const read = /* @__PURE__ */ new Map();
			for (const id of ids) {
				const data = await guard(context, source, () => readCollectionEntry(source, def, name, id));
				if (data === null) return readAll(context);
				read.set(id, {
					...state.entries.get(id),
					data
				});
			}
			const check = createReferenceCheck(site, source);
			for (const [id, entry] of read) state.entries.set(id, entry);
			const sorted = [...state.entries.values()].sort(compareEntries(def));
			for (const [position, entry] of sorted.entries()) {
				const { id } = entry;
				if (read.has(id)) {
					const data = await parse(context, check, entry, position);
					if (data === void 0) {
						state.parsed.delete(id);
						context.store.delete(id);
					} else {
						state.parsed.set(id, data);
						put(context, id, data, position);
					}
				} else if (state.positions.get(id) !== position) {
					const data = state.parsed.get(id);
					if (data) put(context, id, data, position);
				}
				state.positions.set(id, position);
			}
			await checkReferences(context, name, check, [...read.values()].map(documentOf));
			context.logger.info(`Read ${read.size} of ${sorted.length} entries of "${def.label}" again`);
		};
		collections[name] = {
			type: "content_layer",
			schema: ({ image }) => fieldsSchema(def.fields, {
				image,
				rowKeys: false
			}).extend({ _mica: textSchema(def.fields, image).extend({ position: number() }) }),
			loader: {
				name: `mica:${name}`,
				load: async (context) => {
					await publish(context);
					announce(context);
					await readAll(context);
					watch(context, name, (paths) => reload(context, paths));
				}
			}
		};
	}
	for (const [name, def] of Object.entries(site.singletons)) collections[name] = {
		type: "content_layer",
		schema: ({ image }) => fieldsSchema(def.fields, {
			image,
			rowKeys: false
		}).extend({ _mica: textSchema(def.fields, image) }),
		loader: {
			name: `mica:${name}`,
			load: async (context) => {
				const read = async () => {
					const source = sourceFor(context);
					const check = createReferenceCheck(site, source);
					const data = await guard(context, source, () => readSingleton(source, def, name));
					context.store.clear();
					if (data === null) {
						context.logger.warn(`No content for "${def.label}" yet.`);
						return;
					}
					const file = entryFile(context, name);
					await checkReferences(context, name, check, [{
						label: name,
						fields: def.fields,
						data
					}]);
					const images = await imagesOf(check, def.fields, data, file.inContent);
					const parsed = await draftTolerant(context, name, () => context.parseData({
						id: name,
						data: {
							...imagePathsFromEntry(def.fields, data, file.inContent),
							_mica: {
								images,
								blocks: richTextBlocks(def.fields, data, file.inContent)
							}
						},
						...file.inProject ? { filePath: file.inProject } : {}
					}));
					if (parsed === void 0) return;
					const shown = markers(context) ? markFields(def.fields, parsed, name, name) : parsed;
					context.store.set({
						id: name,
						data: shown,
						digest: context.generateDigest(shown),
						...file.inProject ? { filePath: file.inProject } : {}
					});
				};
				await publish(context);
				announce(context);
				await read();
				watch(context, name, () => read());
			}
		}
	};
	return collections;
}
/**
* In dev, an entry that fails its schema is left out with a warning: the editor
* saves a draft before every required field is filled in, and Publish refuses it
* until then. A build has no watcher, and fails as before.
*/
async function draftTolerant(context, label, parse) {
	try {
		return await parse();
	} catch (error) {
		if (!context.watcher) throw error;
		context.logger.warn(`Left out "${label}" until it is valid: ${describe(error)}`);
		return;
	}
}
/**
* The site's own model must use only kinds this package knows. Mica reads an
* unknown kind as one from a newer version and makes its collection read-only,
* so a typo would otherwise pass the build and lock the collection.
*/
/** A field kind or option that core does not know is a typo here; the editor would make its collection read-only. */
function assertKnownFields(site) {
	const unknown = [
		...Object.entries(site.collections).map(([name, def]) => [`collections.${name}`, unknownFieldParts(def.fields)]),
		...Object.entries(site.singletons).map(([name, def]) => [`singletons.${name}`, unknownFieldParts(def.fields)]),
		...Object.entries(site.blocks ?? {}).map(([name, def]) => [`blocks.${name}`, unknownFieldParts(def.fields)])
	].filter(([, parts]) => parts.length > 0);
	if (unknown.length > 0) throw new Error(`${unknown.map(([at, parts]) => `${at}: ${parts.join(", ")}`).join("\n")}\n@micacms/core does not know these field kinds or options. Use the field functions and their options from @micacms/core.`);
}
/**
* A collection's own ID fields are typed as never null, because Mica fills
* the ID field from the folder name. A second one would be typed the same and
* could still be null, so the site's model refuses it. (An ID in an object,
* such as one per language, is nullable and fine.) Mica itself still reads a
* manifest with two, so an older site keeps working with a newer Mica.
*/
function assertOneId(site) {
	for (const [name, def] of Object.entries(site.collections)) {
		const own = resolveIdField(def);
		const others = Object.entries(def.fields).filter(([key, field]) => field.kind === "id" && key !== own).map(([key]) => key);
		if (others.length > 0) throw new Error(`Collection "${name}" has id() fields that are not its ID (${others.join(", ")}); its ID is "${own}". An entry has one ID: use text() for the others, or put them in an object, such as one per language.`);
	}
}
/**
* Writes the model into the content root, for Mica to read back.
*
* Mica holds no content model: the Astro project is the only place a collection
* is defined, and this is how it says so. The file goes *inside the content
* root* so that it travels to Mica the way content does — through Git and the
* repository — with nothing to mount and no second channel to keep in
* step. Commit it.
*
* Done from a loader rather than an integration because this is the moment both
* facts are in hand: the model, and the project root that turns `./content`
* into a directory. It also means `astro.config` needs no Mica in it, which is
* what lets a project define Mica collections and ordinary Astro ones in the
* same `content.config.ts`.
*/
async function publishModel(site, root, logger) {
	const target = join(root, MANIFEST_PATH);
	const contents = `${JSON.stringify(manifestFor(site), null, 2)}\n`;
	const committed = await readFile(target, "utf8").catch(() => null);
	if (isCi() && committed !== contents) throw new Error(`The content model in ${relative(process.cwd(), target)} is not the one in the code. Run astro dev or astro build, and commit the file.`);
	try {
		if (committed === contents) return;
		await mkdir(dirname(target), { recursive: true });
		await writeFile(target, contents, "utf8");
		logger.info(`Wrote the content model to ${relative(process.cwd(), target)} — commit it for Mica to read.`);
	} catch (error) {
		logger.warn(`Could not write the content model: ${describe(error)}`);
	}
}
/** A file that Mica writes before it renames it to its real name (`index.json.mica-<pid>-<n>`). */
var TEMPORARY_FILE = /\.mica-\d+-\d+(?:$|[\\/])/;
/** CI services set `CI`, most to `true`, some to `1`. */
var isCi = () => Boolean(process.env["CI"]) && process.env["CI"] !== "false" && process.env["CI"] !== "0";
function describe(error) {
	return error instanceof Error ? error.message : String(error);
}
/**
* Reports a read failure against the content root that produced it.
*
* A build failing on unreadable content is correct — publishing a half-empty
* site would be worse — but the message has to name the directory that was
* read, because the usual cause is a content root pointing at the wrong place.
*/
async function guard(context, source, read) {
	try {
		return await read();
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		context.logger.error(detail);
		throw new Error(`Could not read content from ${source.origin}.\n  ${detail}`, { cause: error });
	}
}
// ../../packages/astro/dist/app-preview/imported.js
/** The JSON files of the content that code imports itself. */
/** The exports of a module with JSON, from its value in `data`: all of it, and each key that can be a name. */
var namesOf = (keys) => ["export default data;", ...keys.filter((key) => key !== "default" && /^[A-Za-z_$][\w$]*$/.test(key)).map((key, at) => `const _${at} = data[${JSON.stringify(key)}]; export { _${at} as ${key} };`)].join("\n");
// ../../packages/astro/dist/app-preview/entry.js
/** The start of the renderer: in the app a web view that nobody sees, on a server a thread. It has no network. */
var app = createApp({ streaming: false });
var errorPage = app.renderError.bind(app);
app.renderError = (request, options) => {
	if (options.error) throw options.error;
	return errorPage(request, options);
};
/** The content root, from the project. */
var root = (model_default.root ?? "content").replace(/^\.\//, "").replace(/\/$/, "");
var ROOT = `${root}/`;
/** Marks an image between the schema and the store. */
var IMAGE = "__ASTRO_IMAGE_";
/** The texts of the content, by their path from its root, and its folders. */
var files = /* @__PURE__ */ new Map();
var folders = /* @__PURE__ */ new Map();
var log = [];
var marked = true;
function note(path) {
	const parts = path.split("/");
	for (let at = parts.length - 1, type = "file"; at >= 0; at--, type = "directory") {
		const folder = parts.slice(0, at).join("/");
		const names = folders.get(folder) ?? /* @__PURE__ */ new Map();
		folders.set(folder, names);
		if (names.has(parts[at])) return;
		names.set(parts[at], type);
	}
}
var collections = micaCollections(model_default, { source: {
	origin: "the host",
	read: async (path) => files.get(path) ?? null,
	list: async (path) => [...folders.get(path) ?? []].map(([name, type]) => ({
		name,
		type
	}))
} });
var fieldsOf = (name) => (model_default.collections[name] ?? model_default.singletons?.[name]).fields;
marks.add = (data, path) => {
	const [name = "", ...rest] = path.slice(ROOT.length).split("/");
	if (!marked || !path.startsWith(ROOT) || rest.at(-1) !== "index.json" || !(name in models)) return data;
	return markFields(fieldsOf(name), data, name, rest.slice(0, -1).join("/") || name);
};
/** Takes the marks from the images of an entry, and gives the places of the images: Astro's own store has plain paths, with these places beside them. */
function takeImages(value, path = [], found = []) {
	if (!value || typeof value !== "object") return found;
	for (const [key, inner] of Object.entries(value)) {
		const place = [...path, Array.isArray(value) ? Number(key) : key];
		if (typeof inner === "string" && inner.startsWith(IMAGE)) {
			value[key] = inner.slice(14);
			found.push(place);
		} else takeImages(inner, place, found);
	}
	return found;
}
/** A draft with an error is left out, as in `astro dev`, and stops nothing. */
var isTolerant = false;
async function load(name) {
	const { schema, loader } = collections[name];
	const parser = schema({ image: () => string().transform((path) => IMAGE + path) });
	const entries = /* @__PURE__ */ new Map();
	await loader.load({
		collection: name,
		...isTolerant ? { watcher: {} } : {},
		store: {
			clear: () => entries.clear(),
			keys: () => [...entries.keys()],
			delete: (id) => entries.delete(id),
			set: ({ id, data }) => {
				const file = `${ROOT}${name in model_default.collections ? `${name}/${id}` : name}/index.json`;
				const imageImports = takeImages(data);
				entries.set(id, {
					id,
					data: marked ? markFields(fieldsOf(name), data, name, id) : data,
					filePath: file,
					imageImports,
					collection: name
				});
				return true;
			}
		},
		logger: {
			info() {},
			debug() {},
			warn: (text) => log.push(text),
			error: (text) => log.push(text)
		},
		meta: {
			get() {},
			set() {}
		},
		parseData: ({ data }) => parser.parseAsync(data),
		generateDigest: () => ""
	});
	store.set(name, new Map([...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));
}
/** Takes the whole content, once. A renderer lives until the next change: a template can keep what it read. */
async function open(content) {
	marked = !content.plain;
	isTolerant = content.tolerant ?? false;
	for (const [path, text] of Object.entries(content.files)) files.set(path, text);
	for (const path of content.list) note(path);
	for (const [path, [width, height, format]] of Object.entries(content.sizes)) sizes.set(ROOT + path, {
		width,
		height,
		format: format === "jpeg" ? "jpg" : format
	});
	for (const [name, entries] of parse(content.others)) store.set(name, entries);
	for (const name of Object.keys(collections)) await load(name);
	return log;
}
/** Changes the content of a renderer that has made no page yet. `null`: the file is gone. */
async function change(changes) {
	const names = /* @__PURE__ */ new Set();
	for (const [path, text] of Object.entries(changes)) {
		if (text === null) {
			files.delete(path);
			const at = path.lastIndexOf("/");
			folders.get(path.slice(0, at))?.delete(path.slice(at + 1));
		} else {
			files.set(path, text);
			note(path);
		}
		const name = path.split("/")[0];
		if (name in collections) names.add(name);
	}
	for (const name of names) await load(name);
	getRouteCache(app.manifest).clearAll();
	known.clear();
}
var routes = () => app.manifest.routes.map((one) => one.routeData);
var trim = (path) => path.replace(/\/$/, "") || "/";
/** Astro's `base`, such as `/docs`, or nothing. Astro's own paths of the routes do not have it. */
var base = trim(app.manifest.base ?? "/").replace(/^\/$/, "");
var withoutBase = (path) => base && (path === base || path.startsWith(`${base}/`)) ? path.slice(base.length) || "/" : path;
var withBase = (path) => base && path === "/" && app.manifest.trailingSlash === "never" ? base : base + path;
/** A page that a server makes for each address, because it has no `getStaticPaths`. */
async function isOnDemand(route) {
	if (route.pathname || !["page", "endpoint"].includes(route.type)) return false;
	if ((await getEnvironment(app.manifest).getComponentByRoute(app.manifest, route)).getStaticPaths) return false;
	route.prerender = false;
	app.manifest.serverLike = true;
	return true;
}
/** The paths of a route and of its fallbacks, or null when it takes each address. */
var known = /* @__PURE__ */ new Map();
function pathsOf(route) {
	const find = async () => {
		if (await isOnDemand(route)) return null;
		return new StaticPaths({
			manifest: {
				...app.manifest,
				routes: [{ routeData: route }]
			},
			routeCache: getRouteCache(app.manifest)
		}).getAll();
	};
	const found = known.get(route) ?? find();
	known.set(route, found);
	return found;
}
/** The address of a page as the build gives it to the templates: with a slash at its end, or without. */
function addressIn(route, path) {
	const { buildFormat, trailingSlash } = app.manifest;
	if (trailingSlash === "never") return trim(path);
	return route.type === "page" && buildFormat === "directory" && !path.endsWith("/") ? `${path}/` : path;
}
/** The route of an address, as Astro writes it. Several can fit: the page is of the first one that has it. */
async function routeAt(path) {
	for (const main of routes()) for (const route of [main, ...main.fallbackRoutes]) {
		const pathname = addressIn(route, path);
		if (!route.pattern.test(pathname)) continue;
		if (route.pathname) return {
			route,
			pathname
		};
		const all = await pathsOf(main);
		if (!all || all.some((one) => one.route === route && trim(one.pathname) === trim(pathname))) return {
			route,
			pathname
		};
	}
	return null;
}
var escape = (text) => text.replaceAll("&", "&amp;").replaceAll("\"", "&quot;").replaceAll("<", "&lt;");
/** A redirect as a page, as a build writes it: a host needs no way of its own for it. */
function redirect(location) {
	const site = app.manifest.site ? new URL(app.manifest.site).origin : "";
	const to = escape(site && location.startsWith(`${site}/`) ? location.slice(site.length) : location);
	return {
		status: 200,
		type: "text/html",
		text: `<!doctype html><html><head><title>${to}</title><meta http-equiv="refresh" content="0;url=${to}"></head><body><a href="${to}">${to}</a></body></html>`
	};
}
/** A marker in an address that a template made with `encodeURIComponent`: the link must work. */
var ENCODED_MARKER = /%E2%81%A4(?:%EF%B8%8[0-9A-F])+/g;
async function render(path) {
	const url = new URL(path, app.manifest.site ?? "https://preview.invalid");
	const asked = withoutBase(decodeURI(url.pathname));
	if (asked.startsWith("/_mica/")) {
		const data = imported(asked.slice(IMPORTED.length, -3));
		return {
			status: 200,
			type: "text/javascript",
			text: `const data = ${JSON.stringify(data)};\n${namesOf(Object.keys(data))}`
		};
	}
	const found = await routeAt(asked);
	if (!found) return {
		status: 404,
		type: "text/html",
		text: ""
	};
	url.pathname = withBase(found.pathname);
	const response = await app.render(new Request(url), { routeData: found.route });
	const location = response.headers.get("location");
	if (location && response.status >= 300 && response.status < 400) return redirect(location);
	const type = response.headers.get("content-type") ?? "text/html";
	if (/text|json|xml|svg/.test(type)) {
		const text = (await response.text()).replace(ENCODED_MARKER, "");
		return {
			status: response.status === 404 && found.route.prerender && found.route.route !== "/404" && text !== "" ? 200 : response.status,
			type,
			text
		};
	}
	const bytes = new Uint8Array(await response.arrayBuffer());
	let raw = "";
	for (let at = 0; at < bytes.length; at += 8192) raw += String.fromCharCode(...bytes.subarray(at, at + 8192));
	return {
		status: response.status,
		type,
		text: "",
		base64: btoa(raw)
	};
}
/** The pages with one address, such as the home page and the lists. */
var fixedPages = () => routes().flatMap(({ type, pathname }) => type === "page" && pathname ? [withBase(pathname)] : []);
/** The pages and endpoints of the website, with the paths of each. `null`: it takes each address. */
async function paths() {
	const found = [];
	for (const main of routes()) {
		if (main.type !== "page" && main.type !== "endpoint" || main.origin === "internal") continue;
		const isPage = main.type === "page";
		try {
			const all = await pathsOf(main);
			for (const route of [main, ...main.fallbackRoutes]) found.push({
				route: route.route,
				isPage,
				paths: all && all.flatMap((one) => one.route === route ? [withBase(one.pathname)] : [])
			});
		} catch (error) {
			found.push({
				route: main.route,
				isPage,
				paths: [],
				error: String(error)
			});
		}
	}
	return found;
}
var fieldPaths = (fields, before = "") => Object.entries(fields).filter(([, { kind }]) => kind !== "id").flatMap(([key, field]) => [before + key, ...innerFields(field).flatMap((inner) => fieldPaths(inner, `${before}${key}.`))]);
/** The paths of the fields of each collection and singleton, for a tap on the page. Not the ID: it is an address, and templates read it for links and lists. */
var models = Object.fromEntries(Object.entries({
	...model_default.collections,
	...model_default.singletons
}).map(([name, { fields }]) => [name, [...new Set(fieldPaths(fields))]]));
/** The documents whose page this path can be, the most specific one first. */
function documentsAt(path) {
	const wanted = trim(withoutBase(decodeURI(path)));
	const found = [];
	for (const [name, { url }] of Object.entries(model_default.collections)) {
		const match = url ? idAtPath(trim(url), wanted, model_default) : null;
		if (match && store.get(name)?.has(match.id)) found.push({
			document: name,
			id: match.id,
			locale: match.locale,
			weight: match.literal
		});
	}
	for (const [name, { url }] of Object.entries(model_default.singletons ?? {})) {
		const match = url ? idAtPath(trim(url), wanted, model_default) : null;
		if (match) found.push({
			document: name,
			id: null,
			locale: match.locale,
			weight: wanted.length + 1
		});
	}
	return found.sort((a, b) => b.weight - a.weight).map(({ weight: _, ...one }) => one);
}
export { change, documentsAt, fixedPages, models, open, paths, render, root };
