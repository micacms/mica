/** A place is a GeoJSON Feature with a Point: the longitude first, and free data in `properties`. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { coordinatesOf, location, validateFields } from "../src/internal.js";

const fields = { place: location({ label: "Place", map: "liberty" }) };
const feature = (coordinates: unknown, properties: unknown = {}) => ({ type: "Feature", geometry: { type: "Point", coordinates }, properties });
const problems = (place: unknown) => {
  const result = validateFields(fields, { place }, { enforceRequired: false });
  return result.ok ? [] : result.issues;
};
const SHAPE =
  'Place must be a GeoJSON Feature with a Point: { "type": "Feature", "geometry": { "type": "Point", "coordinates": [longitude, latitude] }, "properties": {} }.';

describe("a location value", () => {
  it("gives each wrong number its own message, with the longitude first", () => {
    assert.deepEqual(problems(feature([8.5417, 47.3769])), []);
    assert.deepEqual(problems(feature([181, -91])), [
      { path: "place.geometry.coordinates.0", message: "Place: the longitude must be between -180 and 180." },
      { path: "place.geometry.coordinates.1", message: "Place: the latitude must be between -90 and 90." },
    ]);
    assert.deepEqual(problems(feature([8.5417, null])), [
      { path: "place.geometry.coordinates.1", message: "Place: the latitude must be a number." },
    ]);
  });

  it("takes a zoom from 0 to 22, and works without one", () => {
    assert.deepEqual(problems(feature([8.54, 47.37], { zoom: 15 })), []);
    assert.deepEqual(problems(feature([8.54, 47.37], { zoom: 23 })), [
      { path: "place.properties.zoom", message: "Place: the zoom must be between 0 and 22." },
    ]);
  });

  it("refuses each other shape with one message that names the shape", () => {
    const others = [
      { lat: 47.37, lng: 8.54 },
      [8.54, 47.37],
      "47.37, 8.54",
      feature([8.54, 47.37, 408]),
      feature([8.54, 47.37], null),
      { type: "Point", coordinates: [8.54, 47.37] },
      { type: "Feature", geometry: { type: "LineString", coordinates: [[8.54, 47.37], [8.55, 47.38]] }, properties: {} },
    ];
    for (const place of others) assert.deepEqual(problems(place), [{ path: "place", message: SHAPE }], JSON.stringify(place));
  });

  it("keeps the other properties, and gives the keys in one order", () => {
    const result = validateFields(fields, { place: { properties: { name: "Town hall", zoom: 15 }, geometry: { coordinates: [8.54, 47.37], type: "Point" }, type: "Feature" } });
    assert.equal(
      result.ok && JSON.stringify(result.data["place"]),
      '{"type":"Feature","geometry":{"type":"Point","coordinates":[8.54,47.37]},"properties":{"zoom":15,"name":"Town hall"}}',
    );
  });

  it("can be empty, unless the field is required", () => {
    assert.deepEqual(problems(null), []);
    const required = validateFields({ place: location({ label: "Place", required: true }) }, { place: null });
    assert.deepEqual(!required.ok && required.issues, [{ path: "place", message: "Place is required." }]);
  });
});

describe("coordinatesOf", () => {
  it("gives the latitude and the longitude by name", () => {
    assert.deepEqual(coordinatesOf({ type: "Feature", geometry: { type: "Point", coordinates: [8.54, 47.37] }, properties: {} }), {
      latitude: 47.37,
      longitude: 8.54,
    });
  });
});
