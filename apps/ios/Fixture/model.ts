/** The content model of the small website that the checks use, and that is the demo in the app. The shop and its people do not exist. */
import { block, collection, defineSite, id, media, number, object, relation, repeater, richText, singleton, text, textarea, url } from "@micacms/core";

export default defineSite({
  label: "Corner Barber",
  blocks: {
    offer: block({
      label: "Offer",
      titleField: "title",
      fields: {
        title: text({ label: "Title", required: true }),
        price: number({ label: "Price", min: 0, unit: "CHF" }),
        photo: media({ label: "Photo", accept: "image", alt: "required" }),
        text: richText({ label: "Text" }),
      },
    }),
  },
  collections: {
    team: collection({
      label: "Team",
      icon: "people",
      labelSingular: "Person",
      sortable: true,
      fields: {
        name: text({ label: "Name", required: true }),
        id: id({ label: "ID", from: "name" }),
        role: text({ label: "Role", required: true, listed: true }),
        photo: media({ label: "Photo", accept: "image", alt: "required" }),
      },
    }),
    pricing: collection({
      label: "Prices",
      labelSingular: "Price list",
      fields: {
        title: text({ label: "Title", required: true }),
        id: id({ label: "ID", from: "title" }),
        items: repeater({
          label: "Groups",
          itemLabel: "title",
          fields: {
            title: text({ label: "Title", required: true }),
            services: repeater({
              label: "Services",
              itemLabel: "name",
              fields: {
                name: text({ label: "Name", required: true }),
                note: text({ label: "Note" }),
                price: number({ label: "Price", required: true, min: 0, unit: "CHF" }),
              },
            }),
          },
        }),
        sheet: media({ label: "The list as a PDF", accept: "document" }),
      },
    }),
  },
  singletons: {
    home: singleton({
      label: "Home page",
      fields: {
        hero: object({
          label: "Top of the page",
          fields: { title: text({ label: "Title", required: true }), tagline: textarea({ label: "Subtitle" }) },
        }),
        about: richText({ label: "About us", toolbar: "full" }),
        story: richText({ label: "Our story", toolbar: "full", blocks: ["offer"] }),
        host: relation({ label: "Welcomes you", collection: "team" }),
      },
    }),
    settings: singleton({
      label: "Settings",
      fields: { contact: object({ label: "Contact", fields: { phone: text({ label: "Phone" }), mapsUrl: url({ label: "Map" }) } }) },
    }),
  },
});
