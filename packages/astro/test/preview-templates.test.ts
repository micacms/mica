/** What the live preview adds to a template, and what comes out on the page. The templates run here as on a website. */

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { parse, transform } from "@astrojs/compiler-rs";
import { boolean, date, id, media, number, object, repeater, text } from "@micacms/core/internal";
import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { markFields } from "../src/preview/mark.js";
import { templateFields } from "../src/preview/markers.js";
import { markAstro, markVue, placesFields, templatesPlugin, type ParseAstro, type VueCompiler } from "../src/preview/templates.js";

// Not a dependency of this package: a website brings its own Vue.
const vue = createRequire(fileURLToPath(new URL("../../editor-ui/package.json", import.meta.url)));
const compiler = vue("vue/compiler-sfc") as VueCompiler & {
    compileScript(descriptor: unknown, options: object): { content: string; bindings: object };
  compileTemplate(options: object): { code: string };
};

const fields = {
  slug: id(),
  title: text(),
  startsAt: date(),
  height: number(),
  tags: text(),
  open: boolean(),
  venue: object({ fields: { name: text(), seats: number() } }),
  stops: repeater({ fields: { label: text(), height: number() } }),
  hours: repeater({ fields: { from: number(), to: number() } }),
  cover: media({ accept: "image", alt: "optional" }),
};
const plain = (slug: string) => ({
  slug,
  title: `Tour ${slug}`,
  startsAt: "2026-07-01",
  height: 1200,
  tags: ["easy", "long"],
  venue: { name: "Hut", seats: 40 },
  stops: [{ label: "A", height: 1 }, { label: "B", height: 2 }],
  hours: [{ from: 8, to: 12 }, { from: 8, to: 12 }],
  cover: { src: "/a.jpg", alt: "" },
});
type Tour = ReturnType<typeof plain>;
const tour = (slug = "alps") => markFields(fields, plain(slug), "tours", slug) as Tour;
const entry = (slug = "alps") => ({ id: slug, data: tour(slug) });

const load = async (code: string): Promise<{ default: unknown }> => {
  const url = (specifier: string) => (specifier === "mica:origin" ? new URL("../src/preview/origin.ts", import.meta.url).href : import.meta.resolve(specifier));
  const absolute = code.replace(/(from\s*)"((?:astro|mica)[^".]*[^"]*)"/g, (_, from: string, specifier: string) => `${from}"${url(specifier)}"`);
  return (await import(`data:text/javascript,${encodeURIComponent(absolute)}`)) as { default: unknown };
};

const component = async (source: string, isPage = false, others: Record<string, unknown> = {}): Promise<unknown> => {
  const { code } = await transform(markAstro(source, parse, isPage), { filename: "/site/src/Test.astro", internalURL: "astro/compiler-runtime", resolvePath: (specifier: string) => specifier });
  // A template gets the components that it uses from here.
  (globalThis as Record<string, unknown>)["testComponents"] = others;
  return (await load(code)).default;
};
/** Each element that has a field from its template: `tag: document/id path`. A text says its field itself. */
const found = (html: string): string[] =>
  [...html.matchAll(/<([\w-]+)([^>]*)>/g)].flatMap(([, tag, attributes]) => {
    const read = (name: string) => {
      const match = new RegExp(` ${name}(?:="([^"]*)")?(?= |$)`).exec(attributes!);
      return match ? (match[1] ?? "").replaceAll("&quot;", '"').replaceAll("&#34;", '"') : null;
    };
    const all = templateFields(read("data-mica-fields"), / data-mica-known/.test(attributes!) ? null : (read("data-mica-props-1") ?? read("data-mica-props"))).filter(({ isText }) => !isText);
    return all.length > 0 ? [`${tag}: ${all.map((one) => `${one.document}/${one.id} ${one.path}`).join(", ")}`] : [];
  });
const render = async (source: string, props: Record<string, unknown>, options: { isPage?: boolean; others?: Record<string, unknown> } = {}): Promise<string> => {
  const made = await component(source, options.isPage ?? true, options.others);
  return (await AstroContainer.create()).renderToString(made as never, { props });
};
const marks = async (...of: Parameters<typeof render>): Promise<string[]> => found(await render(...of));

describe("the fields of an Astro template", () => {
  it("finds the entry of a value in the texts beside it, through destructuring, renaming and formatting", async () => {
    const template = `---
const { event } = Astro.props;
const { startsAt: start, venue } = event.data;
const shown = new Date(start).getFullYear();
---
<article><time datetime={start}>{shown}</time><p>{venue.seats}</p><b>{event.data["height"] + " m"}</b><i>{event.data.venue?.seats ?? "–"}</i><h1>{event.data.title}</h1></article>`;
    assert.deepEqual(await marks(template, { event: entry() }), ["time: tours/alps startsAt", "p: tours/alps venue.seats", "b: tours/alps height", "i: tours/alps venue.seats"]);
  });

  it("finds it in an object that the website made itself, and in its props", async () => {
    const { title, startsAt, height } = tour();
    const own = { title, when: { startsAt }, height };
    assert.deepEqual(await marks("---\nconst { tour } = Astro.props;\n---\n<p>{tour.height}</p>", { tour: own }), ["p: tours/alps height"]);
    assert.deepEqual(await marks("---\nconst { height } = Astro.props;\n---\n<p>{height}</p>", own), ["p: tours/alps height"]);
  });

  it("gives no field when the texts of an object are of several entries, or none", async () => {
    const template = "---\nconst { card } = Astro.props;\n---\n<p>{card.height}</p>";
    assert.deepEqual(await marks(template, { card: { title: tour("a").title, tags: markFields({ tags: text() }, { tags: "x" }, "tours", "b")["tags"], height: 1 } }), []);
    assert.deepEqual(await marks(template, { card: { height: 1 } }), []);
    // A renamed text does not say which object it is in.
    assert.deepEqual(await marks(template, { card: { label: tour().title, height: 1 } }), []);
  });

  it("names the row of a loop: from the texts of the row, or from its place in the list, also after a filter", async () => {
    const template = `---
const { data } = Astro.props;
---
<ul>{data.stops.filter((stop) => stop.height > 1).map((stop) => <li>{stop.height}</li>)}</ul>
<ol>{data.hours.toReversed().map((hour) => <li>{hour.from}</li>)}</ol>
<dl>{data.hours.map(({ from, to }) => <dd>{from}–{to}</dd>)}</dl>
<p>{data.tags.map((tag, index) => <b>{index}{tag}</b>)}</p>`;
    assert.deepEqual(await marks(template, { data: tour() }), [
      "ul: tours/alps stops",
      "li: tours/alps stops.1.height",
      "ol: tours/alps hours",
      "li: tours/alps hours.1.from",
      "li: tours/alps hours.0.from",
      "dl: tours/alps hours",
      "dd: tours/alps hours.0.from, tours/alps hours.0.to",
      "dd: tours/alps hours.1.from, tours/alps hours.1.to",
      "p: tours/alps tags",
      "b: tours/alps tags.0",
      "b: tours/alps tags.1",
    ]);
  });

  it("knows each entry of a list, and follows a block of code in a loop", async () => {
    const template = `---
const { all } = Astro.props;
---
{all.map((one) => { const { height } = one.data; return <li class={height > 1 ? "high" : "low"}>{height.toFixed(0)}</li>; })}`;
    assert.deepEqual(await marks(template, { all: [entry("a"), entry("b")] }), ["li: tours/a height", "li: tours/b height"]);
  });

  it("counts what the page shows: not a condition or a comparison", async () => {
    const template = `---
const { data } = Astro.props;
const LAYOUTS = { 1200: "high" };
---
<div>{data.height > 3 && <p class={LAYOUTS[data.height]}>{data.title}</p>}{data.open ? "Open" : "Closed"}{!data.height}</div>`;
    assert.deepEqual(await marks(template, { data: tour() }), ["p: tours/alps height"]);
  });

  it("does not follow a variable that can change, a hidden name, or an object that the template writes with other values", async () => {
    const template = `---
const { data } = Astro.props;
let height = data.height;
height = 5;
const card = { title: data.title, height: 7, real: data.height };
---
<p>{height}</p><b>{card.height}</b><i>{card.real}</i>
{[{ height: 3 }].map((data) => <u>{data.height}</u>)}`;
    assert.deepEqual(await marks(template, { data: tour() }), ["i: tours/alps height"]);
  });

  it("gives a computed value its fields, and a part of it only the one that it can be", async () => {
    const template = `---
const { data } = Astro.props;
const range = [data.height, data.venue.seats].join("–");
const both = Object.assign({}, { a: data.height }, { b: data.venue.seats });
const badge = Object.assign({}, { day: data.startsAt });
---
<p>{range}</p><b>{both.a}</b><i>{badge.day}</i>`;
    assert.deepEqual(await marks(template, { data: tour() }), ["p: tours/alps height, tours/alps venue.seats", "i: tours/alps startsAt"]);
  });

  it("says a component which field each prop has, under any name, and gives its outer element what stands inside it", async () => {
    const Fact = await component(`---
const { value, unit = "m" } = Astro.props;
const shown = value.toFixed(0);
---
<dl><dd>{shown} {unit}</dd><slot /></dl>`);
    const template = `---
const { Fact } = globalThis.testComponents;
const { data } = Astro.props;
---
<Fact value={data.height} label={data.title}>{data.venue.seats}</Fact><Fact value={3} />`;
    const html = await render(template, { data: tour() }, { others: { Fact } });
    assert.deepEqual(found(html), ["dl: tours/alps venue.seats", "dd: tours/alps height"]);
  });

  it("knows the props of `{...entry}`, but not one with a value of its own beside it", async () => {
    const Card = await component("---\nconst { height, stops } = Astro.props;\n---\n<p>{height}</p><b>{stops.length}</b>");
    const template = "---\nconst { Card } = globalThis.testComponents;\nconst { data } = Astro.props;\n---\n<Card {...data} height={4} />";
    assert.deepEqual(await marks(template, { data: tour() }, { others: { Card } }), ["b: tours/alps stops"]);
  });

  it("does not take the props of a component for an object: they are from several places", async () => {
    const source = "---\nconst { height } = Astro.props;\n---\n<p>{height}</p>";
    assert.deepEqual(await marks(source, { title: tour().title, height: 5 }, { isPage: false }), []);
  });

  it("changes no line, no text of a page without markers, and no template with an error", async () => {
    const source = "---\nconst { data } = Astro.props;\n---\n<ul>\n  {data.stops.map(({ height }) => <li>{height}</li>)}\n</ul>";
    assert.equal(markAstro(source, parse).split("\n").length, source.split("\n").length);
    assert.equal(await render(source, { data: plain("a") }), "<ul>\n  <li>1</li><li>2</li>\n</ul>");
    assert.equal(markAstro("<p>{</p", parse), "<p>{</p");
    assert.equal(markAstro("---\nconst __props = 1;\n---\n<p>{Astro.props.a}</p>", parse).includes("__mica"), false);
    assert.equal(markAstro("<p>Hi</p><script>const { a } = b.data;</script>", parse).includes("__mica"), false);
  });
});

describe("an Astro template that shows another value than its code suggests", () => {
  const all = [entry("a"), entry("b"), entry("c")].map((one, index) => ({ ...one, data: { ...one.data, height: index + 1 } }));
  const cases: Array<[name: string, code: string, template: string, marks: string[]]> = [
    ["a search with a fallback", `const one = all.find((tour) => tour.id === "b") ?? all[0];`, "<p>{one.data.height}</p>", ["p: tours/b height"]],
    ["one of two entries", "const one = other ? other : all[0];", "<p>{one.data.height}</p>", ["p: tours/b height"]],
    ["the first one of a filter", `const [one] = all.filter((tour) => tour.id !== "a");`, "<p>{one.data.height}</p>", ["p: tours/b height"]],
    ["another order", "const rows = data.hours.toReversed();", "<p>{rows[0].from}</p><b>{data.hours.toReversed()[0].from}</b>", ["p: tours/a hours", "b: tours/a hours"]],
    ["a row that a search finds", "const row = data.hours.find((hour) => hour.from > 8);", "<p>{row.from}</p>", ["p: tours/a hours.1.from"]],
    ["a variable that changes after it was read", "let one = all[0]; const { height } = one.data; one = all[1];", "<p>{height}</p>", []],
    ["a list that changes", "const one = all[0]; all.splice(0, 1);", "<p>{one.data.height}</p>", ["p: tours/a height"]],
    ["a default", "const { missing: height = 5 } = data;", "<p>{height}</p>", []],
    ["a name that a loop hides", "const one = all[0];", "{(() => { const out = []; for (const one of all.slice(1)) out.push(<p>{one.data.height}</p>); return out; })()}", ["p: tours/b height", "p: tours/c height"]],
    ["a name that a function hides", "const height = data.height;", "{(() => { function height() {} return <p>{height.name}</p>; })()}", []],
    ["a list with the name of its item", "", "{data.hours.map((data) => <p>{data.from}</p>)}{data.hours.map(({ from: data }) => <b>{data}</b>)}", []],
    ["items without a place in a list", "", "{[...data.hours.values().map(({ from }) => <p>{from}</p>)]}", ["p: tours/a hours", "p: tours/a hours"]],
    ["the address of the website", "const { meta } = { meta: data.height };", `<a href={import.meta.env?.BASE_URL + "x"}>Home</a>`, []],
    ["a list that is sorted in place", "data.stops;", "{data.hours.sort((a, b) => b.from - a.from).map((hour) => <p>{hour.from}</p>)}", ["p: tours/a hours", "p: tours/a hours"]],
    ["a copy that is sorted", "", "{[...data.hours].sort((a, b) => b.from - a.from).map((hour) => <p>{hour.from}</p>)}", ["p: tours/a hours.1.from", "p: tours/a hours.0.from"]],
    ["one of two values", "", "<p>{other ? data.height : data.venue.seats}</p><b>{other ? data.height + data.venue.seats : data.height}</b>", ["b: tours/a height"]],
    ["a value of its own in a copy of an entry", "const card = { ...data, height: 4, double: data.venue.seats * 2 };", "<p>{card.height}</p><b>{card.double}</b><i>{card.venue.seats}</i>", ["b: tours/a venue.seats", "i: tours/a venue.seats"]],
    ["a list with a value of its own", "const facts = [{ value: data.height }, { value: 5 }];", "{facts.map((fact) => <p>{fact.value}</p>)}", []],
    ["the same after a call", "const facts = [{ value: data.height }, { value: 5 }].filter((fact) => fact.value); const values = Object.entries({ a: data.height, b: 5 });", "{facts.map((fact) => <p>{fact.value}</p>)}{values.map(([, value]) => <b>{value}</b>)}", []],
    ["a value beside one that Mica cannot read", "const own = () => 5;", "<p>{other ? own() : data.height}</p><b>{own() ?? data.height}</b><i>{data.height ?? own()}</i>", ["i: tours/a height"]],
    ["a script", "", "<script is:inline>const own = [1].map(({ a }) => a);</script>", []],
    ["a number of the website's own", "const rows = data.stops.map((stop, index) => ({ ...stop, number: index + 1 }));", "<p>{rows[0].number}</p>", ["p: tours/a stops.0.number"]],
  ];
  for (const [name, code, template, expected] of cases) {
    it(`marks what the page shows: ${name}`, async () => {
      const hours = [{ from: 8, to: 12 }, { from: 13, to: 17 }];
      const list = all.map((one, index) => (index === 0 ? { ...one, data: { ...one.data, hours } } : one));
      const page = await marks(`---\nconst { all, other } = Astro.props;\nconst { data } = all[0];\n${code}\n---\n${template}`, { all: list, other: list[1] });
      assert.deepEqual(page, expected);
    });
  }
});

describe("an Astro component", () => {
  const use = async (source: string, element: string, props: Record<string, unknown> = { data: tour() }): Promise<string> => {
    const Test = await component(source);
    return render(`---\nconst { Test } = globalThis.testComponents;\nconst { data } = Astro.props;\nconst { height } = data;\n---\n${element}`, props, { others: { Test } });
  };
  const HEIGHT = "<dl><dd>{Astro.props.height}</dd></dl>";

  it("needs no frontmatter, also with empty lines before it", async () => {
    for (const source of [HEIGHT, `\n\n${HEIGHT}`]) {
      const html = await use(source, "<Test height={data.height} />");
      assert.deepEqual(found(html), ["dd: tours/alps height"]);
      assert.equal(html.replace(/ data-mica-fields="[^"]*"/, "").trim(), "<dl><dd>1200</dd></dl>");
    }
  });

  it("gets the field of a prop in each way to write it", async () => {
    for (const element of ["<Test {height} />", "<Test height={height} />", "<Test {...{ height }} />", "<Test height={data.height}></Test>"]) assert.deepEqual(found(await use(HEIGHT, element)), ["dd: tours/alps height"], element);
    assert.deepEqual(found(await use("<p>{Astro.props.keyFacts}</p><b>{Astro.props.onsale}</b>", "<Test {...data} keyFacts={data.height} onsale={data.venue.seats} />")), ["p: tours/alps height", "b: tours/alps venue.seats"]);
  });

  it("gives what stands inside it to the element with its slot", async () => {
    const source = "<header>Site</header><main><slot /></main><footer><slot name=\"end\" /></footer>";
    assert.deepEqual(found(await use(source, "<Test>{data.height} m</Test>")), ["main: tours/alps height"]);
  });

  it("can pass on its props, or list them, without a trace of Mica", async () => {
    const rest = "---\nconst { title, height, ...rest } = Astro.props;\n---\n<div><p>{height}</p><a {...rest}>More</a><i>{rest.seats}</i></div>";
    const html = await use(rest, "<Test title={data.title} height={data.height} seats={data.venue.seats} />");
    assert.deepEqual(found(html), ["p: tours/alps height", "i: tours/alps venue.seats"]);
    assert.doesNotMatch(html, /data-mica-props/);
    assert.doesNotMatch(await use("<a {...Astro.props}>More</a>", "<Test height={data.height} />"), /mica/);
    assert.equal(await use("<ul>{Object.entries(Astro.props).map(([key, value]) => <li>{key}: {value}</li>)}</ul>", "<Test height={data.height} />"), "<ul><li>height: 1200</li></ul>");
  });

  it("knows the row of a list that is passed on, but not after a filter", async () => {
    const List = "---\nconst { hours } = Astro.props;\n---\n{hours.map((hour) => <p>{hour.to}</p>)}";
    const data = { ...tour(), hours: [{ from: 8, to: 12 }, { from: 13, to: 17 }] };
    assert.deepEqual(found(await use(List, "<Test hours={data.hours} />", { data })), ["p: tours/alps hours.0.to", "p: tours/alps hours.1.to"]);
    assert.deepEqual(found(await use(List, "<Test hours={data.hours.filter((hour) => hour.from > 8)} />", { data })), ["p: tours/alps hours"]);
  });

  it("has no field for a part of an object that the template writes for a component", async () => {
    const source = "---\nconst { fact, facts } = Astro.props;\n---\n<p>{fact.unit}</p><ul>{facts.map(({ value }) => <li>{value}</li>)}</ul>";
    assert.deepEqual(found(await use(source, "<Test fact={{ value: data.height, unit: 5 }} facts={[{ value: data.height }, { value: 5 }]} />")), []);
  });

  it("goes by the order of the attributes, as Astro does", async () => {
    const [a, b] = [tour("a"), tour("b")];
    const cases: Array<[element: string, marks: string[]]> = [
      ["<Test height={data.a.height} {...data.b} />", ["dd: tours/b height"]],
      ["<Test {...data.b} height={data.a.height} />", ["dd: tours/a height"]],
      ["<Test {...data.b} {...{ height: 4 }} />", []],
      ["<Test {...data.b} {...data.own} />", []],
      ["<Test {...data.b} {...(data.a && { height: 4 })} />", []],
      ["<Test {...data.own} height={data.a.height} />", ["dd: tours/a height"]],
    ];
    for (const [element, expected] of cases) assert.deepEqual(found(await use(HEIGHT, element, { data: { a, b, own: { height: 4 } } })), expected, element);
  });

  it("does not give its props to an element with a name from a variable", async () => {
    const source = '---\nconst { as: Tag = "a", height, ...rest } = Astro.props;\n---\n<Tag {...rest} title={height}>More</Tag>';
    assert.deepEqual(found(await use(source, "<Test height={data.height} seats={data.venue.seats} />")), ["a: tours/alps height"]);
  });

  it("stays fast in a table with thousands of rows without a text", async () => {
    const rows = Array.from({ length: 5000 }, (_, index) => ({ a: index, b: index, c: index }));
    const start = performance.now();
    await render("---\nconst { data } = Astro.props;\n---\n<table>{data.rows.map(({ a, b, c }) => <tr><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}</table>", { data: { rows } });
    assert.ok(performance.now() - start < 2000);
  });

  it("does not take a copy of its props for an object", async () => {
    const copy = '---\nconst props = { size: "m", ...Astro.props };\n---\n<p>{props.height}</p><b>{props.seats}</b><i>{props.size}</i>';
    assert.deepEqual(found(await use(copy, "<Test title={data.title} height={5} seats={data.venue.seats} />")), ["b: tours/alps venue.seats"]);
  });

  it("knows its own props after those of an entry", async () => {
    const Inner = await component(HEIGHT);
    const source = "---\nconst { Inner } = globalThis.testComponents;\nconst { entry, ...rest } = Astro.props;\n---\n<Inner {...entry} {...rest} />";
    const Test = await component(source);
    const page = async (element: string) => found(await render(`---\nconst { Test } = globalThis.testComponents;\nconst { data } = Astro.props;\n---\n${element}`, { data: tour() }, { others: { Test, Inner } }));
    assert.deepEqual(await page("<Test entry={data} height={5} />"), []);
    assert.deepEqual(await page("<Test entry={data} seats={5} />"), ["dd: tours/alps height"]);
  });

  it("is a component also when it is a page: it finds nothing of Mica in its props", async () => {
    const Test = await component("---\nconst { height, ...rest } = Astro.props;\n---\n<p>{height}</p><a {...rest}>{Object.keys(Astro.props).join()}</a>", true);
    const html = await render("---\nconst { Test } = globalThis.testComponents;\nconst { data } = Astro.props;\n---\n<Test height={data.height} />", { data: tour() }, { others: { Test } });
    assert.deepEqual(found(html), ["p: tours/alps height"]);
    assert.match(html, /<a>height<\/a>/);
  });

  it("has no field for a prop of two entries", async () => {
    const [a, b] = [tour("a"), tour("b")];
    assert.deepEqual(found(await use(HEIGHT, "<Test {...data.a} {...data.b} />", { data: { a, b } })), []);
  });
});

describe("the fields of a Vue template", () => {
  const { createSSRApp } = vue("vue") as { createSSRApp(component: unknown, props: object): unknown };
  const { renderToString } = vue("vue/server-renderer") as { renderToString(app: unknown): Promise<string> };
  /** The forms that Vue compiles a file to: for the server and the browser, in a build and in development. */
  const FORMS = [true, false].flatMap((ssr) => [true, false].map((isInline) => ({ ssr, isInline })));
  const vueComponent = async (source: string, { ssr, isInline }: (typeof FORMS)[number]): Promise<unknown> => {
    const { descriptor } = compiler.parse(markVue(source, compiler), { sourceMap: false });
    let { content, bindings } = compiler.compileScript(descriptor, { id: "x", inlineTemplate: isInline, templateOptions: { ssr, ssrCssVars: [] } });
    if (!isInline) {
      const { code } = compiler.compileTemplate({ source: descriptor.template!.content, filename: "Test.vue", id: "x", ssr, ssrCssVars: [], compilerOptions: { bindingMetadata: bindings } });
      content = `${content.replace("export default", "const made =")}\n${code.replace("export function", "function")}\nexport default Object.assign(made, { ${ssr ? "ssrRender" : "render"} });`;
    }
    const module = content.replace(/from ['"]mica:origin['"]/, 'from "mica:origin"').replace(/from ['"](vue(?:\/[\w-]+)?)['"]/g, (_, name: string) => `from "file://${vue.resolve(name)}"`);
    return (await load(module)).default;
  };
  const { h } = vue("vue") as { h(tag: string, props: object, slots?: unknown): unknown };
  /** A component of a package, which Mica does not compile: it gives its attributes to its element. */
  const packages = { Link: { props: ["to"], render: (own: { to: unknown; $slots: { default?: () => unknown } }) => h("a", { href: own.to }, own.$slots.default?.()) } };
  /** The HTML of a `.vue` file on the server. The attributes are what the element that uses it says. */
  const html = async (source: string, props: Record<string, unknown>, others: Record<string, string> = {}): Promise<string> => {
    const pages: string[] = [];
    for (const form of FORMS) {
      const made: Record<string, unknown> = { ...packages };
      // In order: each one can use those before it.
      (globalThis as Record<string, unknown>)["testComponents"] = made;
      for (const [name, code] of Object.entries(others)) made[name] = await vueComponent(code, form);
      pages.push(await renderToString(createSSRApp(await vueComponent(source, form), props)));
    }
    for (const page of pages) assert.deepEqual(found(page), found(pages[0]!));
    return pages[0]!;
  };
  const setup = (template: string, code = "", names = '["tour", "height", "tours"]') => `<script setup>\nimport { computed, ref } from "vue";\nconst props = defineProps(${names});\n${code}\n</script>\n<template>${template}</template>`;
  const using = (...names: string[]) => `const { ${names.join(", ")} } = globalThis.testComponents;`;

  it("finds the fields of props, of computed values and of rows", async () => {
    const source = `<script setup>
import { computed } from "vue";
const props = defineProps(["tour", "unit"]);
const seats = computed(() => props.tour.venue.seats * 2);
</script>
<template>
  <section>
    <p :class="'h' + tour.height">{{ tour.height.toFixed(0) }} {{ unit }}</p>
    <b v-if="seats > 1">{{ seats }}</b>
    <template v-for="(hour, index) in tour.hours" :key="index"><i>{{ hour.from }}</i></template>
    <h1>{{ tour.title }}</h1>
  </section>
</template>`;
    const page = await html(source, { tour: tour(), unit: "m" });
    assert.deepEqual(found(page), ["p: tours/alps height", "b: tours/alps venue.seats", "i: tours/alps hours.0.from", "i: tours/alps hours.1.from"]);
    // The same page without markers has nothing of Mica.
    assert.doesNotMatch(await html(source, { tour: plain("a"), unit: "m" }), /mica/);
  });

  it("follows a computed value of another one, and a search in a list by what it holds", async () => {
    const source = setup("<div><p>{{ height }}</p><b>{{ open[0].height }}</b><i>{{ first.from }}</i></div>", `const tour = computed(() => props.tour);
const height = computed(() => tour.value.height);
const open = computed(() => props.tours.filter((one) => one.slug === "b"));
const first = computed(() => props.tour.hours.at(-1));`, '["tour", "tours"]');
    assert.deepEqual(found(await html(source, { tour: tour(), tours: [tour("a"), tour("b")] })), ["p: tours/alps height", "b: tours/b height", "i: tours/alps hours.1.from"]);
  });

  it("knows from the element that uses it where a single value is from, also under another name", async () => {
    for (const Fact of [setup("<div><p>{{ height }}</p></div>"), `<script setup>\nconst { height: shown = 1 } = defineProps(["height"]);\n</script>\n<template><div><p>{{ shown }}</p></div></template>`]) {
      assert.deepEqual(found(await html(setup('<section><Fact v-bind="tour" height="77" /></section>', using("Fact")), { tour: tour() }, { Fact })), []);
      for (const element of ['<Fact :height="tour.height" />', '<Fact v-bind="tour" />', '<Fact v-bind="{ height: tour.height }" />']) {
        const page = await html(setup(`<section>${element}</section>`, using("Fact")), { tour: tour() }, { Fact });
        assert.deepEqual(found(page), ["p: tours/alps height"], element);
      }
    }
  });

  it("does not take the fields of a component for those of the one at its root", async () => {
    const Base = setup("<div><p>{{ height }}</p></div>");
    const wrapper = (value: string) => setup(`<Base :height="${value}" />`, using("Base"));
    const page = (Card: string) => html(setup('<section><Card :tour="tour" :height="tour.venue.seats" /></section>', using("Card")), { tour: tour() }, { Base, Card });
    assert.deepEqual(found(await page(wrapper("tour.height"))), ["p: tours/alps height"]);
    assert.deepEqual(found(await page(wrapper("5"))), []);
    // The attributes of a component can also be on another element than its root.
    const inner = `<script setup>\nimport { computed } from "vue";\ndefineOptions({ inheritAttrs: false });\nconst props = defineProps(["height"]);\n</script>\n<template><div><a v-bind="$attrs">More</a><b>{{ height }}</b></div></template>`;
    assert.deepEqual(found(await page(inner)), ["b: tours/alps venue.seats"]);
  });

  it("gives what stands inside a component to the element with its slot, but not what its slot gives", async () => {
    const List = setup('<ul><li><slot :item="tours[1]" /></li></ul>');
    const Box = setup("<div><h2>Box</h2><p><slot /></p></div>");
    const source = setup('<section><List v-slot="{ item }" :tours="tours">{{ item.height }}</List><Box>{{ tour.height }}</Box></section>', `${using("List", "Box")}\nconst item = props.tours[0];`);
    assert.deepEqual(found(await html(source, { tour: tour(), tours: [tour("a"), tour("b")] }, { List, Box })), ["p: tours/alps height"]);
  });

  it("goes by what a component gets, also from `v-model` and under a name that only the page knows", async () => {
    const Fact = setup("<div><p>{{ height }}</p></div>");
    const page = async (element: string) => found(await html(setup(`<section>${element}</section>`, `${using("Fact")}\nconst own = ref(5);\nconst name = "height";`), { tour: tour() }, { Fact }));
    assert.deepEqual(await page('<Fact v-bind="tour" v-model:height="own" />'), []);
    assert.deepEqual(await page('<Fact v-bind="tour" :[name]="own" />'), []);
    assert.deepEqual(await page('<Fact v-bind="tour" />'), ["p: tours/alps height"]);
  });

  it("does not take a copy of the props for an object", async () => {
    const Card = setup("<div><p>{{ all.height }}</p></div>", 'const all = computed(() => ({ size: "m", ...props }));', '["title", "height"]');
    assert.deepEqual(found(await html(setup('<section><Card :title="tour.title" :height="5" /></section>', using("Card")), { tour: tour() }, { Card })), []);
  });

  it("gives a component of a package its own fields, not those of the component that it is the root of", async () => {
    const page = async (Card: string) => found(await html(setup('<section><Card :height="tour.height" /></section>', using("Card")), { tour: tour() }, { Card }));
    assert.deepEqual(await page(setup('<Link :to="5">Static</Link>', using("Link"))), []);
    assert.deepEqual(await page(setup('<Link :to="height">Static</Link>', using("Link"))), ["a: tours/alps height"]);
    assert.deepEqual(await page(setup("<Transition><p>Static</p></Transition>")), []);
  });

  it("leaves `v-pre` alone", async () => {
    assert.match(await html(setup("<div v-pre><p :class=\"height\">{{ height }}</p></div>"), { height: 1 }), /<div><p :class="height">\{\{ height \}\}<\/p><\/div>/);
  });

  it("leaves a file without `<script setup>`, or with an error, as it is", () => {
    for (const source of ["<template><p>{{ tour.height }}</p></template>", "<script setup></script><template><p>{{ tour.height }}</template>"]) assert.equal(markVue(source, compiler), source);
  });
});

describe("the check of the parser", () => {
  it("passes with the parser that Mica is tested with, and fails with one that misses or misplaces the elements", () => {
    assert.equal(placesFields(parse), true);
    assert.equal(placesFields(() => ({ ast: { type: "root", body: [] } })), false);
    // An older parser's offsets: the attribute lands inside another one.
    const shifted: ParseAstro = (source) => {
      const result = parse(source);
      const shift = (node: unknown): void => {
        if (!node || typeof node !== "object") return;
        const at = node as { start?: number; end?: number };
        if (typeof at.start === "number") at.start += 6;
        if (typeof at.end === "number") at.end += 6;
        Object.values(node).forEach(shift);
      };
      shift(result.ast);
      return result;
    };
    assert.equal(placesFields(shifted), false);
  });
});

describe("the plugin", () => {
  it("marks the templates of the website, not those of a package, and leaves the files as they are", async () => {
    const root = await mkdtemp(join(tmpdir(), "mica-templates-"));
    try {
      const source = "<p>{Astro.props.height}</p>";
      const files = ["src/pages/index.astro", "src/components/pages/Card.astro", "node_modules/pkg/Card.astro"].map((file) => join(root, file));
      for (const file of files) {
        await mkdir(join(file, ".."), { recursive: true });
        await writeFile(file, source);
      }
      const url = pathToFileURL(`${root}/`);
      const { load, resolveId, handleHotUpdate } = templatesPlugin(parse, { root: url, srcDir: new URL("src/", url) });
      const [page, card, other] = await Promise.all(files.map(load));
      // Only a page can have an entry as its props.
      assert.match(page!, /take\(Astro\.props, true\).*data-mica-fields/s);
      assert.match(card!, /take\(Astro\.props\).*data-mica-fields/s);
      assert.equal(other, null);
      assert.equal(await load(`${files[0]}?astro&type=style`), null);
      // Astro compares the file after a change with what it got before.
      const context: { file: string; read: () => string | Promise<string> } = { file: files[0]!, read: () => source };
      handleHotUpdate.handler(context);
      assert.equal(await context.read(), page);
      assert.match(resolveId("mica:origin")!, /origin\.js$/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
