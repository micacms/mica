<script setup lang="ts">
/**
 * Covers `text`, `email`, `url` and `textarea`: a native control for plain text.
 *
 * It underlines the words that a plugin gives advice about. The browser cannot
 * style a part of the text in a native control, so the underlines are on a
 * transparent copy of the text, on top of the control.
 */

import { computed, ref, watch } from "vue";

import type { EmailField, TextareaField, TextField, UrlField } from "@micacms/core/internal";

import FieldAdvice from "./FieldAdvice.vue";
import FieldShell from "./FieldShell.vue";
import type { Advice } from "@/api";
import { useField, type FieldProps } from "@/composables/useField";
import { adviceId, partsOf, placeOf, stillIn } from "@/lib/advice";

const props = defineProps<FieldProps & { modelValue: unknown }>();
const emit = defineEmits<{ "update:modelValue": [string | null] }>();

const field = computed(() => props.field as TextField | EmailField | UrlField | TextareaField);
const { inputId, label, error, describedBy, hintId, errorId, advice: savedAdvice, adviceLineId, locked, lang } = useField(props);

const multiline = computed(() => field.value.kind === "textarea");
/** What an input and a textarea do not share. */
const attributes = computed(() => (field.value.kind === "textarea" ? { rows: field.value.rows ?? 4 } : { type: field.value.kind, autocomplete: "off" }));

const value = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));

const maxLength = computed(() =>
  "maxLength" in field.value ? (field.value.maxLength ?? null) : null,
);

// Only worth showing as the limit gets close.
const showCounter = computed(
  () => maxLength.value !== null && value.value.length > maxLength.value * 0.7,
);

function change(next: string): void {
  // Blank means "not filled in"; the model treats null as the empty state.
  emit("update:modelValue", next === "" ? null : next);
}

const control = ref<HTMLInputElement | HTMLTextAreaElement | null>(null);
const copy = ref<HTMLElement | null>(null);

const advice = computed(() => stillIn(value.value, savedAdvice.value));
const parts = computed(() => partsOf(value.value, advice.value));
const underlined = computed(() => advice.value.some((item) => item.quote));

function scrollLike(from: HTMLElement | null, to: HTMLElement | null): void {
  if (!from || !to) return;
  to.scrollLeft = from.scrollLeft;
  to.scrollTop = from.scrollTop;
}
watch(parts, () => scrollLike(control.value, copy.value), { flush: "post" });

function focusWords({ quote }: Advice): void {
  control.value?.focus();
  if (!quote) return;
  const end = placeOf(value.value, quote) + quote.text.length;
  control.value?.setSelectionRange(end, end);
}

function replaceWords({ quote }: Advice, suggestion: string): void {
  if (!control.value || !quote) return;
  const start = placeOf(value.value, quote);
  control.value.focus();
  control.value.setRangeText(suggestion, start, start + quote.text.length, "end");
  change(control.value.value);
}
</script>

<template>
  <FieldShell
    :input-id="inputId"
    :label="label"
    :description="field.description"
    :required="field.required"
    :error="error"
    :hint-id="hintId"
    :error-id="errorId"
  >
    <FieldAdvice :id="adviceLineId" :label="label" :items="advice" :locked="locked" :lang="lang" @focus="focusWords" @replace="replaceWords" @reveal="scrollLike(copy, control)">
      <div class="relative">
        <component
          :is="multiline ? 'textarea' : 'input'"
          :id="inputId"
          ref="control"
          v-bind="attributes"
          :lang="lang"
          :value="value"
          :placeholder="'placeholder' in field ? field.placeholder : undefined"
          :maxlength="maxLength ?? undefined"
          :required="field.required"
          :readonly="locked"
          :spellcheck="underlined ? false : undefined"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="describedBy"
          :class="['input', multiline && 'input-lines resize-y', error && 'input-invalid']"
          @input="change(($event.target as HTMLInputElement).value)"
          @scroll="scrollLike(control, copy)"
        />
        <!-- On one line: a space between the parts would be a space in the text. -->
        <div v-if="underlined" ref="copy" aria-hidden="true" :lang="lang" :class="['input input-copy', multiline && 'input-lines']"><span v-for="(part, index) in parts" :key="index" :class="part.item && 'advice-mark'" :data-advice="part.item ? adviceId(part.item) : undefined">{{ part.text }}</span></div>
      </div>
    </FieldAdvice>

    <p v-if="showCounter" class="mt-1 text-right text-xs text-muted">
      {{ value.length }} / {{ maxLength }}
    </p>
  </FieldShell>
</template>
