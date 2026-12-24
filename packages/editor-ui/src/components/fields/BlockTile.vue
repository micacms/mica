<script setup lang="ts">
/** The square at the start of a block's card: its image, else its icon. */
import type { BlockIcon } from "@micacms/core/internal";

import { api } from "@/api";
import { blockIcon } from "./block-icons";

defineProps<{ icon?: BlockIcon; thumbnail?: string | null }>();
</script>

<template>
  <img
    v-if="thumbnail"
    :src="api.media.url(thumbnail, 'small')"
    alt=""
    loading="lazy"
    decoding="async"
    class="size-11 shrink-0 rounded-sm bg-canvas object-cover"
  />
  <span v-else class="grid size-11 shrink-0 place-items-center rounded-sm bg-primary-soft text-primary" aria-hidden="true">
    <component :is="blockIcon(icon)" :size="20" />
  </span>
</template>
