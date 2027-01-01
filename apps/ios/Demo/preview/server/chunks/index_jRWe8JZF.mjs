import { C as __exportAll, S as createComponent, _ as take, c as inEachLocale, g as passed, s as homeIn, t as $$Page, x as createAstro } from "./Page_lzVatFup.mjs";
import { g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Sections } from "./Sections_CdhIkt-g.mjs";
// src/pages/[...locale]/index.astro
var ____locale__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	getStaticPaths: () => getStaticPaths,
	url: () => $$url
});
createAstro("https://mirasolberg.example");
var getStaticPaths = () => inEachLocale();
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const __props = take(Astro.props, true);
	const { locale } = Astro.props;
	const { sections, search } = await homeIn(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": search?.title,
		"description": search?.description,
		"path": "/",
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			search,
			["title"],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]], ["description", [
			search,
			["description"],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${renderComponent($$result, "Sections", $$Sections, {
		"locale": locale,
		"sections": sections,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["sections", [
			0,
			[],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]])
	})}` })}`;
}, "/src/pages/[...locale]/index.astro", void 0);
var $$file = "/site/src/pages/[...locale]/index.astro";
var $$url = "/[...locale]";
// \0virtual:astro:page:src/pages/[...locale]/index@_@astro
var page = () => ____locale__exports;
export { page };
