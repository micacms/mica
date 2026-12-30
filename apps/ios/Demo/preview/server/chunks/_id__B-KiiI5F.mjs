import { a as entryOf, b as __exportAll, o as entryPaths, t as $$Page, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
import { _ as maybeRenderHead, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Sections } from "./Sections_BHjK4H5T.mjs";
// src/pages/[...locale]/[id].astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Id,
	file: () => $$file,
	getStaticPaths: () => getStaticPaths,
	url: () => $$url
});
createAstro("https://mirasolberg.example");
var getStaticPaths = () => entryPaths("pages");
var $$Id = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Id;
	const { locale, id } = Astro.props;
	const { title, intro, sections } = (await entryOf("pages", id, locale)).data;
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "title intro"].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": title,
		"description": intro,
		"path": `/${id}/`
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1 data-mica-fields="title">${title}</h1>${intro && renderTemplate`<p data-mica-fields="intro">${intro}</p>`}</div>${renderComponent($$result, "Sections", $$Sections, {
		"data-mica-fields": "sections",
		"locale": locale,
		"sections": sections
	})}` })}`;
}, "/src/pages/[...locale]/[id].astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/[id].astro";
var $$url = "/[...locale]/[id]";
// \0virtual:astro:page:src/pages/[...locale]/[id]@_@astro
var page = () => _id__exports;
export { page };
