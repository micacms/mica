import { C as __exportAll, S as createComponent, _ as take, a as entryOf, g as passed, h as fields, m as wordsOf, o as entryPaths, r as dateIn, t as $$Page, u as mapLink, x as createAstro } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Words } from "./Words_DyjqbaJv.mjs";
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
	const __props = take(Astro.props, true);
	const { locale, id } = Astro.props;
	const talk = (await entryOf("talks", id, locale)).data;
	const { title, start, venue, place, seats, price, text, tickets } = talk;
	const words = wordsOf(locale);
	const map = mapLink(place);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": title,
		"path": `/talks/${id}/`,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			title,
			[],
			{ is: [talk, ["title"]] }
		]], ["path", [
			0,
			[],
			{ from: [[
				id,
				[],
				{ is: [__props, ["id"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<section class="opening sheet"><h1${addAttribute(fields([
		title,
		[],
		{ is: [talk, ["title"]] }
	]), "data-mica-fields")}>${title}</h1><p${addAttribute(fields([
		0,
		[],
		{ from: [[
			start,
			[],
			{ is: [talk, ["start"]] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${dateIn(start, locale, true)}</p>${venue && renderTemplate`<p${addAttribute(fields([
		venue,
		[],
		{ is: [talk, ["venue"]] }
	]), "data-mica-fields")}>${venue}</p>`}<p class="facts">${seats !== null && seats !== void 0 && renderTemplate`<span${addAttribute(fields([
		seats,
		[],
		{ is: [talk, ["seats"]] }
	], [
		words,
		["seats"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${seats} ${words.seats}</span>`}${price !== null && price !== void 0 && renderTemplate`<span>${price === 0 ? words.free : `CHF ${price}`}</span>`}${map && renderTemplate`<a${addAttribute(map, "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			place,
			[],
			{ is: [talk, ["place"]] }
		]] }
	], [
		words,
		["map"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.map}</a>`}</p>${tickets && renderTemplate`<a class="button"${addAttribute(tickets, "href")}${addAttribute(fields([
		tickets,
		[],
		{ is: [talk, ["tickets"]] }
	], [
		words,
		["tickets"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.tickets}</a>`}</section>${renderComponent($$result, "Words", $$Words, {
		"text": text,
		"from": talk,
		"data-mica-props": passed(["text", [
			text,
			[],
			{ is: [talk, ["text"]] }
		]])
	})}` })}`;
}, "/src/pages/[...locale]/talks/[id].astro", void 0);
var $$file = "/site/src/pages/[...locale]/talks/[id].astro";
var $$url = "/[...locale]/talks/[id]";
// \0virtual:astro:page:src/pages/[...locale]/talks/[id]@_@astro
var page = () => _id__exports;
export { page };
