<script setup lang="ts">
/**
 * One row of a list field in the form (`useRows`): a handle, the heading that folds the row, the buttons to copy,
 * remove and move it, and the row's fields. The heading's text is the `heading` slot, and the fields are the default
 * slot. A row without fields (`fixed`) does not fold and has no copy. A block in a text has no handle.
 */
import { ChevronDown, Copy, Trash2 } from "@lucide/vue";

import MissingTranslations from "./MissingTranslations.vue";
import ReorderArrows from "@/components/ReorderArrows.vue";
import ReorderHandle from "@/components/ReorderHandle.vue";
import { t } from "@/lib/language";

defineProps<{
  label: string;
  open: boolean;
  fixed?: boolean;
  /** The id of the text that explains how to move a row with the keyboard. */
  orderHelp?: string;
  /** The listeners and attributes of the handle, and the name of the row's arrows, from `useReorder`. */
  handle?: Record<string, unknown>;
  target: string;
  first: boolean;
  last: boolean;
  locked: boolean;
  atMax: boolean;
  atMin: boolean;
  hasIssue: boolean;
  /** The row's values that the form's language has not translated yet. */
  missing: number;
}>();
const emit = defineEmits<{ toggle: []; duplicate: []; remove: []; move: [direction: -1 | 1] }>();
</script>

<template>
  <!-- Rounded itself: the row does not clip, so that a list in a field can open over it (#350). -->
  <div :class="['flex items-center gap-1 rounded-t-md bg-canvas/60 py-2 pr-2 pl-1', !open && 'rounded-b-md']">
    <ReorderHandle v-if="handle && orderHelp" :label="label" :described-by="orderHelp" :disabled="locked" v-bind="handle" />
    <component
      :is="fixed ? 'div' : 'button'"
      :type="fixed ? undefined : 'button'"
      class="flex min-w-0 flex-1 items-center gap-2 text-left"
      :aria-expanded="fixed ? undefined : open"
      @click="fixed || emit('toggle')"
    >
      <ChevronDown
        v-if="!fixed"
        :size="16"
        :class="['h-4 w-4 shrink-0 text-muted transition', open && 'rotate-180']"
        aria-hidden="true"
      />
      <slot name="heading" />
      <span v-if="hasIssue" class="badge shrink-0 bg-danger-soft text-danger">{{ t("Needs attention") }}</span>
      <MissingTranslations v-if="missing" :count="missing" />
    </component>

    <div class="flex shrink-0 items-center gap-0.5">
      <button v-if="!fixed" type="button" class="btn-ghost px-1.5 py-1" :disabled="locked || atMax" @click="emit('duplicate')">
        <Copy :size="16" aria-hidden="true" />
        <span class="sr-only">{{ t("Duplicate \"{name}\"", { name: label }) }}</span>
      </button>

      <button type="button" class="btn-ghost px-1.5 py-1 hover:text-danger" :disabled="locked || atMin" @click="emit('remove')">
        <Trash2 :size="16" aria-hidden="true" />
        <span class="sr-only">{{ t("Remove \"{name}\"", { name: label }) }}</span>
      </button>

      <ReorderArrows :label="label" :target="target" :first="first" :last="last" :disabled="locked" @move="emit('move', $event)" />
    </div>
  </div>

  <div v-show="open" class="border-t border-line p-4">
    <slot />
  </div>
</template>
