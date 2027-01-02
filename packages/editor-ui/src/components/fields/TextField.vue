<script setup lang="ts">
/** Covers `text`, `email`, `url` and `textarea`: a native control for plain text. */

import { computed } from "vue";

import type { EmailField, TextareaField, TextField, UrlField } from "@micacms/core/internal";

import FieldShell from "./FieldShell.vue";
import { useField, type FieldProps } from "@/composables/useField";

const props = defineProps<FieldProps & { modelValue: unknown }>();
const emit = defineEmits<{ "update:modelValue": [string | null] }>();

const field = computed(() => props.field as TextField | EmailField | UrlField | TextareaField);
const { inputId, label, error, describedBy, hintId, errorId, locked, lang } = useField(props);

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
    <component
      :is="multiline ? 'textarea' : 'input'"
      :id="inputId"
      v-bind="attributes"
      :lang="lang"
      :value="value"
      :placeholder="'placeholder' in field ? field.placeholder : undefined"
      :maxlength="maxLength ?? undefined"
      :required="field.required"
      :readonly="locked"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      :class="['input', multiline && 'resize-y', error && 'input-invalid']"
      @input="change(($event.target as HTMLInputElement).value)"
    />

    <p v-if="showCounter" class="mt-1 text-right text-xs text-muted">
      {{ value.length }} / {{ maxLength }}
    </p>
  </FieldShell>
</template>
