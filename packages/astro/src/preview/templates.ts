/**
 * The templates of a website, for the live preview: each element says which fields its expressions read. The file of a
 * template never changes, and a website needs nothing for it. Before Astro or Vue compiles a template, Mica adds to it in
 * memory, in the preview only:
 *
 *   <span>{tour.altitude} m</span>
 *   <span data-mica-fields={__mica.fields([tour, ["altitude"]])}>{tour.altitude} m</span>
 *
 * `origin.ts` finds the entry and the row when the page renders. A component cannot know where its props are from, so the
 * element that uses it says it for each prop (`data-mica-props`), and the component looks there. No line of a template
 * moves, so that an error names the right one.
 */

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { FIELDS_ATTRIBUTE, KNOWN_ATTRIBUTE, PASSED_ATTRIBUTE } from "./markers.js";
import { bind, boundNames, children, codes, declare, declaredNames, evaluate, isNode, itemOf, list, member, methodOf, NOTHING, PROPS, readsOf, returned, shadow, variable, type AstNode, type Scope, type Value } from "./reads.js";

/** The `parse` of `@astrojs/compiler-rs`. */
export type ParseAstro = (source: string) => { ast: unknown; diagnostics?: ReadonlyArray<{ severity?: string }> };

const MODULE = "mica:origin";
const IMPORT = `import * as __mica from "${MODULE}";`;
const ownProps = (isPage: boolean): string => `const ${PROPS} = __mica.take(Astro.props${isPage ? ", true" : ""});`;
type Insertion = [at: number, text: string];

/** From the end, so that each position stays right. */
const insert = (source: string, insertions: Insertion[]): string =>
  insertions.sort(([a], [b]) => b - a).reduce((text, [at, added]) => text.slice(0, at) + added + text.slice(at), source);

/** The expressions of an element by the name of the attribute: `""` for what stands inside it, `"*"` for `{...value}`. */
type Parts = Array<[name: string, value: Value]>;

/** `{...value}`: for an object that the template writes itself, each of its values. */
const spread = (value: Value): Parts => (value.members && !value.path && !value.isOpen ? [...value.members] : [["*", value]]);

/** The value of the attribute of an element, as code, or null when it reads nothing. */
function fieldsCode(parts: Parts): string | null {
  const reads = codes(parts.flatMap(([, value]) => readsOf(value)));
  return reads && `__mica.fields(${reads})`;
}
function passedCode(parts: Parts, tag?: string): string | null {
  const hasRest = parts.some(([name]) => name === "*");
  const reading = parts.flatMap(([name, value]): string[] => {
    // `const Tag = "a"` is an element of the page: what the component around it passes on is not in it.
    if (name === "*") {
      const path = value.path && { ...value.path, root: tag ? `typeof ${tag} !== "string" && ${value.path.root}` : value.path.root };
      return [`["*"${path ? `, ${codes([{ path, from: [] }])}` : ""}]`];
    }
    const all = readsOf(value);
    // An object that the template writes: its parts are not the field.
    const reads = codes(value.members ? all.map(({ path, from }) => ({ from: path ? [path] : from, isMixed: true })) : all);
    // `{...entry}` would have a name without a field.
    return reads || (hasRest && name) ? [`[${JSON.stringify(name)}${reads && `, ${reads}`}]`] : [];
  });
  return parts.some(([name, value]) => (name === "*" ? value.path : readsOf(value).length > 0)) ? `__mica.passed(${reading.join(", ")})` : null;
}

/** The attributes that show nothing. */
const SILENT = /^(?:key|ref|slot)$|^(?:is|client|server|transition):/;
const isSilent = (name: string, isComponent: boolean): boolean => SILENT.test(name) || (!isComponent && /^on[a-z]+$/.test(name));

// ---- Astro

/** Elements that are not on the page, or that show nothing. */
const SKIPPED = new Set(["script", "style", "slot", "template", "Fragment"]);
/** The name of an element as written: `time`, `Image`, `Astro.Foo`. */
const elementName = (source: string, element: AstNode): string => /^[^\s/>{]+/.exec(source.slice(element.start + 1))?.[0] ?? "";
const attributeName = ({ name }: AstNode): string => (isNode(name) ? [name["namespace"], name["name"]].map((part) => (isNode(part) ? part["name"] : part)).filter(Boolean).join(":") : "");
const hasError = ({ ast, diagnostics }: ReturnType<ParseAstro>): boolean => !isNode(ast) || !!diagnostics?.some(({ severity }) => severity === "error");

/** The source of a `.astro` file with the fields of its elements. `isPage`: its props are from the page itself (`getStaticPaths`), so an entry can be among them. */
export function markAstro(source: string, parse: ParseAstro, isPage = false): string {
  const parsed = parse(source);
  // A file with an error: Astro reports it, not the preview.
  if (hasError(parsed) || source.includes("__mica") || source.includes(PROPS)) return source;
  const ast = parsed.ast as AstNode;
  const frontmatter = isNode(ast["frontmatter"]) && ast["frontmatter"].end > 0 ? ast["frontmatter"] : null;
  const body = list(ast["body"]).filter(isNode);
  const props = variable(PROPS);
  const scope: Scope = new Map([["Astro", { from: [], members: new Map([["props", props]]) }]]);
  const program = frontmatter?.["program"];
  declare(isNode(program) ? list(program["body"]) : [], scope);

  const insertions: Insertion[] = [];
  let loops = 0;

  const element = (node: AstNode, inner: Scope): void => {
    const opening = node["openingElement"];
    const name = elementName(source, node);
    if (!isNode(opening) || !name || SKIPPED.has(name)) return;
    const isComponent = /^[A-Z]|\./.test(name);
    const attributes = list(opening["attributes"]).filter(isNode);
    const parts: Parts = attributes.flatMap((attribute): Parts => {
      if (attribute.type === "JSXSpreadAttribute") return spread(evaluate(attribute["argument"], inner));
      const written = attributeName(attribute);
      return !written || isSilent(written, isComponent) ? [] : [[written, evaluate(attribute["value"], inner)]];
    });
    for (const child of list(node["children"]).filter(isNode)) {
      if (child.type === "JSXExpressionContainer") parts.push(["", evaluate(child["expression"], inner)]);
      // What stands inside the component is here on the page.
      const slot = child.type === "JSXElement" && elementName(source, child) === "slot" ? child["openingElement"] : null;
      if (isNode(slot) && list(slot["attributes"]).length === 0) parts.push(["", member(props, "")]);
    }
    const code = isComponent ? passedCode(parts, name) : fieldsCode(parts);
    // After the other attributes: one of them can be `{...value}`.
    const at = Math.max(node.start + 1 + name.length, ...attributes.map(({ end }) => end));
    if (code) insertions.push([at, ` ${isComponent ? PASSED_ATTRIBUTE : FIELDS_ATTRIBUTE}={${code}}`]);
  };

  /** The scope of a function that gets each item of a list. An item without a name of its own is found by the row and the list. */
  const loop = (callback: AstNode, items: Value, outer: Scope): Scope => {
    const params = list(callback["params"]).filter(isNode);
    const names = params.flatMap(boundNames);
    const inner = shadow(outer, names);
    const [first] = params;
    if (first?.type === "Identifier") inner.set(names[0]!, itemOf(items, names[0]!, names));
    if (!first || params.length > 1 || !/^(Object|Array)Pattern$/.test(first.type)) return inner;
    const [row, all] = [`__row${loops}`, `__all${loops++}`];
    insertions.push([first.end, `, ${row}, ${all}`]);
    bind(first, itemOf(items, `${all}?.[${row}]`, [row, all, ...names]), inner);
    return inner;
  };

  const walk = (node: AstNode, inner: Scope): void => {
    if (node.type === "JSXElement" && /^(?:script|style)$/.test(elementName(source, node))) return;
    if (node.type === "JSXElement") element(node, inner);
    const method = node.type === "CallExpression" ? methodOf(node) : null;
    if (method?.name === "map" || method?.name === "flatMap") {
      if (isNode(method.object)) walk(method.object, inner);
      const items = evaluate(method.object, inner);
      for (const [index, argument] of list(node["arguments"]).filter(isNode).entries()) {
        if (index === 0 && /^(Arrow)?FunctionExpression$/.test(argument.type) && isNode(argument["body"])) walk(argument["body"], loop(argument, items, inner));
        else walk(argument, inner);
      }
      return;
    }
    if (Array.isArray(node["params"]) || node.type === "CatchClause") {
      if (isNode(node["body"])) walk(node["body"], shadow(inner, [...list(node["params"]), node["param"]].flatMap(boundNames)));
      return;
    }
    // A block, a loop or the cases of a `switch` have names of their own.
    const statements = node.type === "SwitchStatement" ? list(node["cases"]).flatMap((one) => (isNode(one) ? list(one["consequent"]) : [])) : node.type === "BlockStatement" ? list(node["body"]) : /^For/.test(node.type) ? [node["init"], node["left"]] : [];
    const own = shadow(inner, declaredNames(statements));
    if (node.type === "BlockStatement") declare(statements, own);
    for (const child of children(node)) walk(child, own);
  };
  for (const node of body) walk(node, scope);
  const marked = insert(source, insertions);
  // Also without a mark: a component that passes on all its props must not pass on Mica's attribute.
  const own = /\bAstro\b/.test(source) || marked.includes(PROPS) ? ownProps(isPage) : "";
  if (marked === source && !own) return source;
  // On the line of the first `---`: Astro puts each import at the start anyway.
  const at = frontmatter ? source.indexOf("---") + 3 : 0;
  const result = frontmatter ? marked.slice(0, at) + IMPORT + own + marked.slice(at) : `---${IMPORT}${own}---${marked}`;
  // The preview must never break a page.
  return hasError(parse(result)) ? source : result;
}

// ---- Vue

/** The parts of `vue/compiler-sfc` that this uses. */
export interface VueCompiler {
  parse(source: string, options: { sourceMap: boolean }): {
    descriptor: {
      template: { ast?: VueNode; lang?: string; content: string } | null;
      script: { content: string } | null;
      scriptSetup: { content: string; loc: { start: { offset: number } } } | null;
    };
    errors: unknown[];
  };
  babelParse(source: string, options: { sourceType: "module"; plugins: string[] }): { program: { body: unknown[] } };
}
interface VueExpression {
  content: string;
}
interface VueNode {
  /** 1: an element, 5: `{{ … }}`. */
  type: number;
  tag?: string;
  /** 1: a component. */
  tagType?: number;
  loc: { start: { offset: number } };
  props?: Array<{ type: number; name: string; exp?: VueExpression; arg?: VueExpression & { isStatic?: boolean }; forParseResult?: { source: VueExpression; value?: VueExpression } }>;
  content?: VueExpression | string;
  children?: VueNode[];
}

/** The call of `defineProps`, also inside `withDefaults`. */
function isProps(node: unknown): boolean {
  if (!isNode(node) || node.type !== "CallExpression" || !isNode(node["callee"])) return false;
  const name = node["callee"]["name"];
  return name === "defineProps" || (name === "withDefaults" && isProps(list(node["arguments"])[0]));
}

/** The source of a `.vue` file with the fields of its elements. Only with `<script setup>`: there, a template can use an import. */
export function markVue(source: string, { parse, babelParse }: VueCompiler): string {
  const { descriptor, errors } = parse(source, { sourceMap: false });
  const { template, scriptSetup } = descriptor;
  if (errors.length > 0 || !template?.ast || (template.lang && template.lang !== "html") || !scriptSetup || source.includes("__mica")) return source;
  const read = (code: string): AstNode[] => babelParse(code, { sourceType: "module", plugins: ["typescript"] }).program.body.filter(isNode);
  const expression = (text: VueExpression | undefined): unknown => (text?.content.trim() ? read(`(${text.content}\n)`)[0]?.["expression"] : undefined);

  // The names of a template that Vue gives: a prop can have another name in the script.
  const props = variable("__mica.props($props, $attrs)", ["$props", PROPS]);
  /** What a variable of the script holds. */
  const valueOf = (init: unknown, scope: Scope): Value => {
    if (isProps(init)) return props;
    const name = isNode(init) && init.type === "CallExpression" && isNode(init["callee"]) ? init["callee"]["name"] : null;
    if (!name) return evaluate(init, scope);
    const [first] = list((init as AstNode)["arguments"]);
    const value = name === "computed" ? evaluate(isNode(first) ? returned(first) : null, scope) : /^(shallowR|r)ef$/.test(String(name)) ? evaluate(first, scope) : evaluate(init, scope);
    // What another function gives can be one too.
    return { ...value, isRef: true };
  };
  const scope: Scope = new Map();
  for (const name of declaredNames(read(descriptor.script?.content ?? ""))) scope.set(name, variable(name));
  declare(read(scriptSetup.content), scope, valueOf);
  // A template reads a `ref` without `.value`.
  for (const [name, value] of scope) if (value.path) scope.set(name, { ...value, path: { ...value.path, isRef: false } });

  const insertions: Insertion[] = [];
  const known = (text: VueExpression | undefined, inner: Scope): Value => {
    const node = expression(text);
    const all = new Map(inner);
    // A name that the script does not declare is a prop, but not `$t`, `Math` or `undefined`.
    for (const name of identifiers(node)) if (!all.has(name) && !/^[A-Z$]|^(undefined|console)$/.test(name)) all.set(name, member(props, name));
    return evaluate(node, all);
  };
  const walk = (node: VueNode, outer: Scope, isRoot: boolean): void => {
    const at = node.loc.start.offset + 1 + (node.tag?.length ?? 0);
    if (!node.tag || node.props?.some(({ name }) => name === "v-pre") || /^[^>]*\sv-pre[\s>=]/.test(source.slice(at))) return;
    const directives = (node.props ?? []).filter(({ type }) => type === 7);
    const namesOf = (params: string | undefined): AstNode[] => list(functionOf(params, expression)?.["params"]).filter(isNode);
    const loop = directives.find(({ name }) => name === "for")?.forParseResult;
    const params = namesOf(loop?.value?.content);
    let scope = shadow(outer, params.flatMap(boundNames));
    if (loop && params[0]?.type === "Identifier") scope.set(params[0]["name"] as string, itemOf(known(loop.source, outer), params[0]["name"] as string, params.flatMap(boundNames)));
    const own = namesOf(directives.find(({ name }) => name === "slot")?.exp?.content).flatMap(boundNames);

    if (!["template", "slot"].includes(node.tag)) {
      const isComponent = node.tagType === 1;
      const parts: Parts = (node.props ?? []).flatMap(({ type, name, arg, exp }): Parts => {
        // `height="77"`
        if (type !== 7) return [[camel(name), NOTHING]];
        if (name === "text" || name === "html") return [["", known(exp, scope)]];
        if (name === "model" && isComponent && arg?.isStatic !== false) return [[camel(arg?.content ?? "modelValue"), known(exp, scope)]];
        // `:[name]` can be any prop.
        if (/^(?:bind|model)$/.test(name) && arg?.isStatic === false) return isComponent ? [["*", NOTHING]] : [];
        if (name !== "bind" || (arg && isSilent(arg.content, isComponent))) return [];
        // `:title` alone is `:title="title"`.
        return arg ? [[camel(arg.content), known(exp ?? { content: camel(arg.content) }, scope)]] : spread(known(exp, scope));
      });
      for (const child of node.children ?? []) {
        // The names of its own slot are not there on the element.
        if (child.type === 5 && typeof child.content === "object" && own.length === 0) parts.push(["", known(child.content, scope)]);
        if (child.tag === "slot" && !child.props?.length) parts.push(["", member(props, "")]);
      }
      // It gets the attributes of this component too, and with them what is for this component.
      const isOuter = isRoot || directives.some(({ name, arg }) => name === "bind" && !arg);
      const code = isComponent ? passedCode(parts) : fieldsCode(parts);
      const attributes = [
        ...(isComponent && isOuter ? [`:[__mica.beside($attrs)]='${code ? `${code} ?? ` : ""}__mica.known($attrs)'`] : code ? [`:${isComponent ? PASSED_ATTRIBUTE : FIELDS_ATTRIBUTE}='${code}'`] : []),
        ...(!isComponent && isOuter ? [`:${KNOWN_ATTRIBUTE}='__mica.known($attrs)'`] : []),
      ];
      if (!code?.includes("'")) insertions.push([at, attributes.map((attribute) => ` ${attribute}`).join("")]);
    }
    scope = own.length > 0 ? shadow(scope, own) : scope;
    for (const child of node.children ?? []) if (child.type === 1) walk(child, scope, isRoot && /^(?:template|Transition|KeepAlive|Suspense)$/.test(node.tag));
  };
  for (const child of template.ast.children ?? []) if (child.type === 1) walk(child, scope, true);
  return insert(source, [...insertions, [scriptSetup.loc.start.offset, IMPORT]]);
}

const camel = (name: string): string => name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

/** A `v-for` or a `v-slot` binds names as the parameters of a function do. */
const functionOf = (params: string | undefined, expression: (text: VueExpression) => unknown): AstNode | null => {
  const node = params ? expression({ content: `(${params}) => 0` }) : null;
  return isNode(node) ? node : null;
};

/** The variables that an expression can use. */
function identifiers(node: unknown): string[] {
  if (!isNode(node)) return [];
  if (node.type === "Identifier") return [node["name"] as string];
  return children(node).flatMap(identifiers);
}

// ---- Vite

/** A template with an attribute and a letter beyond ASCII before the element: an older parser misses that element or places its fields wrong. */
const PROBE = "---\nconst { entry } = Astro.props;\n---\n<p>Grüezi</p>\n<a href={`mailto:${entry.data.email}`} class=\"link\">{entry.data.email}</a>\n";

/** Whether a parser gives the right places. Checked by what it does, not by its version. */
export function placesFields(parse: ParseAstro): boolean {
  return /\n<a href=\{`mailto:[^\n]*` ?\} class="link" data-mica-fields=\{__mica\.fields\(\[[^\n]*"email"\][^\n]*\)\}>\{entry/.test(markAstro(PROBE, parse));
}

/** Astro's parser: the one that the website's Astro brings, else one beside this package. `"wrong"`: there are only others, that give wrong places. */
export function loadParser(): ParseAstro | "wrong" | "missing" {
  const require = createRequire(import.meta.url);
  let found = false;
  for (const from of [() => createRequire(require.resolve("astro/package.json")), () => require]) {
    try {
      const { parse } = from()("@astrojs/compiler-rs") as { parse?: ParseAstro };
      if (typeof parse !== "function") continue;
      found = true;
      if (placesFields(parse)) return parse;
    } catch {
      // Not there: try the next one.
    }
  }
  return found ? "wrong" : "missing";
}

/** Vue's compiler, when the website has Vue. */
function loadVue(project: string): VueCompiler | null {
  try {
    return createRequire(join(project, "package.json"))("vue/compiler-sfc") as VueCompiler;
  } catch {
    return null;
  }
}

/**
 * Marks the templates of the website, not those of a package. In `load`, so that Astro's own reads of a file go through
 * it too: its compile again after a change, and its check whether only the styles changed.
 */
export function templatesPlugin(parse: ParseAstro, { root, srcDir }: Record<"root" | "srcDir", URL>, before: (source: string) => string = (source) => source) {
  const vue = loadVue(fileURLToPath(root));
  const pages = fileURLToPath(new URL("pages/", srcDir)).replaceAll("\\", "/");
  const mark = (id: string, source: string): string => {
    try {
      return id.endsWith(".vue") ? markVue(source, vue!) : markAstro(before(source), parse, id.startsWith(pages));
    } catch {
      // The preview must never break a page: the template is as written.
      return id.endsWith(".vue") ? source : before(source);
    }
  };
  // Not a part of a file, such as `Page.astro?astro&type=style`.
  const isTemplate = (id: string): boolean => (id.endsWith(".astro") || (!!vue && id.endsWith(".vue"))) && !id.includes("/node_modules/");
  return {
    name: "mica:templates",
    enforce: "pre" as const,
    resolveId: (id: string) => (id === MODULE ? fileURLToPath(new URL("./origin.js", import.meta.url)) : undefined),
    load: async (id: string) => (isTemplate(id) ? mark(id, await readFile(id, "utf8")) : null),
    handleHotUpdate: {
      order: "pre" as const,
      handler(context: { file: string; read: () => string | Promise<string> }) {
        if (!isTemplate(context.file)) return;
        const read = context.read;
        context.read = async () => mark(context.file, await read());
      },
    },
  };
}
