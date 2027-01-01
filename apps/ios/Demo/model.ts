/**
 * The demo in the app: the website of an illustrator who does not exist. It has each kind of field, blocks in pages and
 * in texts, and two languages. `scripts/bundle.sh` writes the model two times, with English and with German labels.
 */
import { block, blocks, boolean, collection, color, date, defineSite, email, id, location, media, number, object, relation, repeater, richText, select, singleton, tags, text, textarea, url } from "@micacms/core";

declare const LANGUAGE: "en" | "de";
const t = (en: string, de: string) => (LANGUAGE === "de" ? de : en);

const image = (label: string, more: { required?: boolean; listed?: boolean } = {}) => media({ label, accept: "image", alt: "required", ...more });
const sections = blocks({ label: t("Sections", "Abschnitte"), blocks: ["opening", "imageText", "gallery", "projects", "quote", "steps", "callToAction"], addLabel: t("Add a section", "Abschnitt hinzufügen") });
const link = object({
  label: t("Button", "Knopf"),
  fields: { label: text({ label: t("Words on it", "Text darauf"), localized: true }), page: relation({ label: t("Page", "Seite"), collection: "pages" }) },
});

export default defineSite({
  label: "Mira Solberg",
  locales: (LANGUAGE === "de" ? ["de", "en"] : ["en", "de"]) as ["en", "de"],
  defaultLocale: LANGUAGE,
  groups: [
    { label: t("Pages", "Seiten"), items: ["home", "pages"] },
    { label: t("Content", "Inhalt"), items: ["projects", "posts", "talks", "people"] },
    { label: t("General", "Allgemein"), items: ["settings"] },
  ],
  blocks: {
    opening: block({
      label: t("Opening", "Einstieg"), icon: "star", titleField: "heading", thumbnailField: "image",
      fields: { heading: text({ label: t("Heading", "Überschrift"), required: true, localized: true }), text: textarea({ label: "Text", rows: 3, localized: true }), image: image(t("Image", "Bild")), link },
    }),
    imageText: block({
      label: t("Text with an image", "Text mit Bild"), icon: "image", titleField: "heading", thumbnailField: "image",
      fields: {
        heading: text({ label: t("Heading", "Überschrift"), localized: true }),
        text: richText({ label: "Text", localized: true }),
        image: image(t("Image", "Bild")),
        side: select({ label: t("Side of the image", "Seite des Bilds"), default: "right", options: [{ value: "left", label: t("Left", "Links") }, { value: "right", label: t("Right", "Rechts") }] }),
      },
    }),
    gallery: block({
      label: t("Gallery", "Galerie"), icon: "gallery", titleField: "heading",
      fields: { heading: text({ label: t("Heading", "Überschrift"), localized: true }), images: media({ label: t("Images", "Bilder"), accept: "image", alt: "required", multiple: true }) },
    }),
    projects: block({
      label: t("Selected projects", "Ausgewählte Projekte"), icon: "columns", titleField: "heading",
      fields: { heading: text({ label: t("Heading", "Überschrift"), localized: true }), projects: relation({ label: t("Projects", "Projekte"), collection: "projects", multiple: true }) },
    }),
    quote: block({
      label: t("Quote", "Zitat"), icon: "quote", titleField: "text", summaryFields: ["name"],
      fields: { text: textarea({ label: "Text", rows: 3, required: true, localized: true }), name: text({ label: t("Who said it", "Wer es gesagt hat") }) },
    }),
    steps: block({
      label: t("Steps", "Schritte"), icon: "list", titleField: "heading",
      fields: {
        heading: text({ label: t("Heading", "Überschrift"), localized: true }),
        steps: repeater({ label: t("Steps", "Schritte"), itemLabel: "title", min: 2, max: 6, fields: { title: text({ label: t("Title", "Titel"), required: true, localized: true }), text: textarea({ label: "Text", rows: 2, localized: true }) } }),
      },
    }),
    callToAction: block({
      label: t("Invitation", "Einladung"), icon: "button", titleField: "heading",
      fields: { heading: text({ label: t("Heading", "Überschrift"), required: true, localized: true }), text: textarea({ label: "Text", rows: 2, localized: true }), link },
    }),
  },
  collections: {
    projects: collection({
      label: t("Projects", "Projekte"), icon: "gallery", labelSingular: t("Project", "Projekt"), sortable: true, url: "/{locale}/projects/{id}",
      fields: {
        title: text({ label: t("Title", "Titel"), required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        cover: image(t("Cover", "Titelbild"), { required: true }),
        summary: textarea({ label: t("Summary", "Zusammenfassung"), description: t("One or two sentences for the overview.", "Ein bis zwei Sätze für die Übersicht."), rows: 3, maxLength: 200, localized: true }),
        kind: select({ label: t("Kind", "Art"), required: true, listed: true, options: [
          { value: "poster", label: t("Poster", "Plakat") }, { value: "book", label: t("Book", "Buch") }, { value: "identity", label: t("Identity", "Erscheinungsbild") }, { value: "mural", label: t("Mural", "Wandbild") },
        ] }),
        year: number({ label: t("Year", "Jahr"), integer: true, listed: true }),
        featured: boolean({ label: t("On the home page", "Auf der Startseite"), listed: "optional" }),
        tags: tags({ label: t("Tags", "Schlagwörter"), max: 6, listed: "optional", suggestions: ["screen print", "ink", "music", "nature", "city"] }),
        colour: color({ label: t("Accent colour", "Akzentfarbe"), description: t("The page of the project uses it.", "Die Seite des Projekts verwendet sie."), presets: ["#1f3a5f", "#d9572b", "#2f6b4f", "#e0a526", "#7a3b69"] }),
        people: relation({ label: t("Made with", "Entstanden mit"), collection: "people", multiple: true, listed: "optional" }),
        link: url({ label: t("Website of the project", "Website des Projekts") }),
        story: richText({ label: t("The story", "Die Geschichte"), toolbar: "full", blocks: ["quote", "gallery"], localized: true }),
        gallery: media({ label: t("Gallery", "Galerie"), accept: "image", alt: "required", multiple: true, max: 40 }),
      },
    }),
    posts: collection({
      label: t("Journal", "Journal"), icon: "news", labelSingular: t("Post", "Beitrag"), defaultSort: { field: "date", direction: "desc" }, url: "/{locale}/journal/{id}",
      fields: {
        title: text({ label: t("Title", "Titel"), required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        date: date({ label: t("Date", "Datum"), required: true, listed: true }),
        topic: select({ label: t("Topic", "Thema"), listed: true, options: [{ value: "studio", label: "Atelier" }, { value: "technique", label: t("Technique", "Technik") }, { value: "travel", label: t("On the road", "Unterwegs") }] }),
        cover: image(t("Cover", "Titelbild")),
        place: location({ label: t("Place on the map", "Ort auf der Karte") }),
        text: richText({ label: "Text", toolbar: "full", blocks: ["quote", "gallery", "projects"], localized: true }),
        related: relation({ label: t("Projects in it", "Projekte darin"), collection: "projects", multiple: true, listed: "optional" }),
      },
    }),
    talks: collection({
      label: t("Talks and workshops", "Vorträge und Workshops"), icon: "ticket", labelSingular: t("Date", "Termin"), defaultSort: { field: "start", direction: "desc" }, url: "/{locale}/talks/{id}",
      fields: {
        title: text({ label: t("Title", "Titel"), required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        start: date({ label: t("Start", "Beginn"), includeTime: true, required: true, listed: true }),
        venue: text({ label: t("Venue", "Ort"), listed: true }),
        place: location({ label: t("Place on the map", "Ort auf der Karte") }),
        seats: number({ label: t("Seats", "Plätze"), integer: true, min: 0 }),
        price: number({ label: t("Price", "Preis"), min: 0, unit: "CHF" }),
        text: richText({ label: "Text", localized: true }),
        tickets: url({ label: "Tickets" }),
        slides: media({ label: t("Slides", "Folien"), accept: "document" }),
      },
    }),
    people: collection({
      label: t("People", "Menschen"), icon: "people", labelSingular: "Person",
      fields: {
        name: text({ label: "Name", required: true }),
        id: id({ label: "ID", from: "name" }),
        role: text({ label: t("What they do", "Was sie tun"), listed: true, localized: true }),
        portrait: image(t("Portrait", "Porträt")),
        website: url({ label: "Website" }),
      },
    }),
    pages: collection({
      label: t("Pages", "Seiten"), icon: "file", labelSingular: t("Page", "Seite"), sortable: true, url: "/{locale}/{id}",
      fields: {
        title: text({ label: t("Title", "Titel"), required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        intro: textarea({ label: t("Introduction", "Einleitung"), rows: 3, localized: true }),
        sections,
      },
    }),
  },
  singletons: {
    home: singleton({
      label: t("Home page", "Startseite"), icon: "home", url: "/{locale}",
      fields: {
        sections,
        search: object({
          label: t("In a search engine", "In der Suchmaschine"), collapsible: true, collapsed: true,
          fields: { title: text({ label: t("Title", "Titel"), maxLength: 60, localized: true }), description: textarea({ label: t("Description", "Beschreibung"), rows: 3, maxLength: 160, localized: true }) },
        }),
      },
    }),
    settings: singleton({
      label: t("Contact and menu", "Kontakt und Menü"), icon: "mail",
      fields: {
        name: text({ label: "Name", required: true, group: t("About you", "Über dich") }),
        job: text({ label: t("What you do", "Was du tust"), localized: true, group: t("About you", "Über dich") }),
        portrait: { ...image(t("Portrait", "Porträt")), group: t("About you", "Über dich") },
        email: email({ label: t("Email", "E-Mail"), required: true, group: t("Contact", "Kontakt") }),
        phone: text({ label: t("Phone", "Telefon"), group: t("Contact", "Kontakt") }),
        studio: location({ label: t("Studio", "Atelier"), group: t("Contact", "Kontakt") }),
        open: boolean({ label: t("Takes new work", "Nimmt neue Aufträge an"), group: t("Contact", "Kontakt") }),
        colour: color({ label: t("Colour of the website", "Farbe der Website") }),
        menu: repeater({ label: t("Menu", "Menü"), itemLabel: "label", max: 6, fields: { label: text({ label: t("Words in the menu", "Text im Menü"), required: true, localized: true }), page: relation({ label: t("Page", "Seite"), collection: "pages" }) } }),
        social: repeater({ label: t("Elsewhere", "Anderswo"), itemLabel: "label", fields: { label: text({ label: "Name", required: true }), url: url({ label: t("Address", "Adresse"), required: true }) } }),
      },
    }),
  },
});
