/** The numbers of a location field's form, and the GeoJSON value that they make. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { locationParts, placeOf, typedPair, withParts } from "../src/lib/location.js";

const stored = { type: "Feature", geometry: { type: "Point", coordinates: [8.54, 47.37] }, properties: { zoom: 12, name: "Town hall" } };

describe("locationParts", () => {
  it("reads the numbers by name, and null for what is missing", () => {
    assert.deepEqual(locationParts(stored), { latitude: 47.37, longitude: 8.54, zoom: 12 });
    for (const value of [null, "47, 8", { lat: 47, lng: 8 }, { type: "Feature", geometry: null, properties: null }]) {
      assert.deepEqual(locationParts(value), { latitude: null, longitude: null, zoom: null });
    }
  });

  it("gives a place only when it has both numbers", () => {
    assert.deepEqual(placeOf(stored), { latitude: 47.37, longitude: 8.54, zoom: 12 });
    assert.equal(placeOf(withParts(null, { latitude: 47.37, longitude: null, zoom: null })), null);
  });
});

describe("withParts", () => {
  it("writes the longitude first, and keeps the other properties", () => {
    assert.deepEqual(withParts(stored, { latitude: 46.2, longitude: 6.1, zoom: 9 }), {
      type: "Feature",
      geometry: { type: "Point", coordinates: [6.1, 46.2] },
      properties: { zoom: 9, name: "Town hall" },
    });
    assert.deepEqual(withParts(stored, { latitude: 46.2, longitude: 6.1, zoom: null }).properties, { name: "Town hall" });
    assert.deepEqual(withParts(null, { latitude: 46.2, longitude: 6.1, zoom: null }).properties, {});
  });
});

describe("typedPair", () => {
  it("keeps a missing half empty instead of making it 0", () => {
    assert.deepEqual(typedPair("47.37", ""), { latitude: 47.37, longitude: null });
    assert.equal(typedPair("47.37", "x"), undefined);
    assert.deepEqual(typedPair("47.37", "8.54"), { latitude: 47.37, longitude: 8.54 });
    assert.equal(typedPair(" ", ""), null);
  });
});
