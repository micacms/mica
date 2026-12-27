/** The files of the content folder, and the memory of the engine that reads all of them. */
import { type Collection, collectionIds, type ContentSource, ORDER_FILE, readOrder, readReadableCollection } from "@micacms/core/internal";

import { known } from "./lists";
import { type Data, site } from "./site";

/**
 * The documents of the website, for the engine that reads all of them: `look` finds what changed, and only that is read
 * again. The engine with the open documents has none, and reads its few files from the disk.
 */
interface Memory {
  stamps: Map<string, string>;
  folders: Map<string, Array<{ name: string; type: "file" | "directory" }>>;
  texts: Map<string, { stamp: string; text: string | null }>;
  entries: Map<string, Map<string, { stamp: string; entry: { id: string; data: Data } | null }>>;
}
let memory: Memory | null = null;

export function look() {
  const names = [...Object.keys(site.collections), ...Object.keys(site.singletons)];
  const next: Memory = { stamps: new Map(), folders: new Map(names.map((name) => [name, []])), texts: memory?.texts ?? new Map(), entries: memory?.entries ?? new Map() };
  const found = native.look(names).split("\0");
  for (let at = 0; at + 1 < found.length; at += 2) {
    const path = found[at]!, stamp = found[at + 1]!, slash = path.lastIndexOf("/");
    next.folders.get(path.slice(0, slash))?.push({ name: path.slice(slash + 1), type: stamp ? "file" : "directory" });
    if (stamp) next.stamps.set(path, stamp);
    // Two levels: an entry can have other folders, and they are not in the memory.
    else if (path.indexOf("/") === slash) next.folders.set(path, []);
  }
  for (const path of next.texts.keys()) if (!next.stamps.has(path)) next.texts.delete(path);
  memory = next;
  known.clear();
  native.fetch([...next.stamps].filter(([path, stamp]) => /\.(json|mdoc)$/.test(path) && next.texts.get(path)?.stamp !== stamp).map(([path]) => path));
}

export const source: ContentSource = {
  origin: "the phone",
  async read(path) {
    const stamp = memory?.stamps.get(path);
    if (!memory || !stamp) return native.read(path);
    const old = memory.texts.get(path);
    if (old?.stamp === stamp) return old.text;
    const text = native.read(path);
    memory.texts.set(path, { stamp, text });
    return text;
  },
  list: async (path) => memory?.folders.get(path) ?? native.list(path),
};

/** `readReadableCollection` of the core. With a memory, it parses only the entries that changed. */
export async function readable(def: Collection): ReturnType<typeof readReadableCollection> {
  const { name } = def, now = memory;
  if (!now) return readReadableCollection(source, def, name);
  const kept = now.entries.get(name) ?? new Map<string, { stamp: string; entry: { id: string; data: Data } | null }>();
  now.entries.set(name, kept);
  const ids = await collectionIds(source, name);
  const stampOf = (id: string) => now.folders.get(`${name}/${id}`)!.map((file) => `${file.name} ${now.stamps.get(`${name}/${id}/${file.name}`) ?? ""}`).join("\n");
  const stamps = new Map(ids.map((id) => [id, stampOf(id)]));
  const changed = new Set(ids.filter((id) => kept.get(id)?.stamp !== stamps.get(id)));
  const order = `${name}/${ORDER_FILE}`;
  const fresh = await readReadableCollection({
    ...source,
    read: async (path) => (path === order ? null : source.read(path)),
    list: async (path) => (path === name ? [...changed].map((id) => ({ name: id, type: "directory" as const })) : source.list(path)),
  }, def, name);
  for (const id of kept.keys()) if (!stamps.has(id)) kept.delete(id);
  for (const id of changed) kept.set(id, { stamp: stamps.get(id)!, entry: null });
  for (const { id, data } of fresh.entries) kept.get(id)!.entry = { id, data };
  // One that Mica cannot read gets another try the next time.
  for (const { id } of fresh.unreadable) kept.delete(id);
  // The order as the core has it: first what the file names, then the others.
  const left = new Set(ids);
  const first = ((await readOrder(source, name)) ?? []).filter((id): id is string => typeof id === "string" && left.delete(id));
  return { entries: [...first, ...left].flatMap((id, position) => { const entry = kept.get(id)?.entry; return entry ? [{ ...entry, position }] : []; }), unreadable: fresh.unreadable };
}
