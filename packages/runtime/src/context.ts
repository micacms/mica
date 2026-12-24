/**
 * Builds the runtime's services for one site, with no module-level singletons.
 * The app supplies the working tree's files and the owner policy, so the
 * runtime stays authentication-neutral.
 */

import { MANIFEST_PATH, type Site } from "@micacms/core/internal";

import type { Context } from "hono";

import type { RuntimeConfig } from "./config.js";
import type { Env } from "./http.js";
import type { PreviewStatus } from "./routes/responses.js";
import { createLogger, type Logger } from "./lib/logger.js";
import { createRateLimiter, type RateLimiter } from "./lib/rate-limit.js";
import { pluginsOff, type LoadedPlugins, type PluginLoader } from "./plugins.js";
import { loadSchema, SchemaError } from "./schema.js";
import { createMediaService, type MediaService } from "./services/media.js";
import { createImagePreviews, type ImagePreviews } from "./services/image-previews.js";
import type { ContentStagingService } from "./services/changes.js";
import { createContentStore, type ContentStore } from "./services/content-store.js";
import { createWorkingTreeStagingService } from "./services/staging.js";
import { createWorkspaceLocks, lockedFiles, type WorkspaceLocks } from "./workspace/locks.js";
import type { OwnerPolicy } from "./workspace/policy.js";
import type { ContentFiles } from "./workspace/files.js";
import type { GitTree } from "./workspace/tree.js";

/** The one site this process serves. Several sites means several processes. */
export interface SiteContext {
  /** The content model in use: read at startup, and again when `.mica/schema.json` changes. */
  model: Site;
  /** The working tree's files behind the workspace locks. Only Publish makes a commit. */
  contentRepository: ContentFiles;
  /**
   * Revision of `.mica/schema.json` when the model was loaded. The publish
   * drift gate compares against it.
   */
  schemaRevision: string | null;
  /** Collections and singletons this build cannot write, from `loadSchema`, with the reason. */
  readOnly: ReadonlyMap<string, string>;
  /** Why the newer model in the working tree is not in use. The model above stays in use. */
  modelWarning: { message: string; revision: string | null } | null;
  /** The plugins that the model in use names, loaded or not. */
  plugins: LoadedPlugins;
}


/** Facts about the composition that the System page shows and the runtime cannot know. */
export interface OperationalInfo {
  /** How this deployment authenticates, in words. */
  auth: string;
  /** What decides who may edit, in the operator's own words. */
  admission?: string;
  dataDir?: string;
  /** More facts of the composition, such as how long a session lasts, each with its label. */
  facts?: OperationalFact[];
}

/** One line on the System page: a label and its value, in words. */
export interface OperationalFact {
  label: string;
  value: string;
}

/** What /ready asks the composition. */
export interface RuntimeHealth {
  /**
   * Whether something needs a person, with short reason codes. Never names the
   * repository: the endpoint is public.
   */
  ready?: () => { degraded: boolean; reasons: string[]; lastSyncAt: string | null };
}

export interface RuntimeContext {
  config: RuntimeConfig;
  site: SiteContext;
  logger: Logger;
  services: {
    content: ContentStore;
    media: MediaService;
    imagePreviews: ImagePreviews;
    staging: ContentStagingService;
  };
  limiters: {
    api: RateLimiter;
    /** The files and previews that the editor shows. */
    files: RateLimiter;
  };
  operational(): OperationalInfo;
  health: RuntimeHealth;
  /**
   * Uses a new content model when `.mica/schema.json` changed, and keeps the one
   * in use when the new one cannot be read. Checks at most every two seconds,
   * unless `force`.
   */
  refreshModel(options?: { force?: boolean }): Promise<void>;
  /** The website's dev server that shows the drafts: the local `astro dev`, or the self-hosted preview behind its gate. */
  preview(): Promise<PreviewStatus>;
  /** The origins that the editor may show in a frame for the live preview. Empty without a preview. */
  previewFrames: readonly string[];
  /**
   * A short token that lets the editor's browser into a preview on an origin of
   * its own, for the person of the request. Absent when the preview needs none,
   * as the local editor's.
   */
  previewHandover?: ((c: Context<Env>) => string) | undefined;
  shutdown(): Promise<void>;
}

export interface CreateRuntimeContextOptions {
  config: RuntimeConfig;
  model: Site;
  /** From `loadSchema`, with the model: the parts that this build cannot write. */
  readOnly: ReadonlyMap<string, string>;
  /** The working tree's files, without locks. The app builds it. */
  files: ContentFiles;
  /** Revision of the manifest the model was read from. Null when unknown. */
  schemaRevision?: string | null;
  logger?: Logger;
  operational?: () => OperationalInfo;
  health?: RuntimeHealth;
  /** Who owns the working tree: the developer's policy in the local editor, the managed clone's in the image. */
  policy: OwnerPolicy;
  /** Shared with the owner's own work on the tree, such as a sync. */
  locks?: WorkspaceLocks;
  /** See `WorkingTreeStagingDeps.tree`. */
  tree?: GitTree;
  /** The plugins of `model`, which the app loaded before the start, and the loader for each new model. Without it, Mica loads no plugins. */
  plugins?: { loaded: LoadedPlugins; load: PluginLoader };
  /** Called after a new model is in use, for what the app keeps beside the runtime. */
  onModel?: (model: Site, readOnly: ReadonlyMap<string, string>) => void;
  /** See `RuntimeContext.preview`. Without it, the preview is off. */
  preview?: () => Promise<PreviewStatus>;
  /** See `RuntimeContext.previewFrames`. */
  previewFrames?: readonly string[];
  /** See `RuntimeContext.previewHandover`. */
  previewHandover?: ((c: Context<Env>) => string) | undefined;
  /** The cache folder for the small previews of images, outside the repository. Without it, Mica keeps none. */
  previewDirectory?: string;
  onShutdown?: () => void | Promise<void>;
}

export function createRuntimeContext(options: CreateRuntimeContextOptions): RuntimeContext {
  const { config, model } = options;

  const logger =
    options.logger ??
    createLogger({
      level: config.MICA_LOG_LEVEL,
      pretty: process.stdout.isTTY === true,
    });

  const schemaRevision = options.schemaRevision ?? null;

  // Services write through the lock wrapper; staging takes the locks itself.
  const locks = options.locks ?? createWorkspaceLocks();

  const site: SiteContext = {
    model,
    contentRepository: lockedFiles(options.files, locks.tree),
    schemaRevision,
    readOnly: options.readOnly,
    modelWarning: null,
    plugins: options.plugins?.loaded ?? pluginsOff(model.plugins),
  };
  const loadPlugins: PluginLoader = options.plugins?.load ?? (async (plugins) => pluginsOff(plugins));

  /** The services that read the model. Media does not. */
  const forModel = (current: Site, readOnly: ReadonlyMap<string, string>, revision: string | null) => {
    for (const reason of readOnly.values()) logger.warn("Read-only in this version of Mica", { reason });
    site.model = current;
    site.schemaRevision = revision;
    site.readOnly = readOnly;
    return {
      content: createContentStore(current, site.contentRepository, readOnly),
      staging: createWorkingTreeStagingService({
        model: current,
        files: options.files,
        contentRoot: config.contentRoot,
        schemaRevision: revision,
        readOnly,
        logger,
        locks,
        policy: options.policy,
        ...(options.tree ? { tree: options.tree } : {}),
      }),
    };
  };

  // Routes read `ctx.services` on each request, so a reload replaces these in place.
  const media = createMediaService({ files: site.contentRepository, maxBytes: config.MICA_MAX_UPLOAD_BYTES });
  const services = {
    ...forModel(model, options.readOnly, schemaRevision),
    media,
    imagePreviews: createImagePreviews({ media, logger, directory: options.previewDirectory }),
  };

  let checkedAt = 0;
  let checking: Promise<void> | null = null;
  const refreshModel = (refresh: { force?: boolean } = {}): Promise<void> => {
    // A forced check must read the files as they are now, not join one that started earlier.
    if (checking) return refresh.force ? checking.then(() => refreshModel(refresh)) : checking;
    if (!refresh.force && Date.now() - checkedAt < 2_000) return Promise.resolve();
    checking = (async () => {
      checkedAt = Date.now();
      const revision = await options.files.revision(MANIFEST_PATH);
      if (revision === site.schemaRevision || revision === site.modelWarning?.revision) return;
      try {
        const { site: next, readOnly } = await loadSchema(options.files);
        site.plugins = await loadPlugins(next.plugins ?? []);
        Object.assign(services, forModel(next, readOnly, revision));
        site.modelWarning = null;
        logger.info("Using the new content model", { revision });
        options.onModel?.(next, readOnly);
      } catch (error) {
        if (!(error instanceof SchemaError)) throw error;
        site.modelWarning = { message: error.message, revision };
        logger.warn("The new content model cannot be read; the one in use stays", { message: error.message });
      }
    })().finally(() => {
      checking = null;
    });
    return checking;
  };

  const limiters = {
    // Generous: it stops runaway scripts, it does not shape traffic.
    api: createRateLimiter({ limit: 600, windowMs: 60_000 }),
    // One page of the media library has 60 images.
    files: createRateLimiter({ limit: 6_000, windowMs: 60_000 }),
  };

  return {
    config,
    site,
    logger,
    services,
    limiters,
    operational:
      options.operational ??
      (() => ({ auth: "unspecified" })),
    health: options.health ?? {},
    refreshModel,
    preview: options.preview ?? (async () => ({ state: "off", address: null, detail: null })),
    previewFrames: options.previewFrames ?? [],
    previewHandover: options.previewHandover,

    async shutdown() {
      limiters.api.stop();
      limiters.files.stop();
      await services.imagePreviews.stop();
      await options.onShutdown?.();
    },
  };
}
