// Changes a place of `{ lat, lng }` to the GeoJSON Feature that location() stores, in every entry of a collection.
// Change the model and run `npx astro sync` first. node place-to-geojson.mjs <content root> <collection> <key, or a path such as venue.place>
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { collectionIds, entryDataPath, MANIFEST_PATH } from "@micacms/core";
import { fileSystemSource } from "@micacms/core/node";

const [root, collection, path] = process.argv.slice(2);
const manifest = JSON.parse(await readFile(join(root, MANIFEST_PATH), "utf8"));
if (!manifest.collections[collection]) throw new Error(`The model has no collection "${collection}".`);

const parents = path.split(".");
const key = parents.pop();

for (const id of await collectionIds(fileSystemSource(root), collection)) {
  const file = join(root, entryDataPath(collection, id));
  const data = JSON.parse(await readFile(file, "utf8"));
  const owner = parents.reduce((value, part) => value?.[part], data);
  const { lat, lng, zoom } = owner?.[key] ?? {};
  if (typeof lat !== "number" || typeof lng !== "number") continue;
  // GeoJSON has the longitude first.
  owner[key] = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [lng, lat] },
    properties: typeof zoom === "number" ? { zoom } : {},
  };
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
}
