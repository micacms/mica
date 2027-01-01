/**
 * The advice of plugins in a form, such as a word that a spell check does not
 * know. The form asks for it when it opens and after each save. Advice never
 * stops a save or Publish, so it is apart from the form's issues.
 */

import { computed, inject, onScopeDispose, provide, ref, watch, type ComputedRef, type InjectionKey, type Ref } from "vue";

import { api, messageOf, type Advice, type DocumentAdvice } from "@/api";
import { adviceKey, ignoreAdvice, ignoredAdvice } from "@/lib/advice";
import type { Edit } from "@/lib/edits";
import { t } from "@/lib/language";
import { useSchema } from "@/stores/schema";
import { useStaging } from "@/stores/staging";
import { useToast } from "@/stores/toast";

export type AdviceTarget = { kind: "entry"; collection: string; id: string } | { kind: "singleton"; name: string };

/** What the editor ignores in this browser: one list for every form and the Changes page. */
const ignored = ref<ReadonlySet<string>>(new Set(ignoredAdvice()));

const nameOf = (target: AdviceTarget): string => (target.kind === "entry" ? `${target.collection}/${target.id}` : target.name);

const NONE: DocumentAdvice = { items: [], failed: [] };

/** The advice about a saved document, with what the editor ignores. */
export async function loadAdvice(target: AdviceTarget): Promise<DocumentAdvice> {
  return target.kind === "entry" ? api.entries.advice(target.collection, target.id) : api.singletons.advice(target.name);
}

export function notIgnored(target: AdviceTarget, items: readonly Advice[]): Advice[] {
  return items.filter((item) => !ignored.value.has(adviceKey(nameOf(target), item)));
}

export interface FormAdvice {
  items: ComputedRef<Advice[]>;
  /** The plugins that gave no answer. */
  failed: ComputedRef<string[]>;
  ignore: (advice: Advice) => void;
  /** Adds the entry that the advice proposes, and asks again. */
  add: (advice: Advice) => Promise<void>;
}

const FORM_ADVICE: InjectionKey<FormAdvice> = Symbol("form-advice");

/** For a view with a form: asks again each time that `revision` changes. `target` is null for a document that is not saved yet. */
export function provideAdvice(target: () => AdviceTarget | null, revision: Ref<string | null>): FormAdvice {
  const schema = useSchema();
  const answer = ref<DocumentAdvice>(NONE);
  const staging = useStaging();
  const toast = useToast();
  let asked = 0;

  async function ask(): Promise<void> {
    const current = target();
    const mine = ++asked;
    if (!current || !revision.value || !schema.schema.value?.advice) {
      answer.value = NONE;
      return;
    }
    try {
      const next = await loadAdvice(current);
      // A later save asked again: its answer is about the newer text.
      if (mine === asked) answer.value = next;
    } catch {
      // Advice is a courtesy: the old one stays, for the words that are still there.
    }
  }
  watch(revision, ask, { immediate: true });

  const advice: FormAdvice = {
    items: computed(() => {
      const current = target();
      return current ? notIgnored(current, answer.value.items) : [];
    }),
    failed: computed(() => answer.value.failed),
    ignore(item) {
      const current = target();
      if (current) ignored.value = new Set(ignoreAdvice(adviceKey(nameOf(current), item)));
    },
    async add(item) {
      if (!item.add) return;
      const { collection, data } = item.add;
      try {
        await api.entries.create(collection, { data, revision: null });
        toast.success(t("Added to {collection}.", { collection: schema.collection(collection)?.label ?? collection }), t("It is saved, and goes with the next Publish."));
        void staging.refresh();
        await ask();
      } catch (error) {
        toast.error(messageOf(error, t("Could not add it.")));
      }
    },
  };
  provide(FORM_ADVICE, advice);
  return advice;
}

/** The advice of the form around a component, or null outside a form with advice. */
export function useFormAdvice(): FormAdvice | null {
  return inject(FORM_ADVICE, null);
}

/** The advice about the field at `path`. Empty outside a form with advice. */
export function useFieldAdvice(path: () => string): ComputedRef<Advice[]> {
  const form = useFormAdvice();
  return computed(() => form?.items.value.filter((item) => item.path === path()) ?? []);
}

/** The Changes page asks for the first ones only: each answer reads and checks a whole document. */
const MAX_COUNTED = 25;

/** How many things to check each pending change has, by its key. A change that is not counted yet, or has none, is absent. */
export function useAdviceCounts(edits: Ref<Edit[]>): ComputedRef<Record<string, number>> {
  const schema = useSchema();
  const found = ref<Record<string, { version: string | null; target: AdviceTarget; items: Advice[] }>>({});
  let round = 0;
  onScopeDispose(() => round++);

  watch(
    edits,
    async (list) => {
      const mine = ++round;
      if (!schema.schema.value?.advice) return;
      const saved = list.filter((edit) => edit.state !== "removed").slice(0, MAX_COUNTED);
      // One after another: the checks share the server's thread with everybody's saves.
      for (const edit of saved) {
        const target = edit.target;
        if (!target || target.kind === "order" || found.value[edit.key]?.version === edit.savedAt) continue;
        const { items } = await loadAdvice(target).catch(() => NONE);
        if (mine !== round) return;
        found.value[edit.key] = { version: edit.savedAt, target, items };
      }
    },
    { immediate: true },
  );

  return computed(() =>
    Object.fromEntries(
      Object.entries(found.value).flatMap(([key, { target, items }]) => {
        const count = notIgnored(target, items).length;
        return count > 0 ? [[key, count]] : [];
      }),
    ),
  );
}
