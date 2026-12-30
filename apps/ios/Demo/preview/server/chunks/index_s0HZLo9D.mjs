import { b as __exportAll, c as inEachLocale, d as pathIn, i as entriesOf, m as wordsOf, r as dateIn, t as $$Page, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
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
	const { locale } = Astro.props;
	const talks = await entriesOf("talks", locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": words.talks,
		"path": "/talks/"
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1>${words.talks}</h1></div><section class="list">${talks.map(({ id, data: talk }) => renderTemplate`<a data-mica-fields="id"${addAttribute(pathIn(locale, `/talks/${id}/`), "href")}><div><h2 data-mica-fields="title">${talk.title}</h2><p data-mica-fields="start">${dateIn(talk.start, locale)}</p>${talk.venue && renderTemplate`<p data-mica-fields="venue">${talk.venue}</p>`}</div></a>`)}</section>` })}`;
}, "/src/pages/[...locale]/talks/index.astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/talks/index.astro";
var $$url = "/[...locale]/talks";
// \0virtual:astro:page:src/pages/[...locale]/talks/index@_@astro
var page = () => talks_exports;
export { page };
