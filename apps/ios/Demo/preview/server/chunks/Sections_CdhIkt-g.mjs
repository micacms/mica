import { S as createComponent, _ as take, d as pathIn, g as passed, h as fields, n as chosen, x as createAstro, y as $$Image } from "./Page_lzVatFup.mjs";
import { _ as maybeRenderHead, b as addAttribute, c as Fragment, g as renderTemplate, s as renderComponent } from "./console_Bkia3Lnl.mjs";
import { i as $$Gallery, n as $$Quote, r as $$Projects, t as $$Words } from "./Words_D_jX1ob2.mjs";
// src/components/Sections.astro
createAstro("https://mirasolberg.example");
var $$Sections = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Sections;
	const __props = take(Astro.props);
	const { locale, sections } = Astro.props;
	const all = await Promise.all((sections ?? []).map(async (section) => ({
		section,
		kind: section._block,
		page: section.link ? (await chosen("pages", section.link.page, locale))[0] : void 0
	})));
	return renderTemplate`${all.map(({ section, kind, page }, __row0, __all0) => renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`${kind === "opening" && renderTemplate`${maybeRenderHead($$result)}<section class="opening sheet"><h1${addAttribute(fields([
		section,
		["heading"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.heading}</h1>${section.text && renderTemplate`<p${addAttribute(fields([
		section,
		["text"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.text}</p>`}${page && section.link.label && renderTemplate`<a class="button"${addAttribute(pathIn(locale, `/${page.id}/`), "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		], [
			page,
			["id"],
			{ is: [__all0?.[__row0], ["page"]] }
		]] }
	], [
		section,
		["link", "label"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.link.label}</a>`}${section.image?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": section.image.src,
		"alt": section.image.alt,
		"width": 960,
		"loading": "eager",
		"data-mica-props": passed(["src", [
			section,
			["image", "src"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]], ["alt", [
			section,
			["image", "alt"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]])
	})}`}</section>`}${kind === "imageText" && renderTemplate`<section${addAttribute(["image-text", section.side], "class:list")}${addAttribute(fields([
		0,
		[],
		{ mixed: [[
			section,
			["side"],
			{ is: [__all0?.[__row0], ["section"]] }
		]] }
	]), "data-mica-fields")}>${section.image?.src && renderTemplate`${renderComponent($$result, "Image", $$Image, {
		"src": section.image.src,
		"alt": section.image.alt,
		"width": 800,
		"data-mica-props": passed(["src", [
			section,
			["image", "src"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]], ["alt", [
			section,
			["image", "alt"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]])
	})}`}<div>${section.heading && renderTemplate`<h2${addAttribute(fields([
		section,
		["heading"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.heading}</h2>`}${renderComponent($$result, "Words", $$Words, {
		"text": section.text,
		"from": section,
		"data-mica-props": passed(["text", [
			section,
			["text"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]], ["from", [
			section,
			[],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]])
	})}</div></section>`}${kind === "gallery" && renderTemplate`${renderComponent($$result, "Gallery", $$Gallery, {
		"heading": section.heading,
		"images": section.images,
		"data-mica-props": passed(["heading", [
			section,
			["heading"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]], ["images", [
			section,
			["images"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]])
	})}`}${kind === "projects" && renderTemplate`${renderComponent($$result, "Projects", $$Projects, {
		"heading": section.heading,
		"projects": section.projects,
		"data-mica-props": passed(["heading", [
			section,
			["heading"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]], ["projects", [
			section,
			["projects"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]])
	})}`}${kind === "quote" && renderTemplate`${renderComponent($$result, "Quote", $$Quote, {
		"text": section.text,
		"name": section.name,
		"data-mica-props": passed(["text", [
			section,
			["text"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]], ["name", [
			section,
			["name"],
			{
				is: [__all0?.[__row0], ["section"]],
				from: [[
					sections,
					[],
					{ is: [__props, ["sections"]] }
				]]
			}
		]])
	})}`}${kind === "steps" && renderTemplate`<section class="steps">${section.heading && renderTemplate`<h2${addAttribute(fields([
		section,
		["heading"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.heading}</h2>`}<ol${addAttribute(fields([
		0,
		[],
		{ from: [[
			section,
			["steps"],
			{ is: [__all0?.[__row0], ["section"]] }
		]] }
	]), "data-mica-fields")}>${(section.steps ?? []).map((step) => renderTemplate`<li><h3${addAttribute(fields([
		step,
		["title"],
		{
			in: [
				section,
				["steps"],
				{ is: [__all0?.[__row0], ["section"]] }
			],
			from: [[
				section,
				["steps"],
				{ is: [__all0?.[__row0], ["section"]] }
			]]
		}
	]), "data-mica-fields")}>${step.title}</h3>${step.text && renderTemplate`<p${addAttribute(fields([
		step,
		["text"],
		{
			in: [
				section,
				["steps"],
				{ is: [__all0?.[__row0], ["section"]] }
			],
			from: [[
				section,
				["steps"],
				{ is: [__all0?.[__row0], ["section"]] }
			]]
		}
	]), "data-mica-fields")}>${step.text}</p>`}</li>`)}</ol></section>`}${kind === "callToAction" && renderTemplate`<section class="invitation"><h2${addAttribute(fields([
		section,
		["heading"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.heading}</h2>${section.text && renderTemplate`<p${addAttribute(fields([
		section,
		["text"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.text}</p>`}${page && section.link.label && renderTemplate`<a class="button"${addAttribute(pathIn(locale, `/${page.id}/`), "href")}${addAttribute(fields([
		0,
		[],
		{ from: [[
			locale,
			[],
			{ is: [__props, ["locale"]] }
		], [
			page,
			["id"],
			{ is: [__all0?.[__row0], ["page"]] }
		]] }
	], [
		section,
		["link", "label"],
		{
			is: [__all0?.[__row0], ["section"]],
			from: [[
				sections,
				[],
				{ is: [__props, ["sections"]] }
			]]
		}
	]), "data-mica-fields")}>${section.link.label}</a>`}</section>`}` })}`)}`;
}, "/src/components/Sections.astro", void 0);
export { $$Sections as t };
