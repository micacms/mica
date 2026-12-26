/**
 * The language of the editor's own words: the browser's, or a choice that this browser keeps. English is the source,
 * and `german.ts` has the same texts in German. The labels of the website's model stay as the model has them.
 */

import { computed, ref } from "vue";

import { german } from "@/lib/german";
import { store, stored } from "@/lib/local-storage";

/** A text of the editor in English. It is also the key of its translation, so the type check finds one that is missing. */
export type Text = keyof typeof german;
export type Language = "en" | "de";
export type LanguageChoice = "system" | Language;

const KEY = "mica:language";

/** Each language in its own words. */
export const LANGUAGES: ReadonlyArray<{ value: Language; name: string }> = [
  { value: "en", name: "English" },
  { value: "de", name: "Deutsch" },
];

/** The languages that the browser asks for, the most wanted first. */
const wanted = ref<readonly string[]>([]);
export const languageChoice = ref<LanguageChoice>("system");

const languageOf = (locale: string) => locale.toLowerCase().split("-")[0];
const isLanguage = (value: unknown): value is Language => LANGUAGES.some((one) => one.value === value);

/** The first language of the browser that the editor has, else English. */
export const language = computed<Language>(() =>
  languageChoice.value === "system" ? wanted.value.map(languageOf).find(isLanguage) ?? "en" : languageChoice.value);

/**
 * The locale for dates, numbers and sorting: the browser's own in this language, such as `de-CH`. For another language,
 * the region stays: a person in Switzerland who reads English has `en-CH`.
 */
export const formatLocale = computed<string | undefined>(() => {
  if (wanted.value.length === 0) return undefined;
  const own = wanted.value.find((locale) => languageOf(locale) === language.value);
  if (own) return own;
  const region = new Intl.Locale(wanted.value[0]!).region;
  return region ? `${language.value}-${region}` : language.value;
});

/** Puts the language on the page. Called once before the app mounts, and at each choice. */
export function applyLanguage(choice: LanguageChoice = kept()): void {
  wanted.value = navigator.languages.length > 0 ? navigator.languages : [navigator.language];
  languageChoice.value = choice;
  document.documentElement.lang = language.value;
}

function kept(): LanguageChoice {
  const value = stored(KEY);
  return isLanguage(value) ? value : "system";
}

export function chooseLanguage(choice: LanguageChoice): void {
  store(KEY, choice === "system" ? null : choice);
  applyLanguage(choice);
}

export type Values = Record<string, string | number>;

/** A text in the editor's language. `{name}` in it takes the value of that name. */
export function t(text: Text, values: Values = {}): string {
  const words: string = language.value === "de" ? german[text] : text;
  return words.replace(/\{(\w+)\}/g, (mark, name: string) => String(values[name] ?? mark));
}

/** One of two texts by a count, which is `{count}` in them. English and German both use the first one for 1 only. */
export function plural(count: number, one: Text, many: Text, values: Values = {}): string {
  return t(count === 1 ? one : many, { count, ...values });
}

/** A label of the model inside a sentence. German keeps the capital letter of a noun. */
export function inSentence(label: string): string {
  return language.value === "de" ? label : label.toLowerCase();
}

/** "a, b and c", or with "or". */
export function listOf(items: string[], type: "conjunction" | "disjunction" = "conjunction"): string {
  const word = type === "conjunction" ? t("and") : t("or");
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${word} ${items.at(-1)}`;
}

/** The order of two names in the editor's language. */
export function byName(a: string, b: string): number {
  return a.localeCompare(b, formatLocale.value);
}
