/** What the New dialog of a relation asks: the fields that stop the publication of an empty entry, and its title. */

import type { InjectionKey } from "vue";

import { defaultValues, isLocalizedObject, validateFields, type AnyField, type FieldMap } from "@micacms/core/internal";

export interface EntryModel {
  fields: FieldMap;
  titleField: string | null;
  idField: string | null;
}

/** Set inside the New dialog: a relation there offers no New, so that dialogs do not stack. */
export const IN_NEW_ENTRY: InjectionKey<boolean> = Symbol("new-entry");

/** The keys of these fields, in the order of the model. An ID that follows another field is left to the server. */
export function neededFields(model: EntryModel): Set<string> {
  const empty = validateFields(model.fields, defaultValues(model.fields));
  const missing = new Set(empty.ok ? [] : empty.issues.map((issue) => issue.path.split(".")[0]!));
  if (model.titleField) missing.add(model.titleField);
  const id = model.idField ? model.fields[model.idField] : undefined;
  if (model.idField && id?.kind === "id") {
    if (id.from) missing.delete(model.idField);
    else missing.add(model.idField);
  }
  return new Set(Object.keys(model.fields).filter((key) => missing.has(key) && !model.fields[key]!.hidden && !model.fields[key]!.readonly));
}

const isText = (field: AnyField | undefined): boolean => field?.kind === "text";

/** The values of a new entry, with `title` in its title field when that is a text: for a localized one, in `locale`. */
export function newEntryValues(model: EntryModel, title: string, locale?: string): Record<string, unknown> {
  const values = defaultValues(model.fields);
  const key = model.titleField;
  const field = key ? model.fields[key] : undefined;
  if (!key || !field || title === "") return values;
  if (isText(field)) return { ...values, [key]: title };
  if (field.kind === "object" && isLocalizedObject(field) && locale && isText(field.fields[locale])) {
    return { ...values, [key]: { ...(values[key] as Record<string, unknown>), [locale]: title } };
  }
  return values;
}
