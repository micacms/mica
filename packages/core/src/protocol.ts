/**
 * The Mica protocol.
 *
 * The manifest is what an Astro project tells Mica about itself: the collections
 * and singletons it defines, and the version of the contract that description
 * follows. Mica reads it and generates an editor; it holds no model of its own.
 *
 * Compatibility is expressed through `protocolVersion`, not through matching
 * npm versions. A Mica deployment and the `@micacms/astro` in a customer
 * project are upgraded by different people at different times, and requiring
 * them to move together would make every Mica release a coordinated migration.
 *
 * Prefer asking the manifest what it contains over branching on the version.
 * The version is the backstop for changes that cannot be detected by looking.
 */

import { withoutDefinitions } from "./block.js";
import type { Block, Collection, MenuGroup, Plugin, ReferenceSet, Singleton, Site } from "./types.js";

/**
 * Bumped only when an older reader would *misinterpret* a newer manifest.
 * Adding a field kind, or an option to an existing kind, does not qualify:
 * an unknown kind is detectable, and the editor can decline to render it.
 */
export const PROTOCOL_VERSION = 1;

/**
 * The version of the content format, as docs/content-format.md describes it. Bumped when a stored value gets another
 * form, so that a tool never writes a form that the website's Mica does not read.
 */
export const CONTENT_VERSION = 1;

/**
 * Where the manifest lives, relative to the content root. The Astro build writes it, the developer
 * commits it, and Mica reads it like content: nothing to mount, and a model change shows in a diff.
 * Below the content root because Mica reads nothing above it; hidden because it is build output.
 */
export const MANIFEST_PATH = ".mica/schema.json";

/**
 * Holds nothing that changes without a model change, such as a package version
 * or a timestamp: a self-hosted Mica reloads the model at each change to this file.
 */
export interface ProtocolManifest {
  protocolVersion: number;
  /** `CONTENT_VERSION` of the Mica that builds the website. A manifest of Mica 0.17 and before has none. */
  contentVersion?: number;
  /** The package that wrote the manifest, without its version: `@micacms/astro`. */
  generatedBy: string;
  /** Only when the model names the site. */
  label?: string;
  /** Only when the site has locales. */
  locales?: string[];
  /** Only when the site has locales. */
  defaultLocale?: string;
  /** Only when the site has a fallback beside the default locale. */
  fallback?: Record<string, string>;
  /** Only when it is `true`. */
  prefixDefaultLocale?: boolean;
  /** Only when the model groups the menu. */
  groups?: MenuGroup[];
  collections: Record<string, Collection>;
  singletons: Record<string, Singleton>;
  /** Only when the model has reference sets. */
  references?: Record<string, ReferenceSet>;
  /** Only when the model has blocks. */
  blocks?: Record<string, Block>;
  /**
   * Only when the model names a plugin.
   * @beta
   */
  plugins?: Plugin[];
}

/** The definitions with only the names of the blocks in each `blocks()` field: `readManifest` puts the blocks back. */
function plain<T extends Collection | Singleton>(defs: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(defs).map(([name, def]) => [name, { ...def, fields: withoutDefinitions(def.fields) }]));
}

export function createManifest(site: Site, generatedBy: string): ProtocolManifest {
  return {
    protocolVersion: PROTOCOL_VERSION,
    contentVersion: CONTENT_VERSION,
    generatedBy,
    ...(site.label !== undefined ? { label: site.label } : {}),
    ...(site.locales ? { locales: site.locales, defaultLocale: site.defaultLocale } : {}),
    ...(site.fallback ? { fallback: site.fallback } : {}),
    ...(site.prefixDefaultLocale ? { prefixDefaultLocale: true } : {}),
    collections: plain(site.collections),
    singletons: plain(site.singletons),
    ...(site.groups ? { groups: site.groups } : {}),
    ...(site.references ? { references: site.references } : {}),
    ...(site.blocks ? { blocks: site.blocks } : {}),
    ...(site.plugins ? { plugins: site.plugins } : {}),
  };
}

export type ManifestCompatibility =
  | { ok: true }
  /** The manifest is older than this reader and may lack what it needs. */
  | { ok: false; reason: "older"; version: number }
  /** The manifest is newer; this reader cannot be sure it understands it. */
  | { ok: false; reason: "newer"; version: number };

export function checkCompatibility(manifest: ProtocolManifest): ManifestCompatibility {
  if (manifest.protocolVersion === PROTOCOL_VERSION) return { ok: true };
  return {
    ok: false,
    reason: manifest.protocolVersion < PROTOCOL_VERSION ? "older" : "newer",
    version: manifest.protocolVersion,
  };
}

/**
 * Structural check for a manifest that arrives as untrusted data. Shallow on
 * purpose: `isFieldKind` checks field kinds where they are used, so it can
 * report the bad field instead of rejecting the site.
 */
export function isProtocolManifest(value: unknown): value is ProtocolManifest {
  if (value === null || typeof value !== "object") return false;
  const candidate = value as Partial<ProtocolManifest>;

  return (
    typeof candidate.protocolVersion === "number" &&
    typeof candidate.generatedBy === "string" &&
    isRecord(candidate.collections) &&
    isRecord(candidate.singletons)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
