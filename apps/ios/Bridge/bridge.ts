/**
 * Mica's core for the app. It turns the model and the content into forms that Swift draws, and the forms into files.
 * Everything here follows from the model: no website is named, and no field is special.
 */
import { addressLocale, pagePlaceholders, pageUrl } from "@micacms/core/internal";

import { speak } from "@/lib/language";
import { linkProblem } from "@/lib/links";

import { addRow, copyRow, dropUntouched, moveRow, putFile, putRow, removeRow, set, setAlt, setFile, setLocation, takeFile } from "./changes";
import { look } from "./files";
import { close, edit, form, keep, missing, readStored, resume } from "./form";
import { filesOf, library, newFile, newLibraryFile, newLibraryPhoto, newPhotoPath, ownFolder, uses, usesOf } from "./library";
import { choices, entries, know, matching, often, order } from "./lists";
import { check, removal, review, reviewOrder, save, versions } from "./publish";
import { texts } from "./search";
import { definition, open, site } from "./site";
import { card, editPiece, markdoc, newBlock, piece, richText, setRichText } from "./text";

const version = () => MICA_VERSION;

/** The path of the page of a document on the website, in `locale` or in the default one; null without a page. A draft can have another value for a part of the address than the website. */
async function page(name: string, id: string | null, locale: string | null, isDraft: boolean) {
  const { url } = definition(name);
  if (url && isDraft && pagePlaceholders(url).some((part) => part !== "id" && !(part === "locale" && site.locales))) return null;
  const data = url && id !== null ? await readStored(name, id) : null;
  if (!url || (id !== null && !data)) return null;
  return pageUrl(url, id ?? undefined, data ?? undefined, addressLocale(site, locale));
}

const actions = {
  version, open, speak, look,
  choices, entries, matching, often, know, order, texts,
  edit, keep, resume, close, form, missing, page,
  set, setLocation, addRow, dropUntouched, copyRow, removeRow, putRow, moveRow, setFile, takeFile, putFile, setAlt,
  richText, markdoc, setRichText, newBlock, card, editPiece, piece, linkProblem,
  library, ownFolder, uses, usesOf, filesOf, newPhotoPath, newFile, newLibraryFile, newLibraryPhoto,
  save, check, review, reviewOrder, versions, removal,
};

/** Every action goes through here. All reads are immediate, so the answer is there when the engine has run its queue. */
(globalThis as unknown as { mica: unknown }).mica = (name: keyof typeof actions, args: string, done: (error: string | null, answer: string) => void) => {
  void (async () => (actions[name] as (...all: unknown[]) => unknown)(...(JSON.parse(args) as unknown[])))().then(
    (answer) => done(null, JSON.stringify(answer ?? null)),
    (error: unknown) => done(error instanceof Error ? error.message : String(error), ""),
  );
};
