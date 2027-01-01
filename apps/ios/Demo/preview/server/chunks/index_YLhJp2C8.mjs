import { C as __exportAll, S as createComponent, _ as take, c as inEachLocale, d as pathIn, g as passed, h as fields, i as entriesOf, m as wordsOf, r as dateIn, t as $$Page, x as createAstro, y as $$Image } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
// src/pages/[...locale]/journal/index.astro
var journal_exports = /* @__PURE__ */ __exportAll({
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
	const posts = await entriesOf("posts", locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": words.journal,
		"path": "/journal/",
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			words,
			["journal"],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1${addAttribute(fields([
		words,
		["journal"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.journal}</h1></div><section class="list"${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${posts.map(({ id, data: post }, __row0, __all0) => renderTemplate`<a${addAttribute(pathIn(locale, `/journal/${id}/`), "href")}${addAttribute(fields([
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
	]), "data-mica-fields")}>${post.cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": post.cover.src,
		"alt": post.cover.alt,
		"width": 240,
		"height": 240,
		"data-mica-props": passed(["src", [
			post,
			["cover", "src"],
			{
				is: [__all0?.[__row0], ["data"]],
				from: [[
					locale,
					[],
					{ is: [__props, ["locale"]] }
				]]
			}
		]], ["alt", [
			post,
			["cover", "alt"],
			{
				is: [__all0?.[__row0], ["data"]],
				from: [[
					locale,
					[],
					{ is: [__props, ["locale"]] }
				]]
			}
		]])
	})}`}<div><h2${addAttribute(fields([
		post,
		["title"],
		{
			is: [__all0?.[__row0], ["data"]],
			from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]]
		}
	]), "data-mica-fields")}>${post.title}</h2><p${addAttribute(fields([
		0,
		[],
		{ from: [[
			post,
			["date"],
			{ is: [__all0?.[__row0], ["data"]] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${dateIn(post.date, locale)}</p></div></a>`)}</section>` })}`;
}, "/src/pages/[...locale]/journal/index.astro", void 0);
var $$file = "/site/src/pages/[...locale]/journal/index.astro";
var $$url = "/[...locale]/journal";
// \0virtual:astro:page:src/pages/[...locale]/journal/index@_@astro
var page = () => journal_exports;
export { page };
