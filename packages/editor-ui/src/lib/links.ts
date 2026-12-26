/** Link addresses that rich text accepts. */

import { t } from "@/lib/language";

const ALLOWED = /^(https?:\/\/\S+|mailto:\S+|tel:\S+|\/\S*)$/i;

/** Why an address cannot be a link, or null when it can. */
export function linkProblem(href: string): string | null {
  if (ALLOWED.test(href.trim())) return null;
  return t("Start the address with https://, http://, mailto:, tel: or /.");
}
