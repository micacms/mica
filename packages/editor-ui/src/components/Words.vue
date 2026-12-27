<script setup lang="ts">
/** A text with something else in it, such as a link: each `{name}` in the text is the slot of that name, or a value. */
import { computed } from "vue";

import { t, type Text, type Values } from "@/lib/language";

const props = defineProps<{ text: Text; values?: Values }>();

/** The words at the even places, and the names at the odd ones. */
const parts = computed(() => t(props.text, props.values).split(/\{(\w+)\}/));
</script>

<template>
  <template v-for="(part, index) in parts" :key="index"><slot v-if="index % 2 === 1" :name="part" /><template v-else>{{ part }}</template></template>
</template>
