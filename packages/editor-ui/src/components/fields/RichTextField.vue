<script setup lang="ts">
/**
 * Rich text.
 *
 * Tiptap over ProseMirror. The schema holds every node the editor can show;
 * the field's toolbar limits only the buttons. Stored Markdoc with anything
 * else, or content that Tiptap refuses, is shown read-only with the reason:
 * the field never opens empty, and never writes back a copy with parts
 * missing. That is decided as the field loads; an edit that would make the
 * text unkeepable, such as an image dropped into a list, is refused instead.
 * An editor never has to know a markup language.
 *
 * What leaves this component is **Markdoc**, not HTML. Tiptap's own `getHTML()`
 * is never called: the value is converted from ProseMirror JSON on the way out
 * and back on the way in, because the stored form is a `.mdoc` file that has to
 * be readable in a diff and safe to render into a static site. The conversion
 * runs when the typing pauses, on blur, and before the form saves or leaves.
 */

import { computed, inject, nextTick, onBeforeUnmount, provide, ref, shallowRef, useTemplateRef, watch, type Component } from "vue";
import { Bold, Heading2, Heading3, Image as ImageIcon, Italic, Link as LinkIcon, List, ListOrdered, Minus, Strikethrough, Table as TableIcon, TextQuote } from "@lucide/vue";
import type { Node as DocumentNode } from "@tiptap/pm/model";
import { NodeSelection, Selection } from "@tiptap/pm/state";

import { EditorContent, useEditor, VueNodeViewRenderer } from "@tiptap/vue-3";

import { defaultValues, isMediaPath, richTextFeatures, type RichTextFeature, type RichTextField } from "@micacms/core/internal";

import BlockMenu from "./BlockMenu.vue";
import FieldAdvice from "./FieldAdvice.vue";
import FieldShell from "./FieldShell.vue";
import TextBlockCard from "./TextBlockCard.vue";
import { api, type Advice, type MediaItem } from "@/api";
import InputDialog from "@/components/InputDialog.vue";
import AltSuggestions from "@/components/AltSuggestions.vue";
import MediaPicker from "@/components/MediaPicker.vue";
import Words from "@/components/Words.vue";
import { useBlockTitles } from "@/composables/useBlockTitles";
import { useField, type FieldProps } from "@/composables/useField";
import { placeOf, stillIn } from "@/lib/advice";
import { adviceDecorations, wordsOf } from "@/lib/advice-marks";
import { debounce } from "@/lib/debounce";
import { FIELD_BLOCK, FOCUS_BLOCK, focusField, formRootOf } from "@/lib/focus";
import { t } from "@/lib/language";
import { linkProblem } from "@/lib/links";
import { equivalentMarkdoc, TEXT_BLOCK, toMarkdoc, type ProseMirrorNode } from "@/lib/markdoc";
import { MEDIA_FOLDER } from "@/lib/media-folder";
import { PENDING_EDITS } from "@/lib/pending-edits";
import { createRichTextExtensions, inputRules, loadRichText } from "@/lib/rich-text-extensions";
import { cursorAfterImage, insertTextBlock, TEXT_BLOCKS, textBlockPlace } from "@/lib/text-blocks";
import { useToast } from "@/stores/toast";

const props = defineProps<FieldProps & { modelValue: unknown }>();
const emit = defineEmits<{ "update:modelValue": [string | null] }>();

const field = computed(() => props.field as RichTextField);
const { inputId, label, error, describedBy, hintId, errorId, advice: savedAdvice, adviceLineId, locked, lang } = useField(props);

const toolbar = computed(() => richTextFeatures(field.value.toolbar));
const enabled = (feature: RichTextFeature) => toolbar.value.includes(feature);

const source = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));

const loaded = loadRichText(source.value, field.value);
/** Decided at load, and again only when the form replaces the value: never by an edit. */
const readOnlyReason = ref(loaded.readOnly);
/** The Markdoc that the editor shows: as loaded, or as last converted. */
let shown = source.value;

const toast = useToast();

function textboxAttributes(): Record<string, string> {
  const attributes: Record<string, string> = {
    id: inputId,
    role: "textbox",
    "aria-multiline": "true",
    "aria-labelledby": `${inputId}-label`,
  };
  if (describedBy.value) attributes["aria-describedby"] = describedBy.value;
  if (error.value) attributes["aria-invalid"] = "true";
  if (locked.value) attributes["aria-readonly"] = "true";
  if (lang.value) attributes["lang"] = lang.value;
  if (underlined.value) attributes["spellcheck"] = "false";
  return attributes;
}

const mediaFolder = inject(MEDIA_FOLDER, undefined);

/** The preview address of an image of the media library; null for another one. */
function imageUrl(src: string): string | null {
  let path: string;
  try {
    // Markdown keeps a space or a letter outside ASCII percent-encoded; `api.media.url` encodes it once.
    path = decodeURI(src);
  } catch {
    path = src;
  }
  return isMediaPath(path) ? api.media.url(path, "large") : null;
}

/* Blocks of the site: each is a card in the text, with its form. */

const container = useTemplateRef<HTMLElement>("container");
const current = shallowRef<DocumentNode | null>(null);
provide(TEXT_BLOCKS, {
  field,
  path: computed(() => props.path),
  issues: computed(() => props.issues ?? []),
  locked,
  lang,
  document: current,
  titleOf: useBlockTitles(() => field.value),
});

/** Adds a block after the paragraph with the cursor, open, with the focus in its first field. */
async function addBlock(name: string): Promise<void> {
  const instance = editor.value;
  const block = field.value.definitions?.[name];
  if (!instance || !block) return;
  const { transaction, position } = insertTextBlock(instance.state, { name, values: defaultValues(block.fields) });
  instance.view.dispatch(transaction);
  await nextTick();
  focusTextBlock(position);
}

/** Goes to the form of the block at `position`: its card opens itself. */
function focusTextBlock(position: number): void {
  const { index } = textBlockPlace(editor.value!.state.doc, position);
  focusField(`${props.path}.${index}`, formRootOf(container.value));
}

const editor = useEditor({
  content: loaded.doc ?? "",
  editable: !(locked.value || readOnlyReason.value),
  // The base styles are in style.css; an injected <style> tag would break the CSP.
  injectCSS: false,

  extensions: createRichTextExtensions(toolbar.value, {
    imageUrl,
    onRefuse: (reason) => toast.info(reason),
    blocks: field.value.definitions,
    // A key or a click in a card is for its form, not for the text.
    blockView: VueNodeViewRenderer(TextBlockCard, { stopEvent: () => true }),
  }),
  enableInputRules: inputRules(toolbar.value),
  enablePasteRules: inputRules(toolbar.value),

  editorProps: {
    // A function, so that ProseMirror reads the current hint, error and state at each update.
    attributes: () => textboxAttributes(),
    // A letter does not replace a selected block or image: Backspace removes it.
    handleTextInput: ({ state: { selection } }) => selection instanceof NodeSelection && [TEXT_BLOCK, "image"].includes(selection.node.type.name),
    decorations: ({ doc }) => adviceDecorations(doc, savedAdvice.value),
    // An image must be a file in the media library: one pasted from another page would point elsewhere.
    // An image cut or copied in this editor carries its stored path and stays.
    transformPastedHTML: (html) => html.replace(/<img\b(?![^>]*\bdata-mica-src=)[^>]*>/gi, ""),
  },

  // A keystroke only asks for the conversion. The first one after a pause gets it at once, so the form is dirty at once.
  onUpdate: () => convertSoon(),
  onTransaction: ({ editor: instance }) => {
    current.value = instance.state.doc;
  },
  onBlur: () => {
    convertSoon.flush();
    shownBlock = -1;
  },
  onFocus: () => reportBlock(),
  onSelectionUpdate: () => reportBlock(),
  onCreate: ({ editor: instance }) => {
    instance.view.dom.addEventListener(FOCUS_BLOCK, focusBlock);
  },
});

// A text that is read-only here has no underlines, but its advice is still to read.
const advice = computed(() => (editor.value && !readOnlyReason.value ? stillIn(wordsOf(editor.value.state.doc), savedAdvice.value) : savedAdvice.value));
const underlined = computed(() => advice.value.some((item) => item.quote));

function focusWords({ quote }: Advice): void {
  const instance = editor.value;
  if (instance && !readOnlyReason.value) instance.commands.focus(quote ? placeOf(wordsOf(instance.state.doc), quote) + quote.text.length : null);
}

function replaceWords({ quote }: Advice, suggestion: string): void {
  const instance = editor.value;
  if (!instance || !quote) return;
  const start = placeOf(wordsOf(instance.state.doc), quote);
  // `insertText` keeps the marks of the words, such as bold.
  instance.view.dispatch(instance.state.tr.insertText(suggestion, start, start + quote.text.length));
  instance.commands.focus(start + suggestion.length);
}

/** The top-level block of the cursor, as last reported: the live preview scrolls to it. */
let shownBlock = -1;

/** Tells the form, and so the live preview, which block the cursor is in. */
function reportBlock(): void {
  const instance = editor.value;
  if (!instance?.isFocused) return;
  const block = instance.state.selection.$from.index(0);
  if (block === shownBlock) return;
  shownBlock = block;
  instance.view.dom.dispatchEvent(new CustomEvent(FIELD_BLOCK, { bubbles: true, detail: block }));
}

/** A click on a paragraph in the live preview: the cursor goes to the start of that block, and it comes into view. */
function focusBlock(event: Event): void {
  const instance = editor.value;
  const index: unknown = (event as CustomEvent).detail;
  if (!instance || typeof index !== "number" || index < 0 || index >= instance.state.doc.childCount) return;
  event.preventDefault();
  let position = 0;
  for (let child = 0; child < index; child++) position += instance.state.doc.child(child).nodeSize;
  const { state, view } = instance;
  if (state.doc.child(index).type.name === TEXT_BLOCK) return focusTextBlock(position);
  view.dispatch(state.tr.setSelection(Selection.near(state.doc.resolve(position + 1))));
  view.focus();
  const node = view.nodeDOM(position);
  if (node instanceof HTMLElement) {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
  }
}

/** Converts the document to Markdoc and gives it to the form. */
function convert(): void {
  const instance = editor.value;
  // Read-only: the stored text stays exactly as it is.
  if (!instance || readOnlyReason.value) return;

  // ProseMirror represents "empty" as one empty paragraph; the model wants
  // null, so that an untouched field does not write a file.
  const next = instance.isEmpty ? null : toMarkdoc(instance.getJSON() as ProseMirrorNode, field.value);
  shown = next ?? "";

  // Tiptap also fires transactions that change nothing stored — normalising
  // the parsed document on mount, or re-parsing after a reload. Emitting
  // those would replace the value with a differently-serialized twin and
  // mark a freshly saved form dirty, so only a real change leaves here.
  const current = typeof props.modelValue === "string" ? props.modelValue : null;
  if (equivalentMarkdoc(next, current)) return;

  emit("update:modelValue", next);
}

const convertSoon = debounce(convert, 300, { leading: true });
// The form flushes it before a save, before it leaves the page, and before it keeps the changes in this tab.
const removeFlush = inject(PENDING_EDITS, undefined)?.add(convertSoon.flush);

/**
 * Keep the editor in sync when the form replaces the value — reloading after
 * a conflict, or restoring kept changes. The field's own value comes back
 * equal to `shown` and changes nothing. Guarded so it does not fight the typing.
 */
watch(
  () => props.modelValue,
  (next) => {
    const incoming = typeof next === "string" ? next : "";
    const instance = editor.value;
    // Also with the focus in the form of a block.
    if (equivalentMarkdoc(incoming, shown) || !instance || container.value?.contains(document.activeElement)) return;

    // The form's value wins over a conversion that waits.
    convertSoon.cancel();
    const load = loadRichText(incoming, field.value);
    shown = incoming;
    readOnlyReason.value = load.readOnly;
    // No update event, so this does not loop back.
    if (load.doc) instance.commands.setContent(load.doc, { emitUpdate: false });
  },
);

watch([locked, readOnlyReason], ([isLocked, reason]) => editor.value?.setEditable(!(isLocked || reason)));

// A new hint, error or advice arrives without an edit: this makes ProseMirror read the attributes and the decorations again.
watch([describedBy, error, locked, savedAdvice, underlined], () => editor.value?.setOptions({}));

// A removed row takes its waiting edit along. Before any other unmount, a blur or the form has flushed it.
onBeforeUnmount(() => {
  removeFlush?.();
  convertSoon.cancel();
  editor.value?.destroy();
});

const linkDialog = ref({ open: false, href: "", error: null as string | null, existing: false });

function toggleLink(): void {
  const existing = editor.value?.getAttributes("link").href as string | undefined;
  linkDialog.value = { open: true, href: existing ?? "https://", error: null, existing: !!existing };
}

function applyLink(): void {
  const instance = editor.value;
  const href = linkDialog.value.href.trim();
  if (!instance) return;
  if (href === "") {
    removeLink();
    return;
  }
  const problem = linkProblem(href);
  if (problem) {
    linkDialog.value.error = problem;
    return;
  }
  linkDialog.value.open = false;
  // A title describes the page behind the old address, so a new address drops it.
  const stored = instance.getAttributes("link") as { href?: string; title?: string | null };
  instance.chain().focus().extendMarkRange("link").setLink({ href, title: stored.href === href ? (stored.title ?? null) : null }).run();
}

function removeLink(): void {
  linkDialog.value.open = false;
  editor.value?.chain().focus().extendMarkRange("link").unsetLink().run();
}

/* Images: the picker gives a file, then the dialog asks for its alt text. */

const pickerOpen = ref(false);
const imageDialog = ref({ open: false, src: "", alt: "", error: null as string | null, editing: false });

function chooseImage(): void {
  const instance = editor.value;
  if (instance?.isActive("image")) {
    const { src, alt } = instance.getAttributes("image") as { src?: string; alt?: string };
    imageDialog.value = { open: true, src: src ?? "", alt: alt ?? "", error: null, editing: true };
    return;
  }
  pickerOpen.value = true;
}

function onImageChosen(items: MediaItem[]): void {
  const item = items[0];
  if (!item) return;
  imageDialog.value = { open: true, src: item.path, alt: "", error: null, editing: false };
}

function applyImage(): void {
  const { src, editing } = imageDialog.value;
  const alt = imageDialog.value.alt.trim();
  if (alt === "") {
    imageDialog.value.error = t("Describe what the image shows, for people who cannot see it.");
    return;
  }
  // Markdown ends the alt text at a bracket.
  if (/[[\]]/.test(alt)) {
    imageDialog.value.error = t("Use round brackets ( ) instead of square brackets [ ].");
    return;
  }
  imageDialog.value.open = false;
  const chain = editor.value?.chain().focus();
  if (editing) chain?.updateAttributes("image", { alt }).run();
  else chain?.setImage({ src, alt }).command(({ tr }) => cursorAfterImage(tr)).run();
}

/** Before a click on a button of the toolbar: the focus stays in the text, so that the next key goes there and not to the button. */
function keepFocus(event: MouseEvent): void {
  event.preventDefault();
  editor.value?.view.focus();
}

/* Tables: a button inserts one; inside a table, a second row of buttons changes its rows and columns. */

const inTable = computed(() => editor.value?.isActive("table") ?? false);

const tableActions = computed(() => {
  const instance = editor.value;
  if (!instance) return [];
  // The visible words are the accessible names; the title says where a row or column goes.
  return [
    { label: t("Add row"), title: t("Add a row below this one"), run: () => instance.chain().focus().addRowAfter().run() },
    { label: t("Add column"), title: t("Add a column to the right"), run: () => instance.chain().focus().addColumnAfter().run() },
    { label: t("Delete row"), title: t("Delete this row"), run: () => instance.chain().focus().deleteRow().run() },
    { label: t("Delete column"), title: t("Delete this column"), run: () => instance.chain().focus().deleteColumn().run() },
    { label: t("Delete table"), title: t("Delete the whole table"), run: () => instance.chain().focus().deleteTable().run() },
  ];
});

interface ToolbarButton {
  feature: RichTextFeature;
  label: string;
  icon: Component;
  isActive: () => boolean;
  /** Why the button is off here, or null. */
  blocked?: () => string | null;
  run: () => void;
}

const buttons = computed<ToolbarButton[]>(() => {
  const instance = editor.value;
  if (!instance) return [];

  const all: ToolbarButton[] = [
    {
      feature: "bold",
      label: t("Bold"),
      icon: Bold,
      isActive: () => instance.isActive("bold"),
      run: () => instance.chain().focus().toggleBold().run(),
    },
    {
      feature: "italic",
      label: t("Italic"),
      icon: Italic,
      isActive: () => instance.isActive("italic"),
      run: () => instance.chain().focus().toggleItalic().run(),
    },
    {
      feature: "strike",
      label: t("Strikethrough"),
      icon: Strikethrough,
      isActive: () => instance.isActive("strike"),
      run: () => instance.chain().focus().toggleStrike().run(),
    },
    {
      feature: "heading",
      label: t("Heading"),
      icon: Heading2,
      isActive: () => instance.isActive("heading", { level: 2 }),
      run: () => instance.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      feature: "heading",
      label: t("Subheading"),
      icon: Heading3,
      isActive: () => instance.isActive("heading", { level: 3 }),
      run: () => instance.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      feature: "bulletList",
      label: t("Bulleted list"),
      icon: List,
      isActive: () => instance.isActive("bulletList"),
      run: () => instance.chain().focus().toggleBulletList().run(),
    },
    {
      feature: "orderedList",
      label: t("Numbered list"),
      icon: ListOrdered,
      isActive: () => instance.isActive("orderedList"),
      run: () => instance.chain().focus().toggleOrderedList().run(),
    },
    {
      feature: "blockquote",
      label: t("Quote"),
      icon: TextQuote,
      isActive: () => instance.isActive("blockquote"),
      run: () => instance.chain().focus().toggleBlockquote().run(),
    },
    {
      feature: "link",
      label: t("Link"),
      icon: LinkIcon,
      isActive: () => instance.isActive("link"),
      run: toggleLink,
    },
    {
      feature: "horizontalRule",
      label: t("Divider"),
      icon: Minus,
      isActive: () => false,
      run: () => instance.chain().focus().setHorizontalRule().run(),
    },
    {
      feature: "table",
      label: t("Table"),
      icon: TableIcon,
      isActive: () => false,
      // A table cannot hold a table, and a list item cannot hold one in Markdown.
      blocked: () => (instance.isActive("table") || instance.isActive("listItem") ? t("Place the cursor outside a table or a list.") : null),
      run: () => instance.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run(),
    },
    {
      feature: "image",
      label: t("Image"),
      icon: ImageIcon,
      isActive: () => false,
      blocked: () =>
        !instance.isActive("image") && (instance.isActive("table") || instance.isActive("listItem")) ? t("Place the cursor outside a table or a list.") : null,
      run: chooseImage,
    },
  ];

  return all.filter((button) => enabled(button.feature));
});
</script>

<template>
  <FieldShell
    as="text"
    :input-id="inputId"
    :label="label"
    :description="field.description"
    :required="field.required"
    :error="error"
    :hint-id="hintId"
    :error-id="errorId"
  >
    <FieldAdvice :id="adviceLineId" :label="label" :items="advice" :locked="locked || readOnlyReason !== null" :lang="lang" @focus="focusWords" @replace="replaceWords">
      <div v-if="readOnlyReason" class="rounded-sm border border-line bg-canvas/60">
        <p class="border-b border-line px-3 py-2 text-sm" role="status">
          {{ readOnlyReason }}
          <Words text="To keep it, it is read-only here. A developer can change it in the {file} file."><template #file><code>.mdoc</code></template></Words>
        </p>
        <pre
          :id="inputId"
          class="max-h-96 overflow-auto px-3 py-2 text-xs whitespace-pre-wrap"
          tabindex="0"
          :aria-labelledby="`${inputId}-label`"
          :aria-describedby="describedBy"
        >{{ source }}</pre>
      </div>

      <div
        v-else
        ref="container"
        :class="[
          'rich-text rounded-sm border bg-surface focus-within:ring-2 focus-within:ring-ink/10',
          error ? 'border-danger' : 'border-line focus-within:border-ink',
        ]"
        @focusout="convertSoon.flush()"
      >
        <!-- `data-field-tools`: `focusField` goes to the text, not to a button. -->
        <div data-field-tools>
          <div
            class="flex flex-wrap items-center gap-0.5 rounded-t-sm border-b border-line bg-canvas/60 px-1.5 py-1"
            role="toolbar"
            :aria-label="t('{label} formatting', { label })"
          >
            <button
              v-for="button in buttons"
              :key="button.label"
              type="button"
              :title="button.blocked?.() ?? button.label"
              :aria-label="button.blocked?.() ? `${button.label}: ${button.blocked()}` : button.label"
              :aria-pressed="button.feature === 'table' || button.feature === 'image' ? undefined : button.isActive()"
              :disabled="locked || !!button.blocked?.()"
              :class="[
                'h-7 min-w-7 rounded px-1.5 transition',
                button.isActive()
                  ? 'bg-primary text-on-primary'
                  : 'text-muted hover:bg-raised hover:text-ink',
              ]"
              @mousedown="keepFocus"
              @click="button.run()"
            >
              <component :is="button.icon" :size="14" class="mx-auto" aria-hidden="true" />
            </button>
          </div>

          <div
            v-if="inTable && !locked"
            class="flex flex-wrap items-center gap-0.5 border-b border-line bg-canvas/60 px-1.5 py-1"
            role="toolbar"
            :aria-label="t('{label} table', { label })"
          >
            <button
              v-for="action in tableActions"
              :key="action.label"
              type="button"
              :title="action.title"
              class="h-7 rounded px-1.5 text-xs font-medium text-muted transition hover:bg-raised hover:text-ink"
              @mousedown="keepFocus"
              @click="action.run()"
            >
              {{ action.label }}
            </button>
          </div>

          <BlockMenu
            v-if="field.definitions && !locked"
            :blocks="field.definitions"
            :label="t('Add block')"
            button-class="inline-flex h-7 items-center gap-1 rounded px-1.5 text-xs font-medium text-muted transition hover:bg-raised hover:text-ink"
            class="border-b border-line bg-canvas/60 px-1.5 py-1"
            @add="addBlock"
          />
        </div>

        <EditorContent :editor="editor" />
      </div>
    </FieldAdvice>

    <MediaPicker
      :open="pickerOpen"
      accept="image"
      :folder="mediaFolder"
      @close="pickerOpen = false"
      @choose="onImageChosen"
    />

    <InputDialog
      v-model="imageDialog.alt"
      :open="imageDialog.open"
      :title="imageDialog.editing ? t('Alt text') : t('Add the image')"
      :label="t('Alt text')"
      :hint="t('Say what the image shows, in one sentence. Screen readers read it, and search engines use it.')"
      :error="imageDialog.error"
      :confirm-label="imageDialog.editing ? t('Apply') : t('Add the image')"
      @confirm="applyImage"
      @cancel="imageDialog.open = false"
    >
      <AltSuggestions v-if="!imageDialog.alt" :path="imageDialog.src" @choose="imageDialog.alt = $event" />
    </InputDialog>

    <InputDialog
      v-model="linkDialog.href"
      :open="linkDialog.open"
      :title="t('Link')"
      :label="t('Link address')"
      type="url"
      :hint="t('A web address, an email (mailto:), a phone number (tel:), or a page of this website (/about).')"
      :error="linkDialog.error"
      @confirm="applyLink"
      @cancel="linkDialog.open = false"
    >
      <template v-if="linkDialog.existing" #extra>
        <button type="button" class="btn-ghost mr-auto" @click="removeLink">{{ t("Remove link") }}</button>
      </template>
    </InputDialog>
  </FieldShell>
</template>
