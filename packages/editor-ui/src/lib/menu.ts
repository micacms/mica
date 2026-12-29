/** The content in the editor's menu: by the groups of the model, else the collections and then the singletons. */

import type { RouteLocationRaw } from "vue-router";

import type { Schema } from "@/api";
import { t } from "@/lib/language";

type Icon = Schema["collections"][number]["icon"];

export interface MenuItem {
  name: string;
  label: string;
  kind: "collection" | "singleton";
  icon: Icon;
  to: RouteLocationRaw;
}

export interface MenuSection {
  heading: string;
  items: MenuItem[];
  /** The media library is the last item. With groups of the model, it is above them. */
  media: boolean;
}

export function menuSections(schema: Pick<Schema, "collections" | "singletons" | "groups"> | null): MenuSection[] {
  if (!schema) return [];
  const collections = schema.collections.map(({ name, label, icon }): MenuItem => ({ name, label, icon, kind: "collection", to: { name: "collection", params: { collection: name } } }));
  const singletons = schema.singletons.map(({ name, label, icon }): MenuItem => ({ name, label, icon, kind: "singleton", to: { name: "singleton", params: { name } } }));
  const all = new Map([...collections, ...singletons].map((item) => [item.name, item]));
  const sections = schema.groups
    ? schema.groups.map(({ label, items }) => ({ heading: label ?? t("Other"), items: items.flatMap((name) => all.get(name) ?? []), media: false }))
    : [
        { heading: t("Content"), items: collections, media: true },
        { heading: t("Settings"), items: singletons, media: false },
      ];
  return sections.filter((section) => section.items.length > 0);
}
