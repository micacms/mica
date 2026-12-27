/** The media library: its files, where each one is used, and the place of a new one. */
import {
  documentLinks, entryTitle, fileUses, firstFree, folderForUpload, humanise, labelEntry, MEDIA_DIR, MEDIA_FILE_TYPE_NAMES, MEDIA_FILE_TYPES, type MediaField,
  uploadFolder, uploadName,
} from "@micacms/core/internal";

import { formatLocale } from "@/lib/language";
// The Mica server's own check of an upload, so that both take the same files.
import { detectFileType, isAccepted, SVG_TYPE, VIDEO_TYPE } from "@runtime/lib/file-type";

import { find } from "./changes";
import { source } from "./files";
import { drafts } from "./form";
import { definition, readOnly, site } from "./site";
import { nameOf } from "./words";

/**
 * The path for a new photo in the media library, by the rule of the editor. `removed` has the deleted files that are
 * not published yet: with the path of one, the new photo would be a change of that file.
 */
export async function newPhotoPath(number: number, removed: string[]) {
  const { name, data } = drafts.get(number)!, def = definition(name);
  return freePath(number, uploadName(def.type === "collection" ? entryTitle(def, data) : def.name), "jpg", removed);
}

/**
 * What to do with a file from the device: `path` is its place in the library, by its own name; `isPhoto` says that it
 * must become a photo first, as one from the camera; `problem` says why it cannot come. `head` has its first bytes.
 */
export async function newFile(number: number, id: string, fileName: string, head: number[], removed: string[]) {
  return fileFor((find(drafts.get(number)!, id).field as MediaField).accept, fileName, head, (stem, extension) => freePath(number, stem, extension, removed));
}

/** The same for a file that nothing uses yet: it goes to the top of the library. */
export const newLibraryFile = (fileName: string, head: number[], removed: string[]) => fileFor(undefined, fileName, head, (stem, extension) => freeIn(MEDIA_DIR, stem, extension, removed));

export const newLibraryPhoto = (name: string, removed: string[]) => freeIn(MEDIA_DIR, uploadName(name), "jpg", removed);

async function fileFor(accept: MediaField["accept"], fileName: string, head: number[], pathFor: (stem: string, extension: string) => Promise<string>) {
  const type = detectFileType(new Uint8Array(head), fileName);
  if (type?.mimeType === VIDEO_TYPE) return { problem: "video" };
  if (!type || type.mimeType === SVG_TYPE) return { problem: "unknown" };
  // Websites cannot show HEIC, and a JPEG of a camera has the place where it was taken.
  const isPhoto = ["image/heic", "image/jpeg"].includes(type.mimeType);
  if (!isAccepted(isPhoto ? "image/jpeg" : type.mimeType, accept)) return { problem: "accept" };
  if (isPhoto) return { isPhoto };
  return { type: typeOf(`.${type.extension}`), path: await pathFor(uploadName(fileName), type.extension) };
}

async function freePath(number: number, stem: string, extension: string, removed: string[]) {
  const { name, id } = drafts.get(number)!;
  const def = definition(name);
  const own = uploadFolder(name, def.type === "collection" ? (id ?? undefined) : undefined);
  const known = (await source.list(`media/${name}`)).length > 0 ? [`/media/${name}/x`] : [];
  return freeIn(folderForUpload(known, own), stem, extension, removed);
}

async function freeIn(folder: string, stem: string, extension: string, removed: string[]) {
  const taken = new Set([...(await source.list(folder)).map((file) => `/${folder}/${file.name}`), ...removed].map((path) => path.toLowerCase()));
  return firstFree((suffix) => `/${folder}/${stem}${suffix}.${extension}`, (path) => taken.has(path.toLowerCase()));
}

const typeOf = (name: string) => MEDIA_FILE_TYPE_NAMES.find((type) => MEDIA_FILE_TYPES[type].extensions.includes(name.split(".").at(-1)!.toLowerCase()));

/** The files that the Mica editor lists. Others, such as an SVG, belong to the code of the website. */
const isListed = (name: string) => typeOf(name) !== undefined || /\.(docx?|xlsx?|txt)$/i.test(name);

/** The files of the library, folder by folder. `folder` is in words: "Team › Anna". `type` is as in the model, such as `pdf`. */
export function library() {
  const found: Array<{ path: string; name: string; folder: string; type: string | undefined }> = [];
  const walk = (at: string, folder: string) => {
    const items = native.list(at).filter((item) => !item.name.startsWith(".")).sort((a, b) => a.name.localeCompare(b.name, formatLocale.value, { numeric: true }));
    for (const { name, type } of items) if (type === "file" && isListed(name)) found.push({ path: `/${at}/${name}`, name, folder, type: typeOf(name) });
    for (const { name, type } of items) {
      if (type !== "directory") continue;
      const word = (at === MEDIA_DIR && (site.collections[name] ?? site.singletons[name])?.label) || humanise(name);
      walk(`${at}/${name}`, folder ? `${folder} › ${word}` : word);
    }
  };
  walk(MEDIA_DIR, "");
  return found;
}

/** The files that open documents use, by their number, also when they are not saved. */
export const filesOf = (numbers: number[]) => numbers.flatMap((number) => {
  const { fields, data } = drafts.get(number)!;
  return documentLinks(fields, data).flatMap((link) => (link.kind !== "relation" && link.path !== null ? [{ number, path: `/${link.path}` }] : []));
});

/** Where each file of the library is used, and its descriptions there. `isKnown` is false when a use can be missing. */
export async function uses() {
  const found = await fileUses(site, source);
  const files: Record<string, { by: Array<{ part: string; id: string | null; title: string }>; alts: string[] }> = {};
  for (const [path, by] of found.uses) {
    files[path] = { by: [...by].map((one) => (one.kind === "entry" ? { part: one.collection, id: one.id, title: nameOf(one) } : { part: one.name, id: null, title: one.title })), alts: [...(found.alts.get(path) ?? [])] };
  }
  // A field that this version of the core does not know can use a file too.
  return { files, isKnown: found.unreadable.length === 0 && readOnly.size === 0 };
}

/** The same for the files of open documents that are not saved. */
export const usesOf = (numbers: number[]) => filesOf(numbers).map(({ number, path }) => {
  const { name, id, data, piece } = drafts.get(number)!, def = definition(name);
  return { path, by: { part: name, id: def.type === "collection" ? (id ?? "") : null, title: def.type === "collection" ? labelEntry(def, id ?? "", piece ? (id ?? "") : entryTitle(def, data)) : def.label } };
});

/** The folder in the library of the document that is open: its files come first in a list. */
export function ownFolder(number: number) {
  const { name, id } = drafts.get(number)!;
  return `/${uploadFolder(name, id ?? undefined)}/`;
}
