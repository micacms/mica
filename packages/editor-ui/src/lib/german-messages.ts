/**
 * The messages of the core, the server and the spell check in German. They come in English; a message that is not here
 * stays as it is. Only what an editor can cause or wait for is here, not what a damaged file or a wrong setup causes.
 * Nothing here needs a browser.
 */

type German = string | ((parts: string[]) => string);

/** The name of the field, at the start of a message of the core. */
const FIELD = "(.+?)";
const count = (one: string, many: string) => (parts: string[]) => (parts[2] === "1" ? one : many);

/** The preview of the local editor says these to a developer. */
const HOW_TO_START = "Start the editor with mica start --preview, or run astro dev beside it\\.";
const HOW_TO_START_GERMAN = "Starte den Editor mit mica start --preview, oder lass astro dev daneben laufen.";
const UNCONFIRMED = "Mica cannot confirm this address: .+ this can be another website\\.";
const UNCONFIRMED_GERMAN =
  "Mica kann diese Adresse nicht bestätigen: Ist der Port besetzt, nimmt Astro einen anderen, und nur micaPreview() in astro.config sagt Mica, welchen. Ohne das kann es eine andere Website sein.";

/** Labels that the server or the core gives, and names of file types. */
const LABELS: Array<[string, string]> = [
  ["^(.+): order$", "$1: Reihenfolge"],
  ["^Media$", "Medien"],
  ["^Images$", "Bilder"],
  ["^PDF documents$", "PDF-Dokumente"],
  ["^GPX tracks$", "GPX-Tracks"],
  ["^KML files$", "KML-Dateien"],
  ["^GeoJSON files$", "GeoJSON-Dateien"],
  ["^ZIP archives$", "ZIP-Archive"],
  ["^CSV tables$", "CSV-Tabellen"],
  ["^Add to the dictionary$", "Ins Wörterbuch aufnehmen"],
];

const MESSAGES: Array<[string, German]> = [
  // The rules of the fields
  [`^${FIELD} is required\\.$`, "«$1» fehlt noch."],
  [`^${FIELD} needs alt text\\.$`, "«$1» braucht eine Beschreibung für Menschen, die das Bild nicht sehen."],
  [`^${FIELD} needs at least one (?:tag|item|block|value)\\.$`, "«$1» braucht mindestens einen Eintrag."],
  [`^${FIELD} needs at least (\\d+) characters?(?: \\(now (\\d+)\\))?\\.$`, (parts) => `«$1» braucht mindestens $2 Zeichen${parts[3] ? ", jetzt sind es $3" : ""}.`],
  [`^${FIELD} can have at most (\\d+) characters?(?: \\(now (\\d+)\\))?\\.$`, (parts) => `«$1» darf höchstens $2 Zeichen haben${parts[3] ? ", jetzt sind es $3" : ""}.`],
  [`^${FIELD} needs at least (\\d+) \\w+\\.$`, count("«$1» braucht mindestens $2 Eintrag.", "«$1» braucht mindestens $2 Einträge.")],
  [`^${FIELD} allows at most (\\d+) \\w+\\.$`, count("«$1» darf höchstens $2 Eintrag haben.", "«$1» darf höchstens $2 Einträge haben.")],
  [`^${FIELD} does not have the expected form\\.$`, "«$1» hat nicht die erwartete Form."],
  [`^${FIELD} must be a number\\.$`, "«$1» muss eine Zahl sein."],
  [`^${FIELD} must be a whole number\\.$`, "«$1» muss eine ganze Zahl sein."],
  [`^${FIELD} must be at least (-?[\\d.]+)\\.$`, "«$1» muss mindestens $2 sein."],
  [`^${FIELD} must be at most (-?[\\d.]+)\\.$`, "«$1» darf höchstens $2 sein."],
  [`^${FIELD} (?:is not a valid date|must be a date \\(YYYY-MM-DD\\)|must be an ISO 8601 timestamp)\\.$`, "«$1» ist kein gültiges Datum."],
  [`^${FIELD} must be on or after (.+)\\.$`, "«$1» darf nicht vor dem $2 sein."],
  [`^${FIELD} must be on or before (.+)\\.$`, "«$1» darf nicht nach dem $2 sein."],
  [`^${FIELD} must be a valid email address\\.$`, "«$1» ist keine gültige E-Mail-Adresse."],
  [`^${FIELD} must be a valid URL\\.$`, "«$1» ist keine gültige Webadresse."],
  [`^${FIELD} must start with http:// or https://\\.$`, "«$1» muss mit http:// oder https:// beginnen."],
  [`^${FIELD} needs a web address that starts with http:// or https://\\.$`, "«$1» braucht eine Webadresse, die mit http:// oder https:// beginnt."],
  [`^${FIELD}: the (?:latitude|longitude) must be (?:a number|between (\\S+) and (\\S+))\\.$`, "«$1» ist kein gültiger Ort."],
  [`^${FIELD}: the zoom must be (?:a number|between (\\S+) and (\\S+))\\.$`, (parts) => (parts[2] ? "«$1»: Der Zoom muss zwischen $2 und $3 liegen." : "«$1»: Der Zoom muss eine Zahl sein.")],
  [`^${FIELD} may only contain lowercase letters, numbers and hyphens\\.$`, "«$1» darf nur Kleinbuchstaben, Zahlen und Bindestriche enthalten."],
  [`^${FIELD} must be one of: (.+)\\.$`, "«$1» muss einer dieser Werte sein: $2."],
  [`^${FIELD} must be a hex colour such as #1a2b3c\\.$`, "«$1» muss eine Farbe wie #1a2b3c sein."],
  [`^${FIELD} has the tag "(.+)" twice\\.$`, "«$1» hat das Stichwort «$2» zweimal."],
  [`^${FIELD}: a tag cannot be empty\\.$`, "«$1»: Ein Stichwort darf nicht leer sein."],
  [`^${FIELD}: the block "(.+)" is not permitted here\\. Permitted: (.*)\\.$`, "«$1»: Der Baustein «$2» ist hier nicht erlaubt. Erlaubt sind: $3."],

  // Links between entries and files
  ['^The (?:image|file) "(.+)" does not exist\\.$', "Die Datei «$1» gibt es nicht."],
  ['^Links to "(.+)" in (.+), which does not exist\\.$', "Verweist auf «$1» in «$2», das es nicht mehr gibt."],
  ['^"(.+)" is also the (\\S+) value of "(.+)"\\. Each page needs its own\\.$', "«$1» ist auch der Wert von «$3» ($2). Jede Seite braucht einen eigenen."],
  ["^Still linked from (.+)\\. Remove those links first, or publish them together\\.$", "Wird noch verwendet in: $1. Ändere das zuerst, oder veröffentliche es zusammen."],
  ['^The ID changes from "(.+)" to "(.+)", and (.+) still link to "(.+)"\\. Change those links first, or publish them together\\.$', "Die ID wechselt von «$1» zu «$2», aber noch immer verweist etwas auf «$1»: $3. Ändere das zuerst, oder veröffentliche es zusammen."],
  ['^"(.+)" is still used by (.+)\\. Remove it there first\\.$', "«$1» wird noch verwendet in: $2. Entferne es zuerst dort."],

  // Saving
  ["^This entry no longer exists\\.$", "Diesen Eintrag gibt es nicht mehr."],
  ["^An entry needs a title or an ID before it can be saved\\.$", "Ein Eintrag braucht einen Titel oder eine ID, bevor er sich speichern lässt."],
  ['^"(.+)" cannot be turned into an ID\\. Use letters and numbers\\.$', "Aus «$1» lässt sich keine ID machen. Verwende Buchstaben und Zahlen."],
  ["^This content changed after you opened it\\. Reload to see the current version\\.$", "Das hat sich geändert, seit du es geöffnet hast. Lade die Seite neu, um den jetzigen Stand zu sehen."],
  ["^Someone changed this order after you opened it\\. Reload to see the current order\\.$", "Jemand hat die Reihenfolge geändert, seit du sie geöffnet hast. Lade die Seite neu, um die jetzige zu sehen."],
  ["^An entry or page that links here changed while you saved\\. Save again\\.$", "Ein Eintrag oder eine Seite mit einem Link hierher hat sich beim Speichern geändert. Speichere nochmals."],
  ["^The content model changed, and this Mica cannot read it\\. Restart or upgrade Mica\\.$", "Das Inhaltsmodell hat sich geändert, und dieses Mica kann es nicht lesen. Mica braucht einen Neustart oder ein Update."],
  ["^Mica cannot save, because its disk is full\\. Ask the person who runs Mica to make space\\.$", "Mica kann nicht speichern, weil der Speicherplatz voll ist. Bitte die Person, die Mica betreibt, Platz zu machen."],
  ["^Mica cannot write its files: the disk is read-only, or Mica has no right to write there\\. Ask the person who runs Mica to check its data folder\\.$", "Mica kann seine Dateien nicht schreiben. Bitte die Person, die Mica betreibt, den Datenordner zu prüfen."],
  ["^The request is too large\\.$", "Das ist zu gross zum Speichern."],
  ["^Too many requests\\. Please slow down\\.$", "Das waren zu viele Anfragen. Warte einen Moment."],
  ["^Something went wrong\\. Please try again\\.$", "Etwas ist schiefgelaufen. Versuche es nochmals."],
  ["^(?:Authentication required|Your session has expired\\. Please sign in again)\\.$", "Deine Sitzung ist abgelaufen. Melde dich wieder an."],
  ["^You no longer have access to this site\\.$", "Du hast keinen Zugriff mehr auf diese Website."],
  ["^You do not have access to this resource\\.$", "Darauf hast du keinen Zugriff."],
  ["^Invalid or missing CSRF token\\. Reload the page and retry\\.$", "Diese Seite ist veraltet. Lade sie neu und versuche es nochmals."],

  // Files
  ["^The file is empty\\.$", "Die Datei ist leer."],
  ["^The file is larger than the limit of (.+)\\.$", "Die Datei ist grösser als $1."],
  ["^The file is (.+)\\. The limit is (.+)\\.$", "Die Datei hat $1. Erlaubt sind höchstens $2."],
  ["^This file type is not supported\\.$", "Diese Art von Datei kann Mica nicht speichern."],
  ["^This field takes (.+)\\. This file is .+\\.$", (parts) => `Dieses Feld nimmt nur: ${typesOf(parts[1]!)}.`],
  ["^Mica does not keep videos: they make the website's files large\\. Put the video on a video service, and link to it\\.$", "Mica speichert keine Videos, weil sie die Website gross machen. Stell das Video auf einen Videodienst und verlinke es."],
  ["^Mica does not accept SVG files, because they can contain scripts\\. Use PNG or WebP instead\\.$", "Mica nimmt keine SVG-Dateien, weil sie Skripte enthalten können. Nimm stattdessen PNG oder WebP."],
  ["^Mica has only a placeholder for this file, because the file itself was not downloaded\\. Tell the person who runs Mica\\.$", "Mica hat für diese Datei nur einen Platzhalter, weil sie nicht heruntergeladen wurde. Sag es der Person, die Mica betreibt."],
  ["^Mica cannot replace a file of this type\\.$", "Diese Art von Datei kann Mica nicht ersetzen."],
  ['^(?:No such file|There is no file "(.+)")\\.$', (parts) => (parts[1] ? "Die Datei «$1» gibt es nicht." : "Diese Datei gibt es nicht.")],
  ["^The file was moved or deleted at the same time\\. Load the page again, then replace it\\.$", "Die Datei wurde gleichzeitig verschoben oder gelöscht. Lade die Seite neu und ersetze sie dann."],
  ["^An entry or page that uses this file changed at the same time\\. Try again\\.$", "Ein Eintrag oder eine Seite mit dieser Datei hat sich gleichzeitig geändert. Versuche es nochmals."],
  ["^Mica cannot change the path of this file in each text that uses it\\. Change the text first\\.$", "Mica kann den Pfad dieser Datei nicht in jedem Text anpassen, der sie verwendet. Ändere zuerst den Text."],
  ['^Mica cannot move files into "(.+)", because its name has one of the characters # \\? %\\.$', "Mica kann keine Dateien nach «$1» verschieben, weil im Namen eines der Zeichen # ? % steht."],
  ['^"(.+)" cannot be the name of a new folder\\. Use letters without accents, digits and hyphens\\.$', "«$1» geht nicht als Name eines neuen Ordners. Verwende Buchstaben ohne Akzente, Ziffern und Bindestriche."],
  ["^Mica changes at most (.+) files at once\\.$", "Mica ändert höchstens $1 Dateien auf einmal."],
  ["^Mica cannot read (.+), so it cannot tell whether these files are used\\.$", "Mica kann $1 nicht lesen und weiss darum nicht, ob diese Dateien verwendet werden."],

  // Publish
  ["^Say what changed before you publish\\.$", "Sag, was sich geändert hat, bevor du veröffentlichst."],
  ["^Choose at least one change to publish\\.$", "Wähle mindestens eine Änderung zum Veröffentlichen."],
  ["^Some of these changes were edited after you reviewed them\\. Review them again, then publish\\.$", "Einige dieser Änderungen wurden bearbeitet, seit du sie geprüft hast. Prüfe sie nochmals und veröffentliche dann."],
  ["^Some of these changes were edited after you reviewed them\\. Review them again, then discard\\.$", "Einige dieser Änderungen wurden bearbeitet, seit du sie geprüft hast. Prüfe sie nochmals und verwirf sie dann."],
  ["^The content model changed just now\\. Review the changes again, then publish\\.$", "Das Inhaltsmodell hat sich gerade geändert. Prüfe die Änderungen nochmals und veröffentliche dann."],
  ["^The pending changes cannot be published until they are valid: (.+)\\.$", "Die Änderungen lassen sich erst veröffentlichen, wenn alles stimmt: $1."],
  ["^There is nothing to send to the website yet\\.$", "Es gibt noch nichts, was an die Website gehen könnte."],
  ["^Some entries were changed on the website while you edited them\\.$", "Einige Einträge wurden auf der Website geändert, während du daran gearbeitet hast."],
  ["^Publishing from local mode is disabled \\(MICA_LOCAL_PUBLISH=false\\)\\.$", "Veröffentlichen ist hier ausgeschaltet (MICA_LOCAL_PUBLISH=false)."],
  ["^Mica could not compare this change\\.$", "Mica konnte diese Änderung nicht vergleichen."],

  // The preview
  ["^The preview waits for Mica's copy of the website\\.$", "Die Vorschau wartet auf die Kopie der Website."],
  ["^The preview waits for the templates of the website\\.$", "Die Vorschau wartet auf die Vorlagen der Website."],
  ["^Mica has no templates for the preview yet\\. The CI of the website pushes them with `mica preview push`\\. Tell the person who runs Mica\\.$", "Mica hat noch keine Vorlagen für die Vorschau. Die CI der Website bringt sie mit `mica preview push`. Sag es der Person, die Mica betreibt."],
  ["^The preview starts the website\\.$", "Die Vorschau startet die Website."],
  [`^The website's dev server is starting\\.(?: (${UNCONFIRMED}))?$`, (parts) => `Der Entwicklungsserver der Website startet.${parts[1] ? ` ${UNCONFIRMED_GERMAN}` : ""}`],
  [`^The website's dev server stopped\\.(?: It ended with (?:exit code )?(\\w+)\\.)? ${HOW_TO_START}$`, (parts) => `Der Entwicklungsserver der Website läuft nicht mehr${parts[1] ? ` (${parts[1]})` : ""}. ${HOW_TO_START_GERMAN}`],
  [`^No dev server runs for this content\\. ${HOW_TO_START}$`, `Für diese Inhalte läuft kein Entwicklungsserver. ${HOW_TO_START_GERMAN}`],
  [`^${UNCONFIRMED}$`, UNCONFIRMED_GERMAN],
  ["^The preview is starting\\. It shows in a moment\\.$", "Die Vorschau startet. Sie ist gleich da."],
  ["^The preview failed\\. Tell the person who runs Mica\\.$", "Die Vorschau ist ausgefallen. Sag es der Person, die Mica betreibt."],
  ["^The preview does not answer\\. Tell the person who runs Mica\\.$", "Die Vorschau antwortet nicht. Sag es der Person, die Mica betreibt."],
  ["^This Mica has no preview\\. The person who runs Mica can add it\\.$", "Dieses Mica hat keine Vorschau. Die Person, die Mica betreibt, kann sie einrichten."],

  // The spell check
  ["^This word is not in the dictionary\\.$", "Dieses Wort steht nicht im Wörterbuch."],
];

const german = [...LABELS, ...MESSAGES].map(([pattern, text]) => [new RegExp(pattern), text] as const);

/** "Images, PDF documents or GPX tracks", each in German. */
const typesOf = (list: string): string => list.split(/, | or /).map(messageInGerman).join(", ");

export function messageInGerman(message: string): string {
  for (const [pattern, text] of german) {
    const parts = pattern.exec(message);
    if (parts) return message.replace(pattern, typeof text === "string" ? text : text([...parts]));
  }
  return message;
}
