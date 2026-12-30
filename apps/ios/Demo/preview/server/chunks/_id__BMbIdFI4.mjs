import { C as __exportAll, S as createComponent, _ as take, a as entryOf, d as pathIn, f as sheet, g as passed, h as fields, m as wordsOf, n as chosen, o as entryPaths, p as wordFor, t as $$Page, x as createAstro, y as $$Image } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { i as $$Gallery, t as $$Words } from "./Words_DyjqbaJv.mjs";
// src/pages/[...locale]/projects/[id].astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Id,
	file: () => $$file,
	getStaticPaths: () => getStaticPaths,
	url: () => $$url
});
createAstro("https://mirasolberg.example");
var getStaticPaths = () => entryPaths("projects");
var $$Id = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Id;
	const __props = take(Astro.props, true);
	const { locale, id } = Astro.props;
	const project = (await entryOf("projects", id, locale)).data;
	const { title, summary, kind, year, tags, colour, cover, story, gallery, link } = project;
	const people = await chosen("people", project.people, locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"locale": locale,
		"title": title,
		"description": summary,
		"path": `/projects/${id}/`,
		"data-mica-props": passed(["locale", [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]], ["title", [
			title,
			[],
			{ is: [project, ["title"]] }
		]], ["description", [
			summary,
			[],
			{ is: [project, ["summary"]] }
		]], ["path", [
			0,
			[],
			{ from: [[
				id,
				[],
				{ is: [__props, ["id"]] }
			]] }
		]])
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<section class="opening sheet"${addAttribute(sheet(colour), "style")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			colour,
			[],
			{ is: [project, ["colour"]] }
		]] }
	]), "data-mica-fields")}><h1${addAttribute(fields([
		title,
		[],
		{ is: [project, ["title"]] }
	]), "data-mica-fields")}>${title}</h1>${summary && renderTemplate`<p${addAttribute(fields([
		summary,
		[],
		{ is: [project, ["summary"]] }
	]), "data-mica-fields")}>${summary}</p>`}<p class="facts"><span${addAttribute(fields([
		0,
		[],
		{ from: [[
			kind,
			[],
			{ is: [project, ["kind"]] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${wordFor(kind, locale)}</span>${year && renderTemplate`<span${addAttribute(fields([
		year,
		[],
		{ is: [project, ["year"]] }
	]), "data-mica-fields")}>${year}</span>`}</p>${cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": cover.src,
		"alt": cover.alt,
		"width": 960,
		"loading": "eager",
		"data-mica-props": passed(["src", [
			cover,
			["src"],
			{ is: [project, ["cover"]] }
		]], ["alt", [
			cover,
			["alt"],
			{ is: [project, ["cover"]] }
		]])
	})}`}</section>${renderComponent($$result, "Words", $$Words, {
		"text": story,
		"from": project,
		"data-mica-props": passed(["text", [
			story,
			[],
			{ is: [project, ["story"]] }
		]])
	})}${renderComponent($$result, "Gallery", $$Gallery, {
		"images": gallery,
		"data-mica-props": passed(["images", [
			gallery,
			[],
			{ is: [project, ["gallery"]] }
		]])
	})}${people.length > 0 && renderTemplate`<section class="people"><h2${addAttribute(fields([
		words,
		["madeWith"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.madeWith}</h2><ul${addAttribute(fields([
		0,
		[],
		{ from: [[project, ["people"]], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${people.map(({ data: person }, __row0, __all0) => renderTemplate`<li>${person.portrait?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": person.portrait.src,
		"alt": person.portrait.alt,
		"width": 160,
		"height": 160,
		"data-mica-props": passed(["src", [
			person,
			["portrait", "src"],
			{ is: [__all0?.[__row0], ["data"]] }
		]], ["alt", [
			person,
			["portrait", "alt"],
			{ is: [__all0?.[__row0], ["data"]] }
		]])
	})}`}<div><h3${addAttribute(fields([
		person,
		["name"],
		{ is: [__all0?.[__row0], ["data"]] }
	]), "data-mica-fields")}>${person.name}</h3>${person.role && renderTemplate`<p${addAttribute(fields([
		person,
		["role"],
		{ is: [__all0?.[__row0], ["data"]] }
	]), "data-mica-fields")}>${person.role}</p>`}</div></li>`)}</ul></section>`}<div class="end">${tags && tags.length > 0 && renderTemplate`<p class="tags"${addAttribute(fields([
		0,
		[],
		{ from: [[
			tags,
			[],
			{ is: [project, ["tags"]] }
		]] }
	]), "data-mica-fields")}>${tags.map((tag) => renderTemplate`<span${addAttribute(fields([
		tag,
		[],
		{
			in: [project, ["tags"]],
			from: [[
				tags,
				[],
				{ is: [project, ["tags"]] }
			]]
		}
	]), "data-mica-fields")}>${tag}</span>`)}</p>`}${link && renderTemplate`<a class="button"${addAttribute(link, "href")}${addAttribute(fields([
		link,
		[],
		{ is: [project, ["link"]] }
	], [
		words,
		["visit"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.visit}</a>`}<a${addAttribute(pathIn(locale, "/projects/"), "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	], [
		words,
		["all"],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${words.all}</a></div>` })}`;
}, "/src/pages/[...locale]/projects/[id].astro", void 0);
var $$file = "/site/src/pages/[...locale]/projects/[id].astro";
var $$url = "/[...locale]/projects/[id]";
// \0virtual:astro:page:src/pages/[...locale]/projects/[id]@_@astro
var page = () => _id__exports;
export { page };
