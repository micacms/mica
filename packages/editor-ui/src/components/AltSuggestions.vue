<script setup lang="ts">
/** The alternative texts that a file has in other places, each as a button that takes it over. */

import { computed, onMounted } from "vue";

import { t } from "@/lib/language";
import { useMediaUses } from "@/stores/media-uses";

const props = defineProps<{ path: string }>();
const emit = defineEmits<{ choose: [string] }>();

const uses = useMediaUses();
const texts = computed(() => uses.altsOf(props.path).slice(0, 3));

onMounted(() => {
  // Only an offer: without an answer, the editor writes the text.
  if (!uses.known.value) void uses.load().catch(() => {});
});
</script>

<template>
  <div v-if="texts.length" class="mt-1 text-[11px] text-muted">
    <p>{{ t("Text from another place:") }}</p>
    <button
      v-for="text in texts"
      :key="text"
      type="button"
      class="mt-0.5 block text-left font-medium text-accent underline underline-offset-2"
      @click="emit('choose', text)"
    >
      <span class="sr-only">{{ t("Use the text") }} </span>“{{ text }}”
    </button>
  </div>
</template>
