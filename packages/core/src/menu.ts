/** The groups of the editor's menu: the `groups` option of the site. */

import { labelProblem } from "./define.js";
import type { MenuGroup, Site } from "./types.js";

/** Why the groups cannot be used, as the end of a sentence; null when they can. `names`: the collections and singletons. */
export function groupsProblem(groups: unknown, names: string[]): string | null {
  if (!Array.isArray(groups)) return "must be a list";
  const seen = new Set<string>();
  for (const [index, group] of (groups as Array<Partial<MenuGroup> | null>).entries()) {
    const label = labelProblem(group?.label);
    if (label) return `have a label at position ${index + 1} that ${label}`;
    if (!Array.isArray(group?.items) || group.items.length === 0) return `have no items in "${group?.label}"`;
    for (const name of group.items) {
      if (!names.includes(name)) return `name "${String(name)}", which is not a collection or a singleton`;
      if (seen.has(name)) return `name "${name}" twice`;
      seen.add(name);
    }
  }
  return null;
}

/** The menu of a site with groups. The last one has no label: it holds what is in no group. Null for a site without groups. */
export function menuGroups(site: Pick<Site, "collections" | "singletons" | "groups">): Array<{ label: string | null; items: string[] }> | null {
  if (!site.groups) return null;
  const grouped = new Set(site.groups.flatMap((group) => group.items));
  const others = [...Object.keys(site.collections), ...Object.keys(site.singletons)].filter((name) => !grouped.has(name));
  return others.length > 0 ? [...site.groups, { label: null, items: others }] : site.groups;
}
