import { a as entryOf, b as __exportAll, m as wordsOf, o as entryPaths, r as dateIn, t as $$Page, u as mapLink, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Words } from "./Words_DebNL_-N.mjs";
// src/pages/[...locale]/talks/[id].astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Id,
	file: () => $$file,
	getStaticPaths: () => getStaticPaths,
	url: () => $$url
});
createAstro("https://mirasolberg.example");
var getStaticPaths = () => entryPaths("talks");
var $$Id = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Id;
	const { locale, id } = Astro.props;
	const talk = (await entryOf("talks", id, locale)).data;
	const { title, start, venue, place, seats, price, text, tickets } = talk;
	const words = wordsOf(locale);
	const map = mapLink(place);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "title"].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": title,
		"path": `/talks/${id}/`
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<section class="opening sheet"><h1 data-mica-fields="title">${title}</h1><p data-mica-fields="start">${dateIn(start, locale, true)}</p>${venue && renderTemplate`<p data-mica-fields="venue">${venue}</p>`}<p class="facts">${seats !== null && seats !== void 0 && renderTemplate`<span data-mica-fields="seats">${seats} ${words.seats}</span>`}${price !== null && price !== void 0 && renderTemplate`<span data-mica-fields="price">${price === 0 ? words.free : `CHF ${price}`}</span>`}${map && renderTemplate`<a data-mica-fields="place"${addAttribute(map, "href")}>${words.map}</a>`}</p>${tickets && renderTemplate`<a data-mica-fields="tickets" class="button"${addAttribute(tickets, "href")}>${words.tickets}</a>`}</section>${renderComponent($$result, "Words", $$Words, {
		"data-mica-fields": "text",
		"text": text,
		"from": talk
	})}` })}`;
}, "/src/pages/[...locale]/talks/[id].astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/talks/[id].astro";
var $$url = "/[...locale]/talks/[id]";
// \0virtual:astro:page:src/pages/[...locale]/talks/[id]@_@astro
var page = () => _id__exports;
export { page };
