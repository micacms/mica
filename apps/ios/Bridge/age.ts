/** Whether the website stores its content in the form that this app writes (docs/adr/0058-the-manifest-names-the-version-of-the-content-format.md). */
import { type AnyField, type Collection, CONTENT_VERSION, type FieldMap, type Singleton, type Site } from "@micacms/core/internal";

/** As many documents of a part, at most: a website is all in one form. */
const SAMPLE = 20;

export function ageOf(manifest: { contentVersion?: unknown }, site: Site): "old" | "new" | undefined {
  const version = manifest.contentVersion;
  if (version === undefined) return hasOldValues(site) ? "old" : undefined;
  return version === CONTENT_VERSION ? undefined : typeof version === "number" && version < CONTENT_VERSION ? "old" : "new";
}

/** Mica before 0.17 stored a file as a text or beside its entry, and a place with `lat` and `lng`. Its model has no version. */
function hasOldValues(site: Site): boolean {
  const parts: Array<Collection | Singleton> = [...Object.values(site.collections), ...Object.values(site.singletons)];
  return parts.some((def) => hasKind(def.fields, "coordinates")) || parts.filter((def) => hasKind(def.fields, "media")).some((def) => {
    const folders = def.type === "singleton" ? [def.name] : native.list(def.name).filter((one) => one.type === "directory").map((one) => `${def.name}/${one.name}`);
    return folders.slice(0, SAMPLE).some((folder) => {
      try {
        return hasOldFile(def.fields, JSON.parse(native.read(`${folder}/index.json`) ?? "{}"));
      } catch {
        return false;
      }
    });
  });
}

const hasKind = (fields: FieldMap, kind: string): boolean =>
  Object.values(fields).some((field) => (field.kind as string) === kind || ((field.kind === "object" || field.kind === "repeater") && hasKind(field.fields, kind)));

function hasOldFile(fields: FieldMap, data: unknown): boolean {
  if (data === null || typeof data !== "object") return false;
  return Object.entries(fields).some(([key, field]: [string, AnyField]) => {
    const value = (data as Record<string, unknown>)[key];
    const all = (Array.isArray(value) ? value : [value]).filter((one) => one !== undefined && one !== null && one !== "");
    if (field.kind === "media") return all.some((one) => typeof one === "string" || String((one as { path?: unknown }).path ?? "/").startsWith("media/"));
    return (field.kind === "object" || field.kind === "repeater") && all.some((one) => hasOldFile(field.fields, one));
  });
}
