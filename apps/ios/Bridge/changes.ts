/** Changes to the open document. */
import {
  BLOCK_KEY, type BlocksField, canonicalJson, defaultValues, type FieldMap, isRecord, type MediaField, needsRowKey, newRowKey, type RepeaterField, ROW_KEY, rowFields,
  singleValue, toId, validateFields,
} from "@micacms/core/internal";

import { type Draft, drafts } from "./form";
import type { Data } from "./site";
import { list } from "./words";

/** The field, the object that holds its value, and its key there. */
export function find(draft: Draft, id: string) {
  let fields: FieldMap = draft.fields;
  let holder: Data = draft.data;
  const path = id.split(".");
  for (;;) {
    const key = path.shift()!;
    const field = fields[key];
    if (!field) throw new Error(`The model has no field "${id}".`);
    if (path.length === 0) return { field, holder, key };
    if (field.kind === "object") {
      holder = (holder[key] ??= {}) as Data;
      fields = field.fields;
    } else {
      holder = (holder[key] as Data[])[Number(path.shift())]!;
      fields = rowFields(field as RepeaterField, holder)!;
    }
  }
}

export function set(number: number, id: string, value: unknown) {
  const draft = drafts.get(number)!;
  const { field, holder, key } = find(draft, id);
  // An empty input is no value, as in the editor.
  holder[key] = typeof value === "string" && value.trim() === "" ? null : value;
  if (field.kind === "id") draft.followsTitle = false;
  followTitle(draft);
}

/** A new entry's ID follows the field that the model names, until somebody changes the ID. */
export function followTitle(draft: Draft) {
  if (!draft.followsTitle) return;
  for (const [idKey, idField] of Object.entries(draft.fields)) {
    if (idField.kind !== "id" || !idField.from) continue;
    const from = singleValue(draft.fields[idField.from], draft.data[idField.from]);
    draft.data[idKey] = typeof from === "string" && from.trim() ? toId(from, idField.maxLength) : null;
  }
}

export const setLocation = (number: number, id: string, latitude: number, longitude: number) => {
  const { holder, key } = find(drafts.get(number)!, id);
  const old = holder[key];
  const properties = isRecord(old) && isRecord(old["properties"]) ? old["properties"] : {};
  const round = (degrees: number) => Math.round(degrees * 1e6) / 1e6;
  holder[key] = { type: "Feature", geometry: { type: "Point", coordinates: [round(longitude), round(latitude)] }, properties };
};

const rowsOf = (number: number, id: string) => {
  const { field, holder, key } = find(drafts.get(number)!, id);
  return { field: field as RepeaterField | BlocksField, rows: (holder[key] ??= []) as Data[] };
};

export function addRow(number: number, id: string, block: string | null) {
  const { field, rows } = rowsOf(number, id);
  const row: Data = block === null ? {} : { [BLOCK_KEY]: block };
  const fields = rowFields(field, row)!;
  const taken = new Set(rows.map((one) => String(one[ROW_KEY])));
  rows.push({ ...(field.kind === "blocks" || needsRowKey(fields) ? { [ROW_KEY]: newRowKey(taken) } : {}), ...row, ...defaultValues(fields) });
}

/** Takes a new row away again when nobody wrote anything into it. A block that is complete with its default values stays. */
export function dropUntouched(number: number, id: string, index: number) {
  const { field, rows } = rowsOf(number, id), row = rows[index], fields = row && rowFields(field, row);
  if (!fields) return false;
  const filled = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.length ? value.map(filled) : undefined;
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, filled(one)] as const).filter(([key, one]) => one !== undefined && key !== ROW_KEY && key !== BLOCK_KEY));
    return value === null || value === "" ? undefined : value;
  };
  if (canonicalJson(filled(row)) !== canonicalJson(filled(defaultValues(fields)))) return false;
  if (field.kind === "blocks" && validateFields(fields, row, { enforceRequired: true }).ok) return false;
  rows.splice(index, 1);
  return true;
}

/** Puts a copy of a row after it. */
export function copyRow(number: number, id: string, index: number) {
  const { rows } = rowsOf(number, id), row = JSON.parse(JSON.stringify(rows[index])) as Data;
  if (ROW_KEY in row) row[ROW_KEY] = newRowKey(new Set(rows.map((one) => String(one[ROW_KEY]))));
  rows.splice(index + 1, 0, row);
}

/** Gives the row, for `putRow`: a person can take the step back. */
export const removeRow = (number: number, id: string, index: number) => rowsOf(number, id).rows.splice(index, 1)[0];

export const putRow = (number: number, id: string, index: number, row: Data) => void rowsOf(number, id).rows.splice(index, 0, row);

/** `to` is the place in the list after the row is taken out. */
export const moveRow = (number: number, id: string, from: number, to: number) => {
  const { rows } = rowsOf(number, id);
  rows.splice(to, 0, ...rows.splice(from, 1));
};

/** Puts a file at a place of a media field. The other data of the use, such as the alt text, stays. `path` null takes the file away. */
export function setFile(number: number, id: string, index: number, path: string | null) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = list(holder[key]) as Data[];
  index = Math.min(index, files.length);
  if (path === null) files.splice(index, 1);
  else if (files[index] && "path" in files[index]) files[index] = { ...files[index], path };
  // A file at a provider has a size and an address of its own: only its alt text fits the new file.
  else files[index] = { path, ...(files[index]?.["alt"] ? { alt: files[index]["alt"] } : {}) };
  holder[key] = (field as MediaField).multiple ? files : (files[0] ?? null);
}

/** Gives the file, for `putFile`: a person can take the step back. */
export function takeFile(number: number, id: string, index: number) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = [...(list(holder[key]) as Data[])];
  const [file] = files.splice(index, 1);
  holder[key] = (field as MediaField).multiple ? files : null;
  return file ?? null;
}

export function putFile(number: number, id: string, index: number, file: Data) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = [...(list(holder[key]) as Data[])];
  files.splice(index, 0, file);
  holder[key] = (field as MediaField).multiple ? files : file;
}

export function setAlt(number: number, id: string, index: number, alt: string) {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = (list(holder[key]) as Data[]).map((file, at) => (at === index ? { ...file, alt: alt.trim() === "" ? null : alt } : file));
  holder[key] = (field as MediaField).multiple ? files : files[0];
}
