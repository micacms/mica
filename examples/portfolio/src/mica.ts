/**
 * The content model: what the editor shows, what the templates get, and how the files look. Every kind of field is
 * here, with blocks in pages and in texts, and two languages. The build writes it to `content/.mica/schema.json`.
 */
import { block, blocks, boolean, collection, color, date, defineSite, email, id, location, media, number, object, referenceSet, relation, repeater, richText, select, singleton, tags, text, textarea, url } from "@micacms/core";

const image = (label: string, more: { required?: boolean; listed?: boolean } = {}) => media({ label, accept: "image", alt: "required", ...more });
const sections = blocks({ label: "Sections", blocks: ["opening", "imageText", "gallery", "projects", "quote", "steps", "callToAction"], addLabel: "Add a section" });
const link = object({
  label: "Button",
  fields: { label: text({ label: "Words on it", localized: true }), page: relation({ label: "Page", collection: "pages" }) },
});

export const site = defineSite({
  label: "Mira Solberg",
  locales: ["en", "de"],
  defaultLocale: "en",
  groups: [
    { label: "Pages", items: ["home", "pages"] },
    { label: "Content", items: ["projects", "posts", "talks", "people"] },
    { label: "General", items: ["settings"] },
  ],
  blocks: {
    opening: block({
      label: "Opening", icon: "star", titleField: "heading", thumbnailField: "image",
      fields: { heading: text({ label: "Heading", required: true, localized: true }), text: textarea({ label: "Text", rows: 3, localized: true }), image: image("Image"), link },
    }),
    imageText: block({
      label: "Text with an image", icon: "image", titleField: "heading", thumbnailField: "image",
      fields: {
        heading: text({ label: "Heading", localized: true }),
        text: richText({ label: "Text", localized: true }),
        image: image("Image"),
        side: select({ label: "Side of the image", default: "right", options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }] }),
      },
    }),
    gallery: block({
      label: "Gallery", icon: "gallery", titleField: "heading",
      fields: { heading: text({ label: "Heading", localized: true }), images: media({ label: "Images", accept: "image", alt: "required", multiple: true }) },
    }),
    projects: block({
      label: "Selected projects", icon: "columns", titleField: "heading",
      fields: { heading: text({ label: "Heading", localized: true }), projects: relation({ label: "Projects", collection: "projects", multiple: true }) },
    }),
    quote: block({
      label: "Quote", icon: "quote", titleField: "text", summaryFields: ["name"],
      fields: { text: textarea({ label: "Text", rows: 3, required: true, localized: true }), name: text({ label: "Who said it" }) },
    }),
    steps: block({
      label: "Steps", icon: "list", titleField: "heading",
      fields: {
        heading: text({ label: "Heading", localized: true }),
        steps: repeater({ label: "Steps", itemLabel: "title", min: 2, max: 6, fields: { title: text({ label: "Title", required: true, localized: true }), text: textarea({ label: "Text", rows: 2, localized: true }) } }),
      },
    }),
    callToAction: block({
      label: "Invitation", icon: "button", titleField: "heading",
      fields: { heading: text({ label: "Heading", required: true, localized: true }), text: textarea({ label: "Text", rows: 2, localized: true }), link },
    }),
  },
  collections: {
    projects: collection({
      label: "Projects", icon: "gallery", labelSingular: "Project", sortable: true, url: "/{locale}/projects/{id}",
      fields: {
        title: text({ label: "Title", required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        cover: image("Cover", { required: true }),
        summary: textarea({ label: "Summary", description: "One or two sentences for the overview.", rows: 3, maxLength: 200, localized: true }),
        kind: select({ label: "Kind", required: true, listed: true, options: [
          { value: "poster", label: "Poster" }, { value: "book", label: "Book" }, { value: "identity", label: "Identity" }, { value: "mural", label: "Mural" },
        ] }),
        year: number({ label: "Year", integer: true, listed: true }),
        // An item of the reference data below: a list of the website, which nobody edits in Mica.
        technique: relation({ label: "Technique", collection: "techniques", listed: "optional" }),
        tags: tags({ label: "Tags", max: 6, listed: "optional", suggestions: ["screen print", "ink", "music", "nature", "city"] }),
        colour: color({ label: "Accent colour", description: "The page of the project uses it.", presets: ["#1f3a5f", "#d9572b", "#2f6b4f", "#e0a526", "#7a3b69"] }),
        people: relation({ label: "Made with", collection: "people", multiple: true, listed: "optional" }),
        link: url({ label: "Website of the project" }),
        story: richText({ label: "The story", toolbar: "full", blocks: ["quote", "gallery"], localized: true }),
        gallery: media({ label: "Gallery", accept: "image", alt: "required", multiple: true, max: 40 }),
      },
    }),
    posts: collection({
      label: "Journal", icon: "news", labelSingular: "Post", defaultSort: { field: "date", direction: "desc" }, url: "/{locale}/journal/{id}",
      fields: {
        title: text({ label: "Title", required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        date: date({ label: "Date", required: true, listed: true }),
        topic: select({ label: "Topic", listed: true, options: [{ value: "studio", label: "Atelier" }, { value: "technique", label: "Technique" }, { value: "travel", label: "On the road" }] }),
        cover: image("Cover"),
        place: location({ label: "Place on the map" }),
        text: richText({ label: "Text", toolbar: "full", blocks: ["quote", "gallery", "projects"], localized: true }),
        related: relation({ label: "Projects in it", collection: "projects", multiple: true, listed: "optional" }),
      },
    }),
    talks: collection({
      label: "Talks and workshops", icon: "ticket", labelSingular: "Date", defaultSort: { field: "start", direction: "desc" }, url: "/{locale}/talks/{id}",
      fields: {
        title: text({ label: "Title", required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        start: date({ label: "Start", includeTime: true, required: true, listed: true }),
        venue: text({ label: "Venue", listed: true }),
        place: location({ label: "Place on the map" }),
        seats: number({ label: "Seats", integer: true, min: 0 }),
        price: number({ label: "Price", min: 0, unit: "CHF" }),
        text: richText({ label: "Text", localized: true }),
        tickets: url({ label: "Tickets" }),
        slides: media({ label: "Slides", accept: "document" }),
      },
    }),
    people: collection({
      label: "People", icon: "people", labelSingular: "Person",
      fields: {
        name: text({ label: "Name", required: true }),
        id: id({ label: "ID", from: "name" }),
        role: text({ label: "What they do", listed: true, localized: true }),
        portrait: image("Portrait"),
        website: url({ label: "Website" }),
      },
    }),
    pages: collection({
      label: "Pages", icon: "file", labelSingular: "Page", sortable: true, url: "/{locale}/{id}",
      fields: {
        title: text({ label: "Title", required: true, localized: true }),
        id: id({ label: "ID", from: "title" }),
        intro: textarea({ label: "Introduction", rows: 3, localized: true }),
        sections,
      },
    }),
  },
  singletons: {
    home: singleton({
      label: "Home page", icon: "home", url: "/{locale}",
      fields: {
        sections,
        search: object({
          label: "In a search engine", collapsible: true, collapsed: true,
          fields: { title: text({ label: "Title", maxLength: 60, localized: true }), description: textarea({ label: "Description", rows: 3, maxLength: 160, localized: true }) },
        }),
      },
    }),
    settings: singleton({
      label: "Contact and menu", icon: "mail",
      fields: {
        name: text({ label: "Name", required: true, group: "About you" }),
        job: text({ label: "What you do", localized: true, group: "About you" }),
        portrait: { ...image("Portrait"), group: "About you" },
        email: email({ label: "Email", required: true, group: "Contact" }),
        phone: text({ label: "Phone", group: "Contact" }),
        studio: location({ label: "Studio", group: "Contact" }),
        open: boolean({ label: "Takes new work", group: "Contact" }),
        colour: color({ label: "Colour of the website" }),
        menu: repeater({ label: "Menu", itemLabel: "label", max: 6, fields: { label: text({ label: "Words in the menu", required: true, localized: true }), page: relation({ label: "Page", collection: "pages" }) } }),
        social: repeater({ label: "Elsewhere", itemLabel: "label", fields: { label: text({ label: "Name", required: true }), url: url({ label: "Address", required: true }) } }),
      },
    }),
  },
  references: { techniques: referenceSet({ label: "Techniques", file: "src/reference/techniques.json", title: "en" }) },
});
