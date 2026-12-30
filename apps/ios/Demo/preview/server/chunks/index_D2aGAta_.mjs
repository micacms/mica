import { C as __exportAll, S as createComponent, _ as take, c as inEachLocale, g as passed, h as fields, i as entriesOf, m as wordsOf, t as $$Page, x as createAstro } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Card } from "./Card_BcVjHQFG.mjs";
// src/pages/[...locale]/projects/index.astro
var projects_exports = /* @__PURE__ */ __exportAll({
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
	const projects = await entriesOf("projects", locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": words.projects,
		"path": "/projects/",
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			words,
			["projects"],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1${addAttribute(fields([
		words,
		["projects"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.projects}</h1></div><section class="projects"><div class="cards"${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${projects.map((project) => renderTemplate`${renderComponent($$result, "Card", $$Card, {
		"locale": locale,
		"project": project,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["project", [
			0,
			[],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]])
	})}`)}</div></section>` })}`;
}, "/src/pages/[...locale]/projects/index.astro", void 0);
var $$file = "/site/src/pages/[...locale]/projects/index.astro";
var $$url = "/[...locale]/projects";
// \0virtual:astro:page:src/pages/[...locale]/projects/index@_@astro
var page = () => projects_exports;
export { page };
