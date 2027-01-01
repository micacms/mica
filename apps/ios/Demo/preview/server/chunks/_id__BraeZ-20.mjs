import { C as __exportAll, S as createComponent, _ as take, a as entryOf, g as passed, h as fields, m as wordsOf, o as entryPaths, p as wordFor, r as dateIn, t as $$Page, u as mapLink, x as createAstro, y as $$Image } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { r as $$Projects, t as $$Words } from "./Words_D_jX1ob2.mjs";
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
	const __props = take(Astro.props, true);
	const { locale, id } = Astro.props;
	const post = (await entryOf("posts", id, locale)).data;
	const { title, date, topic, cover, place, text, related } = post;
	const words = wordsOf(locale);
	const map = mapLink(place);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": title,
		"path": `/journal/${id}/`,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			title,
			[],
			{ is: [post, ["title"]] }
		]], ["path", [
			0,
			[],
			{ from: [[
				id,
				[],
				{ is: [__props, ["id"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1${addAttribute(fields([
		title,
		[],
		{ is: [post, ["title"]] }
	]), "data-mica-fields")}>${title}</h1><p class="facts"><span${addAttribute(fields([
		0,
		[],
		{ from: [[
			date,
			[],
			{ is: [post, ["date"]] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${dateIn(date, locale)}</span>${topic && renderTemplate`<span${addAttribute(fields([
		0,
		[],
		{ from: [[
			topic,
			[],
			{ is: [post, ["topic"]] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${wordFor(topic, locale)}</span>`}${map && renderTemplate`<a${addAttribute(map, "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			place,
			[],
			{ is: [post, ["place"]] }
		]] }
	], [
		words,
		["map"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.map}</a>`}</p></div>${cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"class": "wide",
		"src": cover.src,
		"alt": cover.alt,
		"width": 960,
		"loading": "eager",
		"data-mica-props": passed(["src", [
			cover,
			["src"],
			{ is: [post, ["cover"]] }
		]], ["alt", [
			cover,
			["alt"],
			{ is: [post, ["cover"]] }
		]])
	})}`}${renderComponent($$result, "Words", $$Words, {
		"text": text,
		"from": post,
		"data-mica-props": passed(["text", [
			text,
			[],
			{ is: [post, ["text"]] }
		]])
	})}${related && related.length > 0 && renderTemplate`${renderComponent($$result, "Projects", $$Projects, {
		"heading": words.inIt,
		"projects": related,
		"data-mica-props": passed(["heading", [
			words,
			["inIt"],
			{ from: [[
				locale,
				[],
				{ is: [__props, ["locale"]] }
			]] }
		]], ["projects", [
			related,
			[],
			{ is: [post, ["related"]] }
		]])
	})}`}` })}`;
}, "/src/pages/[...locale]/journal/[id].astro", void 0);
var $$file = "/site/src/pages/[...locale]/journal/[id].astro";
var $$url = "/[...locale]/journal/[id]";
// \0virtual:astro:page:src/pages/[...locale]/journal/[id]@_@astro
var page = () => _id__exports;
export { page };
