/**
 * What the expressions of a template read, for the live preview: `fmt(tour.startsAt)` reads the key `startsAt` of `tour`.
 * From this, `templates.ts` writes calls of `origin.ts`, which find the entry when the page renders. This module knows no
 * model, no entry and no row: only names and keys, and what the variables of the same template are made from. What a
 * variable holds on the page is not known here: `origin.ts` checks it.
 */

/** A node of Astro's parser (ESTree) or of Vue's (Babel). */
export interface AstNode {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

/** `keys` of the variable `root`, as code. `names`: the variables that the code needs. */
export interface Path {
  root: string;
  names: readonly string[];
  keys: readonly string[];
  source?: Source;
  /** A `ref` of Vue: a script reads its value with `.value`, and a template without. */
  isRef?: boolean;
}
/** What a variable is made from: it is the value at a path, or an item of the list there. */
export interface Source {
  kind: "is" | "in";
  path: Path;
}

export interface Value {
  /** The code that gives the value. */
  path?: Path;
  /** Without such code: what a variable holds that gets the value. */
  source?: Source;
  /** The list that has the items of this list too, such as the one before a filter. */
  items?: Path;
  /** What the value is computed from. */
  from: readonly Path[];
  /** The values of an object that the template writes itself. */
  members?: ReadonlyMap<string, Value>;
  /** The object can have more keys than `members`: `{ ...entry, height: 4 }`. */
  isOpen?: boolean;
  /** The parts of the value can be something else than the fields that it is computed from: `[tour.height, 5]`. */
  isMixed?: boolean;
  isRef?: boolean;
  /** The object is a copy of the props of the component, such as one with defaults. */
  props?: Path;
}
/** One thing that an element reads. */
export interface Read {
  path?: Path;
  from: readonly Path[];
  isMixed?: boolean;
}
export type Scope = Map<string, Value>;

export const NOTHING: Value = { from: [] };
/** The code for the props of a component: Mica's copy, which says where each prop is from. */
export const PROPS = "__props";
/** A value from more fields than this is from none of them for a person. */
const MOST = 4;

export const isNode = (value: unknown): value is AstNode => typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const variable = (root: string, names: readonly string[] = [root]): Value => ({ path: { root, names, keys: [] }, from: [] });

/** Whether a path can lead to a field: a variable that is made from nothing does not. */
const isField = (path: Path | undefined): path is Path => !!path && (path.keys.length > 0 || !!path.source);
const membersOf = (value: Value): Value[] => (value.members ? [...[...value.members.values()].flatMap(membersOf), ...(value.isOpen ? [{ from: value.from }] : [])] : [value]);

/** What a value reads. */
export const readsOf = (value: Value): Read[] =>
  membersOf(value).flatMap(({ path, from, isMixed }): Read[] => {
    if (isField(path)) return [{ path, from }];
    return from.length > 0 ? [{ from, ...(isMixed ? { isMixed } : {}) }] : [];
  });

/** A value computed from others: a formatted date, a class from an option. */
function computed(...values: Value[]): Value {
  const from = [...new Map(values.flatMap(readsOf).flatMap(({ path, from: all }) => (path ? [path] : all)).map((path) => [pathCode(path), path])).values()];
  const isMixed = values.some((value) => value.isMixed || (value.members?.size ?? 0) > 1);
  return { from: from.length > MOST ? [] : from, ...(isMixed ? { isMixed } : {}) };
}
/** A part of a computed value has a field only when there is one: which one of several is not known. */
const partOf = ({ from, isMixed }: Value): readonly Path[] => (from.length === 1 && !isMixed ? from : []);

/** The list that has the items of a list. */
function itemsOf({ path, source, items }: Value): Path | undefined {
  if (items || !path) return items ?? (source?.kind === "is" ? itemsOf({ path: source.path, from: [] }) : undefined);
  if (path.keys.length > 0) return path;
  return path.source?.kind === "is" ? itemsOf({ path: path.source.path, from: [] }) : path.source && path;
}

export function member(value: Value, key: string | null): Value {
  const { path, items, source, members } = value;
  const own = key === null ? undefined : members?.get(key);
  if (own || (members && !value.isOpen)) return own ?? NOTHING;
  if (path?.isRef && path.keys.length === 0 && key === "value") return { ...value, path: { ...path, isRef: false } };
  if (path && key === "length") return computed(value);
  if (path && key !== null) return { path: { ...path, keys: [...path.keys, key] }, from: partOf(value) };
  // One of two values: which one is not known.
  if (source?.kind === "is") return NOTHING;
  return { from: partOf(value), ...(items ? { source: { kind: "in", path: items } } : {}), ...(value.isRef ? { isRef: true } : {}) };
}

/** The key of `a.key`, `a["key"]`, `{ key: … }`, or null for one that is only known on the page. */
function keyOf(node: AstNode, key: unknown): string | null {
  if (!isNode(key)) return null;
  if (!node["computed"] && key.type === "Identifier") return key["name"] as string;
  return typeof key["value"] === "string" || typeof key["value"] === "number" ? String(key["value"]) : null;
}

/** The operators whose result says nothing about the value on the page. */
const COMPARISONS = new Set(["==", "===", "!=", "!==", "<", "<=", ">", ">=", "in", "instanceof"]);
/** The methods of a list that give another list with the same items, those that change the list itself, and those that give one item. */
const SAME_ITEMS = new Set(["filter", "slice", "toSorted", "toReversed"]);
const IN_PLACE = new Set(["sort", "reverse"]);
const ONE_ITEM = new Set(["find", "findLast", "at"]);

/** The object and the name of the method of a call, `items.map(…)`. */
export function methodOf(call: AstNode): { object: unknown; name: string | null } | null {
  const callee = call["callee"];
  return isNode(callee) && /^(Optional)?MemberExpression$/.test(callee.type) ? { object: callee["object"], name: keyOf(callee, callee["property"]) } : null;
}

/** What an expression holds. An element inside it is the walker's: it holds nothing here. */
export function evaluate(node: unknown, scope: Scope): Value {
  if (!isNode(node)) return NOTHING;
  switch (node.type) {
    case "Identifier":
      return scope.get(node["name"] as string) ?? NOTHING;
    case "MemberExpression":
    case "OptionalMemberExpression": {
      const key = keyOf(node, node["property"]);
      const value = member(evaluate(node["object"], scope), key);
      // `LAYOUTS[section.layout]`: the key is a field too.
      return key === null && node["computed"] ? computed(value, evaluate(node["property"], scope)) : value;
    }
    case "ChainExpression":
    case "JSXExpressionContainer":
    case "ParenthesizedExpression":
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
      return evaluate(node["expression"], scope);
    case "AwaitExpression":
      return evaluate(node["argument"], scope);
    case "CallExpression":
    case "OptionalCallExpression": {
      const method = methodOf(node);
      const object = method ? evaluate(method.object, scope) : NOTHING;
      const name = method?.name ?? "";
      // `[...items].sort()` leaves the list of the entry as it is, `items.sort()` does not: there, a row has another place.
      const isSame = SAME_ITEMS.has(name) || (IN_PLACE.has(name) && !object.path);
      const items = isSame || ONE_ITEM.has(name) ? itemsOf(object) : undefined;
      if (items) return { ...computed(object), ...(isSame ? { items } : { source: { kind: "in", path: items } }) };
      return computed(object, ...list(node["arguments"]).map((argument) => evaluate(argument, scope)));
    }
    // What the page shows: not a condition, not a comparison.
    case "LogicalExpression":
      return node["operator"] === "&&" ? evaluate(node["right"], scope) : either([node["left"], node["right"]], scope, true);
    case "ConditionalExpression":
      return either([node["consequent"], node["alternate"]], scope);
    case "BinaryExpression":
      return COMPARISONS.has(node["operator"] as string) ? NOTHING : computed(evaluate(node["left"], scope), evaluate(node["right"], scope));
    case "ObjectExpression":
      return written(node, scope);
    case "ArrayExpression": {
      const [first, ...others] = list(node["elements"]);
      // `[...items]` has the same items.
      const same = isNode(first) && first.type === "SpreadElement" && others.length === 0 ? evaluate(first["argument"], scope) : null;
      const items = same && itemsOf(same);
      if (items) return { from: computed(same).from, items };
      return { ...computed(...children(node).map((child) => evaluate(child, scope))), isMixed: true };
    }
    case "UnaryExpression":
    case "MetaProperty":
    case "ArrowFunctionExpression":
    case "FunctionExpression":
    case "JSXElement":
    case "JSXFragment":
      return NOTHING;
    default:
      return computed(...children(node).map((child) => evaluate(child, scope)));
  }
}

/** Whether an expression is written out: a text, a number, an element, `{}`, `undefined`. */
const isFixed = (node: unknown): boolean => isNode(node) && (node.type.startsWith("JSX") || (node.type === "Identifier" ? node["name"] === "undefined" : children(node).every((child) => child.type === "TemplateElement")));

/** One of several values: `a ?? b`, `c ? a : b`. `isFallback`: the others are only there for an empty first one. */
function either(nodes: readonly unknown[], scope: Scope, isFallback = false): Value {
  const values = nodes.map((node) => evaluate(node, scope));
  const reading = values.filter((value) => readsOf(value).length > 0);
  const [one] = reading;
  if (!one) return NOTHING;
  // Of two values, only one is on the page: what both read is sure.
  if (reading.length > 1) {
    const all = reading.map((value) => new Map(computed(value).from.map((path) => [pathCode(path), path])));
    return { from: [...all[0]!].filter(([code]) => all.every((paths) => paths.has(code))).map(([, path]) => path), isMixed: true };
  }
  // `tour.height ?? "–"` stands for the field also when it is empty.
  if (nodes.every((node, index) => values[index] === one || isFixed(node) || (isFallback && index > 0))) return { ...one, from: one.path ? [one.path] : one.from };
  // Which one is on the page is not known here: only a variable can be checked there.
  return one.path ? { source: { kind: "is", path: one.path }, from: [] } : NOTHING;
}

/** An object that the template writes itself. */
function written(node: AstNode, scope: Scope): Value {
  const members = new Map<string, Value>();
  let others: Value[] | null = null;
  let props: Path | undefined;
  for (const property of list(node["properties"]).filter(isNode)) {
    const key = /^(Object)?Property$/.test(property.type) ? keyOf(property, property["key"]) : null;
    if (key !== null) members.set(key, evaluate(property["value"], scope));
    else {
      // `{ ...entry }` or a key that is only known on the page: it can also replace those before it.
      const value = evaluate(property.type === "SpreadElement" ? property["argument"] : property["value"], scope);
      if (isProps(value)) props = value.path;
      others = [...(others ?? []), ...members.values(), value];
      members.clear();
    }
  }
  return others ? { ...computed(...others), members, isOpen: true, ...(props ? { props } : {}) } : { from: [], members };
}

/** The expression that a function returns, for a function that is only that. */
export function returned(callback: AstNode): unknown {
  const body = callback["body"];
  if (!isNode(body) || body.type !== "BlockStatement") return body;
  const [first, ...others] = list(body["body"]);
  return isNode(first) && first.type === "ReturnStatement" && others.length === 0 ? first["argument"] : undefined;
}

/** The names that a parameter or a declaration binds. */
export function boundNames(pattern: unknown): string[] {
  if (!isNode(pattern)) return [];
  switch (pattern.type) {
    case "Identifier":
      return [pattern["name"] as string];
    case "AssignmentPattern":
      return boundNames(pattern["left"]);
    case "RestElement":
      return boundNames(pattern["argument"]);
    case "ArrayPattern":
      return list(pattern["elements"]).flatMap(boundNames);
    case "ObjectPattern":
      return list(pattern["properties"]).flatMap((property) => (isNode(property) ? boundNames(property.type === "RestElement" ? property : property["value"]) : []));
    default:
      return [];
  }
}

const needs = (path: Path, names: ReadonlySet<string>): boolean => path.names.some((name) => names.has(name)) || (!!path.source && needs(path.source.path, names));

/** A value where the variables in `names` cannot be reached. */
function without(names: ReadonlySet<string>, { path, source, items, from, members, ...flags }: Value): Value {
  const reaches = (one: Path | undefined): one is Path => !!one && !needs(one, names);
  const { source: _, ...bare } = path ?? { root: "", names: [], keys: [] };
  const own = !path || reaches(path) ? path : reaches(bare) ? bare : undefined;
  return {
    from: from.filter(reaches),
    ...(own ? { path: own } : {}),
    ...(source && reaches(source.path) ? { source } : {}),
    ...(reaches(items) ? { items } : {}),
    ...(members ? { members: new Map([...members].map(([key, value]) => [key, without(names, value)])) } : {}),
    ...flags,
  };
}

/** A copy of a scope inside a function or a block that has `names` of its own. */
export function shadow(scope: Scope, names: readonly string[]): Scope {
  const hidden = new Set(names);
  const inner: Scope = new Map(names.length === 0 ? scope : [...scope].map(([name, value]) => [name, without(hidden, value)]));
  for (const name of names) inner.set(name, variable(name));
  return inner;
}

/** Binds the names of a declaration or a parameter: `x`, `{ a, b: c }`, `[first]`, with defaults and rest. */
export function bind(pattern: unknown, value: Value, scope: Scope): void {
  if (!isNode(pattern)) return;
  switch (pattern.type) {
    case "Identifier": {
      const name = pattern["name"] as string;
      const { path, source: _, items: __, isRef, ...rest } = value;
      const { members } = value;
      const items = itemsOf(value);
      const source = path ? ({ kind: "is", path } as const) : value.source;
      const own: Path = { root: name, names: [name], keys: [], ...(source ? { source } : {}), ...(isRef ? { isRef } : {}) };
      // The props of a component are a mix, also in a copy: only the element that uses it knows where each is from.
      if (value.props) scope.set(name, { ...restOf(name, value.props), ...(members ? { members } : {}), isOpen: true });
      else scope.set(name, isProps(value) ? value : { ...rest, path: own, ...(items ? { items } : {}) });
      return;
    }
    case "AssignmentPattern":
      bind(pattern["left"], value, scope);
      return;
    case "ArrayPattern":
      for (const [index, element] of list(pattern["elements"]).entries()) bind(element, member(value, String(index)), scope);
      return;
    case "ObjectPattern":
      for (const property of list(pattern["properties"])) {
        if (!isNode(property)) continue;
        if (property.type !== "RestElement") bind(property["value"], member(value, keyOf(property, property["key"])), scope);
        // The rest of the props still says where each one is from.
        else for (const name of boundNames(property)) scope.set(name, isProps(value) ? restOf(name, value.path) : variable(name));
      }
  }
}
const isProps = (value: Value): value is Value & { path: Path } => !!value.path?.names.includes(PROPS) && value.path.keys.length === 0 && !value.path.source;
const restOf = (name: string, { root, names }: Path): Value => variable(`__mica.props(${name}, ${root})`, [name, ...names]);

/** The declarations of a list of statements, in order. */
export function declare(statements: readonly unknown[], scope: Scope, valueOf: (init: unknown, scope: Scope) => Value = evaluate): void {
  for (const statement of statements) {
    if (!isNode(statement)) continue;
    if (statement.type === "ImportDeclaration") {
      // Texts of the website's code are often for a screen reader or a script: the page marks those that it shows.
      for (const name of declaredNames([statement])) scope.set(name, NOTHING);
      continue;
    }
    const declaration = isNode(statement["declaration"]) ? statement["declaration"] : statement;
    if (declaration["kind"] !== "const") {
      // Another value can come into a `let` later: only what it holds on the page counts.
      for (const name of declaredNames([statement])) scope.set(name, variable(name));
      continue;
    }
    for (const declarator of list(declaration["declarations"])) if (isNode(declarator)) bind(declarator["id"], valueOf(declarator["init"], scope), scope);
  }
}

/** The names that a list of statements binds: declarations, functions, classes and imports. */
export const declaredNames = (statements: readonly unknown[]): string[] =>
  statements.filter(isNode).flatMap((statement): string[] => {
    if (isNode(statement["declaration"])) return declaredNames([statement["declaration"]]);
    if (statement.type === "VariableDeclaration") return list(statement["declarations"]).flatMap((one) => (isNode(one) ? boundNames(one["id"]) : []));
    if (statement.type === "ImportDeclaration") return list(statement["specifiers"]).flatMap((one) => (isNode(one) ? boundNames(one["local"]) : []));
    return /^(Function|Class)Declaration$/.test(statement.type) ? boundNames(statement["id"]) : [];
  });

/** An item of a list in a loop. `root`: the code that leads to it. */
export function itemOf(value: Value, root: string, names: readonly string[]): Value {
  const items = itemsOf(value);
  return { path: { root, names, keys: [], ...(items ? { source: { kind: "in", path: items } } : {}) }, from: partOf({ ...value, ...computed(value) }) };
}

export function children(node: AstNode): AstNode[] {
  const found: AstNode[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === "typeAnnotation" || key === "typeArguments" || key === "typeParameters") continue;
    if (Array.isArray(value)) found.push(...value.filter(isNode));
    else if (isNode(value)) found.push(value);
  }
  return found;
}

/** The code of a `Read` of `origin.ts`. */
function pathCode({ root, keys, source }: Path = { root: "0", names: [], keys: [] }, from: readonly Path[] = [], isMixed = false): string {
  const own = JSON.stringify(keys);
  const more = [...(source ? [`${source.kind}: ${pathCode(source.path)}`] : []), ...(from.length > 0 ? [`${isMixed ? "mixed" : "from"}: [${from.map((path) => pathCode(path)).join(", ")}]`] : [])];
  return `[${[root, ...(keys.length > 0 || more.length > 0 ? [own] : []), ...(more.length > 0 ? [`{ ${more.join(", ")} }`] : [])].join(", ")}]`;
}
/** The code of the reads, each one once. */
export const codes = (reads: readonly Read[]): string => [...new Set(reads.map(({ path, from, isMixed }) => pathCode(path, from.filter((one) => !path || pathCode(one) !== pathCode(path)), isMixed)))].join(", ");
