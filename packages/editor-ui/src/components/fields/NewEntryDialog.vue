<script setup lang="ts">
/**
 * Makes an entry of another collection from a relation field, and stays over
 * the form that has the field. It asks only what the entry needs before it can
 * be published; the rest waits for "Edit" in the relation. The entry is saved at
 * once as a draft of its own, so it stays when the form below is discarded.
 */

import { computed, nextTick, onMounted, provide, ref, useId } from "vue";

import { uploadFolder, type FieldMap } from "@micacms/core/internal";

import { api, ApiError, messageOf, type SchemaCollection } from "@/api";
import FieldList from "@/components/fields/FieldList.vue";
import { provideAdvice } from "@/composables/useAdvice";
import { useDialogFocus } from "@/composables/useDialogFocus";
import { fieldPathOf, useFormIssues } from "@/composables/useFormIssues";
import { provideFieldTranslations, provideMainLocale, provideTextLanguage } from "@/composables/useFormLocale";
import { PROMPT, useUnsavedChanges } from "@/composables/useUnsavedChanges";
import { focusField } from "@/lib/focus";
import { inSentence, t } from "@/lib/language";
import { MEDIA_FOLDER } from "@/lib/media-folder";
import { inLanguage } from "@/lib/messages";
import { IN_NEW_ENTRY, neededFields, newEntryValues } from "@/lib/new-entry";
import { useSchema } from "@/stores/schema";
import { useStaging } from "@/stores/staging";
import { useToast } from "@/stores/toast";

const props = defineProps<{ collection: SchemaCollection; /** What the editor typed in the search. */ title: string }>();
const emit = defineEmits<{ created: [id: string]; cancel: [] }>();

const schema = useSchema();
const staging = useStaging();
const toast = useToast();

const values = ref(newEntryValues(props.collection, props.title, schema.site.value?.locales?.default));
const unsaved = useUnsavedChanges(values);
const { issues, ...form } = useFormIssues(() => props.collection.fields, values);
const saving = ref(false);

// The fields here belong to the new entry, not to the form below.
provide(IN_NEW_ENTRY, true);
provide(MEDIA_FOLDER, computed(() => uploadFolder(props.collection.name, undefined)));
provideAdvice(() => null, ref(null));
provideMainLocale();
provideFieldTranslations(computed(() => null));
provideTextLanguage(computed(() => undefined));

const needed = neededFields(props.collection);
/** Also a field with a problem that the server found, such as an ID that exists. */
const shown = computed<FieldMap>(() => {
  const wrong = new Set(issues.value.map((issue) => issue.path.split(".")[0]));
  return Object.fromEntries(Object.entries(props.collection.fields).filter(([key, field]) => !field.hidden && (needed.has(key) || wrong.has(key))));
});

const id = useId();
const panel = ref<HTMLElement | null>(null);
// It is there only while it is open: the first field takes the focus below, and the relation field takes it back.
const { trapTab } = useDialogFocus(() => true, panel, ref(null));

async function goTo(path: string | undefined): Promise<void> {
  await nextTick();
  if (path && panel.value) focusField(path, panel.value);
}
onMounted(() => goTo(Object.keys(shown.value)[0]));

function cancel(): void {
  unsaved.flush();
  if (!saving.value && (!unsaved.dirty.value || window.confirm(t(PROMPT)))) emit("cancel");
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && !event.defaultPrevented) cancel();
  trapTab(event);
}

function onLeave(event: FocusEvent): void {
  const path = fieldPathOf(event.target);
  if (path) form.leave(path);
}

async function create(): Promise<void> {
  if (saving.value) return;
  unsaved.flush();
  if (!form.checkAll()) return goTo(issues.value[0]?.path);
  saving.value = true;
  try {
    const saved = await api.entries.create(props.collection.name, { data: values.value, revision: null });
    unsaved.release();
    void staging.refresh();
    toast.success(t("Added to {collection}.", { collection: props.collection.label }), t("It is saved, and goes with the next Publish."));
    emit("created", saved.id);
  } catch (error) {
    saving.value = false;
    if (error instanceof ApiError && error.issues.length > 0) {
      form.set(error.issues);
      toast.error(inLanguage(error.message));
      await goTo(issues.value[0]?.path);
    } else if (error instanceof ApiError && error.code === "conflict") {
      toast.error(t("An entry with this ID exists already. Change the ID, then try again."));
    } else {
      toast.error(messageOf(error, t("Could not save this entry.")));
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 grid place-items-center bg-scrim p-4" @click.self="cancel" @keydown="onKeydown">
      <form
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`${id}-title`"
        :aria-describedby="`${id}-hint`"
        data-document-form
        class="flex max-h-full w-full max-w-xl flex-col rounded-xl border border-line bg-raised shadow-2xl"
        novalidate
        @submit.prevent="create"
        @focusout="onLeave"
      >
        <div class="px-5 pt-5">
          <h2 :id="`${id}-title`" class="text-base font-semibold">{{ t("New {entry}", { entry: inSentence(collection.labelSingular) }) }}</h2>
          <p :id="`${id}-hint`" class="mt-1 text-sm text-muted">{{ t("Only what it needs to be published. Add the rest later with Edit.") }}</p>
        </div>

        <!-- Only the fields scroll: the buttons stay in view. -->
        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <FieldList v-model="values" :fields="shown" :issues="issues" :disabled="saving" :collection="collection.name" />
        </div>

        <div class="flex justify-end gap-2 border-t border-line px-5 py-4">
          <button type="button" class="btn-secondary" :disabled="saving" @click="cancel">{{ t("Cancel") }}</button>
          <button type="submit" class="btn-primary" :disabled="saving">{{ saving ? t("Creating…") : t("Create") }}</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>
