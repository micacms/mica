<script setup lang="ts">
/**
 * The problems of a form, above it. Each one moves the focus to its field,
 * so a keyboard or screen-reader user gets there in one step.
 */

import type { FieldIssue } from "@micacms/core/internal";

import { ref } from "vue";

import { focusField, formRootOf } from "@/lib/focus";
import { plural } from "@/lib/language";
import { inLanguage } from "@/lib/messages";

defineProps<{ issues: FieldIssue[] }>();

const summary = ref<HTMLElement | null>(null);
</script>

<template>
  <div v-if="issues.length" ref="summary" role="alert" class="mb-5 rounded-md border border-danger/15 bg-danger-soft p-4">
    <p class="text-sm font-medium text-danger">
      {{ plural(issues.length, "{count} field needs attention", "{count} fields need attention") }}
    </p>
    <ul class="mt-1.5 space-y-0.5 text-xs text-danger">
      <li v-for="issue in issues" :key="issue.path">
        <button type="button" class="text-left underline underline-offset-2 hover:no-underline" @click="focusField(issue.path, formRootOf(summary))">
          {{ inLanguage(issue.message) }}
        </button>
      </li>
    </ul>
  </div>
</template>
