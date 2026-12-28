/** The messages of the core, the server and the spell check, in the editor's language. */

import type { FieldIssue } from "@micacms/core/internal";

import { messageInGerman } from "@/lib/german-messages";
import { language } from "@/lib/language";

/** A message or a label that came in English, in the editor's language. */
export const inLanguage = (message: string): string => (language.value === "de" ? messageInGerman(message) : message);

/** The message of a field's problem, or null without one. */
export const shownIssue = (issue: Pick<FieldIssue, "message"> | undefined): string | null => (issue ? inLanguage(issue.message) : null);
