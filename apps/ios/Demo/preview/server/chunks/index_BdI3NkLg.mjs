import { b as __exportAll, c as inEachLocale, s as homeIn, t as $$Page, v as createAstro, y as createComponent } from "./Page_CNsxNnqp.mjs";
import { g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Sections } from "./Sections_Ccu8j3OL.mjs";
// src/pages/[...locale]/index.astro
var ____locale__exports = /* @__PURE__ */ __exportAll({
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
	const { sections, search } = await homeIn(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], "search.title search.description"].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": search?.title,
		"description": search?.description,
		"path": "/"
	}, { "default": ($$result) => renderTemplate`${renderComponent($$result, "Sections", $$Sections, {
		"data-mica-fields": "sections",
		"locale": locale,
		"sections": sections
	})}` })}`;
}, "/src/pages/[...locale]/index.astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/index.astro";
var $$url = "/[...locale]";
// \0virtual:astro:page:src/pages/[...locale]/index@_@astro
var page = () => ____locale__exports;
export { page };
