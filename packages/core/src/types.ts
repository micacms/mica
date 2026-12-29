/**
 * Field descriptors for the Mica content model.
 *
 * Every descriptor is plain, JSON-serialisable data. That is a hard constraint:
 * the admin SPA fetches the whole model over HTTP and renders forms from it, so
 * a descriptor must never contain functions, class instances or symbols.
 */

export type FieldKind =
  | "text"
  | "textarea"
  | "richText"
  | "number"
  | "boolean"
  | "date"
  | "email"
  | "url"
  | "id"
  | "select"
  | "object"
  | "repeater"
  | "blocks"
  | "relation"
  | "media"
  | "color"
  | "location"
  | "tags";

/**
 * Options shared by every field type. The builders in `fields.ts` take the
 * options of a field type without its `kind`: one declaration for both.
 */
export interface BaseFieldOptions {
  /** The label in the editor. Defaults to the field key, in words: `metaTitle` is "Meta title". */
  label?: string;
  /** Help text under the input. */
  description?: string;
  /** Publish refuses an empty value. A draft may still be saved without it. The value's type is then not nullable. */
  required?: boolean;
  /**
   * Shown as a column in the collection's list. `"optional"` offers the column
   * without showing it: each editor can add it to their list.
   */
  listed?: boolean | "optional";
  /** Shown, but the editor cannot change it. */
  readonly?: boolean;
  /** Kept in the content, but not shown in the editor. */
  hidden?: boolean;
  /** Fields with the same group, one after another, are shown in one box with this heading. */
  group?: string;
  /** How much of the form's width the field takes. Defaults to `"full"`. */
  width?: "full" | "half" | "third";
  /**
   * A value for each of the site's `locales`, stored as an object keyed by locale. `required` and `default` apply to
   * the default locale. With `{ fallback: false }`, a missing value stays empty on the website. Not for `object`,
   * `repeater` and `blocks`: localize the fields inside.
   */
  localized?: Localized;
}

/** The `localized` option: `true`, or `{ fallback: false }` to keep a missing value empty. */
export type Localized = boolean | { fallback: false };

export interface BaseField extends BaseFieldOptions {
  kind: FieldKind;
}

export interface TextField extends BaseField {
  kind: "text";
  /** The fewest characters, after trimming. */
  minLength?: number;
  /** The most characters, after trimming. */
  maxLength?: number;
  /** A regular expression that must match the whole value, with the `u` flag, e.g. `"[A-Z]{2}"`. */
  pattern?: string;
  /** What the editor reads when the value does not match `pattern`, e.g. "Use two capital letters, like CH." */
  patternMessage?: string;
  /** Example text in the empty input. */
  placeholder?: string;
  /** The value of a new entry. */
  default?: string;
}

export interface TextareaField extends BaseField {
  kind: "textarea";
  /** The fewest characters. */
  minLength?: number;
  /** The most characters. */
  maxLength?: number;
  /** The height of the input, in lines. Defaults to 4. */
  rows?: number;
  /** Example text in the empty input. */
  placeholder?: string;
  /** The value of a new entry. */
  default?: string;
}

/** Rich text is stored as Markdoc, in a file beside the entry. */
export interface RichTextField extends BaseField {
  kind: "richText";
  /**
   * The buttons and typing shortcuts the editor offers: `"minimal"` (bold, italic, link), `"default"` (also headings
   * and lists), `"full"` (also quote, strikethrough, divider, table and image), or a list of features. Text that uses
   * others still loads.
   */
  toolbar?: RichTextToolbar;
  /** The most characters of the Markdoc source. */
  maxLength?: number;
  /** The names of the blocks from the site's `blocks` that editors can put between the paragraphs. */
  blocks?: string[];
  /** The definitions of the permitted blocks. `defineSite` sets them in memory; the manifest does not have them. */
  definitions?: Record<string, Block>;
  /** The Markdoc of a new entry. */
  default?: string;
}

export type RichTextFeature =
  | "bold"
  | "italic"
  | "strike"
  | "heading"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "link"
  | "horizontalRule"
  /** A table with a header row; each cell holds one line of text. Stored as a Markdown pipe table. */
  | "table"
  /** An image from the media library, with alt text, on a line of its own. */
  | "image";

/**
 * A preset or a list of features. `"minimal"`: bold, italic and links.
 * `"default"`: also headings and lists. `"full"`: every feature.
 */
export type RichTextToolbar = "minimal" | "default" | "full" | RichTextFeature[];

export interface NumberField extends BaseField {
  kind: "number";
  /** The smallest value. */
  min?: number;
  /** The largest value. */
  max?: number;
  /** The step of the input's arrows. */
  step?: number;
  /** Only whole numbers. */
  integer?: boolean;
  /** Shown after the input, such as `"m²"` or `"CHF"`. Not stored. */
  unit?: string;
  /** The value of a new entry. */
  default?: number;
}

export interface BooleanField extends BaseField {
  kind: "boolean";
  /** The value of a new entry. Defaults to `false`. */
  default?: boolean;
}

export interface DateField extends BaseField {
  kind: "date";
  /** Store a time too: an ISO 8601 timestamp with its offset instead of `YYYY-MM-DD`. */
  includeTime?: boolean;
  /** The earliest value, in the stored form. A date without a time compares the calendar date. */
  min?: string;
  /** The latest value, in the stored form. A date without a time compares the calendar date. */
  max?: string;
  /** The value of a new entry, in the stored form. */
  default?: string;
}

export interface EmailField extends BaseField {
  kind: "email";
  /** Example text in the empty input. */
  placeholder?: string;
  /** The value of a new entry. */
  default?: string;
}

export interface UrlField extends BaseField {
  kind: "url";
  /** Example text in the empty input. */
  placeholder?: string;
  /** The value of a new entry. */
  default?: string;
}

export interface IdField extends BaseField {
  kind: "id";
  /** The field that a new entry's ID follows while the editor types, until the editor changes the ID. */
  from?: string;
  /** The most characters. Defaults to 96. */
  maxLength?: number;
}

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectField extends BaseField {
  kind: "select";
  /** The choices: the stored `value` and the `label` the editor reads. */
  options: SelectOption[];
  /** Several choices, stored as a list. */
  multiple?: true;
  /** The value of a new entry: a value, or a list with `multiple`. */
  default?: string | string[];
}

export interface ObjectField extends BaseField {
  kind: "object";
  /** The fields of the group. */
  fields: FieldMap;
  /** The editor can fold the group away. */
  collapsible?: boolean;
  /** Folded when the form opens. Needs `collapsible`. */
  collapsed?: boolean;
}

export interface RepeaterField extends BaseField {
  kind: "repeater";
  /** The fields of each row. */
  fields: FieldMap;
  /** The fewest rows. */
  min?: number;
  /** The most rows. */
  max?: number;
  /** The field of a row that names the row in the editor: a text, or a single relation, which shows its entry's title. */
  itemLabel?: string;
  /** The text of the button that adds a row. Defaults to "Add item". */
  addLabel?: string;
}

/** A list of blocks with different fields, such as the parts of a page. */
export interface BlocksField extends BaseField {
  kind: "blocks";
  /** The permitted blocks, by their names in the site's `blocks`. */
  blocks: string[];
  /** The fewest blocks. */
  min?: number;
  /** The most blocks. */
  max?: number;
  /** The text of the button that adds a block. Defaults to "Add block". */
  addLabel?: string;
  /** The permitted blocks themselves: `defineSite` puts them here, and the manifest has only the names. */
  definitions?: Record<string, Block>;
}

export interface RelationField extends BaseField {
  kind: "relation";
  /** The collection the links point into. The stored value is the ID of the target entry. */
  collection: string;
  /** Several links, stored as a list in the editor's order. */
  multiple?: true;
}

export interface MediaField extends BaseField {
  kind: "media";
  /** Several files, stored as a list in the editor's order. */
  multiple?: true;
  /**
   * The kind of file: `"image"` (JPEG, PNG, GIF, WebP, AVIF), `"document"` (PDF), `"any"` (every type that Mica knows), or a
   * list of types such as `["gpx", "kml"]`. Defaults to `"any"`. In Astro, only `"image"` makes an Astro image.
   */
  accept?: MediaAccept;
  /** The most files, with `multiple`. */
  max?: number;
  /** Asks for alt text. `"required"` refuses an empty one. */
  alt?: "required" | "optional";
}

/** A type of file that Mica knows. `"image"` is JPEG, PNG, GIF, WebP and AVIF. */
export type MediaFileType = "image" | "pdf" | "gpx" | "kml" | "geojson" | "zip" | "csv";

/** What a `media()` field accepts: a group, or a list of types. */
export type MediaAccept = "image" | "document" | "any" | MediaFileType[];

/** A file in the content repository, as validation gives it. A stored value can leave out `alt`: it is then `null`. */
export interface MediaFileValue {
  /** The path of the file in the media library, such as `/media/tours/ridge/top.jpg`. */
  path: string;
  alt: string | null;
  /** Data of the site. Mica keeps it and does not read it. */
  properties?: Record<string, unknown>;
}

/** A file at a media provider, with a copy of what the website needs to show it. */
export interface ExternalMediaValue {
  provider: string;
  /** The file's ID at the provider. */
  id: string;
  alt: string | null;
  url: string;
  /** The MIME type, such as `image/jpeg`. */
  type: string;
  width?: number;
  height?: number;
  /** Data of the provider or of the site. Mica keeps it and does not read it. */
  properties?: Record<string, unknown>;
}

/** What a `media()` field stores for one file. */
export type MediaValue = MediaFileValue | ExternalMediaValue;

export interface ColorField extends BaseField {
  kind: "color";
  /** Colours offered with one click, as hex values. */
  presets?: string[];
  /** The value of a new entry, as a hex value. */
  default?: string;
}

/** An OpenFreeMap style, loaded from `https://tiles.openfreemap.org/styles/<name>`. */
export type MapPreset = "liberty" | "bright" | "positron";

/** A map style of your own. The model is public with the content, so a key in `style` is public too. */
export interface MapStyle {
  /** The `https` address of the MapLibre style JSON. */
  style: string;
  /** The other `https` origins that the style loads tiles, glyphs and sprites from. The origin of `style` is always allowed. */
  hosts?: string[];
}

export interface LocationField extends BaseField {
  kind: "location";
  /** Shows a map below the inputs, to pick the place. The editor's browser loads the style and tiles from its host. */
  map?: MapPreset | MapStyle;
}

/** A free list of short words, such as tags or keywords. Stored as a list of strings. */
export interface TagsField extends BaseField {
  kind: "tags";
  /** The most tags. */
  max?: number;
  /** The most characters of one tag. */
  maxLength?: number;
  /** Tags the editor is offered while typing; others are allowed too. */
  suggestions?: string[];
  /** The tags of a new entry. */
  default?: string[];
}

export type AnyField =
  | TextField
  | TextareaField
  | RichTextField
  | NumberField
  | BooleanField
  | DateField
  | EmailField
  | UrlField
  | IdField
  | SelectField
  | ObjectField
  | RepeaterField
  | BlocksField
  | RelationField
  | MediaField
  | ColorField
  | LocationField
  | TagsField;

export type FieldMap = Record<string, AnyField>;

/* ------------------------------------------------------------------ *
 * Collections, singletons and the site model
 * ------------------------------------------------------------------ */

export interface CollectionOptions {
  label: string;
  /** Singular label used for buttons like "New project". */
  labelSingular?: string;
  description?: string;
  /** Its icon in the editor's menu. */
  icon?: Icon;
  /** Field key rendered as the entry title in lists. Defaults to `title`. */
  titleField?: string;
  /** The key of the field that holds the entry's ID. Defaults to the first `id()` field. */
  idField?: string;
  fields: FieldMap;
  defaultSort?: { field: SortField; direction: "asc" | "desc" };
  /** Ordering the editor can rearrange by hand. */
  sortable?: boolean;
  /**
   * The page of an entry on the website, such as `/news/{id}`, or `/{activity}/{id}` with the value of a
   * select, relation or date field as a whole part of the path. On a site with locales, `{locale}` is the page's
   * language, such as `/{locale}/news/{id}`. With `MICA_SITE_URL`, the editor links to it.
   */
  url?: string;
}

/**
 * What a collection is listed by before an editor sorts it themselves.
 *
 * Either `"position"` — the order they arranged by hand, kept in
 * `_order.json` — or the key of a field this collection declares.
 *
 * A name from the model can be checked against the model; a name from a fixed
 * list cannot.
 */
export type SortField = "position" | (string & {});

export interface Collection extends CollectionOptions {
  type: "collection";
  /** Injected by `defineSite` from the key in the `collections` map. */
  name: string;
}

export interface SingletonOptions {
  label: string;
  description?: string;
  /** Its icon in the editor's menu. */
  icon?: Icon;
  fields: FieldMap;
  /** Its page on the website, such as `/about`, or `/{locale}/about` on a site with locales. With `MICA_SITE_URL`, the editor links to it. */
  url?: string;
}

export interface Singleton extends SingletonOptions {
  type: "singleton";
  /** Injected by `defineSite` from the key in the `singletons` map. */
  name: string;
}

/**
 * Data that the website reads from a file and Mica never edits, such as place
 * names or regions. A relation can point to it as to a collection; its name is
 * the name of the website's own Astro collection for the file.
 */
export interface ReferenceSetOptions {
  label: string;
  /** The file, from the Astro project root: JSON (a list, or an object by id) or CSV with a header row. */
  file: string;
  /** The key of an item's id. Default: `id`. */
  id?: string;
  /** The key of an item's title. Default: `title`, else the id. */
  title?: string;
}

export interface ReferenceSet extends ReferenceSetOptions {
  type: "reference";
  /** Injected by `defineSite` from the key in the `references` map. */
  name: string;
}

/** The icon of a block, a collection or a singleton in the editor. */
export type Icon =
  | "audio"
  | "award"
  | "bed"
  | "book"
  | "building"
  | "button"
  | "calendar"
  | "camera"
  | "car"
  | "chart"
  | "clock"
  | "code"
  | "columns"
  | "file"
  | "food"
  | "form"
  | "gallery"
  | "globe"
  | "heart"
  | "home"
  | "image"
  | "info"
  | "link"
  | "list"
  | "mail"
  | "map"
  | "message"
  | "mountain"
  | "music"
  | "news"
  | "people"
  | "person"
  | "phone"
  | "product"
  | "question"
  | "quote"
  | "route"
  | "search"
  | "settings"
  | "shop"
  | "star"
  | "table"
  | "tag"
  | "text"
  | "ticket"
  | "tool"
  | "video"
  | "work";

/** The icon of a block's card in the editor. */
export type BlockIcon = Icon;

/** A named set of fields, and its card in the editor as data. The look on the website is the website's. */
export interface BlockOptions {
  label: string;
  description?: string;
  icon?: BlockIcon;
  /** Field key whose value is the title of the card. */
  titleField?: string;
  /** Field keys whose values are the text below the title. */
  summaryFields?: string[];
  /** Field key of the card's image: a `media()` field that accepts images. */
  thumbnailField?: string;
  fields: FieldMap;
}

export interface Block extends BlockOptions {
  type: "block";
  /** Injected by `defineSite` from the key in the `blocks` map. */
  name: string;
}

/** A heading in the editor's menu, with the collections and the singletons below it. */
export interface MenuGroup {
  label: string;
  /** The names of collections and singletons, in their order in the menu. */
  items: string[];
}

export interface SiteOptions {
  /**
   * Where this site's content lives, relative to the Astro project root.
   *
   * Part of the site rather than of each consumer, because the collections,
   * the dev integration and the image resolution all have to agree on it, and
   * a disagreement between them produces an empty build rather than an error.
   *
   * Local to the project and therefore *not* part of the protocol manifest —
   * a Mica deployment is told where content lives by its own configuration.
   */
  root?: string;
  /** The website's name for its editors, such as "Harbor Lane Consulting": the editor shows it at the top of its menu. */
  label?: string;
  /** The locales of the site, such as `["de", "en"]`, as in Astro's `i18n.locales`. A `localized` field has a value for each. */
  locales?: string[];
  /** The locale whose value a missing translation falls back to, and that `required` applies to. Defaults to the first locale. */
  defaultLocale?: string;
  /** A locale that falls back to another one before the default locale, such as `{ "de-ch": "de" }`, as in Astro's `i18n.fallback`. */
  fallback?: Record<string, string>;
  /**
   * `true`: the default locale has its prefix in an address with `{locale}` too, as `prefixDefaultLocale` in Astro's
   * `i18n.routing`. Default: `false`, so that `/{locale}/news/{id}` is `/news/…` in the default locale.
   */
  prefixDefaultLocale?: boolean;
  collections: Record<string, Collection>;
  singletons?: Record<string, Singleton>;
  /**
   * The groups of the editor's menu, in their order. A collection or a singleton in no group comes after them.
   * Without groups, the menu shows the collections and then the singletons.
   */
  groups?: MenuGroup[];
  references?: Record<string, ReferenceSet>;
  /** The blocks of the site, by name. A field names a block by its key here. */
  blocks?: Record<string, Block>;
  /**
   * The plugins of the site, each from its package's model entry point.
   * @beta Experimental: outside the semver surface (decision record 47).
   */
  plugins?: Plugin[];
}

export interface Site<
  C extends Record<string, Collection> = Record<string, Collection>,
  S extends Record<string, Singleton> = Record<string, Singleton>,
  B extends Record<string, Block> = Record<string, Block>,
> {
  /** See `SiteOptions.root`. Absent in a model read back from a manifest. */
  root?: string;
  /** See `SiteOptions.label`. */
  label?: string;
  /** See `SiteOptions.locales`. With them, `defaultLocale` is set too. */
  locales?: string[];
  /** See `SiteOptions.defaultLocale`. */
  defaultLocale?: string;
  /** See `SiteOptions.fallback`. */
  fallback?: Record<string, string>;
  /** See `SiteOptions.prefixDefaultLocale`. Only when it is `true`. */
  prefixDefaultLocale?: boolean;
  /**
   * The collections. `defineSite` expands a `localized` field into an object with one field for each locale, the
   * form that the content stores; the field's type stays as declared.
   */
  collections: C;
  singletons: S;
  /** See `SiteOptions.groups`. Only when the model has any. */
  groups?: MenuGroup[];
  /** The reference sets, when the model has any. */
  references?: Record<string, ReferenceSet>;
  /** The blocks, when the model has any. */
  blocks?: B;
  /**
   * See `SiteOptions.plugins`. Only when the model names a plugin.
   * @beta
   */
  plugins?: Plugin[];
}

/* ------------------------------------------------------------------ *
 * Plugins
 * ------------------------------------------------------------------ */

/**
 * A plugin that the model names. It is plain data: the model entry point of
 * the plugin's package returns it, and the manifest carries it.
 * @beta Experimental: outside the semver surface (decision record 47).
 */
export interface Plugin {
  /** The plugin's name, such as `spellcheck`: lower-case letters, digits and `-`, starting with a letter. Unique in the model. */
  name: string;
  /** The npm package, such as `@micacms/plugin-spellcheck`. Its `./server` entry point has the hooks. */
  package: string;
  /** The content options, as JSON data. The plugin checks them. Never a secret: that is an environment variable. */
  options?: Record<string, unknown>;
  /** The collections whose entries each hook gets, such as a glossary, and to which the plugin can propose an entry. */
  collections?: string[];
}

/**
 * What a plugin can provide.
 * @beta
 */
export type PluginCapability = "issues" | "suggestions" | "mediaProvider" | "field";

/**
 * What a plugin does, as static data: the `declaration` export of its server entry point.
 * Mica checks it at start and shows it to the operator.
 * @beta Experimental: outside the semver surface (decision record 47).
 */
export interface PluginDeclaration {
  /** The same name as in the plugin's `Plugin` item. */
  name: string;
  /** Each host that the plugin calls, such as `api.example.com`. */
  hosts: string[];
  /** Each environment variable that the plugin reads. */
  env: string[];
  /** The hook types that its server entry point has. */
  provides: PluginCapability[];
}

/**
 * One text of a document, as the `issues` hook gets it. In rich text, spaces replace the marks, the links' addresses,
 * the images, the tags and the code, so that a position in it is the same position in the stored value.
 * @beta
 */
export interface PluginText {
  /** The dotted path of the field, such as `title` or `facts.2.label`; with the locale at the end for a localized field. */
  path: string;
  text: string;
  /** The language of the text: only in a localized field. */
  locale?: string;
}

/**
 * What the `issues` hook gets: one saved document, as plain data.
 * @beta
 */
export interface PluginIssuesRequest {
  document: { kind: "entry"; collection: string; id: string } | { kind: "singleton"; name: string };
  /** The stored values of the document. */
  data: Record<string, unknown>;
  texts: PluginText[];
  /** The options of the plugin in the model; empty without options. */
  options: Record<string, unknown>;
  /** The entries of each collection in the plugin's `collections`, drafts included. */
  collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
}

/**
 * Advice about one text. It never stops a save or Publish.
 * @beta
 */
export interface PluginIssue {
  /** The `path` of one of the request's texts. */
  path: string;
  /** The place in the text: from `start` to before `end`. Without it, the advice is about the whole text. */
  range?: { start: number; end: number };
  /** One short sentence for an editor. */
  message: string;
  /** Texts that can replace the range, the best one first. Only with a range. */
  suggestions?: string[];
  /**
   * An entry that settles it, such as a word for a glossary. The editor's person adds it with a button that has this
   * label, and Mica saves it as a draft. The collection is one of the plugin's `collections`.
   */
  add?: { label: string; collection: string; data: Record<string, unknown> };
}

/**
 * The `issues` export of a plugin's server entry point.
 * @beta Experimental: outside the semver surface (decision record 47).
 */
export type PluginIssuesHook = (request: PluginIssuesRequest) => PluginIssue[] | Promise<PluginIssue[]>;

/* ------------------------------------------------------------------ *
 * Values that are not scalars
 * ------------------------------------------------------------------ */

/** A place: a GeoJSON Feature (RFC 7946) with a Point. `coordinatesOf` gives its latitude and longitude by name. */
export interface LocationValue {
  type: "Feature";
  /** GeoJSON has the longitude first. */
  geometry: { type: "Point"; coordinates: [longitude: number, latitude: number] };
  /** Free data about the place, which Mica keeps. `zoom` is the zoom of the map when the place was set, from 0 to 22. */
  properties: { zoom?: number; [key: string]: unknown };
}

/* ------------------------------------------------------------------ *
 * Type inference
 * ------------------------------------------------------------------ */

type Multiple<F, T> = F extends { multiple: true } ? T[] : T;

// prettier-ignore
type StoredMedia<F> =
  F extends { alt: "required" } ? MediaFileValue & { alt: string } :
  MediaFileValue;

/**
 * `Img` is the type of an image that a site framework resolves, such as Astro's
 * `ImageMetadata`. With it, `media({ accept: "image" })` is `{ src, alt }`, with
 * "" for no alt text. Without it (`never`), every media value is stored.
 */
// prettier-ignore
type MediaOf<F, Img> =
  [Img] extends [never] ? StoredMedia<F> :
  F extends { accept: "image" } ? { src: Img; alt: string } :
  StoredMedia<F>;

/**
 * One item of a `blocks()` field: `_block` is the name of its block and tells the items apart. `B` is the site's
 * `blocks`; without it, the values have no known type.
 */
// prettier-ignore
export type BlockValue<F, Img, B> =
  string extends keyof B ? { _block: string; [key: string]: unknown } :
  F extends { blocks: ReadonlyArray<infer N> } ? { [K in N & keyof B]: { _block: K } & (B[K] extends { fields: infer M extends FieldMap } ? InferFields<M, Img, false, B> : never) }[N & keyof B] :
  never;

/** The runtime value of a field, ignoring nullability. `B`: the site's `blocks`, for a `blocks()` field. */
// prettier-ignore
export type FieldValue<F extends AnyField, Img = never, B = Record<string, Block>> =
  F extends TextField ? string :
  F extends TextareaField ? string :
  F extends RichTextField ? string :
  F extends NumberField ? number :
  F extends BooleanField ? boolean :
  F extends DateField ? string :
  F extends EmailField ? string :
  F extends UrlField ? string :
  F extends IdField ? string :
  F extends SelectField ? Multiple<F, string> :
  F extends ColorField ? string :
  F extends LocationField ? LocationValue :
  F extends TagsField ? string[] :
  // A file in the content repository, with its alt text.
  F extends MediaField ? Multiple<F, MediaOf<F, Img>> :
  F extends RelationField ? Multiple<F, string> :
  F extends ObjectField ? InferFields<F["fields"], Img, false, B> :
  F extends RepeaterField ? Array<InferFields<F["fields"], Img, false, B>> :
  F extends BlocksField ? Array<BlockValue<F, Img, B>> :
  never;

/**
 * Booleans, objects, repeaters and multi-value fields always have a concrete
 * empty representation, so they are never null. A collection's own ID field is the
 * entry's folder name (`Own`), so it is never null either; an ID elsewhere, such
 * as one per language in an object, can be. Everything else is nullable unless
 * declared `required: true`.
 */
// prettier-ignore
type NeverNull<F extends AnyField, Own extends boolean> =
  F extends BooleanField ? true :
  F extends RepeaterField ? true :
  F extends BlocksField ? true :
  F extends ObjectField ? true :
  F extends TagsField ? true :
  F extends { multiple: true } ? true :
  F extends { required: true } ? true :
  F extends IdField ? Own :
  false;

declare const LOCALIZED: unique symbol;

/**
 * The stored value of a `localized` field: a value for each locale, null when it is missing. `localize()` resolves it
 * to `R`: `T` for a required field, whose fallback chain ends in the default locale, else `T | null`.
 */
export type LocalizedValue<T, R = T | null> = { [locale: string]: T | null } & { readonly [LOCALIZED]?: R };

/** The value of a localized field after `localize()`: never null when it is required and has a fallback. */
// prettier-ignore
type LocalizedResult<F, T> =
  F extends { localized: { fallback: false } } ? T | null :
  F extends { required: true } ? T :
  T | null;

/** `Own`: the field is among a collection's own fields, where an ID is the entry's folder name. */
// prettier-ignore
export type InferField<F extends AnyField, Img = never, Own extends boolean = false, B = Record<string, Block>> =
  // The stored form, an object with one field for each locale: the value of its fields.
  F extends { kind: "object"; localized: true | { fallback: false }; fields: infer M extends FieldMap } ? LocalizedValue<FieldValue<M[keyof M], Img, B>> :
  F extends { localized: true | { fallback: false } } ? LocalizedValue<FieldValue<F, Img, B>, LocalizedResult<F, FieldValue<F, Img, B>>> :
  NeverNull<F, Own> extends true ? FieldValue<F, Img, B> :
  FieldValue<F, Img, B> | null;

/** A value with each localized value resolved to one locale's value: what `localize()` gives. */
// prettier-ignore
export type Localize<T> =
  typeof LOCALIZED extends keyof T ? (T extends { readonly [LOCALIZED]?: infer V } ? V : never) :
  // Also a list, and the pair of numbers in a place: a mapped type keeps both.
  T extends object ? { [K in keyof T]: Localize<T[K]> } :
  T;

export type InferFields<M extends FieldMap, Img = never, Own extends boolean = false, B = Record<string, Block>> = {
  [K in keyof M]: InferField<M[K], Img, Own, B>;
};

/** The blocks of a site, for the types of its `blocks()` fields. */
export type SiteBlocks<S extends Site> = NonNullable<S["blocks"]>;

/** `B`: the site's `blocks` (`SiteBlocks`), for the types of a `blocks()` field. */
export type InferCollection<C extends Collection, Img = never, B = Record<string, Block>> = InferFields<C["fields"], Img, true, B>;
export type InferSingleton<S extends Singleton, Img = never, B = Record<string, Block>> = InferFields<S["fields"], Img, false, B>;

/** `{ projects: {...}, news: {...} }` — data shapes keyed by collection name. */
export type InferSiteCollections<S extends Site> = {
  [K in keyof S["collections"]]: InferCollection<S["collections"][K], never, SiteBlocks<S>>;
};

export type InferSiteSingletons<S extends Site> = {
  [K in keyof S["singletons"]]: InferSingleton<S["singletons"][K], never, SiteBlocks<S>>;
};
