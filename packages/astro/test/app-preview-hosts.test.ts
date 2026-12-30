/** The hosts that the preview blocks: the build of the bundle names them. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { closedHosts } from "../src/app-preview/hosts.js";

test("names the hosts that the pages load from, and not the ones that they link to", () => {
  const page = `<head><link rel="canonical" href="https://www.example.com/"><link rel="stylesheet" href="https://fonts.example.com/css?family=A">
    <script src="https://cdn.example.com/map.js"></script><style>@import "https://styles.example.com/a.css";</style></head>
    <a href="https://github.com/">Link</a><img src="/_media/a.jpg" srcset="//tiles.example.com/1.png 1x, https://tiles.example.com/2.png 2x">`;
  const style = "a{background:url(https://images.example.com/a.png)}b{background:url(/a.png)}c{background:url(data:image/png;base64,//aa.aa)}";
  const all = ["cdn", "fonts", "images", "styles", "tiles"].map((name) => `https://${name}.example.com`);
  assert.deepEqual(closedHosts([page], [style], []), all);
  assert.deepEqual(closedHosts([page], [style], ["https://tiles.example.com", "cdn.example.com", "https://*.other.example"]), ["https://fonts.example.com", "https://images.example.com", "https://styles.example.com"]);
  assert.deepEqual(closedHosts([page], [style], ["https://*.example.com"]), []);
  assert.deepEqual(closedHosts([page], [style], ["https:"]), []);
});
