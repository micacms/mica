<script setup lang="ts">
/** The advice of a form in one line above it, with a way to each field that has some. Not an alert: nothing is wrong. */

import { computed, ref } from "vue";

import type { FieldMap } from "@micacms/core/internal";

import type { FormAdvice } from "@/composables/useAdvice";
import { toCheck } from "@/lib/advice";
import { placeAround, placeLabel } from "@/lib/field-labels";
import { focusField, formRootOf } from "@/lib/focus";
import { t } from "@/lib/language";

const props = defineProps<{ advice: FormAdvice; fields: FieldMap; values: Record<string, unknown> }>();

const root = ref<HTMLElement | null>(null);
const count = computed(() => props.advice.items.value.length);
const failed = computed(() => props.advice.failed.value);
const places = computed(() => {
  const counts = new Map<string, number>();
  for (const { path } of props.advice.items.value) counts.set(path, (counts.get(path) ?? 0) + 1);
  const labels = [...counts.keys()].map((path) => placeLabel(props.fields, path));
  return [...counts].map(([path, number], index) => {
    const label = labels[index]!;
    const { block, group } = placeAround(props.fields, props.values, path);
    // A group is named only where two fields have the same label.
    const around = block ?? (labels.indexOf(label) === labels.lastIndexOf(label) ? null : group);
    return { path, number, label: around ? t("{label} in {place}", { label, place: around }) : label };
  });
});
</script>

<template>
  <div v-if="count || failed.length" ref="root" class="mb-5 rounded-md bg-info-soft p-4 text-xs text-ink">
    <template v-if="count">
      <p class="text-sm font-medium">{{ toCheck(count) }}</p>
      <p class="mt-1 text-muted">{{ t("You can publish without a change here.") }}</p>
      <ul class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        <li v-for="place in places" :key="place.path">
          <button type="button" class="underline underline-offset-2 hover:no-underline" @click="focusField(place.path, formRootOf(root))">
            {{ place.label }}</button
          >&nbsp;({{ place.number }})
        </li>
      </ul>
    </template>
    <p v-if="failed.length" :class="['text-muted', count && 'mt-1.5']">
      {{ t("The text was not checked by {names}. The next save tries again. If this stays, tell the person who runs Mica.", { names: failed.join(", ") }) }}
    </p>
  </div>
</template>
