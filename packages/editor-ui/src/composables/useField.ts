/**
 * Shared plumbing for every field component: a stable input id, the label to
 * show, and the server-side issue that belongs to this exact path.
 */

import { computed, type ComputedRef } from "vue";

import { humanise, type AnyField, type FieldIssue } from "@micacms/core/internal";

import { useFieldAdvice } from "./useAdvice";
import type { Advice } from "@/api";
import { shownIssue } from "@/lib/messages";
import { useFieldTranslations, useTextLanguage } from "./useFormLocale";

let sequence = 0;

export interface FieldProps {
  field: AnyField;
  /** Dotted path, e.g. `seo.metaTitle` or `facts.2.label`. */
  path: string;
  /** Flat issue list for the whole form; each field picks out its own. */
  issues?: FieldIssue[];
  disabled?: boolean;
}

export interface UseField {
  inputId: string;
  label: ComputedRef<string>;
  error: ComputedRef<string | null>;
  describedBy: ComputedRef<string | undefined>;
  hintId: string;
  errorId: string;
  /** What plugins say about the saved value, for the fields that show it with `FieldAdvice`. */
  advice: ComputedRef<Advice[]>;
  /** The id of the line in `FieldAdvice`. */
  adviceLineId: string;
  /**
   * The value cannot change: the field is read-only, or the whole form is.
   * Controls stay focusable then (`readonly`, `aria-readonly`), so a screen
   * reader can still read them; `disabled` would take them out of reach.
   */
  locked: ComputedRef<boolean>;
  /** The language of the value, in a localized field: for the value's control only, not for the editor's own words. */
  lang: ComputedRef<string | undefined>;
}

export function useField(props: FieldProps): UseField {
  const inputId = `field-${++sequence}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const adviceLineId = `${inputId}-advice`;
  const advice = useFieldAdvice(() => props.path);

  const label = computed(() => props.field.label ?? humanise(lastSegment(props.path)));

  const error = computed(() => {
    const match = props.issues?.find((issue) => issue.path === props.path);
    return shownIssue(match);
  });

  const describedBy = computed(() => {
    const parts = [props.field.description ? hintId : null, error.value ? errorId : null, advice.value.length > 0 ? adviceLineId : null].filter(
      Boolean,
    );
    return parts.length > 0 ? parts.join(" ") : undefined;
  });

  const locked = computed(() => !!props.disabled || !!props.field.readonly);

  const translations = useFieldTranslations();
  const textLanguage = useTextLanguage();
  const lang = computed(() => translations.value?.locale ?? textLanguage.value);

  return { inputId, label, error, describedBy, hintId, errorId, advice, adviceLineId, locked, lang };
}

function lastSegment(path: string): string {
  return path.split(".").at(-1) ?? path;
}

/** `metaTitle` → `Meta title`, used when a field declares no label. The key `id` is "ID". */
export { humanise };

const WIDTHS: Record<string, string> = {
  full: "col-span-12",
  half: "col-span-12 sm:col-span-6",
  third: "col-span-12 sm:col-span-4",
};

export function widthClass(field: AnyField): string {
  return WIDTHS[field.width ?? "full"] ?? WIDTHS.full!;
}
