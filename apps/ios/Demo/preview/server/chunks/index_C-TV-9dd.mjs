import { b as __exportAll, c as inEachLocale, i as entriesOf, m as wordsOf, t as $$Page, v as createAstro, y as createComponent } from "./Page_CNsxNnqp.mjs";
import { _ as maybeRenderHead, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { t as $$Card } from "./Card_BPRoAIpG.mjs";
// src/pages/[...locale]/projects/index.astro
var projects_exports = /* @__PURE__ */ __exportAll({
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
	const projects = await entriesOf("projects", locale);
	const words = wordsOf(locale);
	return renderTemplate`${renderComponent($$result, "Page", $$Page, {
		"data-mica-fields": [Astro.props["data-mica-fields"], ""].filter(Boolean).join(" ") || void 0,
		"locale": locale,
		"title": words.projects,
		"path": "/projects/"
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="head"><h1>${words.projects}</h1></div><section class="projects"><div class="cards">${projects.map((project) => renderTemplate`${renderComponent($$result, "Card", $$Card, {
		"locale": locale,
		"project": project
	})}`)}</div></section>` })}`;
}, "/src/pages/[...locale]/projects/index.astro", void 0);
var $$file = "/examples/.demo/src/pages/[...locale]/projects/index.astro";
var $$url = "/[...locale]/projects";
// \0virtual:astro:page:src/pages/[...locale]/projects/index@_@astro
var page = () => projects_exports;
export { page };
