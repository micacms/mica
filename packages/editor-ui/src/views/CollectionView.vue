<script setup lang="ts">
/**
 * Collection overview: a list of entries to search, sort and filter.
 * The columns come from fields marked `listed` in the model, the order from its
 * `defaultSort`. Each editor can choose other columns, among those `listed:
 * "optional"` offers, and another order: the browser keeps the choice for the
 * collection (lib/list-view.ts). A filter by a column's value is in the address.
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
import { ArrowDown, ArrowUp, Columns3, Plus } from "@lucide/vue";
import { useRoute, useRouter } from "vue-router";

import { api, messageOf, type EntrySummary, type UnreadableEntry } from "@/api";
import PageHeader from "@/components/PageHeader.vue";
import PagerNav from "@/components/PagerNav.vue";
import ReadOnlyNotice from "@/components/ReadOnlyNotice.vue";
import ReorderArrows from "@/components/ReorderArrows.vue";
import ReorderHandle from "@/components/ReorderHandle.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import Words from "@/components/Words.vue";
import { chooseFormLocale } from "@/composables/useFormLocale";
import { useReorder } from "@/composables/useReorder";
import { debounce } from "@/lib/debounce";
import { previewValue } from "@/lib/format";
import { inSentence, plural, t } from "@/lib/language";
import { addressOf as defaultAddress, hasLocalizedFields } from "@/lib/locales";
import {
  chosenSort,
  FILTER_PREFIX,
  filterChoices,
  filterEntries,
  filterKind,
  filtersOf,
  nextSort,
  offeredColumns,
  preferencesKey,
  readPreferences,
  shownColumns,
  sortEntries,
  TITLE_COLUMN,
  withColumn,
  type ListPreferences,
  type ListSort,
} from "@/lib/list-view";
import { store, stored } from "@/lib/local-storage";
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

/** This editor's columns and order for the collection, kept by the browser. */
const preferences = ref<ListPreferences>(readPreferences(stored(preferencesKey(props.collection))));
function choose(next: ListPreferences): void {
  preferences.value = next;
  const empty = next.hidden === undefined && next.added === undefined && next.sort === undefined;
  store(preferencesKey(props.collection), empty ? null : JSON.stringify(next));
}

/** The columns the collection offers; the title has its own. */
const offered = computed(() => {
  const def = definition.value;
  return def ? offeredColumns(def.listedFields, def.optionalListedFields ?? [], def.titleField) : [];
});
const columns = computed(() => {
  const def = definition.value;
  return def ? shownColumns(preferences.value, def.listedFields, def.optionalListedFields ?? [], def.titleField) : [];
});
function showColumn(key: string, shown: boolean): void {
  choose(withColumn(preferences.value, definition.value?.listedFields ?? [], key, shown));
}

/** The model's order, as the server sends the list; null for the manual order. */
const modelSort = computed<ListSort | null>(() => {
  const def = definition.value;
  const sort = def?.defaultSort;
  if (!sort || sort.field === "position") return null;
  // The title field is the title's column.
  return sort.field === def.titleField ? { ...sort, field: TITLE_COLUMN } : sort;
});
/** The editor's own order, or null for the model's. */
const sort = computed(() => chosenSort(preferences.value, columns.value));
/** The order a column's header shows. */
const sortOf = (field: string): "ascending" | "descending" | undefined => {
  const now = sort.value ?? modelSort.value;
  return now?.field === field ? (now.direction === "asc" ? "ascending" : "descending") : undefined;
};
function sortBy(field: string | null): void {
  const next = field === null ? null : nextSort(sort.value, modelSort.value, field);
  const { sort: _sort, ...rest } = preferences.value;
  choose(next ? { ...rest, sort: next } : rest);
  firstPage();
}
function resetView(): void {
  choose({});
  firstPage();
}
function firstPage(): void {
  if (route.query["page"] !== undefined) void router.replace({ query: { ...route.query, page: undefined } });
}

/** The menu of columns closes on a click elsewhere, and on Escape. */
const columnsMenu = ref<HTMLDetailsElement | null>(null);
function closeColumnsMenu(event: Event): void {
  const menu = columnsMenu.value;
  if (!menu?.open) return;
  if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.contains(event.target as Node)) menu.open = false;
}
onMounted(() => {
  document.addEventListener("pointerdown", closeColumnsMenu);
  document.addEventListener("keydown", closeColumnsMenu);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", closeColumnsMenu);
  document.removeEventListener("keydown", closeColumnsMenu);
});

/** The filters in the address (`?filter.region=bern`), by the columns the list filters by. */
const filters = computed(() => {
  const fields = definition.value?.fields ?? {};
  return Object.fromEntries(Object.entries(filtersOf(route.query)).filter(([key]) => offered.value.includes(key) && filterKind(fields[key])));
});
/** A filter for each shown column that can have one, and for each filter that is on. */
const filterColumns = computed(() => {
  const fields = definition.value?.fields ?? {};
  return offered.value.filter((key) => filterKind(fields[key]) && (columns.value.includes(key) || key in filters.value));
});
/** The choices of each filter, from all entries: a search does not take choices away. */
const choicesOf = (key: string) => filterChoices(entries.value, key, definition.value?.fields[key]);
function filterBy(key: string, value: string): void {
  // A new filter starts on the first page.
  void router.replace({ query: { ...route.query, [`${FILTER_PREFIX}${key}`]: value || undefined, page: undefined } });
}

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

const filtered = computed(() => Boolean(search.value || missingIn.value || Object.keys(filters.value).length > 0));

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
    toast.error(messageOf(error, t("Could not search.")));
  }
}

// A link to the list without a search, such as in the menu, clears the box: the view stays.
watch(
  () => route.query["q"],
  (q) => {
    if (q === undefined && search.value) search.value = "";
  },
);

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

/** The entries to show, in the editor's order, or null while the first answer to a search is on its way. */
const matching = computed<EntrySummary[] | null>(() => {
  const listed = search.value.trim() ? found.value : entries.value;
  if (!listed) return null;
  const fields = definition.value?.fields ?? {};
  const missing = missingIn.value ? listed.filter((entry) => entry.missing?.some((item) => item.locale === missingIn.value)) : listed;
  return sortEntries(filterEntries(missing, filters.value, fields), sort.value, fields);
});

const emptyTitle = computed(() =>
  search.value
    ? t('Nothing matches "{text}".', { text: search.value })
    : missingIn.value && Object.keys(filters.value).length === 0
      ? t("No {language} translations are missing.", { language: missingIn.value.toUpperCase() })
      : filtered.value
        ? t("Nothing matches the filters.")
        : t("No {entries} yet.", { entries: inSentence(definition.value?.label ?? "") }),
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
    loadError.value = messageOf(error, t("Something went wrong."));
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
    toast.error(messageOf(error, t("Could not save the new order.")));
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

// Reordering a filtered or sorted list would move the wrong neighbours.
const sortable = computed(() => (definition.value?.sortable ?? false) && !definition.value?.readOnly);
const orderPaused = computed(() => sortable.value && (filtered.value || sort.value !== null));
// A new order without the entries that cannot be read would move them to the end.
const canReorder = computed(() => sortable.value && !orderPaused.value && unreadable.value.length === 0);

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
        (loadError ? undefined : plural(entries.length, '{count} entry', '{count} entries'))
      "
    >
      <RouterLink v-if="!definition.readOnly" :to="{ name: 'entry-new', params: { collection } }" class="btn-primary">
        <Plus :size="16" aria-hidden="true" />
        {{ t("New {entry}", { entry: inSentence(definition.labelSingular) }) }}
      </RouterLink>
    </PageHeader>

    <div class="mx-auto max-w-5xl px-4 py-5 sm:px-6">
      <ReadOnlyNotice v-if="definition.readOnly" :reason="definition.readOnly" />
      <p v-if="pendingStates.removed > 0" role="status" class="mb-3 text-sm text-muted">
        <Words
          :text="pendingStates.removed === 1
            ? '{count} entry is removed, and still on the website until you {publish}.'
            : '{count} entries are removed, and still on the website until you {publish}.'"
          :values="{ count: pendingStates.removed }"
        >
          <template #publish><RouterLink :to="{ name: 'changes' }" class="underline">{{ t("publish") }}</RouterLink></template>
        </Words>
      </p>
      <div v-if="unreadable.length > 0" role="status" class="mb-3 rounded-md border border-warning/15 bg-warning-soft p-4">
        <p class="text-sm font-medium text-warning">
          {{ plural(unreadable.length, "{count} entry cannot be opened", "{count} entries cannot be opened") }}
        </p>
        <p class="mt-1 text-xs text-muted">
          {{ t("Their files have a problem, so the list does not show them. Ask a developer to repair these files.") }}
          <template v-if="sortable">{{ t("You can change the order again after that.") }}</template>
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
          :placeholder="t('Search {entries}…', { entries: inSentence(definition.label) })"
          class="input max-w-64"
          :aria-label="t('Search {entries}', { entries: definition.label })"
          :aria-describedby="orderPaused ? 'order-paused' : undefined"
        />
        <select v-if="otherLocales.length > 0" v-model="missingIn" class="input w-auto" :aria-label="t('Translations')">
          <option value="">{{ t("All entries") }}</option>
          <option v-for="locale in otherLocales" :key="locale" :value="locale">{{ t("Missing {language} translations", { language: locale.toUpperCase() }) }}</option>
        </select>
        <select
          v-for="key in filterColumns"
          :key="key"
          :value="filters[key] ?? ''"
          class="input w-auto max-w-48"
          :aria-label="t('Filter by {field}', { field: definition.fields[key]?.label ?? key })"
          @change="filterBy(key, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">{{ t("{field}: all", { field: definition.fields[key]?.label ?? key }) }}</option>
          <option v-for="choice in choicesOf(key)" :key="choice.value" :value="choice.value">{{ choice.label }}</option>
        </select>
        <details v-if="offered.length > 0" ref="columnsMenu" class="relative ml-auto">
          <summary class="btn-ghost cursor-pointer list-none text-sm [&::-webkit-details-marker]:hidden">
            <Columns3 :size="16" aria-hidden="true" />
            {{ t("Columns") }}
          </summary>
          <div class="card absolute right-0 z-10 mt-1 w-56 space-y-1 p-3 text-sm">
            <label v-for="key in offered" :key="key" class="flex items-center gap-2">
              <input type="checkbox" :checked="columns.includes(key)" @change="showColumn(key, ($event.target as HTMLInputElement).checked)" />
              {{ definition.fields[key]?.label ?? key }}
            </label>
            <button type="button" class="btn-ghost mt-2 w-full justify-center text-xs" @click="resetView">{{ t("Columns and order of the model") }}</button>
          </div>
        </details>
        <button v-if="sort" type="button" class="btn-ghost text-xs" :class="offered.length > 0 ? '' : 'ml-auto'" @click="sortBy(null)">
          {{ sortable ? t("Manual order") : t("Default order") }}
        </button>
        <p v-if="orderPaused" id="order-paused" class="w-full text-xs text-muted">
          {{ t("Show all entries in the manual order to change the order.") }}
        </p>
      </div>
      <p id="order-help" class="sr-only">
        {{ t("To move an entry with the keyboard, press Space on its handle, then the arrow keys, Home or End, and Space again to drop it. Escape puts it back. The arrows at the end of the row move it one step.") }}
      </p>

      <StatusNotice
        v-if="loadError"
        kind="error"
        :title="t('The {entries} could not be loaded', { entries: inSentence(definition.label) })"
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
            {{ t("Create the first {entry}", { entry: inSentence(definition.labelSingular) }) }}
          </RouterLink>
        </StatusNotice>

        <template v-else>
        <table class="w-full text-sm">
          <caption class="sr-only">{{ definition.label }}</caption>
          <thead>
            <tr class="border-b border-line text-left text-xs text-muted">
              <th v-if="canReorder" scope="col" class="w-0 py-2 pl-2">
                <span class="sr-only">{{ t("Move") }}</span>
              </th>
              <th scope="col" class="px-4 py-2 font-medium" :aria-sort="sortOf(TITLE_COLUMN)">
                <button type="button" class="inline-flex items-center gap-1 hover:text-ink" @click="sortBy(TITLE_COLUMN)">
                  {{ t("Title") }}
                  <ArrowUp v-if="sortOf(TITLE_COLUMN) === 'ascending'" :size="12" aria-hidden="true" />
                  <ArrowDown v-else-if="sortOf(TITLE_COLUMN) === 'descending'" :size="12" aria-hidden="true" />
                </button>
              </th>
              <th
                v-for="column in columns"
                :key="column"
                scope="col"
                class="hidden px-4 py-2 font-medium md:table-cell"
                :aria-sort="sortOf(column)"
              >
                <button type="button" class="inline-flex items-center gap-1 text-left hover:text-ink" @click="sortBy(column)">
                  {{ definition.fields[column]?.label ?? column }}
                  <ArrowUp v-if="sortOf(column) === 'ascending'" :size="12" aria-hidden="true" />
                  <ArrowDown v-else-if="sortOf(column) === 'descending'" :size="12" aria-hidden="true" />
                </button>
              </th>
              <th v-if="canReorder" scope="col" class="w-0 px-2 py-2">
                <span class="sr-only">{{ t("Move up or down") }}</span>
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
                  <span class="sr-only">{{ plural(item.count, "{count} missing {language} translation", "{count} missing {language} translations", { language: item.locale.toUpperCase() }) }}</span>
                </span>
                <span v-if="pendingStates.states.has(entry.id)" class="status status-draft ml-2">
                  <template v-if="pendingStates.states.get(entry.id) === 'new'">{{ t("New") }}<span class="sr-only">{{ t(", not published yet") }}</span></template>
                  <template v-else>{{ t("Changed") }}<span class="sr-only"> {{ t("since the last publication") }}</span></template>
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
        <PagerNav v-if="paged" :paged="paged" :total="matching.length" class="border-t border-line" @go="pageNumber = $event" />
        </template>
      </div>
    </div>

  </template>

  <div v-else class="p-8 text-center text-sm text-muted">
    {{ t('There is no collection called "{name}".', { name: collection }) }}
  </div>
</template>
