import { a as entryOf, b as __exportAll, d as pathIn, f as sheet, g as $$Image, m as wordsOf, n as chosen, o as entryPaths, p as wordFor, t as $$Page, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
import { _ as maybeRenderHead, b as addAttribute, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { i as $$Gallery, t as $$Words } from "./Words_DebNL_-N.mjs";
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
	const { locale, id } = Astro.props;
	const project = (await entryOf("projects", id, locale)).data;
	const { title, summary, kind, year, tags, colour, cover, story, gallery, link } = project;
	const people = await chosen("people", project.people, locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "title summary"].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": title,
		"description": summary,
		"path": `/projects/${id}/`
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<section data-mica-fields="colour" class="opening sheet"${addAttribute(sheet(colour), "style")}><h1 data-mica-fields="title">${title}</h1>${summary && renderTemplate`<p data-mica-fields="summary">${summary}</p>`}<p class="facts"><span data-mica-fields="kind">${wordFor(kind, locale)}</span>${year && renderTemplate`<span data-mica-fields="year">${year}</span>`}</p>${cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "cover.src cover.alt",
		"src": cover.src,
		"alt": cover.alt,
		"width": 960,
		"loading": "eager"
	})}`}</section>${renderComponent($$result, "Words", $$Words, {
		"data-mica-fields": "story",
		"text": story,
		"from": project
	})}${renderComponent($$result, "Gallery", $$Gallery, {
		"data-mica-fields": "gallery",
		"images": gallery
	})}${people.length > 0 && renderTemplate`<section class="people"><h2>${words.madeWith}</h2><ul data-mica-fields="people">${people.map(({ data: person }) => renderTemplate`<li>${person.portrait?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "portrait.src portrait.alt",
		"src": person.portrait.src,
		"alt": person.portrait.alt,
		"width": 160,
		"height": 160
	})}`}<div><h3 data-mica-fields="name">${person.name}</h3>${person.role && renderTemplate`<p data-mica-fields="role">${person.role}</p>`}</div></li>`)}</ul></section>`}<div class="end">${tags && tags.length > 0 && renderTemplate`<p data-mica-fields="tags" class="tags">${tags.map((tag, __micaRow0) => renderTemplate`<span${addAttribute(`tags.${__micaRow0}`, "data-mica-fields")}>${tag}</span>`)}</p>`}${link && renderTemplate`<a data-mica-fields="link" class="button"${addAttribute(link, "href")}>${words.visit}</a>`}<a${addAttribute(pathIn(locale, "/projects/"), "href")}>${words.all}</a></div>` })}`;
}, "/src/pages/[...locale]/projects/[id].astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/projects/[id].astro";
var $$url = "/[...locale]/projects/[id]";
// \0virtual:astro:page:src/pages/[...locale]/projects/[id]@_@astro
var page = () => _id__exports;
export { page };
