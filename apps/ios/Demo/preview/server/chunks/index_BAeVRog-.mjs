import { C as __exportAll, S as createComponent, _ as take, c as inEachLocale, d as pathIn, g as passed, h as fields, i as entriesOf, m as wordsOf, r as dateIn, t as $$Page, x as createAstro } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
// src/pages/[...locale]/talks/index.astro
var talks_exports = /* @__PURE__ */ __exportAll({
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
	const talks = await entriesOf("talks", locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": words.talks,
		"path": "/talks/",
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			words,
			["talks"],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1${addAttribute(fields([
		words,
		["talks"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.talks}</h1></div><section class="list"${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${talks.map(({ id, data: talk }, __row0, __all0) => renderTemplate`<a${addAttribute(pathIn(locale, `/talks/${id}/`), "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		], [
			id,
			[],
			{ is: [__all0?.[__row0], ["id"]] }
		]] }
	]), "data-mica-fields")}><div><h2${addAttribute(fields([
		talk,
		["title"],
		{
			is: [__all0?.[__row0], ["data"]],
			from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]]
		}
	]), "data-mica-fields")}>${talk.title}</h2><p${addAttribute(fields([
		0,
		[],
		{ from: [[
			talk,
			["start"],
			{ is: [__all0?.[__row0], ["data"]] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${dateIn(talk.start, locale)}</p>${talk.venue && renderTemplate`<p${addAttribute(fields([
		talk,
		["venue"],
		{
			is: [__all0?.[__row0], ["data"]],
			from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]]
		}
	]), "data-mica-fields")}>${talk.venue}</p>`}</div></a>`)}</section>` })}`;
}, "/src/pages/[...locale]/talks/index.astro", void 0);
var $$file = "/site/src/pages/[...locale]/talks/index.astro";
var $$url = "/[...locale]/talks";
// \0virtual:astro:page:src/pages/[...locale]/talks/index@_@astro
var page = () => talks_exports;
export { page };
