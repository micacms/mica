<script setup lang="ts">
/**
 * A block in a rich text: the card and the form of a `blocks()` field, as a node of the editor's document. The node
 * keeps the values as the tag has them; the form gets each path from the content root. Tiptap gives it no events of
 * the card (`stopEvent`), so the card moves with its arrows, not by a drag.
 */

import { computed, inject, nextTick, provide, ref, toRaw } from "vue";
import { nodeViewProps, NodeViewWrapper } from "@tiptap/vue-3";

import { BLOCK_KEY, relativizeMedia, resolveMedia } from "@micacms/core/internal";

import BlockTile from "./BlockTile.vue";
import FieldList from "./FieldList.vue";
import RowCard from "./RowCard.vue";
import { provideFieldTranslations, provideTextLanguage } from "@/composables/useFormLocale";
import { announce } from "@/lib/announce";
import { blockCard } from "@/lib/blocks";
import { REVEAL_FIELD } from "@/lib/focus";
import { MEDIA_FOLDER } from "@/lib/media-folder";
import { copyTextBlock, moveTextBlock, removeTextBlock, TEXT_BLOCKS, textBlockPlace } from "@/lib/text-blocks";

const props = defineProps(nodeViewProps);
const text = inject(TEXT_BLOCKS)!;

const name = computed(() => String(props.node.attrs["name"]));
const block = computed(() => text.field.value.definitions?.[name.value]);
const place = computed(() => textBlockPlace(text.document.value ?? props.editor.state.doc, props.getPos() ?? 0));
const path = computed(() => `${text.path.value}.${place.value.index}`);

/** Without a folder, for a new entry, each path starts at the content root. */
const folder = computed(() => text.folder.value ?? "");
/** What the form gave last, for the values in the node: the rows of a list are known by their objects, which a copy loses. */
let given: { stored: unknown; folder: string; values: Record<string, unknown> } | null = null;
const values = computed(() => {
  const stored = toRaw(props.node.attrs["values"] as Record<string, unknown>);
  return given?.stored === stored && given.folder === folder.value ? given.values : resolveMedia(block.value?.fields ?? {}, stored, folder.value);
});
const card = computed(() => blockCard(text.field.value, { ...values.value, [BLOCK_KEY]: name.value }, text.titleOf));
/** The name of the card for its buttons: blocks without a title have the same one, so they get their number. */
const label = computed(() => (card.value.title === block.value?.label ? `${card.value.title} ${place.value.index + 1}` : card.value.title));

const open = ref(false);
const hasIssue = computed(() => text.issues.value.some((issue) => issue.path.startsWith(`${path.value}.`)));
const locked = computed(() => text.locked.value);

function update(next: Record<string, unknown>): void {
  const stored = relativizeMedia(block.value!.fields, next, folder.value);
  given = { stored, folder: folder.value, values: next };
  // The tag is written again.
  props.updateAttributes({ values: stored, source: null });
}

async function move(direction: -1 | 1): Promise<void> {
  const { view } = props.editor;
  const position = props.getPos();
  const transaction = position === undefined ? null : moveTextBlock(props.editor.state, position, direction);
  if (!transaction) return;
  const target = place.value.place + direction;
  const wasOpen = open.value;
  view.dispatch(transaction);
  announce(`Moved "${label.value}" ${direction === 1 ? "down" : "up"}.`);
  await nextTick();
  // The editor can make the card again at its new place, folded and without the focus.
  const moved = view.dom.querySelector(`[data-block-place="${target}"]`);
  if (wasOpen) moved?.dispatchEvent(new CustomEvent(REVEAL_FIELD));
  // At the end of the text, the arrow is off: the focus goes to the other one.
  const arrow = (way: string) => moved?.querySelector<HTMLButtonElement>(`[data-reorder-${way}]`);
  const [used, other] = direction === 1 ? [arrow("down"), arrow("up")] : [arrow("up"), arrow("down")];
  (used?.disabled ? other : used)?.focus();
}

function duplicate(): void {
  const position = props.getPos();
  if (position === undefined) return;
  announce(`Copied "${label.value}".`);
  props.editor.view.dispatch(copyTextBlock(props.editor.state, position));
}

function remove(): void {
  const { state, view } = props.editor;
  const position = props.getPos();
  if (position === undefined) return;
  announce(`Removed "${label.value}".`);
  view.dispatch(removeTextBlock(state, position));
  view.focus();
}

// The text itself has the languages, not a field in it.
provideFieldTranslations(computed(() => null));
provideTextLanguage(text.lang);
// The path in a tag is from the entry's folder, whose name can change until the entry is created.
const mediaFolder = inject(MEDIA_FOLDER, undefined);
if (mediaFolder) provide(MEDIA_FOLDER, computed(() => (mediaFolder.value?.isNew ? null : mediaFolder.value)));
</script>

<template>
  <!-- `tabindex`: a click between the fields must not give the focus to the text. `lang`: of the editor's words, in a text of another language. -->
  <NodeViewWrapper
    tabindex="-1"
    lang="en"
    :class="['text-block card leading-normal outline-none', selected && 'ring-2 ring-accent']"
    :data-block-place="place.place"
    @reveal-field="open = true"
  >
    <RowCard
      v-if="block"
      :label="label"
      :open="open"
      :target="path"
      :first="place.first"
      :last="place.last"
      :locked="locked"
      :at-max="false"
      :at-min="false"
      :has-issue="hasIssue"
      :missing="0"
      @toggle="open = !open"
      @duplicate="duplicate"
      @remove="remove"
      @move="move"
    >
      <template #heading>
        <BlockTile :icon="block.icon" :thumbnail="card.thumbnail" />
        <span class="ml-1 min-w-0">
          <span class="block truncate text-sm font-medium">{{ card.title }}</span>
          <span v-if="card.summary" class="block truncate text-xs text-muted">{{ card.summary }}</span>
        </span>
      </template>

      <div :data-field-path="path" tabindex="-1" class="outline-none">
        <FieldList :fields="block.fields" :model-value="values" :path="path" :issues="text.issues.value" :disabled="locked" @update:model-value="update" />
      </div>
    </RowCard>
  </NodeViewWrapper>
</template>
