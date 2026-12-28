<script setup lang="ts">
/**
 * Finds an entry by its title or ID as the editor types: the ARIA combobox
 * pattern. A relation field shows it below its chosen entries, and in its
 * Change dialog with the list `inline`, so that the list makes the dialog taller.
 * With `newLabel`, the last choice makes a new entry with the typed text as its title.
 */

import { computed, ref } from "vue";
import { Plus } from "@lucide/vue";

import type { RelationOption } from "@/lib/entry-options";
import { inSentence, plural, t } from "@/lib/language";
import { matchEntries } from "@/lib/order";

const props = withDefaults(
  defineProps<{
    inputId: string;
    options: RelationOption[];
    /** The chosen IDs, which the list leaves out. */
    exclude: string[];
    placeholder: string;
    /** The name of the list, such as the collection's label. */
    listLabel: string;
    singular: string;
    readonly?: boolean;
    invalid?: boolean;
    describedBy?: string;
    inline?: boolean;
    /** The name of a new entry, such as "New waypoint". Without it, the list has no such choice. */
    newLabel?: string;
  }>(),
  { readonly: false, invalid: false, describedBy: undefined, inline: false, newLabel: undefined },
);

const emit = defineEmits<{ choose: [RelationOption]; create: [title: string] }>();

const input = ref<HTMLInputElement | null>(null);
defineExpose({ input });

const listboxId = `${props.inputId}-listbox`;
const optionId = (index: number) => `${props.inputId}-option-${index}`;
const query = ref("");
const open = ref(false);
const active = ref(-1);

const results = computed(() => matchEntries(props.options, query.value, props.exclude));
/** The number of choices: the entries, and after them the new one. */
const count = computed(() => results.value.length + (props.newLabel ? 1 : 0));

function show(): void {
  if (props.readonly) return;
  open.value = true;
  active.value = -1;
}

function reset(): void {
  query.value = "";
  open.value = false;
  active.value = -1;
}

function choose(entry: RelationOption): void {
  reset();
  emit("choose", entry);
}

function create(): void {
  const title = query.value.trim();
  reset();
  emit("create", title);
}

function onKeydown(event: KeyboardEvent): void {
  if (props.readonly) return;
  const last = count.value - 1;
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      if (!open.value) show();
      active.value = Math.min(active.value + 1, last);
      break;
    case "ArrowUp":
      event.preventDefault();
      if (!open.value) show();
      active.value = active.value <= 0 ? last : active.value - 1;
      break;
    case "Enter": {
      if (!open.value || active.value < 0 || active.value >= count.value) return;
      event.preventDefault();
      const entry = results.value[active.value];
      if (entry) choose(entry);
      else create();
      break;
    }
    case "Escape":
      // In a dialog, Escape without a query closes the dialog at once.
      if (props.inline && query.value === "") break;
      if (open.value) {
        event.preventDefault();
        open.value = false;
      } else {
        query.value = "";
      }
      break;
  }
}

function onInput(event: Event): void {
  if (props.readonly) return;
  query.value = (event.target as HTMLInputElement).value;
  open.value = true;
  active.value = count.value > 0 ? 0 : -1;
}
</script>

<template>
  <div class="relative">
    <input
      :id="inputId"
      ref="input"
      type="text"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      :aria-expanded="open"
      :aria-controls="listboxId"
      :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
      :aria-invalid="invalid ? 'true' : undefined"
      :aria-describedby="describedBy"
      :value="query"
      :placeholder="placeholder"
      :readonly="readonly"
      :class="['input', invalid && 'input-invalid']"
      @input="onInput"
      @focus="show"
      @blur="open = false"
      @keydown="onKeydown"
    />

    <ul
      v-show="open && count > 0"
      :id="listboxId"
      role="listbox"
      :aria-label="listLabel"
      :class="[
        'max-h-64 overflow-y-auto rounded-md border border-line bg-raised py-1',
        inline ? 'mt-2' : 'absolute inset-x-0 top-full z-20 mt-1 shadow-lg',
      ]"
    >
      <li
        v-for="(entry, index) in results"
        :id="optionId(index)"
        :key="entry.id"
        role="option"
        :aria-selected="index === active"
        :class="[
          'flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm',
          index === active ? 'bg-accent-soft' : 'hover:bg-canvas',
        ]"
        @mousedown.prevent="choose(entry)"
      >
        <span class="min-w-0 flex-1 truncate">{{ entry.title }}</span>
        <span class="min-w-0 shrink truncate font-mono text-[11px] text-muted" :title="entry.url ?? entry.id">{{ entry.url ?? entry.id }}</span>
      </li>
      <!-- Stays in view below a long list. -->
      <li
        v-if="newLabel"
        :id="optionId(results.length)"
        role="option"
        :aria-selected="active === results.length"
        :class="[
          'sticky -bottom-1 -mb-1 flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium',
          results.length > 0 && 'border-t border-line',
          active === results.length ? 'bg-accent-soft' : 'bg-raised hover:bg-canvas',
        ]"
        @mousedown.prevent="create"
      >
        <Plus :size="14" aria-hidden="true" class="shrink-0" />
        <span class="min-w-0 truncate">{{ query.trim() ? t("{new}: “{title}”", { new: newLabel, title: query.trim() }) : newLabel }}</span>
      </li>
    </ul>
    <p class="sr-only" role="status">
      {{ open && query ? results.length === 0 ? t("No matching {entries}", { entries: inSentence(listLabel) }) : plural(results.length, "{count} matching {entry}", "{count} matching {entries}", { entry: singular, entries: inSentence(listLabel) }) : "" }}
    </p>
  </div>
</template>
