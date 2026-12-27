<script setup lang="ts">
/**
 * A colleague saved while this form was open. The editor sees both versions
 * and chooses: keep theirs, or save their own over it. Nothing is merged.
 */

import type { FieldMap } from "@micacms/core/internal";

import ChangeComparison from "@/components/ChangeComparison.vue";
import { t } from "@/lib/language";

defineProps<{
  /** `missing`: the saved version is gone, deleted or moved to another ID. */
  state: "loading" | "loaded" | "missing";
  theirs: Record<string, unknown> | null;
  mine: Record<string, unknown>;
  fields: FieldMap;
  busy: boolean;
}>();

const emit = defineEmits<{ keep: []; take: [] }>();
</script>

<template>
  <div role="alert" data-save-conflict tabindex="-1" class="mb-5 rounded-md border border-warning/15 bg-warning-soft p-4 focus:outline-none">
    <p class="text-sm font-medium text-warning">{{ t("Somebody else saved this while you were editing") }}</p>
    <p v-if="state === 'loading'" role="status" class="mt-1 text-xs text-muted">{{ t("Loading their version…") }}</p>
    <template v-else-if="state === 'loaded' && theirs">
      <p class="mt-1 text-xs text-muted">{{ t("Your changes are not saved yet. Their saved version, then yours:") }}</p>
      <ChangeComparison
        :comparison="{ before: theirs, after: mine }"
        :fields="fields"
        :labels="{ before: t('Their version'), after: t('Your version') }"
      />
      <div class="mt-2.5 flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" :disabled="busy" @click="emit('keep')">{{ t("Keep mine") }}</button>
        <button type="button" class="btn-ghost" :disabled="busy" @click="emit('take')">{{ t("Use theirs") }}</button>
      </div>
      <p class="mt-2 text-xs text-muted">{{ t("\"Keep mine\" saves your version over theirs. Mica notes who chose it.") }}</p>
    </template>
    <p v-else class="mt-1 text-xs text-muted">
      {{ t("It was deleted, or its ID changed. Your changes are still in the form and not saved. Copy what you need.") }}
    </p>
  </div>
</template>
