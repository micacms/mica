<script setup lang="ts">
/**
 * Modal media browser: pick from the library, or upload on the spot.
 *
 * A file is identified by its path in the content repository. There is no id
 * and no registry: what the picker hands back is what the field stores and what
 * a reviewer sees in the diff.
 *
 * The search filters in the browser rather than on the server. The list is a
 * walk of the content tree, already fetched whole, so a round trip per
 * keystroke would buy nothing. The picker shows one page of files at a time, so
 * that the browser loads only the images of that page.
 *
 * Focus is trapped while open and returned to the trigger on close
 * (`useDialogFocus`), so the dialog is usable from the keyboard alone.
 */

import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue";
import { Folder, X } from "@lucide/vue";

import { acceptedFileTypes, folderForUpload, MEDIA_DIR, MEDIA_FILE_TYPES, mediaFileTypeOf, type MediaAccept } from "@micacms/core/internal";

import { api, messageOf, type MediaItem, type UploadedItem } from "@/api";
import { folderLabel, foldersIn, isBelow, isInFolder } from "@/lib/media-folder";
import { pageOf } from "@/lib/paging";
import { describeReferrer } from "@/lib/referrers";
import { useMediaUses } from "@/stores/media-uses";
import PagerNav from "@/components/PagerNav.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import UploadList from "@/components/UploadList.vue";
import { useDialogFocus } from "@/composables/useDialogFocus";
import { useUploads } from "@/composables/useUploads";
import { formatNumber } from "@/lib/format";
import { listOf, plural, t } from "@/lib/language";
import { inLanguage } from "@/lib/messages";
import { useToast } from "@/stores/toast";

const props = withDefaults(
  defineProps<{
    open: boolean;
    accept?: MediaAccept;
    multiple?: boolean;
    /** Paths already chosen by the field, shown as ticked. */
    selected?: string[];
    /** The folder of the form in the library: its files come first. Uploads go there when no folder is open and the library has a folder for the collection. */
    folder?: string;
  }>(),
  { accept: "any", multiple: false, selected: () => [] },
);

const emit = defineEmits<{ close: []; choose: [MediaItem[]] }>();

const toast = useToast();

const all = ref<MediaItem[]>([]);
const loading = ref(false);
/** Why the files could not be loaded: the library is then not "empty". */
const loadError = ref<string | null>(null);
const uploads = useUploads();
const uploading = uploads.busy;
const search = ref("");
const picked = ref<string[]>([]);
const dialog = ref<HTMLElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const id = useId();
const { trapTab } = useDialogFocus(() => props.open, dialog, searchInput);

/** The types this field takes; null for `"any"`, which shows every file. */
const acceptedTypes = computed(() => (props.accept === "any" ? null : acceptedFileTypes(props.accept)));

// Extensions as well as types: a browser does not know `application/gpx+xml` for a `.gpx` file.
const acceptAttribute = computed(() =>
  acceptedTypes.value
    ?.flatMap((type) => [...MEDIA_FILE_TYPES[type].mimeTypes, ...MEDIA_FILE_TYPES[type].extensions.map((extension) => `.${extension}`)])
    .join(","),
);

const acceptText = computed(() => {
  const labels = (acceptedTypes.value ?? []).map((type) => inLanguage(MEDIA_FILE_TYPES[type].label));
  if (labels.length === 0) return t("Images, documents and data files");
  return listOf(labels, "disjunction");
});

/** The files that this field can take. */
const usable = computed(() => all.value.filter((item) => !acceptedTypes.value || acceptedTypes.value.some((type) => type === mediaFileTypeOf(item.mimeType))));

/** The open folder of the library. The list has the files in it and below it, so that a small library needs no folders. */
const openFolder = ref("");
const folderName = ref<HTMLElement[]>([]);
/** The clicked button goes away, so the keyboard focus goes to the name of the folder, or to the search at the top. */
async function goTo(folder: string): Promise<void> {
  openFolder.value = folder;
  await nextTick();
  (folderName.value[0] ?? searchInput.value)?.focus();
}
/** Where an upload goes, as the server decides it, without `media/`; "" for the main folder. */
const uploadsTo = computed(() => openFolder.value || folderForUpload(all.value.map((item) => item.path), props.folder).split("/").slice(1).join("/"));
const subfolders = computed(() => foldersIn(usable.value.map((item) => item.path), openFolder.value));
const trail = computed(() => {
  const parts = openFolder.value.split("/").filter(Boolean);
  return parts.map((name, index) => ({ name, folder: parts.slice(0, index + 1).join("/") }));
});

const items = computed(() => {
  const term = search.value.trim().toLowerCase();

  const found = usable.value.filter((item) => {
    if (!isBelow(item.path, openFolder.value)) return false;
    // Over the whole path, so `projects/bleicherweg` finds a file by the entry
    // it belongs to and not only by its own name.
    return !term || item.path.toLowerCase().includes(term);
  });
  // The files of this form first: they are what the editor most often looks for.
  return [...found.filter(isOwn), ...found.filter((item) => !isOwn(item))];
});

const isOwn = (item: MediaItem): boolean => props.folder !== undefined && isInFolder(item.path, props.folder);

/** The files of the page in their groups. Without files of this form, the library needs no heading. */
const groups = computed(() => {
  const own = paged.value.items.filter(isOwn);
  const others = paged.value.items.filter((item) => !isOwn(item));
  return [
    { title: t("From this page"), items: own },
    { title: items.value.some(isOwn) ? t("All other files") : null, items: others },
  ].filter((group) => group.items.length > 0);
});

const emptyTitle = computed(() => {
  if (!search.value) return t("No files yet.");
  return openFolder.value
    ? t("Nothing in \"{folder}\" matches \"{words}\".", { folder: openFolder.value, words: search.value })
    : t("Nothing matches \"{words}\".", { words: search.value });
});

const page = ref(1);
watch([search, openFolder], () => (page.value = 1));
const paged = computed(() => pageOf(items.value, page.value, 60));

const canConfirm = computed(() => picked.value.length > 0);

const isImage = (item: MediaItem): boolean => item.mimeType.startsWith("image/");

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    all.value = (await api.media.list()).items;
  } catch (error) {
    loadError.value = messageOf(error, t("Something went wrong."));
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.open,
  async (open) => {
    document.body.style.overflow = open ? "hidden" : "";
    if (!open) return;
    picked.value = [];
    search.value = "";
    openFolder.value = "";
    page.value = 1;
    // The files show at once, and their uses when they are known.
    void uses.load().catch(() => {});
    await load();
  },
);

onBeforeUnmount(() => {
  document.body.style.overflow = "";
});

function toggle(item: MediaItem): void {
  if (!props.multiple) {
    emit("choose", [item]);
    emit("close");
    return;
  }
  picked.value = picked.value.includes(item.path)
    ? picked.value.filter((path) => path !== item.path)
    : [...picked.value, item.path];
}

function confirm(): void {
  // In the order the editor ticked them, not the order the library lists them.
  const byPath = new Map(all.value.map((item) => [item.path, item]));
  const chosen = picked.value
    .map((path) => byPath.get(path))
    .filter((item): item is MediaItem => item !== undefined);

  emit("choose", chosen);
  emit("close");
}

async function upload(files: FileList | File[] | null): Promise<void> {
  const list = Array.from(files ?? []);
  if (list.length === 0) return;
  try {
    uploads.clear();
    const uploaded = await uploads.run(props.multiple ? list : list.slice(0, 1), {
      ...(Array.isArray(props.accept) ? { accept: props.accept.join(",") } : props.accept ? { accept: props.accept } : {}),
      ...(openFolder.value ? { folder: `${MEDIA_DIR}/${openFolder.value}` } : props.folder ? { ownFolder: props.folder } : {}),
    });
    await afterUpload(uploaded);
  } finally {
    if (fileInput.value) fileInput.value.value = "";
  }
}

async function retry(): Promise<void> {
  await afterUpload(await uploads.retry());
}

/** A single field takes the file at once; a list ticks the new files, in their order. */
async function afterUpload(uploaded: UploadedItem[]): Promise<void> {
  if (uploaded.length === 0) return;
  if (!props.multiple) {
    emit("choose", [uploaded[0]!]);
    emit("close");
    return;
  }
  await load();
  // A file that was in the library before can be in another folder than the open one.
  if (!uploaded.every((item) => isBelow(item.path, openFolder.value))) openFolder.value = "";
  search.value = "";
  picked.value = [...picked.value, ...uploaded.map((item) => item.path).filter((path) => !picked.value.includes(path))];
  const added = uploaded.filter((item) => !item.existing).length;
  if (added > 0 && uploads.failed.value.length === 0) toast.success(plural(added, "Uploaded {count} file.", "Uploaded {count} files."));
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  void upload(event.dataTransfer?.files ?? null);
}

/** Keeps Tab inside the dialog, and closes on Escape. */
function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") emit("close");
  else trapTab(event);
}

const uses = useMediaUses();
/** The names of what uses the file, for the tip. */
const usedBy = (item: MediaItem): string => (uses.usersOf(item.path) ?? []).map(describeReferrer).join(", ");

const formatSize = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${formatNumber(bytes / 1024 / 1024, 1)} MB`;
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 sm:items-center sm:p-6"
      @click.self="emit('close')"
      @keydown="onKeydown"
    >
      <div
        ref="dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`${id}-title`"
        class="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-t-xl border border-line bg-raised shadow-2xl sm:rounded-xl"
      >
        <header class="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <h2 :id="`${id}-title`" class="text-base font-semibold">{{ t("Media") }}</h2>

          <input
            ref="searchInput"
            v-model="search"
            type="search"
            :placeholder="t('Search files…')"
            class="input ml-auto max-w-56"
            :aria-label="t('Search media')"
          />

          <button type="button" class="btn-ghost -mr-2 px-2" @click="emit('close')">
            <X :size="20" aria-hidden="true" />
            <span class="sr-only">{{ t("Close") }}</span>
          </button>
        </header>

        <div
          class="min-h-0 flex-1 overflow-y-auto p-5"
          :class="dragging && 'bg-accent-soft'"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <label
            class="focus-within-ring mb-4 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-canvas/50 px-4 py-6 text-center transition hover:border-ink/40"
          >
            <input
              ref="fileInput"
              type="file"
              class="sr-only"
              :accept="acceptAttribute"
              :multiple="multiple"
              :disabled="uploading"
              @change="upload(($event.target as HTMLInputElement).files)"
            />
            <span class="text-sm font-medium">
              {{ uploading ? t("Uploading…") : t("Drop files here, or choose from your device") }}
            </span>
            <span class="text-xs text-muted">{{ acceptText }}</span>
            <span v-if="!loading && !loadError" class="text-xs text-muted">{{ uploadsTo ? t("New files go into the folder “{folder}”.", { folder: uploadsTo }) : t("New files go into the main folder.") }}</span>
          </label>
          <UploadList :states="uploads.states.value" :busy="uploads.busy.value" class="-mt-2 mb-4" @retry="retry" @dismiss="uploads.clear()" />

          <nav v-if="!loading && !loadError && (subfolders.length || openFolder)" :aria-label="t('Folders')" class="mb-4">
            <p v-if="openFolder" class="mb-2 flex flex-wrap items-center gap-x-1.5 text-sm">
              <button type="button" class="text-accent underline underline-offset-2" @click="goTo('')">{{ t("All media") }}</button>
              <template v-for="part in trail" :key="part.folder">
                <span aria-hidden="true" class="text-muted">/</span>
                <span v-if="part.folder === openFolder" ref="folderName" tabindex="-1" aria-current="true" class="font-medium">{{ part.name }}</span>
                <button v-else type="button" class="text-accent underline underline-offset-2" @click="goTo(part.folder)">{{ part.name }}</button>
              </template>
            </p>
            <ul v-if="subfolders.length" class="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              <li v-for="item in subfolders" :key="item.folder">
                <button
                  type="button"
                  class="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs font-medium transition hover:border-accent/40"
                  @click="goTo(item.folder)"
                >
                  <Folder :size="14" class="text-muted" aria-hidden="true" />{{ item.name }}
                  <span class="font-normal text-muted"><span aria-hidden="true">{{ item.count }}</span><span class="sr-only">{{ plural(item.count, "{count} file", "{count} files") }}</span></span>
                </button>
              </li>
            </ul>
          </nav>

          <StatusNotice v-if="loading" kind="loading" />

          <StatusNotice v-else-if="loadError" kind="error" :title="t('The media library could not be loaded')" :message="loadError" @retry="load" />

          <StatusNotice v-else-if="items.length === 0" kind="empty" :title="emptyTitle" />

          <template v-else>
            <section v-for="group in groups" :key="group.title ?? ''" class="mb-5 last:mb-0">
              <h3 v-if="group.title" class="mb-2 text-sm font-semibold">{{ group.title }}</h3>
              <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                <li v-for="item in group.items" :key="item.path">
                  <button
                    type="button"
                    :aria-pressed="picked.includes(item.path) || selected.includes(item.path)"
                    :class="[
                      'group block w-full overflow-hidden rounded-lg border text-left transition',
                      picked.includes(item.path)
                        ? 'border-accent ring-2 ring-accent/25'
                        : selected.includes(item.path)
                          ? 'border-accent/50'
                          : 'border-line hover:border-accent/40',
                    ]"
                    @click="toggle(item)"
                  >
                    <span class="media-backdrop block aspect-4/3">
                      <img
                        v-if="isImage(item)"
                        :src="api.media.url(item.path, 'small')"
                        alt=""
                        loading="lazy"
                        decoding="async"
                        class="h-full w-full object-cover"
                      />
                      <span
                        v-else
                        class="flex h-full w-full items-center justify-center text-xs font-medium uppercase text-muted"
                      >
                        {{ item.filename.split(".").at(-1) }}
                      </span>
                    </span>

                    <span class="block px-2 py-1.5">
                      <span class="block truncate text-xs font-medium">{{ item.filename }}</span>
                      <span v-if="!isOwn(item) && folderLabel(item.path)" class="block truncate text-[11px] text-muted" :title="item.path">
                        {{ folderLabel(item.path) }}
                      </span>
                      <span class="block text-[11px] text-muted">
                        {{ item.width ? `${item.width}×${item.height} · ` : "" }}{{ formatSize(item.size) }}
                      </span>
                      <span v-if="uses.label(item.path)" class="block truncate text-[11px] text-muted" :title="usedBy(item)">{{ uses.label(item.path) }}</span>
                    </span>
                  </button>
                </li>
              </ul>
            </section>
          </template>
          <PagerNav v-if="!loading && !loadError && items.length > 0" :paged="paged" :total="items.length" class="mt-3 px-0" @go="page = $event" />
        </div>

        <footer
          v-if="multiple"
          class="flex items-center justify-between gap-3 border-t border-line px-5 py-3"
        >
          <span class="text-sm text-muted">
            {{ t("{count} selected", { count: picked.length }) }}
          </span>
          <div class="flex gap-2">
            <button type="button" class="btn-secondary" @click="emit('close')">{{ t("Cancel") }}</button>
            <button type="button" class="btn-primary" :disabled="!canConfirm" @click="confirm">
              {{ picked.length ? t("Add {count}", { count: picked.length }) : t("Add") }}
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>
