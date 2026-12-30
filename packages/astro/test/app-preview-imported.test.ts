/** The JSON files of the content that code imports itself, in the bundle for the app. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { namesOf } from "../src/app-preview/imported.js";

test("a module with JSON has all of it, and each key that can be a name", async () => {
  const data = { title: "Tours", default: "no name", "with-dash": 1, class: "a word of the language", _mica: true };
  const code = `const data = ${JSON.stringify(data)};\n${namesOf(Object.keys(data))}`;
  const module = (await import(`data:text/javascript,${encodeURIComponent(code)}`)) as Record<string, unknown>;
  assert.deepEqual(module["default"], data);
  assert.equal(module["title"], "Tours");
  assert.equal(module["class"], "a word of the language");
  assert.equal(module["_mica"], true);
  assert.deepEqual(Object.keys(module).sort(), ["_mica", "class", "default", "title"]);
});
