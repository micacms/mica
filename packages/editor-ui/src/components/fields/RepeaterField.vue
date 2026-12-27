<script setup lang="ts">
/**
 * Repeating group of fields. The rows reorder as the entries of a collection
 * do (`useReorder`): a handle to drag or to move with the keyboard, and arrows.
 *
 * A row with rich text carries a key that names its `.mdoc` files (#220).
 */

import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { Plus } from "@lucide/vue";

import { defaultValues, isRecord, needsRowKey, type RepeaterField } from "@micacms/core/internal";

import FieldList from "./FieldList.vue";
import RowCard from "./RowCard.vue";
import { useField, type FieldProps } from "@/composables/useField";
import { useFormLocale } from "@/composables/useFormLocale";
import { useRows, type Row } from "@/composables/useRows";
import { entriesMade, entryOptions } from "@/lib/entry-options";
import { t } from "@/lib/language";
import { addressOf, missingTranslations } from "@/lib/locales";
import { rowLabel, rowLabelRelation } from "@/lib/row-label";
import { useSchema } from "@/stores/schema";

const props = defineProps<
  FieldProps & { modelValue: unknown; collection?: string; entryId?: string }
>();
const emit = defineEmits<{ "update:modelValue": [Row[]] }>();

const field = computed(() => props.field as RepeaterField);
const { label, error, locked } = useField(props);

const rows = computed<Row[]>(() =>
  // A row that is no object, from a hand edit, shows as an empty one.
  (Array.isArray(props.modelValue) ? props.modelValue : []).map((row: unknown) => (isRecord(row) ? row : {})),
);

const atMax = computed(() => field.value.max !== undefined && rows.value.length >= field.value.max);
const atMin = computed(() => field.value.min !== undefined && rows.value.length <= field.value.min);

/** The titles of the entries that an `itemLabel` relation names, so that a row shows "Tätsch", not "taetsch". */
const titles = ref(new Map<string, string>());
const schema = useSchema();

async function loadTitles(): Promise<void> {
  const target = rowLabelRelation(field.value);
  if (!target) return;
  try {
    const options = await entryOptions(target, schema.reference(target) !== undefined, schema.collection(target)?.url, addressOf(schema.site.value?.locales));
    titles.value = new Map(options.map((option) => [option.id, option.title]));
  } catch {
    // The rows show the IDs; the relation field in the row says that the list did not load.
  }
}
onMounted(loadTitles);
watch(entriesMade, loadTitles);

/** Row summary: the declared `itemLabel` child, else a positional fallback. */
function summaryFor(row: Record<string, unknown>, index: number): string {
  return rowLabel(field.value, row, index, (id) => titles.value.get(id));
}

const form = useFormLocale();

/** In a form with a language: the row's values that this language has not translated yet. */
function rowMissing(row: Record<string, unknown>): number {
  return form.value ? missingTranslations(field.value.fields, row, form.value.locale.value, form.value.locales) : 0;
}

function rowHasIssue(index: number): boolean {
  return props.issues?.some((issue) => issue.path.startsWith(`${props.path}.${index}.`)) ?? false;
}

const addButton = useTemplateRef<HTMLButtonElement>("addButton");

const list = useRows({
  path: () => props.path,
  rows: () => rows.value,
  emit: (next) => emit("update:modelValue", next),
  label: summaryFor,
  locked: () => locked.value,
  keyed: () => needsRowKey(field.value.fields),
  startOpen: true,
  addButton: () => addButton.value,
});
</script>

<template>
  <fieldset>
    <legend class="field-label mb-1.5">
      {{ label }}
      <span v-if="field.required" class="text-danger" aria-hidden="true">*</span>
    </legend>

    <p v-if="field.description" class="field-hint -mt-1 mb-2">{{ field.description }}</p>

    <p :id="`${path}-order-help`" class="sr-only">
      {{ t("To move an item with the keyboard, press Space on its handle, then the arrow keys, Home or End, and Space again to drop it. Escape puts it back. The arrows at the end of the row move it one step.") }}
    </p>

    <ol v-if="rows.length" class="space-y-2">
      <!-- A field in a row that must take the focus opens the row (`focusField`). -->
      <li
        v-for="(row, index) in rows"
        :key="list.rowId(row)"
        :class="['card', list.reorder.isMoving(row) && 'ring-2 ring-accent']"
        v-bind="list.reorder.row(row)"
        @reveal-field="list.setOpen(row, true)"
      >
        <RowCard
          :label="summaryFor(row, index)"
          :open="list.isOpen(row)"
          :order-help="`${path}-order-help`"
          :handle="list.reorder.handle(row)"
          :target="list.reorder.target(row)"
          :first="index === 0"
          :last="index === rows.length - 1"
          :locked="locked"
          :at-max="atMax"
          :at-min="atMin"
          :has-issue="rowHasIssue(index)"
          :missing="rowMissing(row)"
          @toggle="list.setOpen(row, !list.isOpen(row))"
          @duplicate="list.duplicate(index)"
          @remove="list.remove(index)"
          @move="list.reorder.step(row, $event)"
        >
          <template #heading>
            <span class="truncate text-sm font-medium">{{ summaryFor(row, index) }}</span>
          </template>
          <FieldList
            :fields="field.fields"
            :model-value="row"
            :path="`${path}.${index}`"
            :issues="issues"
            :disabled="disabled || field.readonly"
            :collection="collection"
            :entry-id="entryId"
            @update:model-value="list.update(index, $event)"
          />
        </RowCard>
      </li>
    </ol>

    <p v-else class="rounded-lg border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
      {{ t("Nothing added yet.") }}
    </p>

    <button
      ref="addButton"
      type="button"
      class="btn-secondary mt-2"
      :disabled="locked || atMax"
      @click="list.add(defaultValues(field.fields))"
    >
      <Plus :size="16" aria-hidden="true" />
      {{ field.addLabel ?? t("Add item") }}
    </button>

    <span v-if="atMax" class="ml-2 text-xs text-muted">
      {{ t("Maximum of {max} reached.", { max: field.max ?? "" }) }}
    </span>

    <p v-if="error" class="field-error">{{ error }}</p>
  </fieldset>
</template>
