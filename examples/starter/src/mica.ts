/**
 * The content model. Mica builds the editor's forms from it, checks every save
 * against it, and gives the pages their types. Change it here, and the build
 * writes `content/.mica/schema.json` for Mica to read: commit that file too.
 */

import { block, blocks, collection, date, defineSite, id, media, richText, select, singleton, tags, text, textarea } from "@micacms/core";

// The parts of a page. Editors choose them and their order; src/components/Sections.astro shows them.
const sections = blocks({ label: "Sections", blocks: ["imageText", "quote", "latestPosts"], addLabel: "Add a section" });

export const site = defineSite({
  root: "./content",
  label: "My site",
  groups: [
    { label: "Pages", items: ["home", "pages"] },
    { label: "Content", items: ["posts"] },
    { label: "General", items: ["site"] },
  ],
  blocks: {
    imageText: block({
      label: "Text with an image",
      icon: "image",
      titleField: "heading",
      thumbnailField: "image",
      fields: {
        heading: text({ label: "Heading", required: true }),
        text: richText({ label: "Text" }),
        image: media({ label: "Image", accept: "image", alt: "required" }),
        side: select({
          label: "Side of the image",
          default: "right",
          options: [
            { value: "left", label: "Left" },
            { value: "right", label: "Right" },
          ],
        }),
      },
    }),
    quote: block({
      label: "Quote",
      icon: "quote",
      titleField: "text",
      fields: {
        text: textarea({ label: "Words", rows: 3, required: true }),
        name: text({ label: "Name" }),
      },
    }),
    latestPosts: block({
      label: "Latest posts",
      icon: "news",
      titleField: "heading",
      fields: { heading: text({ label: "Heading", required: true }) },
    }),
  },
  collections: {
    pages: collection({
      label: "Pages",
      labelSingular: "Page",
      icon: "file",
      // The address of a page: the live preview shows it beside the form.
      url: "/{id}",
      // Editors drag the pages into the order of the website's menu.
      sortable: true,
      fields: {
        title: text({ label: "Title", required: true, maxLength: 60 }),
        id: id({ label: "ID", from: "title" }),
        intro: textarea({ label: "Introduction", rows: 3 }),
        sections,
      },
    }),
    posts: collection({
      label: "Posts",
      labelSingular: "Post",
      icon: "news",
      url: "/posts/{id}",
      defaultSort: { field: "publishDate", direction: "desc" },
      fields: {
        title: text({ label: "Title", required: true, maxLength: 120, listed: true }),
        id: id({ label: "ID", from: "title" }),
        publishDate: date({ label: "Date", required: true, listed: true, width: "half" }),
        tags: tags({ label: "Tags", width: "half" }),
        cover: media({ label: "Cover image", accept: "image", alt: "required" }),
        excerpt: textarea({ label: "Teaser", rows: 3, maxLength: 300 }),
        body: richText({ label: "Text", toolbar: "full", blocks: ["quote"] }),
      },
    }),
  },
  singletons: {
    home: singleton({
      label: "Home page",
      icon: "home",
      url: "/",
      fields: {
        heading: text({ label: "Heading", required: true }),
        intro: textarea({ label: "Introduction", rows: 3 }),
        image: media({ label: "Image", accept: "image", alt: "required" }),
        sections,
      },
    }),
    site: singleton({
      label: "Website",
      icon: "settings",
      fields: {
        title: text({ label: "Site name", required: true }),
        description: textarea({ label: "Description", description: "Search engines show it.", rows: 2, maxLength: 160 }),
        footer: text({ label: "Last line of each page" }),
      },
    }),
  },
});
