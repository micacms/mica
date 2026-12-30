import { b as __exportAll, d as pathIn, l as locales, m as wordsOf, t as $$Page, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
// src/pages/404.astro
var _404_exports = /* @__PURE__ */ __exportAll({
	default: () => $$404,
	file: () => $$file,
	url: () => $$url
});
createAstro("https://mirasolberg.example");
var $$404 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$404;
	const locale = locales[0];
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": words.missing,
		"path": "/"
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1>${words.missing}</h1><p><a${addAttribute(pathIn(locale, "/"), "href")}>${words.home}</a></p></div>` })}`;
}, "/src/pages/404.astro", void 0);
var $$file = "/examples/.demo/src/pages/404.astro";
var $$url = "/404";
// \0virtual:astro:page:src/pages/404@_@astro
var page = () => _404_exports;
export { page };
