<script setup lang="ts">
/**
 * The advice about one field, around its control (the slot). The control
 * underlines the words (`data-advice`). A click on them opens a popover there,
 * with what is unusual and what can replace the words. The line below the
 * control opens it too, for the keyboard and for advice without words.
 */

import { computed, nextTick, ref, useId, watch } from "vue";

import type { Advice } from "@/api";
import { useFormAdvice } from "@/composables/useAdvice";
import { adviceId, toCheck } from "@/lib/advice";
import { t } from "@/lib/language";
import { inLanguage } from "@/lib/messages";

const props = defineProps<{ id: string; label: string; items: Advice[]; locked: boolean; lang?: string | undefined }>();
const emit = defineEmits<{
  /** Put the cursor after the words. */
  focus: [advice: Advice];
  replace: [advice: Advice, suggestion: string];
  /** The underlined words came into view. */
  reveal: [];
}>();

const form = useFormAdvice();
const messageId = useId();
const root = ref<HTMLElement | null>(null);
const line = ref<HTMLButtonElement | null>(null);
const popover = ref<HTMLElement | null>(null);
/** By its name, so that the popover stays open over a save, which brings new answers. */
const openId = ref<string | null>(null);
const position = ref({ left: "0px", top: "0px" });

const index = computed(() => props.items.findIndex((item) => adviceId(item) === openId.value));
const current = computed(() => props.items[index.value] ?? null);

const marks = () => [...(root.value?.querySelectorAll<HTMLElement>("[data-advice]") ?? [])];

/** Space between the words and the popover. */
const GAP = 6;

/** Puts the popover below the words, or above them when the window has no space below. */
function place(): void {
  const words = (marks().find((mark) => mark.dataset.advice === openId.value) ?? line.value)?.getClientRects()[0];
  if (!words || !root.value || !popover.value) return;
  const field = root.value.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = popover.value;
  const above = words.bottom + GAP + height > window.innerHeight && words.top - GAP - height > 0;
  const top = above ? words.top - GAP - height : words.bottom + GAP;
  const left = Math.max(0, Math.min(words.left - field.left, field.width - width));
  position.value = { left: `${left}px`, top: `${top - field.top}px` };
}

/** Goes to the words, and opens the popover with the focus. */
async function show(item: Advice): Promise<void> {
  openId.value = adviceId(item);
  marks()
    .find((mark) => mark.dataset.advice === openId.value)
    ?.scrollIntoView({ block: "nearest" });
  emit("reveal");
  await nextTick();
  place();
  popover.value?.focus({ preventScroll: true });
}

/** A click on underlined words. The focus stays in the text, so that the editor can type on. */
async function onClick({ clientX: x, clientY: y }: MouseEvent): Promise<void> {
  if (!window.getSelection()?.isCollapsed) return;
  // By place: the underlines of an input are on a copy of its text, which takes no clicks.
  const mark = marks().find((element) => [...element.getClientRects()].some(({ left, right, top, bottom }) => x >= left && x <= right && y >= top && y <= bottom));
  if (!mark) return;
  openId.value = mark.dataset.advice ?? null;
  await nextTick();
  place();
}

function close(): void {
  openId.value = null;
}

function use(item: Advice, suggestion: string): void {
  close();
  emit("replace", item, suggestion);
}

function ignore(item: Advice): void {
  close();
  form?.ignore(item);
  emit("focus", item);
}

/** A message says whether it was added. */
function add(item: Advice): void {
  close();
  void form?.add(item);
  emit("focus", item);
}

/** Escape closes only the popover: an overlay around the form stays open. Any other key in the text goes on with the text. */
function onKeydown(event: KeyboardEvent): void {
  const item = current.value;
  if (!item) return;
  const inside = popover.value?.contains(event.target as Node) ?? false;
  if (event.key === "Escape") {
    event.stopPropagation();
    close();
    if (inside) emit("focus", item);
  } else if (!inside && !["Tab", "Shift", "Control", "Alt", "Meta"].includes(event.key)) close();
}

function onFocusOut(event: FocusEvent): void {
  const target = event.relatedTarget as Node | null;
  if (target && !root.value?.contains(target)) close();
}

function onPointerDown(event: PointerEvent): void {
  if (!popover.value?.contains(event.target as Node)) close();
}

watch(current, (item, _before, onCleanup) => {
  // The advice is gone: it must not open again when an undo brings the words back.
  if (!item) return close();
  document.addEventListener("pointerdown", onPointerDown);
  onCleanup(() => document.removeEventListener("pointerdown", onPointerDown));
});
</script>

<template>
  <div ref="root" class="relative" @keydown.capture="onKeydown" @focusout="onFocusOut">
    <div @click="onClick" @input="close" @scroll.capture="place">
      <slot />
    </div>

    <!-- `data-field-action`: not a control that `focusField` focuses. -->
    <div
      v-if="current"
      ref="popover"
      role="dialog"
      tabindex="-1"
      :aria-labelledby="messageId"
      class="absolute z-30 w-72 max-w-full space-y-2 rounded-md border border-line bg-surface p-3 text-xs text-ink shadow-lg outline-none"
      :style="position"
    >
      <div :id="messageId">
        <p v-if="current.quote" :lang="lang" class="font-semibold break-words">{{ current.quote.text }}</p>
        <p>{{ inLanguage(current.message) }}</p>
      </div>
      <div v-if="!locked && current.suggestions.length" class="flex flex-wrap gap-1.5">
        <button
          v-for="suggestion in current.suggestions"
          :key="suggestion"
          type="button"
          data-field-action
          class="rounded-sm border border-line-strong bg-surface px-2 py-1 font-medium hover:bg-subtle"
          @click="use(current, suggestion)"
        >
          <span class="sr-only">{{ t("Use") }} </span><span :lang="lang">{{ suggestion }}</span>
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
        <button v-if="current.add" type="button" data-field-action class="underline underline-offset-2 hover:no-underline" @click="add(current)">{{ inLanguage(current.add.label) }}</button>
        <button type="button" data-field-action class="underline underline-offset-2 hover:no-underline" :title="t('Hide this in your browser')" @click="ignore(current)">{{ t("Ignore") }}</button>
        <button v-if="items.length > 1" type="button" data-field-action class="ml-auto underline underline-offset-2 hover:no-underline" @click="show(items[(index + 1) % items.length]!)">
          {{ t("Next") }}<span class="sr-only">{{ t(", this is {number} of {total}", { number: index + 1, total: items.length }) }}</span>
        </button>
      </div>
    </div>

    <button
      v-if="items.length"
      :id="id"
      ref="line"
      type="button"
      data-field-action
      aria-haspopup="dialog"
      :aria-expanded="current !== null"
      class="mt-1 text-xs text-info underline decoration-dotted underline-offset-2 hover:no-underline"
      @click="show(items[0]!)"
    >
      {{ toCheck(items.length) }}<span class="sr-only"> {{ t("in {label}", { label }) }}</span>
    </button>
  </div>
</template>
