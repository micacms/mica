import { b as __exportAll, c as inEachLocale, d as pathIn, g as $$Image, i as entriesOf, m as wordsOf, r as dateIn, t as $$Page, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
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
	const { locale } = Astro.props;
	const posts = await entriesOf("posts", locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": words.journal,
		"path": "/journal/"
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1>${words.journal}</h1></div><section class="list">${posts.map(({ id, data: post }) => renderTemplate`<a data-mica-fields="id"${addAttribute(pathIn(locale, `/journal/${id}/`), "href")}>${post.cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "cover.src cover.alt",
		"src": post.cover.src,
		"alt": post.cover.alt,
		"width": 240,
		"height": 240
	})}`}<div><h2 data-mica-fields="title">${post.title}</h2><p data-mica-fields="date">${dateIn(post.date, locale)}</p></div></a>`)}</section>` })}`;
}, "/src/pages/[...locale]/journal/index.astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/journal/index.astro";
var $$url = "/[...locale]/journal";
// \0virtual:astro:page:src/pages/[...locale]/journal/index@_@astro
var page = () => journal_exports;
export { page };
