/**
 * A `location()` value as the numbers of the form, and back. The value is a
 * GeoJSON Feature: the longitude is first, and the zoom is in `properties`.
 */

import { isRecord, type LocationValue } from "@micacms/core/internal";

/** The numbers of a value. A part that is missing, or is not a number, is null. */
export interface LocationParts {
  latitude: number | null;
  longitude: number | null;
  zoom: number | null;
}

/** A place on the map, with both numbers. */
export interface Place {
  latitude: number;
  longitude: number;
  zoom: number | null;
}

/** A Feature that can lack one of its two numbers, while the editor types. */
export type LocationDraft = Omit<LocationValue, "geometry"> & {
  geometry: { type: "Point"; coordinates: [longitude: number | null, latitude: number | null] };
};

const numberOf = (value: unknown): number | null => (typeof value === "number" ? value : null);
const recordOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

export function locationParts(value: unknown): LocationParts {
  const { geometry, properties } = recordOf(value);
  const { coordinates } = recordOf(geometry);
  const [longitude, latitude] = Array.isArray(coordinates) ? (coordinates as unknown[]) : [];
  return { latitude: numberOf(latitude), longitude: numberOf(longitude), zoom: numberOf(recordOf(properties)["zoom"]) };
}

/** The place of a value, or null when one of its two numbers is missing. */
export function placeOf(value: unknown): Place | null {
  const { latitude, longitude, zoom } = locationParts(value);
  return latitude === null || longitude === null ? null : { latitude, longitude, zoom };
}

/** The value with these numbers. It keeps the other `properties` of `previous`; without a zoom, it has no `zoom` key. */
export function withParts(previous: unknown, { latitude, longitude, zoom }: LocationParts): LocationDraft {
  const { zoom: _zoom, ...others } = recordOf(recordOf(previous)["properties"]);
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [longitude, latitude] },
    properties: zoom === null ? others : { zoom, ...others },
  };
}

/**
 * The numbers of the two boxes. Both empty is null. A missing half stays null,
 * not 0, so that the form check says that it is missing. Undefined while a box
 * holds something that is not a number yet, such as "-".
 */
export function typedPair(
  latitudeText: string,
  longitudeText: string,
): { latitude: number | null; longitude: number | null } | null | undefined {
  const part = (text: string) => (text.trim() === "" ? null : Number(text));
  const latitude = part(latitudeText);
  const longitude = part(longitudeText);
  if (latitude === null && longitude === null) return null;
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
  return { latitude, longitude };
}
