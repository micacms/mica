<script setup lang="ts">
/**
 * A list of blocks, each with a card that the block's definition describes (docs/adr/0049-blocks.md). The cards start
 * folded; a new block is open. A block that the field does not permit has a card without a form: it can move or go,
 * and a save keeps its values.
 */

import { computed, nextTick, useTemplateRef } from "vue";

import { BLOCK_KEY, defaultValues, isRecord, type BlocksField } from "@micacms/core/internal";

import BlockMenu from "./BlockMenu.vue";
import BlockTile from "./BlockTile.vue";
import FieldList from "./FieldList.vue";
import RowCard from "./RowCard.vue";
import { useBlockTitles } from "@/composables/useBlockTitles";
import { useField, type FieldProps } from "@/composables/useField";
import { useFormLocale } from "@/composables/useFormLocale";
import { useRows, type Row } from "@/composables/useRows";
import { blockCard, blockLabel, blockOf, type BlockCard } from "@/lib/blocks";
import { focusField, formRootOf } from "@/lib/focus";
import { t } from "@/lib/language";
import { missingTranslations } from "@/lib/locales";
import { shownIssue } from "@/lib/messages";

const props = defineProps<
  FieldProps & { modelValue: unknown; collection?: string; entryId?: string }
>();
const emit = defineEmits<{ "update:modelValue": [Row[]] }>();

const field = computed(() => props.field as BlocksField);
const { inputId, label, error, locked } = useField(props);

/** The items that are no object, from a hand edit, by the empty row that stands for each: it has a card, so it can go. */
const foreign = new WeakMap<object, unknown>();
const rows = computed<Row[]>(() =>
  (Array.isArray(props.modelValue) ? props.modelValue : []).map((item: unknown) => {
    if (isRecord(item)) return item;
    const row = {};
    foreign.set(row, item);
    return row;
  }),
);

const atMax = computed(() => field.value.max !== undefined && rows.value.length >= field.value.max);
const atMin = computed(() => field.value.min !== undefined && rows.value.length <= field.value.min);

const titleOf = useBlockTitles(() => field.value);
const cards = computed<BlockCard[]>(() => rows.value.map((row) => blockCard(field.value, row, titleOf)));
const titleAt = (index: number): string => cards.value[index]?.title ?? "";
/** The name of a card for its buttons: blocks without a title have the same one, so they get their number. */
const nameAt = (index: number): string => {
  const title = titleAt(index);
  return title === blockLabel(field.value, rows.value[index]) ? `${title} ${index + 1}` : title;
};

const form = useFormLocale();

/** In a form with a language: the block's values that this language has not translated yet. */
function rowMissing(row: Row): number {
  const block = blockOf(field.value, row);
  return form.value && block ? missingTranslations(block.fields, row, form.value.locale.value, form.value.locales) : 0;
}

const rowIssue = (index: number): string | undefined => shownIssue(props.issues?.find((issue) => issue.path === `${props.path}.${index}`)) ?? undefined;
const hasIssue = (index: number): boolean =>
  props.issues?.some((issue) => issue.path === `${props.path}.${index}` || issue.path.startsWith(`${props.path}.${index}.`)) ?? false;

const menu = useTemplateRef<InstanceType<typeof BlockMenu>>("menu");

const list = useRows({
  path: () => props.path,
  rows: () => rows.value,
  emit: (next) => emit("update:modelValue", next.map((row) => (foreign.has(row) ? (foreign.get(row) as Row) : row))),
  label: (_row, index) => nameAt(index),
  locked: () => locked.value,
  keyed: () => true,
  startOpen: false,
  addButton: () => menu.value?.button ?? null,
});

const root = useTemplateRef<HTMLElement>("root");

/** Adds a block at the end, open, with the focus in its first field. */
async function add(name: string): Promise<void> {
  const block = field.value.definitions?.[name];
  if (!block) return;
  const index = rows.value.length;
  // A new block starts as a complete skeleton so every input is bound.
  list.add({ [BLOCK_KEY]: name, ...defaultValues(block.fields) });
  await nextTick();
  focusField(`${props.path}.${index}`, formRootOf(root.value));
}
</script>

<template>
  <!-- `min-w-0`: a fieldset is else as wide as its longest title. -->
  <fieldset ref="root" class="min-w-0">
    <legend class="field-label mb-1.5">
      {{ label }}
      <span v-if="field.required" class="text-danger" aria-hidden="true">*</span>
      <span v-if="field.required" class="sr-only">{{ t("(required)") }}</span>
    </legend>

    <p v-if="field.description" class="field-hint -mt-1 mb-2">{{ field.description }}</p>

    <p :id="`${inputId}-order-help`" class="sr-only">
      {{ t("To move a block with the keyboard, press Space on its handle, then the arrow keys, Home or End, and Space again to drop it. Escape puts it back. The arrows at the end of the row move it one step.") }}
    </p>

    <ol v-if="rows.length" class="space-y-2">
      <!-- A field in a block that must take the focus opens the block (`focusField`). -->
      <li
        v-for="(row, index) in rows"
        :key="list.rowId(row)"
        :class="['card', list.reorder.isMoving(row) && 'ring-2 ring-accent']"
        v-bind="list.reorder.row(row)"
        @reveal-field="list.setOpen(row, true)"
      >
        <RowCard
          :label="nameAt(index)"
          :open="!blockOf(field, row) || list.isOpen(row)"
          :fixed="!blockOf(field, row)"
          :order-help="`${inputId}-order-help`"
          :handle="list.reorder.handle(row)"
          :target="list.reorder.target(row)"
          :first="index === 0"
          :last="index === rows.length - 1"
          :locked="locked"
          :at-max="atMax"
          :at-min="atMin && blockOf(field, row) !== undefined"
          :has-issue="hasIssue(index)"
          :missing="rowMissing(row)"
          @toggle="list.setOpen(row, !list.isOpen(row))"
          @duplicate="list.duplicate(index)"
          @remove="list.remove(index)"
          @move="list.reorder.step(row, $event)"
        >
          <template #heading>
            <BlockTile :icon="blockOf(field, row)?.icon" :thumbnail="cards[index]?.thumbnail" />
            <span class="ml-1 min-w-0">
              <span class="block truncate text-sm font-medium">{{ titleAt(index) }}</span>
              <span v-if="cards[index]?.summary" class="block truncate text-xs text-muted">{{ cards[index]?.summary }}</span>
            </span>
          </template>

          <div :data-field-path="`${path}.${index}`" tabindex="-1" class="outline-none">
            <FieldList
              v-if="blockOf(field, row)"
              :fields="blockOf(field, row)!.fields"
              :model-value="row"
              :path="`${path}.${index}`"
              :issues="issues"
              :disabled="disabled || field.readonly"
              :collection="collection"
              :entry-id="entryId"
              @update:model-value="list.update(index, $event)"
            />
            <p v-else class="text-sm text-muted">
              {{ t("You cannot edit this block here, because this list does not permit it. Mica keeps its content. Remove the block to publish the page, or ask your developer.") }}
            </p>
            <p v-if="rowIssue(index)" class="field-error">{{ rowIssue(index) }}</p>
          </div>
        </RowCard>
      </li>
    </ol>

    <p v-else class="rounded-lg border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
      {{ t("No blocks yet.") }}
    </p>

    <BlockMenu ref="menu" class="mt-2" :blocks="field.definitions ?? {}" :label="field.addLabel ?? t('Add block')" :disabled="locked || atMax" @add="add">
      <span v-if="atMax" class="ml-2 text-xs text-muted">{{ t("Maximum of {max} reached.", { max: field.max ?? "" }) }}</span>
    </BlockMenu>

    <p v-if="error" class="field-error">{{ error }}</p>
  </fieldset>
</template>
