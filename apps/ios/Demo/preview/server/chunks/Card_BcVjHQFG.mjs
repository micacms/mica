import { S as createComponent, _ as take, d as pathIn, g as passed, h as fields, p as wordFor, x as createAstro, y as $$Image } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, c as Fragment, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
// src/components/Card.astro
createAstro("https://mirasolberg.example");
var $$Card = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Card;
	const __props = take(Astro.props);
	const { locale, project } = Astro.props;
	const { title, cover, kind, year } = project.data;
	return renderTemplate`${maybeRenderHead($$result)}<a class="card"${addAttribute(pathIn(locale, `/projects/${project.id}/`), "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		], [
			project,
			["id"],
			{ is: [__props, ["project"]] }
		]] }
	]), "data-mica-fields")}>${cover?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": cover.src,
		"alt": cover.alt,
		"width": 720,
		"data-mica-props": passed(["src", [
			cover,
			["src"],
			{ is: [
				project,
				["data", "cover"],
				{ is: [__props, ["project"]] }
			] }
		]], ["alt", [
			cover,
			["alt"],
			{ is: [
				project,
				["data", "cover"],
				{ is: [__props, ["project"]] }
			] }
		]])
	})}`}<h3${addAttribute(fields([
		title,
		[],
		{ is: [
			project,
			["data", "title"],
			{ is: [__props, ["project"]] }
		] }
	]), "data-mica-fields")}>${title}</h3><p><span${addAttribute(fields([
		0,
		[],
		{ from: [[
			kind,
			[],
			{ is: [
				project,
				["data", "kind"],
				{ is: [__props, ["project"]] }
			] }
		], [
			locale,
			[],
			{ is: [__props, ["locale"]] }
		]] }
	]), "data-mica-fields")}>${wordFor(kind, locale)}</span>${year && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`, <span${addAttribute(fields([
		year,
		[],
		{ is: [
			project,
			["data", "year"],
			{ is: [__props, ["project"]] }
		] }
	]), "data-mica-fields")}>${year}</span>` })}`}</p></a>`;
}, "/src/components/Card.astro", void 0);
export { $$Card as t };
