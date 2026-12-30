import { C as __exportAll, S as createComponent, _ as take, a as entryOf, g as passed, o as entryPaths, t as $$Page, x as createAstro } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Sections } from "./Sections_CJ14AeYG.mjs";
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
	const __props = take(Astro.props, true);
	const { locale, id } = Astro.props;
	const { title, intro, sections } = (await entryOf("pages", id, locale)).data;
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": title,
		"description": intro,
		"path": `/${id}/`,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["path", [
			0,
			[],
			{ from: [[
				id,
				[],
				{ is: [__props, ["id"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1>${title}</h1>${intro && renderTemplate`<p>${intro}</p>`}</div>${renderComponent($$result, "Sections", $$Sections, {
		"locale": locale,
		"sections": sections,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]])
	})}` })}`;
}, "/src/pages/[...locale]/[id].astro", void 0);
var $$file = "/site/src/pages/[...locale]/[id].astro";
var $$url = "/[...locale]/[id]";
// \0virtual:astro:page:src/pages/[...locale]/[id]@_@astro
var page = () => _id__exports;
export { page };
