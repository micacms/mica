/** The drawing of each icon name of a block (docs/adr/0051-blocks-in-the-model.md). */

import {
  Blocks,
  Calendar,
  ChartColumn,
  CircleQuestionMark,
  ClipboardList,
  Code,
  Columns2,
  File,
  Image,
  Images,
  Info,
  Link,
  List,
  MapPin,
  MousePointerClick,
  Quote,
  Star,
  Table,
  Type,
  User,
  Users,
  Video,
  Volume2,
} from "@lucide/vue";
import type { Component } from "vue";

import type { BlockIcon } from "@micacms/core/internal";

const ICONS: Record<BlockIcon, Component> = {
  audio: Volume2,
  button: MousePointerClick,
  calendar: Calendar,
  chart: ChartColumn,
  code: Code,
  columns: Columns2,
  file: File,
  form: ClipboardList,
  gallery: Images,
  image: Image,
  info: Info,
  link: Link,
  list: List,
  map: MapPin,
  people: Users,
  person: User,
  question: CircleQuestionMark,
  quote: Quote,
  star: Star,
  table: Table,
  text: Type,
  video: Video,
};

export const blockIcon = (icon: BlockIcon | undefined): Component => (icon ? ICONS[icon] : Blocks);
