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

/** Changes the files of a media field. */
function withFiles<T>(number: number, id: string, change: (files: Data[]) => T): T {
  const { field, holder, key } = find(drafts.get(number)!, id);
  const files = [...(list(holder[key]) as Data[])], answer = change(files);
  holder[key] = (field as MediaField).multiple ? files : (files[0] ?? null);
  return answer;
}

/** Puts a file at a place. As in the Mica editor, another file starts without the alt text of the old one. */
export const setFile = (number: number, id: string, index: number, path: string) => withFiles(number, id, (files) => {
  const place = Math.min(index, files.length);
  if (files[place]?.["path"] !== path) files[place] = { path };
});

/** Gives the file, for `putFile`: a person can take the step back. */
export const takeFile = (number: number, id: string, index: number) => withFiles(number, id, (files) => files.splice(index, 1)[0] ?? null);

export const putFile = (number: number, id: string, index: number, file: Data) => withFiles(number, id, (files) => void files.splice(index, 0, file));

export const setAlt = (number: number, id: string, index: number, alt: string) => withFiles(number, id, (files) => {
  if (files[index]) files[index] = { ...files[index], alt: alt.trim() === "" ? null : alt };
});
