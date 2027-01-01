<script setup lang="ts">
/**
 * Media library — the files that the content uses, in their folders.
 *
 * See what is there and where it is used, add to it, move, rename and replace
 * files, and delete what nothing uses. A move corrects the path in each entry
 * and settings page that uses the file. A delete is refused while something
 * uses it. All of it waits on the Changes page like every change.
 *
 * Alt text is deliberately not here. It is not a property of a file: the same
 * photograph means different things in different places, so it belongs to the
 * field that uses the image, next to the content it describes.
 *
 * A folder is there as long as a file is in it, as in Git. A search and the
 * filter for unused files look below the open folder. A large folder shows one
 * page of files at a time, so that the browser loads only their images.
 */

import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Folder, X } from "@lucide/vue";

import { toId } from "@micacms/core/internal";

import { api, messageOf, type MediaItem, type Referrer, type UploadedItem } from "@/api";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import InputDialog from "@/components/InputDialog.vue";
import PageHeader from "@/components/PageHeader.vue";
import PagerNav from "@/components/PagerNav.vue";
import StatusNotice from "@/components/StatusNotice.vue";
import UploadList from "@/components/UploadList.vue";
import Words from "@/components/Words.vue";
import { useUploads } from "@/composables/useUploads";
import { formatBytes } from "@/lib/format";
import { byName, plural, t, type Text } from "@/lib/language";
import { allFolders, folderLabel, foldersIn, isBelow, pathIn, toFolder, withoutExtension } from "@/lib/media-folder";
import { pageOf } from "@/lib/paging";
import { describeReferrer, referrerRoute } from "@/lib/referrers";
import { useMediaUses } from "@/stores/media-uses";
import { useStaging } from "@/stores/staging";
import { useToast } from "@/stores/toast";

const toast = useToast();

const items = ref<MediaItem[]>([]);
const loading = ref(true);
/** Why the files could not be loaded: the library is then not "empty". */
const loadError = ref<string | null>(null);
const uploads = useUploads();
const uploading = uploads.busy;
const search = ref("");
/** Which files the list shows: all, images only, the other files, or the ones that nothing uses. */
const show = ref<"all" | "images" | "files" | "unused">("all");
const dragging = ref(false);
const selected = ref<MediaItem | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const staging = useStaging();

/** Files ticked for a move or a delete. */
const chosen = ref(new Set<string>());
function toggleChosen(path: string): void {
  const next = new Set(chosen.value);
  if (!next.delete(path)) next.add(path);
  chosen.value = next;
}

const uses = useMediaUses();
/** Why a use cannot be ruled out, such as a collection that cannot be read. */
const usageProblem = ref<string | null>(null);
async function loadUses(options?: { fresh: boolean }): Promise<boolean> {
  try {
    await uses.load(options);
    const unreadable = uses.known.value?.unreadable ?? [];
    usageProblem.value = unreadable.length > 0 ? t("Mica cannot read {names}, so it cannot tell whether a file is used there.", { names: unreadable.join(", ") }) : null;
  } catch (error) {
    usageProblem.value = messageOf(error, t("Could not check where the files are used."));
  }
  return usageProblem.value === null;
}
const usedBy = computed(() => (selected.value ? uses.usersOf(selected.value.path) : null));
/** The selected file's dimensions: the list does not read files, so it has none. */
const dimensions = ref<{ width: number; height: number } | null>(null);

watch(selected, (item) => {
  dimensions.value = null;
  if (!item || !isImage(item)) return;
  void api.media.info(item.path).then(
    (info) => {
      // A slower answer for a file selected before must not show for this one.
      if (selected.value?.path === item.path && info.width && info.height) {
        dimensions.value = { width: info.width, height: info.height };
      }
    },
    () => {},
  );
});

/** Files that were never published: a delete removes them for good. */
const neverPublished = computed(
  () => new Set((staging.status.value?.changes ?? []).filter((change) => change.kind === "create").map((change) => change.path)),
);

/** Files that the last delete could not remove, with what uses them. */
const blocked = ref<Array<{ path: string; users: Referrer[] }>>([]);
const confirming = ref<string[] | null>(null);
const deleting = ref(false);
/** The files to delete that Discard cannot bring back. */
const gone = computed(() => (confirming.value ?? []).filter((path) => neverPublished.value.has(path)));

const details = ref<HTMLElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);

/** On a narrow page, the details cover the files, so the keyboard focus goes there. */
async function showDetails(item: MediaItem): Promise<void> {
  selected.value = selected.value?.path === item.path ? null : item;
  await nextTick();
  if (details.value && getComputedStyle(details.value).position === "fixed") details.value.focus();
}

/** The keyboard focus goes back to the tile of the file, which another page or a search can hide. */
function closeDetails(): void {
  (document.querySelector<HTMLElement>('li > button[aria-pressed="true"]') ?? searchInput.value)?.focus();
  selected.value = null;
}

/** Checks where the files are used first: a used file is named, not deleted. */
async function askDelete(paths: string[]): Promise<void> {
  blocked.value = [];
  if (!(await loadUses())) {
    toast.error(usageProblem.value!);
    return;
  }
  blocked.value = paths.flatMap((path) => {
    const users = uses.usersOf(path) ?? [];
    return users.length > 0 ? [{ path, users }] : [];
  });
  if (blocked.value.length === 0) confirming.value = paths;
}

async function remove(): Promise<void> {
  const paths = confirming.value;
  if (!paths) return;
  deleting.value = true;
  try {
    await api.media.remove(paths);
    toast.success(plural(paths.length, "Deleted {count} file.", "Deleted {count} files."), t("They leave the website when you publish."));
    confirming.value = null;
    chosen.value = new Set();
    await reload();
  } catch (error) {
    toast.error(messageOf(error, t("Could not delete.")));
  } finally {
    deleting.value = false;
  }
}

const isImage = (item: MediaItem): boolean => item.mimeType.startsWith("image/");

const MEDIA_PAGE_SIZE = 60;
const route = useRoute();
const router = useRouter();
/** The open folder in the address (`?folder=tours/ridge`), and "" for the top of the library. */
const folder = computed(() => (typeof route.query["folder"] === "string" ? route.query["folder"] : ""));
const folderRoute = (to: string) => ({ name: "media", query: to ? { folder: to } : {} });
/** The way to the open folder: each folder above it, and the folder itself. */
const trail = computed(() => {
  const parts = folder.value.split("/").filter(Boolean);
  return parts.map((name, index) => ({ name, folder: parts.slice(0, index + 1).join("/") }));
});
const folderNames = computed(() => allFolders(items.value.map((item) => item.path)));

const inFolder = computed(() => items.value.filter((item) => isBelow(item.path, folder.value)));
/** A search and "Not used" show files from the folders below too. */
const looksBelow = computed(() => search.value.trim() !== "" || show.value === "unused");
const subfolders = computed(() =>
  (looksBelow.value ? [] : foldersIn(items.value.map((item) => item.path), folder.value)).map((item) => ({
    ...item,
    image: items.value.find((file) => isImage(file) && isBelow(file.path, item.folder))?.path,
  })),
);

const shown = (item: MediaItem): boolean => {
  if (show.value === "all") return true;
  if (show.value === "unused") return uses.usersOf(item.path)?.length === 0;
  return (show.value === "images") === isImage(item);
};

/** In folder order, so that a page holds whole folders where it can. */
const matching = computed(() => {
  const term = search.value.trim().toLowerCase();
  return inFolder.value
    .filter(
      (item) =>
        (looksBelow.value || folderLabel(item.path) === folder.value) &&
        shown(item) &&
        (!term || item.path.toLowerCase().includes(term)),
    )
    .sort((a, b) => byName(folderLabel(a.path), folderLabel(b.path)) || byName(a.path, b.path));
});

/** The page in the address (`?page=2`), so that the way back comes to the same files. */
const pageNumber = computed<number>({
  get: () => Number(route.query["page"]) || 1,
  set: (next) => {
    void router.replace({ query: { ...route.query, page: next > 1 ? String(next) : undefined } });
    window.scrollTo({ top: 0 });
  },
});
watch([search, show], () => {
  if (pageNumber.value !== 1) pageNumber.value = 1;
});
watch(folder, () => {
  search.value = "";
  selected.value = null;
  chosen.value = new Set();
  blocked.value = [];
});
const paged = computed(() => pageOf(matching.value, pageNumber.value, MEDIA_PAGE_SIZE));

/** The files of the page, grouped by folder, in path order. The open folder needs no heading for its own files. */
const groups = computed(() => {
  const found = new Map<string, MediaItem[]>();
  for (const item of paged.value.items) {
    const name = folderLabel(item.path);
    const group = found.get(name);
    if (group) group.push(item);
    else found.set(name, [item]);
  }
  return [...found].sort(([a], [b]) => byName(a, b));
});

const empty = computed(() => {
  if (search.value) return { title: t('Nothing matches "{text}".', { text: search.value }), message: undefined };
  if (show.value === "unused") {
    if (usageProblem.value) return { title: t("Mica cannot tell which files are not used."), message: usageProblem.value };
    return uses.known.value ? { title: t("Every file here is used."), message: undefined } : { title: t("Checking where the files are used…"), message: undefined };
  }
  if (show.value !== "all" && inFolder.value.length > 0) return { title: t("No files of this kind here."), message: undefined };
  if (folder.value && inFolder.value.length === 0) return { title: t("This folder is empty."), message: t("Drag files here. The folder is saved with its first file.") };
  return { title: t("No files yet."), message: t("Drag files anywhere on this page to upload them.") };
});

/** As many files as an editor can still look through before a delete. */
const MAX_CHOSEN = 500;
const chooseAll = (): void => {
  chosen.value = new Set(matching.value.slice(0, MAX_CHOSEN).map((item) => item.path));
};

/** The open dialog for a name or a folder. `paths`: the files that it is for. */
const naming = ref<{ kind: "new-folder" | "rename" | "move" | "rename-folder"; value: string; paths: string[]; error: string | null } | null>(null);
const NAMING = {
  "new-folder": { title: "New folder", label: "Name", confirm: "Open the folder" },
  rename: { title: "Rename the file", label: "Name", confirm: "Rename" },
  move: { title: "Move to a folder", label: "Folder", confirm: "Move" },
  "rename-folder": { title: "Rename the folder", label: "Name", confirm: "Rename" },
} as const satisfies Record<string, Record<string, Text>>;
const wording = computed(() => NAMING[naming.value?.kind ?? "rename"]);
const nameOf = (path: string): string => path.split("/").at(-1)!;
const extensionOf = (path: string): string => /\.[^.]*$/.exec(nameOf(path))?.[0] ?? "";
const above = computed(() => folder.value.split("/").slice(0, -1).join("/"));

const namingHint = computed(() => {
  if (!naming.value) return null;
  if (naming.value.kind === "move") return t("Choose a folder, or write a new one, such as cities/hamburg. Leave it empty for the top of the library.");
  if (naming.value.kind === "new-folder") return t("The folder is saved with its first file.");
  return naming.value.kind === "rename" ? t("Mica corrects all pages that use the file.") : t("Mica corrects all pages that use the files in the folder.");
});

function ask(kind: "new-folder" | "rename" | "move" | "rename-folder", paths: string[] = []): void {
  if (moving.value) return;
  const value =
    kind === "rename" ? nameOf(paths[0]!).slice(0, -extensionOf(paths[0]!).length || undefined) : kind === "move" ? folderLabel(paths[0]!) : kind === "rename-folder" ? nameOf(folder.value) : "";
  naming.value = { kind, value, paths, error: null };
}

async function applyNaming(): Promise<void> {
  const dialog = naming.value;
  if (!dialog) return;
  const refuse = (message: string): void => void (naming.value = { ...dialog, error: message });
  const typed = dialog.value.trim();

  if (dialog.kind === "rename") {
    const from = dialog.paths[0]!;
    const wanted = withoutExtension(typed, extensionOf(from));
    const name = toId(wanted);
    if (!name) return refuse(t("Use letters and digits in the name."));
    const current = nameOf(from).slice(0, -extensionOf(from).length || undefined);
    if (wanted === current) return void (naming.value = null);
    if (name === current.toLowerCase()) return refuse(t("The new name is the same, without its capital letters. Write another name."));
    const to = pathIn(folderLabel(from), `${name}${extensionOf(from).toLowerCase()}`);
    if (items.value.some((item) => item.path.toLowerCase() === to.toLowerCase())) return refuse(t('This folder has a file "{name}" already.', { name: nameOf(to) }));
    naming.value = null;
    await move([{ from, to }], t("Renamed the file."));
    return;
  }

  const target = toFolder(dialog.kind === "move" ? typed : pathIn(dialog.kind === "new-folder" ? folder.value : above.value, typed).replace("/media/", ""), folderNames.value);
  if (target === null || (dialog.kind !== "move" && (typed === "" || target === ""))) return refuse(t("Use letters and digits in the name of a folder."));
  if (dialog.kind === "new-folder") {
    naming.value = null;
    await router.push(folderRoute(target));
    return;
  }
  if (dialog.kind === "move") {
    naming.value = null;
    const moves = dialog.paths.filter((path) => folderLabel(path) !== target).map((from) => ({ from, to: pathIn(target, nameOf(from)) }));
    if (moves.length > 0) await move(moves, target
      ? plural(moves.length, "Moved {count} file to {folder}.", "Moved {count} files to {folder}.", { folder: target })
      : plural(moves.length, "Moved {count} file to the top of the library.", "Moved {count} files to the top of the library."));
    return;
  }
  if (target === folder.value) return void (naming.value = null);
  if (folderNames.value.includes(target)) return refuse(t("There is a folder with this name already. Move the files into it instead."));
  naming.value = null;
  const from = `/media/${folder.value}/`;
  const moves = inFolder.value.map((item) => ({ from: item.path, to: `/media/${target}/${item.path.slice(from.length)}` }));
  if (await move(moves, t("Renamed the folder."))) await router.replace(folderRoute(target));
}

/** A change is on its way. The buttons then do nothing, and stay enabled, so that they keep the focus. */
const moving = ref(false);
/** Moves the files. The server corrects the pages that use them, in the same change. */
async function move(moves: Array<{ from: string; to: string }>, done: string): Promise<boolean> {
  moving.value = true;
  try {
    const { moved, documents } = await api.media.move(moves);
    toast.success(done, corrected(documents));
    const open = selected.value?.path;
    chosen.value = new Set();
    await reload(moved.find((item) => item.from === open)?.to ?? open);
    return true;
  } catch (error) {
    toast.error(messageOf(error, t("Could not move the files.")));
    return false;
  } finally {
    moving.value = false;
  }
}
const corrected = (documents: number): string =>
  [
    documents > 0 ? plural(documents, "Mica corrected the path in {count} place.", "Mica corrected the path in {count} places.") : "",
    t("The website changes when you publish."),
  ].filter(Boolean).join(" ");

const replaceInput = ref<HTMLInputElement | null>(null);
/** Puts another file in the place of the selected one: all pages that use it show the new file. */
async function replaceSelected(files: FileList | null): Promise<void> {
  const file = files?.[0];
  const old = selected.value;
  if (!file || !old) return;
  moving.value = true;
  try {
    const next = await api.media.replace(old.path, file);
    if (next.existing && next.path === old.path) toast.info(t("This is the same file."), t("Nothing changed."));
    else {
      toast.success(t("Replaced the file."), next.existing ? t('The library had this file already, so Mica uses "{file}".', { file: next.path.replace("/media/", "") }) : t("All pages that use it show the new file when you publish."));
    }
    await reload(next.path);
  } catch (error) {
    toast.error(messageOf(error, t("Could not replace the file.")));
  } finally {
    moving.value = false;
    if (replaceInput.value) replaceInput.value.value = "";
  }
}

/** After a change: the files, their uses and the Publish count, with the file `path` open. */
async function reload(path?: string): Promise<void> {
  void staging.refresh();
  await Promise.all([load(path), loadUses({ fresh: true })]);
}

const totalBytes = computed(() => items.value.reduce((sum, item) => sum + item.size, 0));

async function load(open?: string): Promise<void> {
  // The files stay on the page while they load again, so that the keyboard focus stays too.
  loading.value = items.value.length === 0;
  loadError.value = null;
  try {
    items.value = (await api.media.list()).items;
    // The chosen file may have gone from the repository between loads.
    const stillThere = items.value.find((item) => item.path === (open ?? selected.value?.path));
    selected.value = stillThere ?? null;
  } catch (error) {
    loadError.value = messageOf(error, t("Something went wrong."));
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void load();
  void loadUses();
});

async function upload(files: FileList | File[] | null): Promise<void> {
  const list = Array.from(files ?? []);
  if (list.length === 0) return;
  try {
    uploads.clear();
    await afterUpload(await uploads.run(list, folder.value ? { folder: `media/${folder.value}` } : {}));
  } finally {
    if (fileInput.value) fileInput.value.value = "";
  }
}

async function retry(): Promise<void> {
  await afterUpload(await uploads.retry());
}

async function afterUpload(uploaded: UploadedItem[]): Promise<void> {
  if (uploaded.length === 0) return;
  const added = uploaded.filter((item) => !item.existing).length;
  if (added > 0 && uploads.failed.value.length === 0) toast.success(plural(added, "Uploaded {count} file.", "Uploaded {count} files."));
  await load();
  // A file that was in the library before can be in another folder: show it.
  const first = items.value.find((item) => item.path === uploaded[0]!.path);
  if (first && folderLabel(first.path) !== folder.value) {
    await router.push(folderRoute(folderLabel(first.path)));
    // The new folder closes the details of the last file first.
    await nextTick();
  }
  selected.value = first ?? null;
}

async function copyPath(path: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(path);
    toast.success(t("Path copied."));
  } catch {
    // Clipboard access is denied in some browsers unless the page is focused.
    toast.error(t("Could not copy. Select the path and copy it by hand."));
  }
}
</script>

<template>
  <PageHeader
    :title="t('Media')"
    :subtitle="`${plural(items.length, '{count} file', '{count} files')} · ${formatBytes(totalBytes)}`"
  >
    <label class="btn-primary focus-within-ring cursor-pointer">
      <input
        ref="fileInput"
        type="file"
        multiple
        class="sr-only"
        :disabled="uploading"
        @change="upload(($event.target as HTMLInputElement).files)"
      />
      {{ uploading ? t("Uploading…") : t("Upload files") }}
    </label>
    <button type="button" class="btn-secondary" @click="ask('new-folder')">{{ t("New folder") }}</button>
  </PageHeader>

  <div
    class="mx-auto max-w-5xl px-4 py-5 sm:px-6"
    :class="dragging && 'rounded-md outline-2 outline-dashed outline-ink'"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop.prevent="
      dragging = false;
      upload($event.dataTransfer?.files ?? null);
    "
  >
    <UploadList :states="uploads.states.value" :busy="uploads.busy.value" class="mb-3" @retry="retry" @dismiss="uploads.clear()" />

    <nav v-if="folder" :aria-label="t('Folders')" class="mb-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
      <RouterLink :to="folderRoute('')" class="text-accent underline underline-offset-2">{{ t("All media") }}</RouterLink>
      <template v-for="part in trail" :key="part.folder">
        <span aria-hidden="true" class="text-muted">/</span>
        <span v-if="part.folder === folder" aria-current="page" class="font-medium">{{ part.name }}</span>
        <RouterLink v-else :to="folderRoute(part.folder)" class="text-accent underline underline-offset-2">{{ part.name }}</RouterLink>
      </template>
      <button v-if="inFolder.length" type="button" class="btn-ghost ml-1" @click="ask('rename-folder')">{{ t("Rename folder") }}</button>
    </nav>

    <div class="mb-3 flex flex-wrap items-center gap-2">
      <input
        ref="searchInput"
        v-model="search"
        type="search"
        :placeholder="t('Search by name or folder…')"
        class="input max-w-64"
        :aria-label="t('Search media')"
      />
      <select v-model="show" class="input w-auto" :aria-label="t('Show files')">
        <option value="all">{{ t("All files") }}</option>
        <option value="images">{{ t("Images") }}</option>
        <option value="files">{{ t("Other files") }}</option>
        <option value="unused">{{ t("Not used") }}</option>
      </select>
      <template v-if="chosen.size > 0">
        <span class="text-sm text-muted">{{ t("{count} selected", { count: chosen.size }) }}</span>
        <button type="button" class="btn-secondary" @click="ask('move', [...chosen])">{{ t("Move") }}</button>
        <button type="button" class="btn-danger" @click="askDelete([...chosen])">{{ t("Delete") }}</button>
        <button type="button" class="btn-ghost" @click="chosen = new Set()">{{ t("Clear selection") }}</button>
      </template>
      <button v-if="matching.length > 1 && chosen.size < Math.min(matching.length, MAX_CHOSEN)" type="button" class="btn-ghost" @click="chooseAll">
        {{ matching.length > MAX_CHOSEN ? t("Select the first {count}", { count: MAX_CHOSEN }) : t("Select all {count}", { count: matching.length }) }}
      </button>
    </div>

    <div v-if="blocked.length" role="alert" class="mb-3 rounded-md border border-warning/15 bg-warning-soft p-4">
      <p class="text-sm font-medium text-warning">
        {{ plural(blocked.length, "Not deleted: this file is still used", "Not deleted: these files are still used") }}
      </p>
      <ul class="mt-1.5 space-y-1 text-xs">
        <li v-for="item in blocked" :key="item.path">
          <Words text="{file} is used by {names}.">
            <template #file><span class="font-mono">{{ item.path.split("/").at(-1) }}</span></template>
            <template #names>
              <template v-for="(user, index) in item.users" :key="index">
                {{ index > 0 ? ", " : "" }}<RouterLink :to="referrerRoute(user)" class="underline underline-offset-2">{{ describeReferrer(user) }}</RouterLink>
              </template>
            </template>
          </Words>
        </li>
      </ul>
      <p class="mt-1.5 text-xs text-muted">{{ t("Remove the file there first, then delete it here.") }}</p>
    </div>

    <StatusNotice v-if="loading" kind="loading" />

    <StatusNotice v-else-if="loadError" kind="error" :title="t('The media library could not be loaded')" :message="loadError" @retry="load" />

    <div v-else-if="matching.length === 0 && subfolders.length === 0" class="card">
      <StatusNotice kind="empty" :title="empty.title" :message="empty.message" />
    </div>

    <!-- The space at the end lets the last files scroll out from under the sheet. -->
    <div v-else class="grid gap-5 lg:grid-cols-[1fr_20rem]" :class="selected && 'max-lg:pb-[65vh]'">
      <div class="space-y-6">
        <ul v-if="subfolders.length" :aria-label="t('Folders')" class="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
          <li v-for="item in subfolders" :key="item.folder">
            <RouterLink
              :to="folderRoute(item.folder)"
              class="flex items-center gap-2 overflow-hidden rounded-lg border border-line pr-3 transition hover:border-accent/40"
            >
              <span class="media-backdrop flex size-12 shrink-0 items-center justify-center">
                <img v-if="item.image" :src="api.media.url(item.image, 'small')" alt="" loading="lazy" class="h-full w-full object-cover" />
              </span>
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium" :title="item.name">{{ item.name }}</span>
                <span class="flex items-center gap-1 text-[11px] text-muted">
                  <Folder class="size-3.5" aria-hidden="true" />{{ plural(item.count, "{count} file", "{count} files") }}
                </span>
              </span>
            </RouterLink>
          </li>
        </ul>

        <section v-for="[name, files] in groups" :key="name">
          <h2 v-if="name !== folder" class="mb-2 font-mono text-xs text-muted">{{ name || "media" }}</h2>

          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <li v-for="item in files" :key="item.path" class="relative">
              <input
                type="checkbox"
                class="absolute left-1.5 top-1.5 z-10 size-6 cursor-pointer"
                :checked="chosen.has(item.path)"
                :aria-label="t('Select {name}', { name: item.filename })"
                @change="toggleChosen(item.path)"
              />
              <button
                type="button"
                :aria-pressed="selected?.path === item.path"
                :class="[
                  'block w-full overflow-hidden rounded-lg border text-left transition',
                  selected?.path === item.path
                    ? 'border-accent ring-2 ring-accent/25'
                    : 'border-line hover:border-accent/40',
                ]"
                @click="showDetails(item)"
              >
                <span class="media-backdrop block aspect-4/3">
                  <img
                    v-if="isImage(item)"
                    :src="api.media.url(item.path, 'small')"
                    alt=""
                    loading="lazy"
                    class="h-full w-full object-cover"
                  />
                  <span
                    v-else
                    class="flex h-full w-full items-center justify-center text-xs font-semibold uppercase text-muted"
                  >
                    {{ item.filename.split(".").at(-1) }}
                  </span>
                </span>

                <span class="block px-2 py-1.5">
                  <span class="block truncate text-xs font-medium">{{ item.filename }}</span>
                  <span class="block text-[11px] text-muted">{{ formatBytes(item.size) }}</span>
                  <span v-if="uses.label(item.path)" class="block truncate text-[11px] text-muted">{{ uses.label(item.path) }}</span>
                </span>
              </button>
            </li>
          </ul>
        </section>
        <PagerNav :paged="paged" :total="matching.length" class="card" @go="pageNumber = $event" />
      </div>

      <!-- On a narrow page, a sheet over the files: below the last file, nobody would see it. -->
      <aside
        v-if="selected"
        ref="details"
        tabindex="-1"
        :aria-label="t('File details')"
        @keydown.esc="closeDetails"
        class="card h-fit p-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:max-h-[65vh] max-lg:overflow-y-auto max-lg:rounded-b-none max-lg:shadow-2xl lg:sticky lg:top-5"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">{{ t("File details") }}</h2>
          <button type="button" class="btn-ghost -mr-2 px-2" @click="closeDetails">
            <X :size="16" aria-hidden="true" />
            <span class="sr-only">{{ t("Close the file details") }}</span>
          </button>
        </div>

        <div class="media-backdrop mt-3 overflow-hidden rounded-lg border border-line">
          <img
            v-if="isImage(selected)"
            :src="api.media.url(selected.path, 'small')"
            alt=""
            class="max-h-48 w-full object-contain"
          />
          <p v-else class="p-6 text-center text-xs text-muted">
            {{ selected.mimeType }}
          </p>
        </div>

        <dl class="mt-4 space-y-1 text-xs text-muted">
          <div class="flex justify-between gap-3">
            <dt>{{ t("Type") }}</dt>
            <dd>{{ selected.mimeType }}</dd>
          </div>
          <div v-if="dimensions" class="flex justify-between gap-3">
            <dt>{{ t("Dimensions") }}</dt>
            <dd>{{ dimensions.width }} × {{ dimensions.height }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt>{{ t("Size") }}</dt>
            <dd>{{ formatBytes(selected.size) }}</dd>
          </div>
        </dl>

        <!-- The path is the file's identity: it is what a field stores and what
             appears in the diff, so it is worth being able to copy. -->
        <div class="mt-3 border-t border-line pt-3">
          <p class="field-label">{{ t("Path") }}</p>
          <p class="mt-1 break-all font-mono text-[11px]">{{ selected.path }}</p>
        </div>

        <div class="mt-3 border-t border-line pt-3">
          <p class="field-label">{{ t("Used by") }}</p>
          <p v-if="usageProblem" class="mt-1 text-xs font-medium text-warning">{{ usageProblem }}</p>
          <p v-else-if="usedBy === null" class="mt-1 text-xs text-muted">{{ t("Checking…") }}</p>
          <p v-else-if="usedBy.length === 0" class="mt-1 text-xs text-muted">{{ t("Nothing uses this file.") }}</p>
          <ul v-if="usedBy?.length" class="mt-1 space-y-0.5 text-xs">
            <li v-for="(user, index) in usedBy" :key="index">
              <RouterLink :to="referrerRoute(user)" class="underline underline-offset-2">{{ describeReferrer(user) }}</RouterLink>
            </li>
          </ul>
        </div>

        <div class="mt-3 flex gap-2">
          <button type="button" class="btn-secondary flex-1" @click="copyPath(selected.path)">
            {{ t("Copy path") }}
          </button>
          <a
            :href="api.media.url(selected.path)"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-secondary flex-1"
          >
            {{ t("Open") }}
          </a>
        </div>
        <div class="mt-2 grid grid-cols-3 gap-2">
          <button type="button" class="btn-secondary" @click="ask('rename', [selected.path])">{{ t("Rename") }}</button>
          <button type="button" class="btn-secondary" @click="ask('move', [selected.path])">{{ t("Move") }}</button>
          <button type="button" class="btn-secondary" @click="moving || replaceInput?.click()">{{ t("Replace") }}</button>
          <input
            ref="replaceInput"
            type="file"
            class="hidden"
            :accept="isImage(selected) ? 'image/*' : extensionOf(selected.path)"
            :aria-label="t('Replace the file')"
            @change="replaceSelected(($event.target as HTMLInputElement).files)"
          />
        </div>
        <button
          type="button"
          class="btn-danger mt-2 w-full"
          :disabled="usedBy === null || usedBy.length > 0"
          @click="askDelete([selected.path])"
        >
          {{ t("Delete this file") }}
        </button>
        <p v-if="usedBy && usedBy.length > 0" class="mt-1 text-xs text-muted">{{ t("Remove it where it is used first.") }}</p>
      </aside>
    </div>
  </div>

  <InputDialog
    :open="naming !== null"
    :title="t(wording.title)"
    :label="t(wording.label)"
    :model-value="naming?.value ?? ''"
    :hint="namingHint"
    :error="naming?.error"
    :confirm-label="t(wording.confirm)"
    :options="naming?.kind === 'move' ? folderNames : []"
    @update:model-value="naming = naming && { ...naming, value: $event, error: null }"
    @confirm="applyNaming"
    @cancel="naming = null"
  />

  <ConfirmDialog
    :open="confirming !== null"
    :title="plural(confirming?.length ?? 0, 'Delete this file?', 'Delete {count} files?')"
    :confirm-label="t('Delete')"
    destructive
    :busy="deleting"
    @cancel="confirming = null"
    @confirm="remove"
  >
    <p>
      {{ plural(
        confirming?.length ?? 0,
        "Nothing uses it. It leaves the website when you publish. Until then, Discard on the Changes page brings it back.",
        "Nothing uses them. They leave the website when you publish. Until then, Discard on the Changes page brings them back.",
      ) }}
    </p>
    <p v-if="gone.length" class="mt-2 font-medium text-warning">
      {{ plural(gone.length, "{names} was never published: deleting cannot be undone.", "{names} were never published: deleting cannot be undone.", { names: gone.map(nameOf).join(", ") }) }}
    </p>
  </ConfirmDialog>
</template>
