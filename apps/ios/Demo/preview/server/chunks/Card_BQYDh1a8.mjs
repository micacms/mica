import { d as pathIn, g as $$Image, p as wordFor, v as createAstro, y as createComponent } from "./Page_C9attr6w.mjs";
import { _ as maybeRenderHead, b as addAttribute, c as Fragment, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
// src/components/Card.astro
createAstro("https://mirasolberg.example");
var $$Card = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Card;
	const { locale, project } = Astro.props;
	const { title, cover, kind, year } = project.data;
	return renderTemplate`${maybeRenderHead($$result)}<a${addAttribute([Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0, "data-mica-fields")} class="card"${addAttribute(pathIn(locale, `/projects/${project.id}/`), "href")}>${cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"data-mica-fields": "cover.src cover.alt",
		"src": cover.src,
		"alt": cover.alt,
		"width": 720
	})}`}<h3 data-mica-fields="title">${title}</h3><p><span data-mica-fields="kind">${wordFor(kind, locale)}</span>${year && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`, <span data-mica-fields="year">${year}</span>` })}`}</p></a>`;
}, "/src/components/Card.astro", void 0);
export { $$Card as t };
