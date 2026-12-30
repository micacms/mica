/**
 * Where a value of a template comes from, for the live preview. A date, a number or an option cannot carry a marker, but
 * the texts beside it in the same object do: `tour.title` says that `tour` is the entry `alps`, so `tour.altitude` is
 * the field `altitude` of that entry. This also works for an object that the website made itself from an entry.
 *
 * `templates.ts` writes the calls of this module into the templates, in memory only. They run where the template runs:
 * in the renderer, and in the browser for an island. An object that says nothing, or two things, gives no field: an
 * element without a mark is better than one that opens the wrong field.
 */

import { decodeMarkers, FIELDS_ATTRIBUTE, PASSED_ATTRIBUTE, type FieldMarker } from "./markers.js";

/** The value is a text, which says its field itself where the page shows it. */
const TEXT = 1;
/** The value is computed from the field: a part of it, or an item, is not a part of the field. */
const COMPUTED = 2;
/** The value has the field in one of its parts, and other values in others. */
const MIXED = 3;
/** A field: the document, its ID and the path. */
type Field = readonly [document: string, id: string, path: string, how?: typeof TEXT | typeof COMPUTED | typeof MIXED];

/**
 * What an expression reads: `keys` in `value`. The rest is for a value that says nothing itself, by what it was made from
 * in the template: `is`, the field that it holds when it is still the same value; `in`, a list that has it as an item;
 * `from`, what it was computed from; `mixed`, the same for an object or a list that also has other values.
 */
export type Read = readonly [value: unknown, keys?: readonly string[], made?: { is?: Read; in?: Read; from?: readonly Read[]; mixed?: readonly Read[] }];

/** The value of an attribute of a component by its name; `""` for what stands inside it, and `"*"` for `{...value}`. */
type Passed = readonly [name: string, ...reads: Read[]];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const get = (value: unknown, key: string): unknown => (isObject(value) ? value[key] : undefined);
const join = (...parts: string[]): string => parts.filter(Boolean).join(".");
/** The field of a part of a value. */
function below(field: Field, ...keys: string[]): Field[] {
  if (keys.length === 0 || field[3]) return field[3] === MIXED && keys.length > 0 ? [] : [field];
  return [[field[0], field[1], join(field[2], ...keys)]];
}
const fieldOf = ({ document, id, path, block }: FieldMarker): [string, string, string] => [document, id, block === undefined ? path : `${path}.${block}`];

function distinct(fields: Field[]): Field[] {
  return [...new Map(fields.map((field) => [field.slice(0, 3).join("\n"), field])).values()];
}

/** The fields that a value names itself: a text, or an image with its alt text. */
function named(value: unknown): Field[] {
  if (typeof value === "string") return decodeMarkers(value).map((marker): Field => [...fieldOf(marker), TEXT]);
  const alt = get(value, "alt");
  // The marker in an alt text names the image. A field with the name `alt` is only a text.
  return typeof alt === "string" && "src" in (value as object) ? decodeMarkers(alt).filter(({ path }) => !path.endsWith(".alt") && path !== "alt").map(fieldOf) : [];
}

/** The path of an object whose text at `keys` has the marker `path`, or null when the text has another name there. */
function pathOf(path: string, keys: string[]): string | null {
  const parts = path.split(".");
  // A localized text has its language at the end: `title.de` is the text `title` of the page.
  for (const end of /^[a-z]{2,3}(-\w+)*$/i.test(parts.at(-1)!) ? [parts.length, parts.length - 1] : [parts.length]) {
    const start = end - keys.length;
    if (start >= 0 && keys.every((key, at) => parts[start + at] === key)) return parts.slice(0, start).join(".");
  }
  return null;
}

/** How deep to look for a text, in an object without one of its own, and in how many values of each object: a page can have a table with thousands of rows. */
const DEPTH = 3;
const WIDTH = 50;

/** What was found in this turn of the event loop: each cell of a table asks for the same objects, and nothing changes them between two cells. */
let origins: WeakMap<object, Field | null> | null = null;

/** The document of an object, and its path there, as its texts say it. */
function originOf(value: unknown): Field | null {
  if (!isObject(value) || Array.isArray(value)) return null;
  if (!origins) {
    origins = new WeakMap();
    queueMicrotask(() => (origins = null));
  }
  const known = origins.get(value);
  if (known !== undefined) return known;
  const found = searched(value);
  origins.set(value, found);
  return found;
}

function searched(value: object): Field | null {
  let level: Array<[keys: string[], value: object]> = [[[], value]];
  for (let depth = 0; depth < DEPTH && level.length > 0; depth++) {
    const found: Field[] = [];
    const next: typeof level = [];
    for (const [before, object] of level) {
      for (const key of Object.keys(object).slice(0, WIDTH)) {
        const inner = (object as Record<string, unknown>)[key];
        const keys = [...before, key];
        for (const [document, id, path] of typeof inner === "string" || isObject(inner) ? named(inner) : []) {
          const at = pathOf(path, keys);
          if (at !== null) found.push([document, id, at]);
        }
        if (isObject(inner)) next.push([keys, inner]);
      }
    }
    if (found.length > 0) {
      // An object can bring a text of a group up to its own level: the outer one is the object.
      const outer = found.reduce((shortest, one) => (one[2].length < shortest[2].length ? one : shortest));
      return found.every(([document, id, path]) => document === outer[0] && id === outer[1] && `${path}.`.startsWith(outer[2] && `${outer[2]}.`)) ? outer : null;
    }
    level = next.slice(0, WIDTH);
  }
  return null;
}

/** What the element that uses a component says about its props. */
type Entry = readonly [name: string, ...field: Field | []];
/**
 * In Vue, the attributes of a component come to its root element too, over the ones that it has there. So a root element
 * that is a component gets them under the next name, and the newest one is what the element itself says.
 */
const namesIn = (attributes: object): string[] => Object.keys(attributes).filter((name) => name.startsWith(PASSED_ATTRIBUTE)).sort();

function passedTo(props: Record<string, unknown>): Entry[] {
  const text = props[PASSED_ATTRIBUTE];
  return typeof text === "string" && text ? (JSON.parse(text) as Entry[]) : [];
}
const fieldIn = ([, ...field]: Entry): Field[] => (field.length > 0 ? [field as unknown as Field] : []);

function propOf(props: Record<string, unknown>, [name, ...keys]: readonly string[]): Field[] {
  const all = passedTo(props);
  const own = all.filter((entry) => entry[0] === name);
  const fields = own.flatMap(fieldIn);
  // A part of a value that comes from two fields: which one is not known.
  if (own.length > 0) return keys.length === 0 ? fields : fields.length === 1 ? below(fields[0]!, ...keys) : [];
  const rest = all.filter((entry) => entry[0] === "*").flatMap(fieldIn);
  return rest.length === 1 && name! in props ? below(rest[0]!, name!, ...keys) : [];
}

const valueOf = ([value, keys = []]: Read): unknown => keys.reduce(get, value);

/** The field that a value is, or null when it does not say so. */
function exact([value, keys = [], made]: Read): Field[] | null {
  const owners = [value];
  for (const key of keys) owners.push(get(owners.at(-1), key));
  const own = named(owners.at(-1));
  if (own.length > 0) return own;
  for (let at = keys.length - 1; at >= 0; at--) {
    const owner = owners[at];
    // Props are a mix of values by nature: only the element that uses the component knows where each is from.
    if (isObject(owner) && PASSED_ATTRIBUTE in owner) return propOf(owner, keys.slice(at));
    const origin = originOf(owner);
    if (origin) return below(origin, ...keys.slice(at));
  }
  if (made?.is) {
    const found = valueOf(made.is) === value ? exact(made.is) : null;
    return found && (keys.length === 0 ? found : found.length === 1 ? below(found[0]!, ...keys) : []);
  }
  if (!made?.in) return null;
  // An item without a text of its own: the list knows its field, and the item is in one of its rows.
  const [all, items] = [exact(made.in), valueOf(made.in)];
  const row = Array.isArray(items) ? items.indexOf(value) : -1;
  return all?.length === 1 && row >= 0 && (items as unknown[]).lastIndexOf(value) === row ? below(all[0]!, String(row), ...keys) : null;
}
/** The fields that an expression reads. */
function resolve(read: Read): Field[] {
  const found = exact(read);
  const { from, mixed } = read[2] ?? {};
  return (
    found ??
    (mixed ?? from ?? [])
      .flatMap((one) => exact(one) ?? [])
      .filter(([, , , how]) => how !== MIXED)
      .map(([document, id, path, how]) => [document, id, path, mixed ? MIXED : (how ?? COMPUTED)])
  );
}

/** The preview must never break a page. */
function safely(make: () => unknown[]): string | undefined {
  try {
    const all = make();
    return all.length > 0 ? JSON.stringify(all) : undefined;
  } catch {
    return undefined;
  }
}

/** The value of `data-mica-fields`: the fields that an element of the page shows. */
export const fields = (...reads: Read[]): string | undefined => safely(() => distinct(reads.flatMap(resolve)).map((field) => (field[3] === TEXT ? field : field.slice(0, 3))));

/** The value of `data-mica-props` on a component: the field in each of its props, in the order of the template. */
export const passed = (...all: Passed[]): string | undefined =>
  safely(() => {
    let entries: Entry[] = [];
    for (const [name, ...reads] of all) {
      if (name !== "*") {
        const found = distinct(reads.flatMap(resolve));
        entries = [...entries.filter((entry) => entry[0] !== name || !name), ...(found.length > 0 ? found.map((field): Entry => [name, ...field]) : [[name] as const])];
        continue;
      }
      const value = reads[0] && valueOf(reads[0]);
      // `{...value}` replaces what stands before it. Of one that Mica cannot read, nobody knows what.
      const isBefore = entries.some((entry) => entry[0] === "*");
      entries = entries.filter((entry) => !entry[0] || (isObject(value) && !(entry[0] in value)));
      if (!isObject(value)) continue;
      // The props of the component around it, passed on.
      const field = PASSED_ATTRIBUTE in value ? null : (originOf(value) ?? exact(reads[0]!)?.[0]);
      const inner: Entry[] = field ? [["*", ...field]] : passedTo(value).filter(([key]) => key === "*" || key in value);
      // Its other keys are not from the `{...value}` before it.
      if (isBefore && !inner.some(([key]) => key === "*")) entries.push(...Object.keys(value).filter((key) => key !== PASSED_ATTRIBUTE && !inner.some(([one]) => one === key)).map((key): Entry => [key]));
      entries.push(...inner);
    }
    // A name without a field counts only beside `{...value}`, which would else have it.
    const hasRest = entries.some(([name]) => name === "*");
    return entries.filter((entry) => entry.length > 1 || (hasRest && entry[0]));
  });

/** The props of a component, or some of them, with what the element that uses it says about them. */
export const props = (values: object, attributes: object = values): Record<string, unknown> => ({ ...values, [PASSED_ATTRIBUTE]: get(attributes, namesIn(attributes).at(-1) ?? "") });

/**
 * The same in Astro, where a component must not find Mica's attribute in its own props: it can pass them all on, or list
 * them. `isPage`: without the attribute, they are from the page itself (`getStaticPaths`), so an entry can be among them.
 */
export const take = (values: object, isPage = false): object => {
  if (isPage && !(PASSED_ATTRIBUTE in values)) return values;
  const own = props(values);
  Reflect.deleteProperty(values, PASSED_ATTRIBUTE);
  return own;
};

/** In Vue: the name of `data-mica-props` on an element that also gets the attributes of the component around it. */
export const beside = (attributes: object): string => {
  const { length } = namesIn(attributes);
  return length > 0 ? `${PASSED_ATTRIBUTE}-${length}` : PASSED_ATTRIBUTE;
};
/** In Vue: `data-mica-known` on an element that gets the attributes of the component around it, when it says where its props are from. */
export const known = (attributes: object): "" | undefined => (namesIn(attributes).some((name) => get(attributes, name)) ? "" : undefined);
