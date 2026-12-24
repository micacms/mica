<script setup lang="ts">
/**
 * A list of blocks, each with a card that the block's definition describes (docs/adr/0049-blocks.md). The cards start
 * folded; a new block is open. A block that the field does not permit has a card without a form: it can move or go,
 * and a save keeps its values.
 */

import { computed, nextTick, onMounted, ref, useTemplateRef } from "vue";
import { Plus } from "@lucide/vue";

import { BLOCK_KEY, defaultValues, isRecord, type BlocksField } from "@micacms/core/internal";

import BlockTile from "./BlockTile.vue";
import FieldList from "./FieldList.vue";
import RowCard from "./RowCard.vue";
import { useField, type FieldProps } from "@/composables/useField";
import { useFormLocale } from "@/composables/useFormLocale";
import { useRows, type Row } from "@/composables/useRows";
import { blockCard, blockLabel, blockOf, cardRelations, type BlockCard } from "@/lib/blocks";
import { entryOptions } from "@/lib/entry-options";
import { focusField, formRootOf } from "@/lib/focus";
import { addressOf, missingTranslations } from "@/lib/locales";
import { useSchema } from "@/stores/schema";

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

/** The titles of the entries that the cards name, by collection or reference set: "Tätsch", not "taetsch". */
const titles = ref(new Map<string, Map<string, string>>());
const schema = useSchema();

onMounted(async () => {
  await Promise.all(
    cardRelations(field.value).map(async (target) => {
      try {
        const options = await entryOptions(target, schema.reference(target) !== undefined, schema.collection(target)?.url, addressOf(schema.site.value?.locales));
        titles.value.set(target, new Map(options.map((option) => [option.id, option.title])));
      } catch {
        // The cards show the IDs; the relation field in the block says that the list did not load.
      }
    }),
  );
});

const cards = computed<BlockCard[]>(() => rows.value.map((row) => blockCard(field.value, row, (target, id) => titles.value.get(target)?.get(id))));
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

const rowIssue = (index: number): string | undefined => props.issues?.find((issue) => issue.path === `${props.path}.${index}`)?.message;
const hasIssue = (index: number): boolean =>
  props.issues?.some((issue) => issue.path === `${props.path}.${index}` || issue.path.startsWith(`${props.path}.${index}.`)) ?? false;

const addButton = useTemplateRef<HTMLButtonElement>("addButton");

const list = useRows({
  path: () => props.path,
  rows: () => rows.value,
  emit: (next) => emit("update:modelValue", next.map((row) => (foreign.has(row) ? (foreign.get(row) as Row) : row))),
  label: (_row, index) => nameAt(index),
  locked: () => locked.value,
  keyed: () => true,
  startOpen: false,
  addButton: () => addButton.value,
});

/* The menu of the permitted blocks. */

const choices = computed(() => Object.entries(field.value.definitions ?? {}));
const menuOpen = ref(false);
const root = useTemplateRef<HTMLElement>("root");
const menu = useTemplateRef<HTMLElement>("menu");

async function openMenu(): Promise<void> {
  // One permitted block needs no choice.
  if (choices.value.length === 1) return add(choices.value[0]![0]);
  menuOpen.value = !menuOpen.value;
  if (!menuOpen.value) return;
  await nextTick();
  menu.value?.scrollIntoView({ block: "nearest" });
  menu.value?.querySelector("button")?.focus({ preventScroll: true });
}

/** Escape closes the menu, and goes no further: an overlay around the form stays open. */
function onEscape(event: KeyboardEvent): void {
  event.stopPropagation();
  menuOpen.value = false;
  addButton.value?.focus();
}

/** The focus that moves out of the menu closes it. Without a target, as after a click in Safari, it stays. */
function onFocusOut(event: FocusEvent): void {
  const target = event.relatedTarget as Node | null;
  if (target && target !== addButton.value && !menu.value?.contains(target)) menuOpen.value = false;
}

/** Adds a block at the end, open, with the focus in its first field. */
async function add(name: string): Promise<void> {
  const block = field.value.definitions?.[name];
  if (!block) return;
  menuOpen.value = false;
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
      <span v-if="field.required" class="sr-only">(required)</span>
    </legend>

    <p v-if="field.description" class="field-hint -mt-1 mb-2">{{ field.description }}</p>

    <p :id="`${inputId}-order-help`" class="sr-only">
      To move a block with the keyboard, press Space on its handle, then the arrow keys, Home or End, and Space again
      to drop it. Escape puts it back. The arrows at the end of the row move it one step.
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
              You cannot edit this block here, because this list does not permit it. Mica keeps its content. Remove the
              block to publish the page, or ask your developer.
            </p>
            <p v-if="rowIssue(index)" class="field-error">{{ rowIssue(index) }}</p>
          </div>
        </RowCard>
      </li>
    </ol>

    <p v-else class="rounded-lg border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
      No blocks yet.
    </p>

    <div @focusout="onFocusOut">
      <button
        ref="addButton"
        type="button"
        class="btn-secondary mt-2"
        :disabled="locked || atMax"
        :aria-expanded="choices.length > 1 ? menuOpen : undefined"
        :aria-controls="menuOpen ? `${inputId}-menu` : undefined"
        @click="openMenu"
      >
        <Plus :size="16" aria-hidden="true" />
        {{ field.addLabel ?? "Add block" }}
      </button>

      <span v-if="atMax" class="ml-2 text-xs text-muted">Maximum of {{ field.max }} reached.</span>

      <ul v-if="menuOpen" :id="`${inputId}-menu`" ref="menu" aria-label="Blocks" class="card mt-2 grid gap-1 p-2 shadow-lg sm:grid-cols-2" @keydown.esc="onEscape">
        <li v-for="[name, block] in choices" :key="name">
          <button type="button" class="flex w-full items-center gap-3 rounded-sm p-2 text-left hover:bg-subtle focus-visible:bg-subtle" @click="add(name)">
            <BlockTile :icon="block.icon" />
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium">{{ block.label }}</span>
              <span v-if="block.description" class="block truncate text-xs text-muted">{{ block.description }}</span>
            </span>
          </button>
        </li>
      </ul>
    </div>

    <p v-if="error" class="field-error">{{ error }}</p>
  </fieldset>
</template>
