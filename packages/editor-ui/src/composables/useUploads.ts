/**
 * The uploads of one place in the editor: the picker, a media field or the
 * Media view. It keeps the state of each file and the files that failed, so
 * that "Try again" sends only those.
 */

import { computed, ref } from "vue";

import { api, messageOf, type UploadedItem } from "@/api";
import { plural, t } from "@/lib/language";
import { uploadEach, type UploadState } from "@/lib/uploads";
import { useStaging } from "@/stores/staging";
import { useToast } from "@/stores/toast";

export interface UploadTarget {
  accept?: string;
  /** The folder that the editor opened. */
  folder?: string;
  /** The folder of the form. Mica takes it when the library has a folder for the collection. */
  ownFolder?: string;
}

/** Says that the library had some of the files already, so that the editor knows why no new file appears. */
function sayExisting(done: UploadedItem[]): void {
  const existing = done.filter((item) => item.existing);
  if (existing.length === 0) return;
  const [first] = existing;
  useToast().info(
    plural(existing.length, "This file is already in the media library.", "{count} files are already in the media library."),
    existing.length === 1 ? t('Mica uses "{file}" and stores no copy.', { file: first!.path.replace("/media/", "") }) : t("Mica uses them and stores no copies."),
  );
}

export function useUploads() {
  const states = ref<UploadState[]>([]);
  const failed = ref<File[]>([]);
  const busy = ref(false);
  let target: UploadTarget = {};

  const sent = computed(() => states.value.filter((state) => state.status === "done" || state.status === "failed").length);

  async function run(files: readonly File[], to: UploadTarget = {}): Promise<UploadedItem[]> {
    if (files.length === 0 || busy.value) return [];
    target = to;
    busy.value = true;
    try {
      const result = await uploadEach(
        files,
        (file) => api.media.uploadOne(file, target),
        (next) => (states.value = next),
        (error) => messageOf(error, t("The upload failed.")),
      );
      failed.value = result.failed;
      // An upload is a pending change of its own, even before the form is saved.
      if (result.done.length > 0) void useStaging().refresh();
      sayExisting(result.done);
      return result.done;
    } finally {
      busy.value = false;
    }
  }

  /** Sends the failed files again, to the same place. */
  const retry = (): Promise<UploadedItem[]> => run(failed.value, target);

  function clear(): void {
    states.value = [];
    failed.value = [];
  }

  return { states, failed, busy, sent, run, retry, clear };
}
