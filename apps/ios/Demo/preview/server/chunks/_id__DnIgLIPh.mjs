import { a as entryOf, b as __exportAll, g as $$Image, m as wordsOf, o as entryPaths, p as wordFor, r as dateIn, t as $$Page, u as mapLink, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { r as $$Projects, t as $$Words } from "./Words_DebNL_-N.mjs";
// src/pages/[...locale]/journal/[id].astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Id,
	file: () => $$file,
	getStaticPaths: () => getStaticPaths,
	url: () => $$url
});
createAstro("https://mirasolberg.example");
var getStaticPaths = () => entryPaths("posts");
var $$Id = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Id;
	const { locale, id } = Astro.props;
	const post = (await entryOf("posts", id, locale)).data;
	const { title, date, topic, cover, place, text, related } = post;
	const words = wordsOf(locale);
	const map = mapLink(place);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "title"].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": title,
		"path": `/journal/${id}/`
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1 data-mica-fields="title">${title}</h1><p class="facts"><span data-mica-fields="date">${dateIn(date, locale)}</span>${topic && renderTemplate`<span data-mica-fields="topic">${wordFor(topic, locale)}</span>`}${map && renderTemplate`<a data-mica-fields="place"${addAttribute(map, "href")}>${words.map}</a>`}</p></div>${cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "cover.src cover.alt",
		"class": "wide",
		"src": cover.src,
		"alt": cover.alt,
		"width": 960,
		"loading": "eager"
	})}`}${renderComponent($$result, "Words", $$Words, {
		"data-mica-fields": "text",
		"text": text,
		"from": post
	})}${related && related.length > 0 && renderTemplate`${renderComponent($$result, "Projects", $$Projects, {
		"data-mica-fields": "related",
		"heading": words.inIt,
		"projects": related
	})}`}` })}`;
}, "/src/pages/[...locale]/journal/[id].astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/journal/[id].astro";
var $$url = "/[...locale]/journal/[id]";
// \0virtual:astro:page:src/pages/[...locale]/journal/[id]@_@astro
var page = () => _id__exports;
export { page };
