/**
 * The entries and singletons that `astro dev` left out of the website, because
 * their draft breaks a rule of the model, with the reason: `projects/haus-b`
 * or `settings`. On `globalThis`, because Astro can load this package two
 * times: for the loaders, and for the pages.
 */

const KEY = Symbol.for("@micacms/astro:left-out");
const shared = globalThis as { [KEY]?: Map<string, string> };

export const leftOut: Map<string, string> = (shared[KEY] ??= new Map());
