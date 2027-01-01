import { getCollection, type CollectionEntry } from "astro:content";

import { getSingleton, inEditorOrder, localize } from "@micacms/astro";
import { related } from "@micacms/astro/relations";
import type { Localize } from "@micacms/core";

import { site } from "../mica";

type List = "projects" | "posts" | "talks" | "pages" | "people";

/** The words of the templates, which nobody edits. A website can have them in a singleton too. */
const WORDS = {
  en: { projects: "Projects", journal: "Journal", talks: "Talks", all: "All projects", madeWith: "Made with", visit: "Visit the website", open: "Takes new work", busy: "Booked out for now", map: "On the map", seats: "seats", free: "Free entry", tickets: "Tickets", slides: "Download the slides", inIt: "Projects in this post", poster: "Poster", book: "Book", identity: "Identity", mural: "Mural", studio: "Studio", technique: "Technique", travel: "On the road", missing: "This page does not exist", home: "To the home page" },
  de: { projects: "Projekte", journal: "Journal", talks: "Termine", all: "Alle Projekte", madeWith: "Entstanden mit", visit: "Zur Website", open: "Nimmt neue Aufträge an", busy: "Zurzeit ausgebucht", map: "Auf der Karte", seats: "Plätze", free: "Eintritt frei", tickets: "Tickets", slides: "Folien herunterladen", inIt: "Projekte in diesem Beitrag", poster: "Plakat", book: "Buch", identity: "Erscheinungsbild", mural: "Wandbild", studio: "Atelier", technique: "Technik", travel: "Unterwegs", missing: "Diese Seite gibt es nicht", home: "Zur Startseite" },
};
export type Word = keyof (typeof WORDS)["en"];
export const wordsOf = (locale: string) => WORDS[locale === "de" ? "de" : "en"];
export const wordFor = (key: string | null | undefined, locale: string): string => (key ? (wordsOf(locale) as Record<string, string>)[key] ?? key : "");

export const locales = site.locales!;
const prefixOf = (locale: string) => (locale === site.defaultLocale ? undefined : locale);
/** An address of this website in one language: the first one has no prefix. */
export const pathIn = (locale: string, path: string): string => (prefixOf(locale) ? `/${locale}${path}` : path);

/** The pages of each language, for `getStaticPaths`. */
export const inEachLocale = () => locales.map((locale) => ({ params: { locale: prefixOf(locale) }, props: { locale } }));
export async function entryPaths(name: List) {
  const entries = await getCollection(name);
  return inEachLocale().flatMap(({ params, props }) => entries.map(({ id }) => ({ params: { ...params, id }, props: { ...props, id } })));
}

interface Entry<K extends List> {
  id: string;
  data: Localize<CollectionEntry<K>["data"]>;
}
/** The entries of a list in one language, in the order of the editor. */
export async function entriesOf<K extends List>(name: K, locale: string): Promise<Entry<K>[]> {
  const entries = await getCollection(name as List);
  return entries.sort(inEditorOrder).map(({ id, data }) => ({ id, data: localize(site, name, data, locale) as Entry<K>["data"] }));
}
export async function entryOf<K extends List>(name: K, id: string, locale: string) {
  return (await entriesOf(name, locale)).find((entry) => entry.id === id);
}
/** The entries that a field names, in its order. One that is gone is left out. */
export async function chosen<K extends List>(name: K, value: unknown, locale: string) {
  const ids = [value].flat().map((one) => (typeof one === "string" ? one : (one as { id?: string } | null)?.id));
  const entries = await entriesOf(name, locale);
  return ids.flatMap((id) => entries.filter((entry) => entry.id === id));
}

/** The name of a technique, from the reference data. */
export async function techniqueIn(value: string | null | undefined, locale: string): Promise<string | undefined> {
  return (await related("techniques", value))?.data[locale === "de" ? "de" : "en"];
}

export const settingsIn = async (locale: string) => localize(site, "settings", await getSingleton(site, "settings"), locale);
export const homeIn = async (locale: string) => localize(site, "home", await getSingleton(site, "home"), locale);

export const dateIn = (value: string, locale: string, withTime = false): string =>
  new Intl.DateTimeFormat(locale === "de" ? "de-CH" : "en-GB", { dateStyle: "long", ...(withTime ? { timeStyle: "short" } : {}), timeZone: "Europe/Zurich" }).format(new Date(value));

/** The address of a place on OpenStreetMap. */
export function mapLink(place: unknown): string | null {
  const [longitude, latitude] = (place as { geometry?: { coordinates?: number[] } } | null)?.geometry?.coordinates ?? [];
  return latitude === undefined ? null : `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`;
}

const INK = "#16213a";
const light = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((one) => (one <= 0.03928 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** A sheet in a colour that the person chose, with the text in the colour that reads better on it. */
export function sheet(colour: string | null | undefined): string {
  const ground = /^#[0-9a-f]{6}$/i.test(colour ?? "") ? colour! : "#d9572b";
  const contrast = (one: string) => (Math.max(light(one), light(ground)) + 0.05) / (Math.min(light(one), light(ground)) + 0.05);
  return `--sheet: ${ground}; --on-sheet: ${contrast("#ffffff") > contrast(INK) ? "#ffffff" : INK}`;
}
