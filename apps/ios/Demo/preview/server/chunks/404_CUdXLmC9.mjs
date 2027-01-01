import { C as __exportAll, S as createComponent, d as pathIn, g as passed, h as fields, l as locales, m as wordsOf, t as $$Page } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
// src/pages/404.astro
var _404_exports = /* @__PURE__ */ __exportAll({
	default: () => $$404,
	file: () => $$file,
	url: () => $$url
});
var $$404 = createComponent(($$result, $$props, $$slots) => {
	const locale = locales[0];
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": words.missing,
		"path": "/",
		"data-mica-props": passed(["title", [words, ["missing"]]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1${addAttribute(fields([words, ["missing"]]), "data-mica-fields")}>${words.missing}</h1><p><a${addAttribute(pathIn(locale, "/"), "href")}${addAttribute(fields([words, ["home"]]), "data-mica-fields")}>${words.home}</a></p></div>` })}`;
}, "/src/pages/404.astro", void 0);
var $$file = "/site/src/pages/404.astro";
var $$url = "/404";
// \0virtual:astro:page:src/pages/404@_@astro
var page = () => _404_exports;
export { page };
