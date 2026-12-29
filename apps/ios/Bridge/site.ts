/** The model of the website. */
import {
  acceptedFileTypes, type AnyField, type Collection, type FieldMap, isLocalizedObject, type MediaField, menuGroups, readManifest, type Singleton, type Site,
} from "@micacms/core/internal";

import { speak } from "@/lib/language";
import { ageOf } from "./age";

export type Data = Record<string, unknown>;

export let site: Site;

export let readOnly: Map<string, string>;
let age: ReturnType<typeof ageOf>;

export const definition = (name: string): Collection | Singleton => {
  const def = site.collections[name] ?? site.singletons[name];
  if (!def) throw new Error(`The model has no "${name}".`);
  return def;
};

/** Why nobody can change this part. The app has its own words for the age of the website. */
export const lockOf = (name: string) => age ?? readOnly.get(`${name in site.collections ? "collections" : "singletons"}.${name}`);

export function open(manifest: string, appLanguage: string) {
  speak(appLanguage);
  const raw = JSON.parse(manifest);
  age = undefined;
  ({ site, readOnly } = readManifest(raw));
  age = ageOf(raw, site);
  const part = (def: Collection | Singleton) => ({
    name: def.name, label: def.label, help: def.description, icon: def.icon, collection: def.type === "collection",
    single: "labelSingular" in def ? def.labelSingular : undefined, locked: lockOf(def.name),
    // As in the editor: people arrange a list only while it shows that order.
    sortable: def.type === "collection" && def.sortable === true && (def.defaultSort?.field ?? "position") === "position" && def.defaultSort?.direction !== "desc" && !lockOf(def.name),
    place: firstField(def.fields, (field) => field.kind === "location")?.join("."),
    // For a new entry from a photo. One picture tells more about an entry than a gallery.
    photo: (firstField(def.fields, (field) => takesImage(field) && !(field as MediaField).multiple) ?? firstField(def.fields, takesImage))?.join("."),
    date: firstField(def.fields, (field) => field.kind === "date" && !field.readonly)?.join("."),
  });
  const targets = targetsOf({});
  for (const def of [...Object.values(site.collections), ...Object.values(site.singletons)]) targetsOf(def.fields, targets);
  const locales = site.locales ? [...new Set([site.defaultLocale ?? site.locales[0]!, ...site.locales])] : [];
  return { label: site.label, age, locales, targets: [...targets], groups: menuGroups(site), parts: [...Object.values(site.collections), ...Object.values(site.singletons)].map(part) };
}

const takesImage = (field: AnyField) => field.kind === "media" && !field.readonly && acceptedFileTypes(field.accept).includes("image");

/** The path of the first field that `fits`, also in a group; not in a list, which can have many. */
export function firstField(fields: FieldMap, fits: (field: AnyField) => boolean): string[] | undefined {
  for (const [key, field] of Object.entries(fields)) {
    if (field.hidden) continue;
    if (fits(field)) return [key];
    const inside = field.kind === "object" && !isLocalizedObject(field) ? firstField(field.fields, fits) : undefined;
    if (inside) return [key, ...inside];
  }
  return undefined;
}

/** The names of the collections that the relations in these fields point to. */
export function targetsOf(fields: FieldMap, found = new Set<string>()): Set<string> {
  for (const field of Object.values(fields)) {
    if (field.kind === "relation") found.add(field.collection);
    if (field.kind === "object" || field.kind === "repeater") targetsOf(field.fields, found);
    if (field.kind === "blocks" || field.kind === "richText") for (const block of Object.values(field.definitions ?? {})) targetsOf(block.fields, found);
  }
  return found;
}
