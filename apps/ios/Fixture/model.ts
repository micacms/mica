/** The content model of the small website that scripts/check.sh uses. The shop and its people do not exist. */
import { collection, defineSite, id, media, number, object, relation, repeater, richText, singleton, text, textarea, url } from "@micacms/core";

export default defineSite({
  label: "Corner Barber",
  collections: {
    team: collection({
      label: "Team",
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
        host: relation({ label: "Welcomes you", collection: "team" }),
      },
    }),
    settings: singleton({
      label: "Settings",
      fields: { contact: object({ label: "Contact", fields: { phone: text({ label: "Phone" }), mapsUrl: url({ label: "Map" }) } }) },
    }),
  },
});
