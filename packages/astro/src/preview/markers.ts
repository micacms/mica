/**
 * Field markers for the live preview: invisible characters after a text value
 * that name its document and its field. Only a dev server with `MICA_PREVIEW`
 * adds them, so a build never has them. The preview script in the page reads
 * them back from the text, and the editor opens the field that a click names.
 */

// No imports: the preview script in the page uses this file too.

/** Starts a marker: INVISIBLE PLUS, which no text that people write has. */
const START = "\u2064";
/** The digits, one for each four bits: the variation selectors VS1 to VS16, which show nothing. */
const FIRST_DIGIT = 0xfe00;
/** Ends each part, also the last one: a marker that a template cut short has no end, and is left out. */
const SEPARATOR = "\u001f";

/** The field that a value of the page comes from. */
export interface FieldMarker {
  /** The collection or the singleton. */
  document: string;
  /** The entry's ID, or the singleton's name. */
  id: string;
  /** The field's path as the editor names it: `title`, `seo.title`, `facts.2.label`. */
  path: string;
  /** The place of an image in a gallery, or of another item of a list. */
  block?: number;
}

export function encodeMarker(marker: FieldMarker): string {
  const parts = [marker.document, marker.id, marker.path, ...(marker.block === undefined ? [] : [String(marker.block)])];
  const bytes = new TextEncoder().encode([...parts, ""].join(SEPARATOR));
  let out = START;
  for (const byte of bytes) out += String.fromCharCode(FIRST_DIGIT + (byte >> 4), FIRST_DIGIT + (byte & 15));
  return out;
}

/** A new expression each time: a global one keeps its position between calls. */
const markerPattern = () => new RegExp(`${START}([\\ufe00-\\ufe0f]+)`, "gu");

/** The fields that an element of the page reads, `[document, id, path]` each, with a 1 at the end for a text: the preview writes the attribute into the template (`templates.ts`), and its value is from the page (`origin.ts`). */
export const FIELDS_ATTRIBUTE = "data-mica-fields";
/** On a component: the field in each of its props, `[prop, document, id, path]`. A component of a package can bring it to an element of the page. */
export const PASSED_ATTRIBUTE = "data-mica-props";
/** The same on the root element of a Vue component that is a component of a package itself: there, the first one is for the Vue component around it. */
export const INNER_ATTRIBUTE = `${PASSED_ATTRIBUTE}-1`;
/** On an element of a Vue component of the website that gets `data-mica-props` with the other attributes: its own elements say what they show of the props. */
export const KNOWN_ATTRIBUTE = "data-mica-known";

/** A field that an element has from its template. `isText`: a text of the page or of an attribute, such as a label for a screen reader. */
export type TemplateField = FieldMarker & { isText: boolean };

/** The fields that an element has from its template. */
export function templateFields(own: string | null, passed: string | null): TemplateField[] {
  try {
    const all: unknown[][] = [...(JSON.parse(passed || "[]") as string[][]).map(([, ...field]) => field), ...(JSON.parse(own ?? "[]") as string[][])];
    return all.flatMap(([document, id, path, text]) => (typeof document === "string" && typeof id === "string" && typeof path === "string" && path ? [{ document, id, path, isText: text === 1 }] : []));
  } catch {
    return [];
  }
}

/**
 * The part of a path that a model has. A template reads `coverImage.src` or `place.geometry`; the field is `coverImage`,
 * `place`. A key that a group or a row does not have is a value of the website's own, and no field. The numbers of rows
 * stay: `sections.2.layout` is the field `sections.layout` in row 2.
 */
export function modelPath(path: string, fields: ReadonlySet<string> | undefined): string | null {
  const parts = path.split(".");
  const nameOf = (length: number): string => parts.slice(0, length).filter((part) => !/^\d+$/.test(part)).join(".");
  for (let length = parts.length; length > 0; length--) {
    const name = nameOf(length);
    if (!fields?.has(name)) continue;
    const isGroup = nameOf(parts.length) !== name && [...fields].some((field) => field.startsWith(`${name}.`));
    return isGroup ? null : parts.slice(0, length).join(".");
  }
  return null;
}

/** The value of `data-mica-field` on a marked element: the same in the loader's HTML and in the page's script. The field only, without a block. */
export const markerKey = (marker: FieldMarker): string => JSON.stringify([marker.document, marker.id, marker.path]);

/** The marker of a `data-mica-field` value, or null. */
export function markerOfKey(key: string | null): FieldMarker | null {
  try {
    const parts: unknown = JSON.parse(key ?? "");
    if (!Array.isArray(parts) || parts.length !== 3 || !parts.every((part) => typeof part === "string")) return null;
    const [document, id, path] = parts as [string, string, string];
    return { document, id, path };
  } catch {
    return null;
  }
}

/** A text without its markers, and the markers that it had. */
export function splitMarkers(text: string): { text: string; markers: FieldMarker[] } {
  if (!text.includes(START)) return { text, markers: [] };
  return { text: text.replace(markerPattern(), ""), markers: decodeMarkers(text) };
}

/** The markers in a text, in order. A marker that a template cut short is left out. */
export function decodeMarkers(text: string): FieldMarker[] {
  if (!text.includes(START)) return [];
  const found: FieldMarker[] = [];
  for (const match of text.matchAll(markerPattern())) {
    const digits = match[1]!;
    if (digits.length % 2 !== 0) continue;
    const bytes = new Uint8Array(digits.length / 2);
    for (let index = 0; index < bytes.length; index++) {
      bytes[index] = ((digits.charCodeAt(2 * index) - FIRST_DIGIT) << 4) | (digits.charCodeAt(2 * index + 1) - FIRST_DIGIT);
    }
    try {
      const parts = new TextDecoder("utf-8", { fatal: true }).decode(bytes).split(SEPARATOR);
      if (parts.at(-1) !== "") continue;
      const [document, id, path, block] = parts;
      if (parts.length === 4) found.push({ document: document!, id: id!, path: path! });
      if (parts.length === 5 && /^\d+$/.test(block!)) found.push({ document: document!, id: id!, path: path!, block: Number(block) });
    } catch {
      // Not one of ours.
    }
  }
  return found;
}
