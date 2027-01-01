/**
 * @micacms/astro — a Git repository as an Astro content source.
 *
 *   // src/content.config.ts — the model is in src/mica.ts
 *   import { micaCollections } from "@micacms/astro";
 *   import { site } from "./mica";
 *
 *   export const collections = micaCollections(site);
 *
 * From there the website uses ordinary Astro APIs — `getCollection("projects")`
 * — and knows nothing about how the content arrived.
 *
 * There is no CMS in this path. The loaders read files that are already in the
 * working tree, so a build needs a checkout and nothing else: no running
 * server, no token, no network. That is the point of the Git-native design.
 * Publishing is a commit, and CI builds the commit.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  blockItem,
  compareEntries,
  createReferenceCheck,
  entryDataPath,
  entryFolder,
  fieldsSchema,
  unknownFieldParts,
  resolveIdField,
  MANIFEST_PATH,
  MEDIA_DIR,
  isValidId,
  readCollection,
  readCollectionEntry,
  readSingleton,
  type Collection,
  type ContentEntry,
  type ContentSource,
  type FieldMap,
  type InferCollection,
  type InferSingleton,
  type SiteBlocks,
  type Singleton,
  type Site,
} from "@micacms/core/internal";
import { fileSystemSource } from "@micacms/core/node";
import type { ImageMetadata } from "astro";
import { z } from "zod";

import { contentIsBuiltFrom } from "./built-commit.js";
import { announceDevServer, type DevServerConfig } from "./dev-server.js";
import { imagePathsFromEntry, richTextBlocks, richTextImageSources, textBlockDefinitions } from "./images.js";
import { leftOut } from "./left-out.js";
import { manifestFor } from "./manifest.js";
import { previewModel } from "./preview/imported.js";
import { markFields, previewMarkersEnabled } from "./preview/mark.js";
import { publishReferences } from "./references.js";
import { DEFAULT_CONTENT_ROOT, resolveContentRoot } from "./root.js";

export interface MicaCollectionsOptions {
  /** Replaces the content root of `defineSite({ root })`. Used by tests, and by a non-filesystem source. */
  source?: ContentSource;
  /**
   * Turns off publishing the model to `<root>/.mica/schema.json`.
   *
   * Only for a project that is not edited through Mica at all: without that
   * file in the repository, Mica has no model and refuses to start.
   */
  publishModel?: false;
  /**
   * How long to wait after a content change before reloading, in dev.
   *
   * Saving one entry touches several files — `index.json` and every `.mdoc`
   * beside it — and a Git checkout touches all of them at once. One reload
   * after the burst is both faster and less confusing than one per file.
   */
  debounceMs?: number;
  /**
   * Fails the build on a relation to a missing entry or a missing media file.
   * Without it, the build logs a warning for each and goes on; a missing image
   * file fails the build either way, because Astro cannot import it.
   */
  strict?: boolean;
}

/**
 * Entry metadata attached to every collection document.
 *
 * No timestamps: in Git they are commit metadata, which a static build cannot
 * read cheaply. A date an editor cares about belongs in the model as a `date()` field.
 *
 * Namespaced because these keys share a namespace with the customer's own
 * fields, and `position` is a plausible field name.
 */
export interface MicaMeta {
  /** Index in the editor's order: the collection's `defaultSort`, else the manual order. Sort with `inEditorOrder`. */
  position: number;
  /** The images in the entry's rich text, which `renderRichText(text, entry.data)` finds. */
  images: RichTextImage[];
  /** The blocks in the entry's rich text, which `<RichText from={entry.data}>` finds. */
  blocks: RichTextBlock[];
}

/** A block in rich text: the tag as written, and its values, as an item of a `blocks()` field has them. */
export interface RichTextBlock {
  source: string;
  block: { _block: string; [key: string]: unknown };
}

/** An image in rich text: the path as Markdoc writes it, and the image that Astro made of it. */
export interface RichTextImage {
  path: string;
  src: ImageMetadata;
}

/** Astro's `image()` resolves each `src`, as it does for an image field. */
const imagesSchema = (image: () => z.ZodType) => z.array(z.object({ path: z.string(), src: image() }));

/** What the rich text of a document needs on a page. */
const textSchema = (fields: FieldMap, image: () => z.ZodType) =>
  z.object({
    images: imagesSchema(image),
    blocks: z.array(z.object({ source: z.string(), block: blockItem({ definitions: textBlockDefinitions(fields) }, "blocks", { image, rowKeys: false }) })),
  });

type ReferenceCheck = ReturnType<typeof createReferenceCheck>;

/** What a document looks like inside Astro: the payload plus `_mica`. */
export type AstroDocument<T> = T & { _mica: MicaMeta };

/**
 * The shape Astro's config loader expects.
 *
 * Deliberately not built with `defineCollection` from `astro:content`: that is a
 * virtual module, resolvable only inside an Astro app's module graph, and this
 * package is pre-compiled. `defineCollection` does nothing more than stamp this
 * `type`, so producing the object directly keeps the package importable
 * anywhere — including from a plain unit test.
 */
export interface AstroCollectionConfig<T = unknown> {
  type: "content_layer";
  loader: ContentLoader;
  /**
   * A function, so that Astro hands in its `image()`. Its result is typed as
   * `ZodType<T>` because Astro derives `CollectionEntry<"projects">["data"]`
   * from it: left generic, every field in every template would degrade to
   * `any`, and the point of the shared model is that renaming a field breaks
   * the build.
   */
  schema: (context: { image: () => z.ZodType }) => z.ZodType<T>;
}

/** The subset of Astro's `Loader` contract this package uses. */
export interface ContentLoader {
  name: string;
  load(context: LoaderContext): Promise<void>;
}

export interface LoaderContext {
  store: {
    clear(): void;
    set(entry: { id: string; data: Record<string, unknown>; digest?: string; filePath?: string }): boolean;
    keys(): string[];
    /** Astro's store has it. Without it, a reload in dev reads the whole collection. */
    delete?(id: string): void;
  };
  logger: {
    info(message: string): void;
    warn(message: string): void;
    error(message: string): void;
    debug(message: string): void;
  };
  meta: { get(key: string): string | undefined; set(key: string, value: string): void };
  /**
   * Astro's resolved config. Optional because this interface is a hand-written
   * subset and the tests build a context by hand; `config.root` is what turns a
   * relative content root into a path.
   */
  config?: { root: URL } & DevServerConfig;
  /**
   * Present only while `astro dev` runs. Astro's watcher follows the module
   * graph, and content files are not in it — no page imports
   * `projects/haus-a/index.json` — so each loader watches its own directory
   * here, exactly as Astro's own `glob` loader does.
   */
  watcher?: {
    add(path: string): void;
    on(event: "add" | "change" | "unlink", handler: (path: string) => void): void;
  };
  parseData(input: {
    id: string;
    data: Record<string, unknown>;
    /** The entry's file, from the project root: Astro's `image()` resolves paths against it. */
    filePath?: string;
  }): Promise<Record<string, unknown>>;
  generateDigest(data: Record<string, unknown> | string): string;
}

export type MicaCollections<S extends Site> = {
  [K in keyof S["collections"]]: AstroCollectionConfig<CollectionDocument<S, K>>;
} & {
  [K in keyof S["singletons"]]: AstroCollectionConfig<SingletonDocument<S, K>>;
};

export function micaCollections<S extends Site>(
  site: S,
  options: MicaCollectionsOptions = {},
): MicaCollections<S> {
  assertKnownFields(site);
  assertOneId(site);

  /**
   * Everything below is resolved on first load rather than here, because the
   * Astro project root is something only a loader is told — and it is what
   * turns `./content` into a directory. Memoised: one root and one source,
   * however many collections and however many reloads.
   */
  let root: string | undefined;
  let source: ContentSource | undefined;

  const rootFor = (context: LoaderContext): string => {
    if (root === undefined) {
      root = resolveContentRoot(site.root, context.config?.root);
      contentIsBuiltFrom(root);
    }
    return root;
  };

  const sourceFor = (context: LoaderContext): ContentSource =>
    (source ??= options.source ?? fileSystemSource(rootFor(context)));

  /** Published once per process; a model change restarts the dev server. */
  let publishing: Promise<void> | undefined;

  /** In `astro dev` only, which is when Astro passes a watcher: the local editor's "Preview" reads it. */
  let announced = false;
  const announce = (context: LoaderContext): void => {
    if (announced || !context.watcher || options.source) return;
    announced = true;
    if (markers(context)) previewModel(rootFor(context), site);
    try {
      announceDevServer(rootFor(context), context.config);
    } catch (error) {
      context.logger.warn(`The local editor cannot offer a preview: ${describe(error)}`);
    }
  };

  /** The live preview's field markers: after the schema, so that they count for no length rule. */
  const markers = (context: LoaderContext): boolean => !options.source && previewMarkersEnabled(!!context.watcher);

  const projectRootOf = (context: LoaderContext): string => (context.config?.root ? fileURLToPath(context.config.root) : process.cwd());

  const publish = (context: LoaderContext): Promise<void> =>
    (publishing ??=
      options.publishModel === false || options.source
        ? Promise.resolve()
        : publishModel(site, rootFor(context), context.logger).then(() =>
            site.references ? publishReferences(site.references, rootFor(context), projectRootOf(context), isCi(), context.logger) : undefined,
          ));

  /** An entry's data file, from the content root and, outside tests, from the project root. */
  const entryFile = (context: LoaderContext, name: string, id?: string) => {
    const inContent = entryDataPath(name, id);
    const project = context.config?.root;
    const inProject =
      project && !options.source
        ? relative(fileURLToPath(project), join(rootFor(context), inContent)).split(sep).join("/")
        : undefined;
    return { inContent, inProject };
  };

  /** The collections whose last check found a problem, such as a missing file. */
  const incomplete = new Set<string>();

  /** Warns about broken relations and missing files, or fails the build with `strict`. */
  /** The images of a document's rich text whose files exist, for `image()`. */
  const imagesOf = async (check: ReferenceCheck, fields: FieldMap, data: Record<string, unknown>, dataFile: string) =>
    richTextImageSources((await check.richTextImages(fields, data)).found, dataFile);

  const checkReferences = async (
    context: LoaderContext,
    name: string,
    check: ReferenceCheck,
    documents: Array<{ label: string; fields: FieldMap; data: Record<string, unknown> }>,
  ): Promise<void> => {
    const problems: string[] = [];
    for (const { label, fields, data } of documents) {
      for (const issue of await check.issues(fields, data, { images: true })) problems.push(`${label}: ${issue.path}: ${issue.message}`);
    }
    if (problems.length === 0) return;
    incomplete.add(name);
    if (options.strict) throw new Error(`Broken references:\n  ${problems.join("\n  ")}`);
    for (const problem of problems) context.logger.warn(problem);
  };

  /** Collections whose watcher is already registered, so a reload adds none. */
  const watching = new Set<string>();
  let watchingModel = false;

  /**
   * Astro reloads the content config when that file changes, not when a file
   * that it imports does (Astro 7.3), and Mica cannot make it reload. So a
   * change to the model says how to load it.
   */
  const watchModel = (context: LoaderContext): void => {
    const watcher = context.watcher;
    const project = context.config?.root && fileURLToPath(context.config.root);
    if (!watcher || !project || watchingModel) return;
    watchingModel = true;

    const models = [".ts", ".mts", ".js", ".mjs"].map((extension) => join(project, "src", `mica${extension}`));
    // A reference set's file is the website's own: its index follows it.
    const sources = Object.values(site.references ?? {}).map((set) => resolve(project, set.file));
    for (const source of sources) watcher.add(source);
    watcher.on("change", (path: string) => {
      if (sources.includes(path) && site.references && options.publishModel !== false) {
        void publishReferences(site.references, rootFor(context), project, false, context.logger).catch((error: unknown) =>
          context.logger.error(`Could not write the index of a reference set: ${describe(error)}`),
        );
        return;
      }
      if (!models.includes(path)) return;
      context.logger.warn(
        `${relative(project, path)} changed. Astro does not load a new content model by itself: ` +
          "save src/content.config.ts, or restart `astro dev`.",
      );
    });
  };

  const watch = (context: LoaderContext, name: string, reload: (changed: string[]) => Promise<void>): void => {
    const watcher = context.watcher;
    if (!watcher || options.source || watching.has(name)) return;
    watching.add(name);
    watchModel(context);

    const base = rootFor(context);
    watcher.add(base);

    // A collection or a singleton lives in `<root>/<name>/`. Nothing outside
    // it can concern this loader — which is what keeps one collection's save
    // from re-reading every other one. Only a file that the last read missed
    // can: a pull can write an entry before its image.
    const prefix = join(base, name);
    const library = join(base, MEDIA_DIR) + sep;
    const mine = (path: string): boolean => path.startsWith(prefix + sep);

    let timer: ReturnType<typeof setTimeout> | undefined;
    /** The paths of the burst, relative to the collection's folder. */
    const changed = new Set<string>();
    /** One reload at a time: a second one waits, so the store never gets an older read last. */
    let running: Promise<void> = Promise.resolve();

    const onChange = (path: string): void => {
      // The manifest is this package's own output; reloading content because
      // the model was written is a loop waiting to happen.
      if (path.endsWith(MANIFEST_PATH)) return;
      if (mine(path)) changed.add(relative(prefix, path));
      // The empty path reads the whole collection.
      else if (path.startsWith(library) && incomplete.delete(name)) changed.add("");
      else return;

      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const paths = [...changed];
        changed.clear();
        // Content that fails its own schema lands here. The dev server has to
        // survive it: the next save is very likely the fix.
        running = running
          .then(() => reload(paths))
          .catch((error: unknown) => {
            context.logger.error(`Could not reload content: ${describe(error)}`);
          });
      }, options.debounceMs ?? 100);
      // A pending reload is never a reason to keep the process alive.
      timer.unref?.();
    };

    watcher.on("change", onChange);
    watcher.on("add", onChange);
    watcher.on("unlink", onChange);
  };

  const collections = {} as Record<string, AstroCollectionConfig<unknown>>;

  for (const [name, def] of Object.entries(site.collections) as [string, Collection][]) {
    /**
     * The collection as the last reload left it, in dev: the entries as read,
     * their place in the editor's order, and what `parseData` made of them. A
     * save then parses only the entries that it changed.
     */
    let loaded: { entries: Map<string, ContentEntry>; positions: Map<string, number>; parsed: Map<string, Record<string, unknown>> } | null = null;

    const documentOf = (entry: ContentEntry) => ({
      label: `${name}/${entry.id}`,
      fields: def.fields,
      data: entry.data,
    });

    const parse = async (context: LoaderContext, check: ReferenceCheck, entry: ContentEntry, position: number) => {
      const file = entryFile(context, name, entry.id);
      // `images` holds paths here; the schema's `image()` makes them images.
      const meta = { position, images: await imagesOf(check, def.fields, entry.data, file.inContent), blocks: richTextBlocks(def.fields, entry.data, file.inContent) };
      return draftTolerant(context, `${name}/${entry.id}`, () =>
        context.parseData({
          id: entry.id,
          data: { ...imagePathsFromEntry(def.fields, entry.data, file.inContent), _mica: meta },
          ...(file.inProject ? { filePath: file.inProject } : {}),
        }),
      );
    };

    /** Stores a parsed entry at its place in the order. Only `_mica.position` changes when only the place does. */
    const put = (context: LoaderContext, id: string, parsed: Record<string, unknown>, position: number): void => {
      const file = entryFile(context, name, id);
      const data = { ...parsed, _mica: { ...(parsed["_mica"] as MicaMeta), position } };
      const shown = markers(context) ? markFields(def.fields, data, name, id) : data;
      context.store.set({
        id,
        data: shown,
        digest: context.generateDigest(shown),
        ...(file.inProject ? { filePath: file.inProject } : {}),
      });
    };

    const readAll = async (context: LoaderContext): Promise<void> => {
      const source = sourceFor(context);
      const check = createReferenceCheck(site, source);
      // The website gets the editor's order, `defaultSort` included, as `_mica.position`.
      const entries = await guard(context, source, () => readCollection(source, def, name));
      const sorted = [...entries].sort(compareEntries(def));
      const parsed = new Map<string, Record<string, unknown>>();

      // A full replace, not a merge: an entry deleted from the repository
      // has to disappear from the build.
      context.store.clear();

      for (const [position, entry] of sorted.entries()) {
        const data = await parse(context, check, entry, position);
        if (data === undefined) continue;
        parsed.set(entry.id, data);
        put(context, entry.id, data, position);
      }

      // Before the check: with `strict`, it throws, and the store already has these entries.
      loaded = {
        entries: new Map(entries.map((entry) => [entry.id, entry])),
        positions: new Map(sorted.map((entry, position) => [entry.id, position])),
        parsed,
      };
      await checkReferences(context, name, check, sorted.map(documentOf));
      context.logger.info(`Loaded ${entries.length} ${entries.length === 1 ? "entry" : "entries"} of "${def.label}"`);
    };

    /**
     * After a change in dev. A save changes the data and the rich text of one
     * entry: only that entry is read and parsed again, and the others whose
     * place in the order moved get their new position. Anything else reads the
     * whole collection: a new, deleted or renamed entry, or the order file.
     */
    const reload = async (context: LoaderContext, paths: string[]): Promise<void> => {
      const ids = new Set<string>();
      for (const path of paths) {
        // A save's temporary file: its rename to the real name is a change of its own.
        if (TEMPORARY_FILE.test(path)) continue;
        const [id, ...inside] = path.split(sep);
        if (!id || inside.length === 0 || !isValidId(id)) return readAll(context);
        ids.add(id);
      }
      if (ids.size === 0) return;
      try {
        await reloadEntries(context, ids);
      } catch (error) {
        // The entries of this burst may not be in the store: the next change reads them all.
        loaded = null;
        throw error;
      }
    };

    const reloadEntries = async (context: LoaderContext, ids: Set<string>): Promise<void> => {
      const state = loaded;
      if (!state || !context.store.delete || [...ids].some((id) => !state.entries.has(id))) return readAll(context);

      const source = sourceFor(context);
      const read = new Map<string, ContentEntry>();
      for (const id of ids) {
        const data = await guard(context, source, () => readCollectionEntry(source, def, name, id));
        // Gone, or only a folder left: the collection lost an entry.
        if (data === null) return readAll(context);
        read.set(id, { ...state.entries.get(id)!, data });
      }

      const check = createReferenceCheck(site, source);
      for (const [id, entry] of read) state.entries.set(id, entry);
      const sorted = [...state.entries.values()].sort(compareEntries(def));

      for (const [position, entry] of sorted.entries()) {
        const { id } = entry;
        if (read.has(id)) {
          const data = await parse(context, check, entry, position);
          if (data === undefined) {
            state.parsed.delete(id);
            context.store.delete(id);
          } else {
            state.parsed.set(id, data);
            put(context, id, data, position);
          }
        } else if (state.positions.get(id) !== position) {
          const data = state.parsed.get(id);
          if (data) put(context, id, data, position);
        }
        state.positions.set(id, position);
      }

      await checkReferences(context, name, check, [...read.values()].map(documentOf));
      context.logger.info(`Read ${read.size} of ${sorted.length} entries of "${def.label}" again`);
    };

    collections[name] = {
      type: "content_layer",
      schema: ({ image }) => fieldsSchema(def.fields, { image, rowKeys: false }).extend({ _mica: textSchema(def.fields, image).extend({ position: z.number() }) }),
      loader: {
        name: `mica:${name}`,
        load: async (context) => {
          await publish(context);
          announce(context);
          await readAll(context);
          watch(context, name, (paths) => reload(context, paths));
        },
      },
    };
  }

  // A singleton becomes a one-entry collection whose id is its name, so the
  // website reaches it with the same `getEntry` it uses for everything else.
  for (const [name, def] of Object.entries(site.singletons) as [string, Singleton][]) {
    collections[name] = {
      type: "content_layer",
      schema: ({ image }) => fieldsSchema(def.fields, { image, rowKeys: false }).extend({ _mica: textSchema(def.fields, image) }),
      loader: {
        name: `mica:${name}`,
        load: async (context) => {
          const read = async (): Promise<void> => {
            const source = sourceFor(context);
            const check = createReferenceCheck(site, source);
            const data = await guard(context, source, () => readSingleton(source, def, name));

            context.store.clear();
            if (data === null) {
              leftOut.delete(name);
              // Not fatal. A site is normally deployed before every settings
              // form has been filled in, and the page that reads this singleton
              // reports the absence far better than the loader can.
              context.logger.warn(`No content for "${def.label}" yet.`);
              return;
            }

            const file = entryFile(context, name);
            await checkReferences(context, name, check, [{ label: name, fields: def.fields, data }]);
            const images = await imagesOf(check, def.fields, data, file.inContent);
            const parsed = await draftTolerant(context, name, () =>
              context.parseData({
                id: name,
                data: {
                  ...imagePathsFromEntry(def.fields, data, file.inContent),
                  _mica: { images, blocks: richTextBlocks(def.fields, data, file.inContent) },
                },
                ...(file.inProject ? { filePath: file.inProject } : {}),
              }),
            );
            if (parsed === undefined) return;
            const shown = markers(context) ? markFields(def.fields, parsed, name, name) : parsed;
            context.store.set({
              id: name,
              data: shown,
              digest: context.generateDigest(shown),
              ...(file.inProject ? { filePath: file.inProject } : {}),
            });
          };

          await publish(context);
          announce(context);
          await read();
          watch(context, name, () => read());
        },
      },
    };
  }

  return collections as MicaCollections<S>;
}

/**
 * In dev, an entry that fails its schema is left out with a warning: the editor
 * saves a draft before every required field is filled in, and Publish refuses it
 * until then. A build has no watcher, and fails as before.
 */
async function draftTolerant<T>(context: LoaderContext, label: string, parse: () => Promise<T>): Promise<T | undefined> {
  leftOut.delete(label);
  try {
    return await parse();
  } catch (error) {
    if (!context.watcher) throw error;
    leftOut.set(label, describe(error));
    context.logger.warn(`Left out "${label}" until it is valid: ${describe(error)}`);
    return undefined;
  }
}

/**
 * The site's own model must use only kinds this package knows. Mica reads an
 * unknown kind as one from a newer version and makes its collection read-only,
 * so a typo would otherwise pass the build and lock the collection.
 */
/** A field kind or option that core does not know is a typo here; the editor would make its collection read-only. */
function assertKnownFields(site: Site): void {
  const unknown = [
    ...Object.entries(site.collections).map(([name, def]) => [`collections.${name}`, unknownFieldParts(def.fields)] as const),
    ...Object.entries(site.singletons).map(([name, def]) => [`singletons.${name}`, unknownFieldParts(def.fields)] as const),
    ...Object.entries(site.blocks ?? {}).map(([name, def]) => [`blocks.${name}`, unknownFieldParts(def.fields)] as const),
  ].filter(([, parts]) => parts.length > 0);
  if (unknown.length > 0) {
    throw new Error(
      `${unknown.map(([at, parts]) => `${at}: ${parts.join(", ")}`).join("\n")}\n` +
        "@micacms/core does not know these field kinds or options. Use the field functions and their options from @micacms/core.",
    );
  }
}

/**
 * A collection's own ID fields are typed as never null, because Mica fills
 * the ID field from the folder name. A second one would be typed the same and
 * could still be null, so the site's model refuses it. (An ID in an object,
 * such as one per language, is nullable and fine.) Mica itself still reads a
 * manifest with two, so an older site keeps working with a newer Mica.
 */
function assertOneId(site: Site): void {
  for (const [name, def] of Object.entries(site.collections)) {
    const own = resolveIdField(def);
    const others = Object.entries(def.fields).filter(([key, field]) => field.kind === "id" && key !== own).map(([key]) => key);
    if (others.length > 0) {
      throw new Error(
        `Collection "${name}" has id() fields that are not its ID (${others.join(", ")}); its ID is "${own}". ` +
          "An entry has one ID: use text() for the others, or put them in an object, such as one per language.",
      );
    }
  }
}

/**
 * Writes the model into the content root, for Mica to read back.
 *
 * Mica holds no content model: the Astro project is the only place a collection
 * is defined, and this is how it says so. The file goes *inside the content
 * root* so that it travels to Mica the way content does — through Git and the
 * repository — with nothing to mount and no second channel to keep in
 * step. Commit it.
 *
 * Done from a loader rather than an integration because this is the moment both
 * facts are in hand: the model, and the project root that turns `./content`
 * into a directory. It also means `astro.config` needs no Mica in it, which is
 * what lets a project define Mica collections and ordinary Astro ones in the
 * same `content.config.ts`.
 */
async function publishModel(
  site: Site,
  root: string,
  logger: LoaderContext["logger"],
): Promise<void> {
  const target = join(root, MANIFEST_PATH);
  const contents = `${JSON.stringify(manifestFor(site), null, 2)}\n`;

  const committed = await readFile(target, "utf8").catch(() => null);
  // In CI the file must already be committed: a build that wrote it there would deploy a model that Mica never sees.
  if (isCi() && committed !== contents) {
    throw new Error(
      `The content model in ${relative(process.cwd(), target)} is not the one in the code. Run astro dev or astro build, and commit the file.`,
    );
  }

  try {
    // Only when it differs. The content root is watched in dev, and rewriting
    // an identical file on every start would ask for a reload for no reason.
    if (committed === contents) return;

    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents, "utf8");
    logger.info(`Wrote the content model to ${relative(process.cwd(), target)} — commit it for Mica to read.`);
  } catch (error) {
    // A site that builds correctly should not fail over this, and a read-only
    // checkout is a normal way to build one in CI. Mica reports a missing model
    // itself, and far more usefully.
    logger.warn(`Could not write the content model: ${describe(error)}`);
  }
}

/** A file that Mica writes before it renames it to its real name (`index.json.mica-<pid>-<n>`). */
const TEMPORARY_FILE = /\.mica-\d+-\d+(?:$|[\\/])/;

/** CI services set `CI`, most to `true`, some to `1`. */
const isCi = (): boolean => Boolean(process.env["CI"]) && process.env["CI"] !== "false" && process.env["CI"] !== "0";

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Reports a read failure against the content root that produced it.
 *
 * A build failing on unreadable content is correct — publishing a half-empty
 * site would be worse — but the message has to name the directory that was
 * read, because the usual cause is a content root pointing at the wrong place.
 */
async function guard<T>(
  context: LoaderContext,
  source: ContentSource,
  read: () => Promise<T>,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    context.logger.error(detail);

    throw new Error(`Could not read content from ${source.origin}.\n  ${detail}`, { cause: error });
  }
}

/* ------------------------------------------------------------------ *
 * Types for the website
 * ------------------------------------------------------------------ */

/** The document type for one collection, as it appears in Astro. */
export type CollectionDocument<
  S extends Site,
  K extends keyof S["collections"],
> = AstroDocument<InferCollection<S["collections"][K], ImageMetadata, SiteBlocks<S>>>;

/** The document type for one singleton. */
export type SingletonDocument<
  S extends Site,
  K extends keyof S["singletons"],
> = InferSingleton<S["singletons"][K], ImageMetadata, SiteBlocks<S>> & { _mica: Omit<MicaMeta, "position"> };

export { mediaFile } from "./files.js";
export { DEFAULT_ZOOM, mapView, type MapView } from "./map.js";
export { manifestFor } from "./manifest.js";
export { DEFAULT_CONTENT_ROOT, resolveContentRoot };
export {
  renderRichText,
  transformRichText,
  validateRichText,
  type GetImage,
  type RichTextImageOptions,
  type RichTextOptions,
  type RichTextSource,
} from "./richtext.js";
export { getSingleton, inEditorOrder, localesOf, localize } from "./helpers.js";
