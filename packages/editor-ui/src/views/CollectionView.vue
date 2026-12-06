<script setup lang="ts">
/**
 * Collection overview: a filterable list of entries.
 * Columns come from fields marked `listed` in the model.
 *
 * A row says "New" or "Changed" while the entry has saved changes that are
 * not on the website yet; removed entries are counted above the list. On a
 * multilingual site, a row counts its missing translations in each language,
 * and a filter shows the entries that miss one language.
 *
 * The server sends only what the list shows and searches all values
 * (docs/adr/0045-lists-above-the-scale-target.md). A long list shows one page at a time; a
 * collection in manual order shows all its entries, so that each can move.
 */

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChevronLeft, ChevronRight, Plus } from "@lucide/vue";
import { useRoute, useRouter } from "vue-router";

import { api, messageOf, type EntrySummary, type UnreadableEntry } from "@/api";
import PageHeader from "@/components/PageHeader.vue";
import ReadOnlyNotice from "@/components/ReadOnlyNotice.vue";
import ReorderArrows from "@/components/ReorderArrows.vue";
import ReorderHandle from "@/components/ReorderHandle.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import { chooseFormLocale } from "@/composables/useFormLocale";
import { useReorder } from "@/composables/useReorder";
import { debounce } from "@/lib/debounce";
import { previewValue } from "@/lib/format";
import { addressOf as defaultAddress, hasLocalizedFields } from "@/lib/locales";
import { pageOf } from "@/lib/paging";
import { entryAddress } from "@/lib/pages";
import { useSchema } from "@/stores/schema";
import { useStaging } from "@/stores/staging";
import { useToast } from "@/stores/toast";

const props = defineProps<{ collection: string }>();

const schema = useSchema();
const staging = useStaging();
const toast = useToast();
const route = useRoute();
const router = useRouter();

/** Each entry's pending state, by ID, and the entries that publishing removes. */
const pendingStates = computed(() => {
  const states = new Map<string, "new" | "changed">();
  let removed = 0;
  for (const edit of staging.edits.value) {
    if (edit.target?.kind !== "entry" || edit.target.collection !== props.collection) continue;
    if (edit.state === "removed") removed += 1;
    else states.set(edit.target.id, edit.state);
  }
  return { states, removed };
});

const entries = ref<EntrySummary[]>([]);
const loading = ref(true);
/** Why the entries could not be loaded: the list is then not "empty". */
const loadError = ref<string | null>(null);
/** Entries whose files Mica cannot read. The list shows the others. */
const unreadable = ref<UnreadableEntry[]>([]);
/** The search, also in the address (`?q=`), so that the way back from an entry finds the same entries. */
const search = ref(typeof route.query["q"] === "string" ? route.query["q"] : "");
const reordering = ref(false);

const definition = computed(() => schema.collection(props.collection));
/** Under each title: the page's URL for a collection with a `url`, else the entry's ID, which is one part without a "/". */
// The default locale's page: a list shows one address for each entry.
const addressOf = (entry: EntrySummary): string => entryAddress(definition.value?.url, entry.id, entry.data, defaultAddress(schema.site.value?.locales));
const columns = computed(() => {
  const def = definition.value;
  if (!def) return [];
  // The title already has its own column, so do not repeat it.
  return def.listedFields.filter((key) => key !== def.titleField);
});

/** The languages that can miss translations: all but the default, in a collection with localized fields. */
const otherLocales = computed(() => {
  const locales = schema.site.value?.locales;
  if (!locales || !hasLocalizedFields(definition.value?.fields ?? {})) return [];
  return locales.list.filter((locale) => locale !== locales.default);
});

/** The filter "Missing translations" in the address (`?missing=de`), so that the dashboard can link to it. */
const missingIn = computed<string>({
  get: () => {
    const value = route.query["missing"];
    return typeof value === "string" && otherLocales.value.includes(value) ? value : "";
  },
  // A new filter starts on the first page.
  set: (next) => void router.replace({ query: { ...route.query, missing: next || undefined, page: undefined } }),
});

const filtered = computed(() => Boolean(search.value || missingIn.value));

/** The page in the address (`?page=2`), so that the way back from an entry comes to the same page. */
const pageNumber = computed<number>({
  get: () => Number(route.query["page"]) || 1,
  set: (next) => {
    void router.replace({ query: { ...route.query, page: next > 1 ? String(next) : undefined } });
    window.scrollTo({ top: 0 });
  },
});

/** The entries that have the search text, as the server found them; null until the first answer. */
const found = ref<EntrySummary[] | null>(null);
/** Counts the searches, so that only the answer to the last one is shown. */
let searches = 0;

async function searchNow(): Promise<void> {
  const term = search.value.trim();
  const run = ++searches;
  if (!term) return;
  // A new search starts on the first page; the same one, after the way back, keeps its page.
  if (route.query["q"] !== term) void router.replace({ query: { ...route.query, q: term, page: undefined } });
  try {
    const result = await api.entries.list(props.collection, term);
    if (run === searches) found.value = result.items;
  } catch (error) {
    if (run !== searches) return;
    found.value = [];
    toast.error(messageOf(error, "Could not search."));
  }
}

// The server searches every value of every entry: once the typing pauses.
const searchSoon = debounce(() => void searchNow(), 250);
watch(search, (term) => {
  if (term.trim()) return searchSoon();
  searchSoon.cancel();
  searches++;
  found.value = null;
  if (route.query["q"] !== undefined || route.query["page"] !== undefined) {
    void router.replace({ query: { ...route.query, q: undefined, page: undefined } });
  }
});

/** The entries to show, or null while the first answer to a search is on its way. */
const matching = computed<EntrySummary[] | null>(() => {
  const listed = search.value.trim() ? found.value : entries.value;
  if (!listed || !missingIn.value) return listed;
  return listed.filter((entry) => entry.missing?.some((item) => item.locale === missingIn.value));
});

const emptyTitle = computed(() =>
  search.value
    ? `Nothing matches "${search.value}".`
    : missingIn.value
      ? `No ${missingIn.value.toUpperCase()} translations are missing.`
      : `No ${definition.value?.label.toLowerCase()} yet.`,
);

/** With the filter on, the entry opens in the language that it misses. */
function openIn(): void {
  if (missingIn.value) chooseFormLocale(missingIn.value);
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const listed = await api.entries.list(props.collection);
    entries.value = listed.items;
    unreadable.value = listed.unreadable;
    orderRevision = listed.orderRevision;
  } catch (error) {
    entries.value = [];
    unreadable.value = [];
    loadError.value = messageOf(error, "Something went wrong.");
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
  if (search.value.trim()) void searchNow();
});
// A search that waits must not change the address of the next page, nor show its answer.
onBeforeUnmount(() => {
  searchSoon.cancel();
  searches++;
});

/**
 * Manual ordering.
 *
 * The order is a `_order.json` file listing IDs, so moving one entry is a
 * one-line diff rather than a rewrite of every entry in the collection. Each
 * move saves once, however far the entry goes: by drag or by the keyboard on
 * the handle, or one step with an arrow.
 */
async function saveOrder(next: EntrySummary[], moved: EntrySummary): Promise<void> {
  entries.value = next;
  if (next.map((entry) => entry.id).join("/") === savedOrder) return;

  reordering.value = true;
  try {
    ({ revision: orderRevision } = await api.entries.reorder(
      props.collection,
      next.map((entry) => entry.id),
      orderRevision,
    ));
    savedOrder = next.map((entry) => entry.id).join("/");
    void staging.refresh();
  } catch (error) {
    toast.error(messageOf(error, "Could not save the new order."));
    await load();
  } finally {
    reordering.value = false;
  }
}

/** The order on the server, so that a move that ends where it started saves nothing. */
let savedOrder = "";
/** The revision of the order the editor sees: a colleague's move in between is a conflict, not an overwrite. */
let orderRevision: string | null = null;
watch(loading, (isLoading) => {
  if (!isLoading) savedOrder = entries.value.map((entry) => entry.id).join("/");
});

// Reordering a filtered list would move the wrong neighbours.
const sortable = computed(() => (definition.value?.sortable ?? false) && !definition.value?.readOnly);
// A new order without the entries that cannot be read would move them to the end.
const canReorder = computed(() => sortable.value && !filtered.value && unreadable.value.length === 0);

/** The page of the list; null for a list in manual order, which shows all its entries. */
const paged = computed(() => (sortable.value || !matching.value ? null : pageOf(matching.value, pageNumber.value)));
const rows = computed(() => paged.value?.items ?? matching.value ?? []);

const reorder = useReorder<EntrySummary>({
  scope: () => `entries-${props.collection}`,
  items: () => entries.value,
  show: (next) => (entries.value = next),
  commit: saveOrder,
  id: (entry) => entry.id,
  label: (entry) => entry.title,
  disabled: () => reordering.value,
});
</script>

<template>
  <template v-if="definition">
    <PageHeader
      :title="definition.label"
      :subtitle="
        definition.description ??
        (loadError ? undefined : `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`)
      "
    >
      <RouterLink v-if="!definition.readOnly" :to="{ name: 'entry-new', params: { collection } }" class="btn-primary">
        <Plus :size="16" aria-hidden="true" />
        New {{ definition.labelSingular.toLowerCase() }}
      </RouterLink>
    </PageHeader>

    <div class="mx-auto max-w-5xl px-4 py-5 sm:px-6">
      <ReadOnlyNotice v-if="definition.readOnly" :reason="definition.readOnly" />
      <p v-if="pendingStates.removed > 0" role="status" class="mb-3 text-sm text-muted">
        {{ pendingStates.removed }} {{ pendingStates.removed === 1 ? "entry is" : "entries are" }} removed, and
        still on the website until you
        <RouterLink :to="{ name: 'changes' }" class="underline">publish</RouterLink>.
      </p>
      <div v-if="unreadable.length > 0" role="status" class="mb-3 rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">
          {{ unreadable.length === 1 ? "1 entry cannot be opened" : `${unreadable.length} entries cannot be opened` }}
        </p>
        <p class="mt-1 text-xs text-muted">
          Their files have a problem, so the list does not show them. Ask a developer to repair these files.
          <template v-if="sortable">You can change the order again after that.</template>
        </p>
        <ul class="mt-2 space-y-1 text-xs">
          <li v-for="entry in unreadable" :key="entry.id">
            <!-- The message names the file. -->
            <span class="font-mono">{{ entry.message }}</span>
          </li>
        </ul>
      </div>
      <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <input
          v-model="search"
          type="search"
          :placeholder="`Search ${definition.label.toLowerCase()}…`"
          class="input max-w-64"
          :aria-label="`Search ${definition.label}`"
          :aria-describedby="sortable && filtered ? 'order-paused' : undefined"
        />
        <select v-if="otherLocales.length > 0" v-model="missingIn" class="input w-auto" aria-label="Translations">
          <option value="">All entries</option>
          <option v-for="locale in otherLocales" :key="locale" :value="locale">Missing {{ locale.toUpperCase() }} translations</option>
        </select>
        <p v-if="sortable && filtered" id="order-paused" class="text-xs text-muted">Show all entries to change the order.</p>
      </div>
      <p id="order-help" class="sr-only">
        To move an entry with the keyboard, press Space on its handle, then the arrow keys, Home or End, and Space
        again to drop it. Escape puts it back. The arrows at the end of the row move it one step.
      </p>

      <StatusNotice
        v-if="loadError"
        kind="error"
        :title="`The ${definition.label.toLowerCase()} could not be loaded`"
        :message="loadError"
        @retry="load"
      />

      <div v-else class="card overflow-hidden">
        <StatusNotice v-if="loading || !matching" kind="loading" />

        <StatusNotice
          v-else-if="matching.length === 0"
          kind="empty"
          :title="emptyTitle"
        >
          <RouterLink
            v-if="!filtered && !definition.readOnly"
            :to="{ name: 'entry-new', params: { collection } }"
            class="btn-primary mt-4"
          >
            Create the first {{ definition.labelSingular.toLowerCase() }}
          </RouterLink>
        </StatusNotice>

        <template v-else>
        <table class="w-full text-sm">
          <caption class="sr-only">{{ definition.label }}</caption>
          <thead>
            <tr class="border-b border-line text-left text-xs text-muted">
              <th v-if="canReorder" scope="col" class="w-0 py-2 pl-2">
                <span class="sr-only">Move</span>
              </th>
              <th scope="col" class="px-4 py-2 font-medium">Title</th>
              <th
                v-for="column in columns"
                :key="column"
                scope="col"
                class="hidden px-4 py-2 font-medium md:table-cell"
              >
                {{ definition.fields[column]?.label ?? column }}
              </th>
              <th v-if="canReorder" scope="col" class="w-0 px-2 py-2">
                <span class="sr-only">Move up or down</span>
              </th>
            </tr>
          </thead>

          <tbody class="divide-y divide-line">
            <tr
              v-for="(entry, index) in rows"
              :key="entry.id"
              :class="['transition hover:bg-canvas', canReorder && reorder.isMoving(entry) && 'bg-accent-soft']"
              v-bind="canReorder ? reorder.row(entry) : {}"
            >
              <td v-if="canReorder" class="w-0 py-2.5 pl-2">
                <ReorderHandle
                  :label="entry.title"
                  described-by="order-help"
                  :disabled="reordering"
                  v-bind="reorder.handle(entry)"
                />
              </td>
              <!-- The whole cell opens the entry: the link's ::after covers it, and the link stays one stop for the keyboard. -->
              <td class="group relative px-4 py-2.5">
                <RouterLink
                  :to="{ name: 'entry', params: { collection, id: entry.id } }"
                  class="font-medium group-hover:underline after:absolute after:inset-0 after:content-['']"
                  @click="openIn"
                >
                  {{ entry.title }}
                </RouterLink>
                <span
                  v-for="item in entry.missing ?? []"
                  :key="item.locale"
                  class="count ml-2 bg-glint text-on-glint"
                >
                  <span aria-hidden="true">{{ item.locale.toUpperCase() }} {{ item.count }}</span>
                  <span class="sr-only">{{ item.count }} missing {{ item.locale.toUpperCase() }} translation{{ item.count === 1 ? "" : "s" }}</span>
                </span>
                <span v-if="pendingStates.states.has(entry.id)" class="status status-draft ml-2">
                  <template v-if="pendingStates.states.get(entry.id) === 'new'">New<span class="sr-only">, not published yet</span></template>
                  <template v-else>Changed<span class="sr-only"> since the last publication</span></template>
                </span>
                <span class="block font-mono text-xs text-muted">{{ addressOf(entry) }}</span>
              </td>

              <td
                v-for="column in columns"
                :key="column"
                class="hidden px-4 py-2.5 text-muted md:table-cell"
              >
                {{ previewValue(entry.data[column], definition.fields[column]) }}
              </td>

              <td v-if="canReorder" class="w-0 px-2 py-2.5">
                <ReorderArrows
                  :label="entry.title"
                  :target="reorder.target(entry)"
                  :first="index === 0"
                  :last="index === rows.length - 1"
                  :disabled="reordering"
                  @move="reorder.step(entry, $event)"
                />
              </td>
            </tr>
          </tbody>
        </table>
        <nav
          v-if="paged && paged.pages > 1"
          aria-label="Pages"
          class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted"
        >
          <p>{{ paged.first }}–{{ paged.last }} of {{ matching.length }}</p>
          <div class="flex items-center gap-1">
            <button type="button" class="btn-ghost px-2" :disabled="paged.page === 1" @click="pageNumber = paged.page - 1">
              <ChevronLeft :size="15" aria-hidden="true" />
              Previous
            </button>
            <span aria-current="page" class="px-2">Page {{ paged.page }} of {{ paged.pages }}</span>
            <button type="button" class="btn-ghost px-2" :disabled="paged.page === paged.pages" @click="pageNumber = paged.page + 1">
              Next
              <ChevronRight :size="15" aria-hidden="true" />
            </button>
          </div>
        </nav>
        </template>
      </div>
    </div>

  </template>

  <div v-else class="p-8 text-center text-sm text-muted">
    There is no collection called "{{ collection }}".
  </div>
</template>
