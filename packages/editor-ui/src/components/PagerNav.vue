<script setup lang="ts">
/** The pages of a long list: where the page is in the list, and Previous and Next. Shows nothing for one page. */

import { ChevronLeft, ChevronRight } from "@lucide/vue";

import type { Page } from "@/lib/paging";

defineProps<{ paged: Page<unknown>; total: number }>();
const emit = defineEmits<{ go: [page: number] }>();
</script>

<template>
  <nav v-if="paged.pages > 1" aria-label="Pages" class="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-muted">
    <p>{{ paged.first }}–{{ paged.last }} of {{ total }}</p>
    <div class="flex items-center gap-1">
      <button type="button" class="btn-ghost px-2" :disabled="paged.page === 1" @click="emit('go', paged.page - 1)">
        <ChevronLeft :size="15" aria-hidden="true" />
        Previous
      </button>
      <span aria-current="page" class="px-2">Page {{ paged.page }} of {{ paged.pages }}</span>
      <button type="button" class="btn-ghost px-2" :disabled="paged.page === paged.pages" @click="emit('go', paged.page + 1)">
        Next
        <ChevronRight :size="15" aria-hidden="true" />
      </button>
    </div>
  </nav>
</template>
