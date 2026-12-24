/**
 * Field registry.
 *
 * The one place that maps a schema `kind` to a control. Adding a field type
 * means adding a builder in `packages/model` and one line here — no plugin
 * architecture, which V1 explicitly does not want.
 *
 * `object`, `repeater` and `blocks` are async because they render `FieldRenderer`, which
 * renders them: a static import would be a module cycle. `richText` is async
 * because Tiptap and Markdoc are the largest part of the form: only a form
 * with rich text loads them.
 */

import { defineAsyncComponent, type Component } from "vue";

import type { FieldKind } from "@micacms/core/internal";

import BooleanField from "./BooleanField.vue";
import ColorField from "./ColorField.vue";
import LocationField from "./LocationField.vue";
import TagsField from "./TagsField.vue";
import DateField from "./DateField.vue";
import MediaField from "./MediaField.vue";
import NumberField from "./NumberField.vue";
import RelationField from "./RelationField.vue";
import SelectField from "./SelectField.vue";
import IdField from "./IdField.vue";
import TextField from "./TextField.vue";

export const fieldComponents: Record<FieldKind, Component> = {
  text: TextField,
  textarea: TextField,
  richText: defineAsyncComponent(() => import("./RichTextField.vue")),
  number: NumberField,
  boolean: BooleanField,
  date: DateField,
  email: TextField,
  url: TextField,
  id: IdField,
  select: SelectField,
  object: defineAsyncComponent(() => import("./ObjectField.vue")),
  repeater: defineAsyncComponent(() => import("./RepeaterField.vue")),
  blocks: defineAsyncComponent(() => import("./BlocksField.vue")),
  relation: RelationField,
  media: MediaField,
  color: ColorField,
  location: LocationField,
  tags: TagsField,
};
