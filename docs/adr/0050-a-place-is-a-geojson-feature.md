# 50. A place is a GeoJSON Feature

**Status:** Accepted. Replaces the name and the value of the `coordinates` kind in [21](0021-field-rules.md).

## Context

A value of `{ lat, lng }` is a shape of Mica's own. A later field for a line or an area would store GeoJSON, which has the longitude first. Two shapes for places in one content format, with two orders, are a source of errors. After 1.0, a change of the shape or of the name of the kind is a break.

## Decision

- The field kind is `location()`. The name also fits a line or an area, and it is not a key of GeoJSON.
- The value is a GeoJSON Feature (RFC 7946) with a Point: `{ type: "Feature", geometry: { type: "Point", coordinates: [longitude, latitude] }, properties: {} }`. The shape is the same with and without a map.
- `properties` is always an object. Mica stores the zoom of the map there, as `zoom`. It keeps each other property and does not read it, as in a media value ([48](0048-media-values-and-providers.md)).
- `coordinates` has two numbers. Mica does not store an altitude.
- The website gets the value as it is in the file. `coordinatesOf(value)` from `@micacms/core` gives `{ latitude, longitude }`, so that a template does not depend on the order.
- `mica import` changes a `{ lat, lng }` value of an Astro collection to a Feature.

## Consequences

- A tool that reads GeoJSON, such as MapLibre, takes the value without a change.
- A place takes more lines in `index.json`.
- A value of another shape is refused, with a message that names the shape.
- A field for a line or an area can use the same shape with another geometry type.
