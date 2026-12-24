/** What uses an entry or a file, in the words of the editor and as a link. */

import type { Referrer } from "@/api";
import { useSchema } from "@/stores/schema";

/** "Haus A (Projects)", or the name of a settings page. */
export function describeReferrer(item: Referrer): string {
  return item.kind === "entry" ? `${item.title} (${useSchema().collection(item.collection)?.label ?? item.collection})` : item.title;
}

export const referrerRoute = (item: Referrer) =>
  item.kind === "entry"
    ? { name: "entry", params: { collection: item.collection, id: item.id } }
    : { name: "singleton", params: { name: item.name } };
