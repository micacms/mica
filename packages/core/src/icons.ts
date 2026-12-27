/** The names of the icons that a model can give to a block, a collection or a singleton. The editor chooses the drawing. */

import type { Icon } from "./types.js";

// A record, so that the compiler finds a name that is missing here.
const NAMES: Record<Icon, true> = {
  audio: true,
  award: true,
  bed: true,
  book: true,
  building: true,
  button: true,
  calendar: true,
  camera: true,
  car: true,
  chart: true,
  clock: true,
  code: true,
  columns: true,
  file: true,
  food: true,
  form: true,
  gallery: true,
  globe: true,
  heart: true,
  home: true,
  image: true,
  info: true,
  link: true,
  list: true,
  mail: true,
  map: true,
  message: true,
  mountain: true,
  music: true,
  news: true,
  people: true,
  person: true,
  phone: true,
  product: true,
  question: true,
  quote: true,
  route: true,
  search: true,
  settings: true,
  shop: true,
  star: true,
  table: true,
  tag: true,
  text: true,
  ticket: true,
  tool: true,
  video: true,
  work: true,
};

/** Every icon name, in alphabetical order. */
export const ICONS = Object.keys(NAMES) as Icon[];

/**
 * What is wrong with an `icon` option, as the end of a sentence that starts with its block, collection or singleton;
 * null when it is absent or known. No stored value depends on it: `defineSite` refuses it, and a reader of a manifest leaves it out.
 */
export const iconProblem = (icon: unknown): string | null =>
  icon === undefined || ICONS.includes(icon as Icon) ? null : `has the unknown icon ${JSON.stringify(icon)}. Use one of: ${ICONS.join(", ")}`;
