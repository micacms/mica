/**
 * The language of the app, in the place of `editor-ui/src/lib/language.ts`: that one belongs to a browser.
 * scripts/bundle.sh gives this file to the modules of the Mica editor that the app uses.
 */
import { messageInGerman } from "@/lib/german-messages";

let language = "en";
/** The open documents keep their problems in English, so another language needs no new check. */
export const speak = (appLanguage: string) => void (language = appLanguage);
/** For dates and sorting. It has the form of the one of the Mica editor. */
export const formatLocale = { get value() { return language; } };

/** The few words of the bridge. The texts of the app are in App/Localizable.xcstrings. */
const GERMAN: Record<string, string> = { copy: "Kopie", empty: "leer", Image: "Bild", No: "Nein", Order: "Reihenfolge", "What the image shows": "Was das Bild zeigt", Yes: "Ja" };

/** A text in the language of the app. One that the app does not show, such as why a text stays source, is in English. */
export const t = (text: string, values: Record<string, string | number> = {}): string =>
  ((language === "de" && GERMAN[text]) || text).replace(/\{(\w+)\}/g, (mark, name: string) => String(values[name] ?? mark));

/** A message of the core, in the words of the Mica editor. */
export const inLanguage = (message: string): string => (language === "de" ? messageInGerman(message) : message);

export const byName = (a: string, b: string): number => a.localeCompare(b, language);
