<script setup lang="ts">
/** The button that adds a block, with the menu of the permitted blocks. One permitted block needs no choice. */

import { computed, nextTick, ref, useId, useTemplateRef } from "vue";
import { Plus } from "@lucide/vue";

import type { Block } from "@micacms/core/internal";

import { t } from "@/lib/language";
import BlockTile from "./BlockTile.vue";

const props = defineProps<{ blocks: Record<string, Block>; label: string; disabled?: boolean; buttonClass?: string }>();
const emit = defineEmits<{ add: [name: string] }>();

const id = useId();
const choices = computed(() => Object.entries(props.blocks));
const open = ref(false);
const button = useTemplateRef<HTMLButtonElement>("button");
const menu = useTemplateRef<HTMLElement>("menu");

defineExpose({ button });

async function toggle(): Promise<void> {
  if (choices.value.length === 1) return add(choices.value[0]![0]);
  open.value = !open.value;
  if (!open.value) return;
  await nextTick();
  menu.value?.scrollIntoView({ block: "nearest" });
  menu.value?.querySelector("button")?.focus({ preventScroll: true });
}

function add(name: string): void {
  open.value = false;
  emit("add", name);
}

/** Escape closes the menu, and goes no further: an overlay around the form stays open. */
function onEscape(event: KeyboardEvent): void {
  event.stopPropagation();
  open.value = false;
  button.value?.focus();
}

/** The focus that moves out of the menu closes it. Without a target, as after a click in Safari, it stays. */
function onFocusOut(event: FocusEvent): void {
  const target = event.relatedTarget as Node | null;
  if (target && target !== button.value && !menu.value?.contains(target)) open.value = false;
}
</script>

<template>
  <div @focusout="onFocusOut">
    <button
      ref="button"
      type="button"
      :class="buttonClass ?? 'btn-secondary'"
      :disabled="disabled"
      :aria-expanded="choices.length > 1 ? open : undefined"
      :aria-controls="open ? id : undefined"
      @click="toggle"
    >
      <Plus :size="16" aria-hidden="true" />
      {{ label }}
    </button>

    <slot />

    <ul v-if="open" :id="id" ref="menu" :aria-label="t('Blocks')" class="card mt-2 grid gap-1 p-2 shadow-lg sm:grid-cols-2" @keydown.esc="onEscape">
      <li v-for="[name, block] in choices" :key="name">
        <button type="button" class="flex w-full items-center gap-3 rounded-sm p-2 text-left hover:bg-subtle focus-visible:bg-subtle" @click="add(name)">
          <BlockTile :icon="block.icon" />
          <span class="min-w-0">
            <span class="block truncate text-sm font-medium">{{ block.label }}</span>
            <span v-if="block.description" class="block text-xs text-muted">{{ block.description }}</span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
