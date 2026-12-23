<script setup lang="ts">
/** A list of blocks, read-only: the names of the blocks in their order. A save keeps the values as they are. */

import { computed } from "vue";

import { ROW_KEY, type BlocksField } from "@micacms/core/internal";

import FieldShell from "./FieldShell.vue";
import { useField, type FieldProps } from "@/composables/useField";
import { blockLabel } from "@/lib/blocks";

const props = defineProps<FieldProps & { modelValue: unknown }>();

const field = computed(() => props.field as BlocksField);
const { inputId, hintId, errorId, label, error } = useField(props);

const items = computed<Record<string, unknown>[]>(() => (Array.isArray(props.modelValue) ? props.modelValue : []));

/** The first problem in a block, for a problem that has no control of its own here. */
function issueIn(index: number): string | undefined {
  const at = `${props.path}.${index}`;
  return props.issues?.find((issue) => issue.path === at || issue.path.startsWith(`${at}.`))?.message;
}
</script>

<template>
  <FieldShell
    :input-id="inputId"
    :hint-id="hintId"
    :error-id="errorId"
    :label="label"
    :description="field.description"
    :required="field.required"
    :error="error"
    as="text"
  >
    <ol v-if="items.length > 0" :aria-labelledby="`${inputId}-label`" class="card divide-y divide-line">
      <li v-for="(item, index) in items" :key="String(item[ROW_KEY] ?? index)" class="px-4 py-2.5 text-sm">
        {{ blockLabel(field, item) }}
        <p v-if="issueIn(index)" class="field-error">{{ issueIn(index) }}</p>
      </li>
    </ol>
    <p class="field-hint">{{ items.length > 0 ? "You cannot change these blocks here." : "No blocks yet. You cannot add blocks here." }}</p>
  </FieldShell>
</template>
