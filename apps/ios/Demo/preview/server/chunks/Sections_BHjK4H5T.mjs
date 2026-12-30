import { d as pathIn, g as $$Image, n as chosen, v as createAstro, y as createComponent } from "./Page_BaLgD5E9.mjs";
import { _ as maybeRenderHead, b as addAttribute, c as Fragment, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { i as $$Gallery, n as $$Quote, r as $$Projects, t as $$Words } from "./Words_DebNL_-N.mjs";
// src/components/Sections.astro
createAstro("https://mirasolberg.example");
var $$Sections = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Sections;
	const { locale, sections } = Astro.props;
	const all = await Promise.all((sections ?? []).map(async (section) => ({
		section,
		kind: section._block,
		page: section.link ? (await chosen("pages", section.link.page, locale))[0] : void 0
	})));
	return renderTemplate`${all.map(({ section, kind, page }) => renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`${kind === "opening" && renderTemplate`${maybeRenderHead($$result)}<section${addAttribute([Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0, "data-mica-fields")} class="opening sheet"><h1 data-mica-fields="section.heading">${section.heading}</h1>${section.text && renderTemplate`<p data-mica-fields="section.text">${section.text}</p>`}${page && section.link.label && renderTemplate`<a data-mica-fields="page.id section.link.label" class="button"${addAttribute(pathIn(locale, `/${page.id}/`), "href")}>${section.link.label}</a>`}${section.image?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "section.image.src section.image.alt",
		"src": section.image.src,
		"alt": section.image.alt,
		"width": 960,
		"loading": "eager"
	})}`}</section>`}${kind === "imageText" && renderTemplate`<section${addAttribute([Astro.props["data-mica-fields"], "section.side"].filter(Boolean).join(" ") || void 0, "data-mica-fields")}${addAttribute(["image-text", section.side], "class:list")}>${section.image?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "section.image.src section.image.alt",
		"src": section.image.src,
		"alt": section.image.alt,
		"width": 800
	})}`}<div>${section.heading && renderTemplate`<h2 data-mica-fields="section.heading">${section.heading}</h2>`}${renderComponent($$result, "Words", $$Words, {
		"data-mica-fields": "section.text section",
		"text": section.text,
		"from": section
	})}</div></section>`}${kind === "gallery" && renderTemplate`${renderComponent($$result, "Gallery", $$Gallery, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "section.heading section.images"].filter(Boolean).join(" ") || void 0,
		"heading": section.heading,
		"images": section.images
	})}`}${kind === "projects" && renderTemplate`${renderComponent($$result, "Projects", $$Projects, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "section.heading section.projects"].filter(Boolean).join(" ") || void 0,
		"heading": section.heading,
		"projects": section.projects
	})}`}${kind === "quote" && renderTemplate`${renderComponent($$result, "Quote", $$Quote, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "section.text section.name"].filter(Boolean).join(" ") || void 0,
		"text": section.text,
		"name": section.name
	})}`}${kind === "steps" && renderTemplate`<section${addAttribute([Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0, "data-mica-fields")} class="steps">${section.heading && renderTemplate`<h2 data-mica-fields="section.heading">${section.heading}</h2>`}<ol data-mica-fields="section.steps">${(section.steps ?? []).map((step) => renderTemplate`<li><h3 data-mica-fields="section.steps">${step.title}</h3>${step.text && renderTemplate`<p data-mica-fields="section.steps">${step.text}</p>`}</li>`)}</ol></section>`}${kind === "callToAction" && renderTemplate`<section${addAttribute([Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0, "data-mica-fields")} class="invitation"><h2 data-mica-fields="section.heading">${section.heading}</h2>${section.text && renderTemplate`<p data-mica-fields="section.text">${section.text}</p>`}${page && section.link.label && renderTemplate`<a data-mica-fields="page.id section.link.label" class="button"${addAttribute(pathIn(locale, `/${page.id}/`), "href")}>${section.link.label}</a>`}</section>`}` })}`)}`;
}, "/src/components/Sections.astro", void 0);
export { $$Sections as t };
