/**
 * Where the files of the media library are used, and their alternative texts.
 * One request answers for all files. The views load it again when they open,
 * because a colleague or an own save can change it.
 */

import { ref } from "vue";

import { api, type Referrer } from "@/api";
import { plural, t } from "@/lib/language";

interface MediaUses {
  uses: Map<string, Referrer[]>;
  alts: Record<string, string[]>;
  /** Labels of the content that Mica cannot read: a file can have a use there. */
  unreadable: string[];
}

const known = ref<MediaUses | null>(null);
let loading: Promise<void> | null = null;

/**
 * Asks the server. Calls at the same time share one request. `fresh`, after a change: an answer from before it does
 * not count, and nothing is known until the new one.
 */
function load({ fresh = false } = {}): Promise<void> {
  if (fresh) {
    loading = null;
    known.value = null;
  }
  if (loading) return loading;
  const request: Promise<void> = api.media
    .usage()
    .then(
      ({ referrers, uses, alts, unreadable }) => {
        if (loading !== request) return;
        known.value = { uses: new Map(Object.entries(uses).map(([path, users]) => [path, users.map((index) => referrers[index]!)])), alts, unreadable };
      },
      (error: unknown) => {
        if (loading === request) known.value = null;
        throw error;
      },
    )
    .finally(() => {
      if (loading === request) loading = null;
    });
  loading = request;
  return request;
}

/** What uses the file; null while that is not known for certain. */
function usersOf(path: string): Referrer[] | null {
  const users = known.value?.uses.get(path);
  return users ?? (known.value && known.value.unreadable.length === 0 ? [] : null);
}

/** "Used in 2 places", "Not used", or null while it is not known. */
function label(path: string): string | null {
  const users = usersOf(path);
  if (!users) return null;
  return users.length === 0 ? t("Not used") : plural(users.length, "Used in {count} place", "Used in {count} places");
}

/** The alternative texts that other uses of the file have. */
const altsOf = (path: string): string[] => known.value?.alts[path] ?? [];

/** The files that this entry uses and nothing else. None while Mica cannot be certain. */
function onlyUsedBy(collection: string, id: string): string[] {
  if (!known.value || known.value.unreadable.length > 0) return [];
  return [...known.value.uses]
    .filter(([, users]) => users.every((user) => user.kind === "entry" && user.collection === collection && user.id === id))
    .map(([path]) => path);
}

export const useMediaUses = () => ({ known, load, usersOf, label, altsOf, onlyUsedBy });
