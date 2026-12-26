/**
 * The messages of the core in German. The core speaks English; a message that is not here stays as it is.
 * Only what a person can cause in the app is here, not what a damaged file causes.
 */
const N = "(.+?)";
const count = (one: string, many: string) => (all: string[]) => (all[2] === "1" ? one : many);
type Text = string | ((all: string[]) => string);

const german = ([
  [/^Order$/, "Reihenfolge"],
  [/^Image$/, "Bild"],
  [/^copy$/, "Kopie"],
  [/^Yes$/, "Ja"],
  [/^No$/, "Nein"],
  [/^What the image shows$/, "Was das Bild zeigt"],
  [/^Still linked from (.+)\. Remove those links first, or publish them together\.$/, "Wird noch verwendet in: $1. Ändere das zuerst."],
  [`^${N} is required\\.$`, "«$1» fehlt noch."],
  [`^${N} needs alt text\\.$`, "«$1» braucht eine Beschreibung für Menschen, die das Bild nicht sehen."],
  [`^${N} needs at least one (?:tag|item|block|value)\\.$`, "«$1» braucht mindestens einen Eintrag."],
  [`^${N} needs at least (\\d+) characters?(?: \\(now (\\d+)\\))?\\.$`, (all) => `«$1» braucht mindestens $2 Zeichen${all[3] ? ", jetzt sind es $3" : ""}.`],
  [`^${N} can have at most (\\d+) characters?(?: \\(now (\\d+)\\))?\\.$`, (all) => `«$1» darf höchstens $2 Zeichen haben${all[3] ? ", jetzt sind es $3" : ""}.`],
  [`^${N} needs at least (\\d+) \\w+\\.$`, count("«$1» braucht mindestens $2 Eintrag.", "«$1» braucht mindestens $2 Einträge.")],
  [`^${N} allows at most (\\d+) \\w+\\.$`, count("«$1» darf höchstens $2 Eintrag haben.", "«$1» darf höchstens $2 Einträge haben.")],
  [`^${N} does not have the expected form\\.$`, "«$1» hat nicht die erwartete Form."],
  [`^${N} must be a number\\.$`, "«$1» muss eine Zahl sein."],
  [`^${N} must be a whole number\\.$`, "«$1» muss eine ganze Zahl sein."],
  [`^${N} must be at least (-?[\\d.]+)\\.$`, "«$1» muss mindestens $2 sein."],
  [`^${N} must be at most (-?[\\d.]+)\\.$`, "«$1» darf höchstens $2 sein."],
  [`^${N} (?:is not a valid date|must be a date \\(YYYY-MM-DD\\)|must be an ISO 8601 timestamp)\\.$`, "«$1» ist kein gültiges Datum."],
  [`^${N} must be on or after (.+)\\.$`, "«$1» darf nicht vor dem $2 sein."],
  [`^${N} must be on or before (.+)\\.$`, "«$1» darf nicht nach dem $2 sein."],
  [`^${N} must be a valid email address\\.$`, "«$1» ist keine gültige E-Mail-Adresse."],
  [`^${N} must be a valid URL\\.$`, "«$1» ist keine gültige Webadresse."],
  [`^${N} must start with http:// or https://\\.$`, "«$1» muss mit http:// oder https:// beginnen."],
  [`^${N} needs a web address that starts with http:// or https://\\.$`, "«$1» braucht eine Webadresse, die mit http:// oder https:// beginnt."],
  [`^${N}: the (?:latitude|longitude) must be (?:a number|between (\\S+) and (\\S+))\\.$`, "«$1» ist kein gültiger Ort."],
  [`^${N} may only contain lowercase letters, numbers and hyphens\\.$`, "«$1» darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten."],
  [`^${N} must be one of: (.+)\\.$`, "«$1» muss einer dieser Werte sein: $2."],
  [`^${N} must be a hex colour such as #1a2b3c\\.$`, "«$1» muss eine Farbe wie #1a2b3c sein."],
  [`^${N} has the tag "(.+)" twice\\.$`, "«$1» hat das Schlagwort «$2» zweimal."],
  [/^The (?:image|file) "(.+)" does not exist\.$/, "Die Datei «$1» gibt es nicht."],
  [/^Links to "(.+)" in (.+), which does not exist\.$/, "Verweist auf «$1» in «$2», das es nicht mehr gibt."],
  [/^"(.+)" is also the (\S+) value of "(.+)"\. Each page needs its own\.$/, "«$1» ist auch der Wert von «$3» ($2). Jede Seite braucht einen eigenen."],
] as Array<[RegExp | string, Text]>).map(([pattern, text]) => [typeof pattern === "string" ? new RegExp(pattern) : pattern, text] as const);

/** A message of the core in the language of the app. */
export function inLanguage(message: string, language: string): string {
  if (language !== "de") return message;
  for (const [pattern, text] of german) {
    const found = pattern.exec(message);
    if (found) return message.replace(pattern, typeof text === "string" ? text : text([...found]));
  }
  return message;
}
