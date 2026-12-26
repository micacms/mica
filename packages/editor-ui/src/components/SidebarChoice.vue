<script setup lang="ts" generic="Value extends string">
/** One of a few settings that this browser keeps, such as the appearance: a row of buttons in the sidebar. */

import type { Component } from "vue";

defineProps<{
  legend: string;
  name: string;
  /** `label` is the name that a screen reader says. `lang` is its language when it is not the editor's. The row shows the icon, or else `short`. */
  options: Array<{ value: Value; label: string; lang?: string; icon?: Component; short?: string }>;
}>();

const chosen = defineModel<Value>({ required: true });
</script>

<template>
  <fieldset>
    <legend class="sr-only">{{ legend }}</legend>
    <p class="mb-1.5 text-xs font-semibold text-muted" aria-hidden="true">{{ legend }}</p>
    <div class="grid grid-cols-3 gap-0.5 rounded-full border border-line bg-surface p-0.5">
      <label
        v-for="option in options"
        :key="option.value"
        :title="option.label"
        class="flex h-7 cursor-pointer items-center justify-center rounded-full text-ink-soft transition hover:text-ink has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-info"
      >
        <input v-model="chosen" type="radio" :name="name" class="sr-only" :value="option.value" />
        <component :is="option.icon" v-if="option.icon" :size="14" aria-hidden="true" />
        <span v-else class="text-[11px] font-semibold" aria-hidden="true">{{ option.short }}</span>
        <span class="sr-only" :lang="option.lang">{{ option.label }}</span>
      </label>
    </div>
  </fieldset>
</template>
