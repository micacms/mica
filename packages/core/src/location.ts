import type { LocationValue } from "./types.js";

/** The latitude and the longitude of a `location()` value by name, because GeoJSON has the longitude first. */
export function coordinatesOf(location: LocationValue): { latitude: number; longitude: number } {
  const [longitude, latitude] = location.geometry.coordinates;
  return { latitude, longitude };
}
