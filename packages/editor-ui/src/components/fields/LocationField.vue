<script setup lang="ts">
/**
 * A place.
 *
 * Stores a GeoJSON point, never provider-specific map data, so the frontend is
 * free to render it with MapLibre, a static image, or nothing.
 *
 * A map shows only when the field has `map`: it loads a tile host, and the
 * site owner chooses that host. The inputs and paste work with or without it.
 */

import { computed, ref, watch } from "vue";

import type { LocationField } from "@micacms/core/internal";

import FieldShell from "./FieldShell.vue";
import LocationMap from "./LocationMap.vue";
import { useField, type FieldProps } from "@/composables/useField";
import { t } from "@/lib/language";
import { locationParts, placeOf, typedPair, withParts, type LocationDraft, type LocationParts } from "@/lib/location";
import { shownIssue } from "@/lib/messages";

const props = defineProps<FieldProps & { modelValue: unknown }>();
const emit = defineEmits<{ "update:modelValue": [LocationDraft | null] }>();

const field = computed(() => props.field as LocationField);
const { inputId, label, error, describedBy, hintId, errorId, locked } = useField(props);

const parts = computed(() => locationParts(props.modelValue));
const place = computed(() => placeOf(props.modelValue));

/** Where the form check reports a problem of each box. */
const PART_PATHS = { latitude: "geometry.coordinates.1", longitude: "geometry.coordinates.0", zoom: "properties.zoom" };
const partError = (part: keyof LocationParts) =>
  shownIssue(props.issues?.find((issue) => issue.path === `${props.path}.${PART_PATHS[part]}`));

/**
 * What the boxes show. It follows the value, except where the editor's text
 * means the same number ("47." is 47), so typing is never interrupted.
 */
const typed = ref({ latitude: "", longitude: "", zoom: "" });
const textOf = (part: number | null) => (part === null ? "" : String(part));
const sameAs = (text: string, part: number | null) => (text.trim() === "" ? part === null : Number(text) === part);
watch(
  parts,
  ({ latitude, longitude, zoom }) => {
    if (sameAs(typed.value.latitude, latitude) && sameAs(typed.value.longitude, longitude) && sameAs(typed.value.zoom, zoom)) return;
    typed.value = { latitude: textOf(latitude), longitude: textOf(longitude), zoom: textOf(zoom) };
  },
  { immediate: true },
);

/** Changes the given numbers of the value. A new place keeps the zoom that the map stored. */
function change(next: Partial<LocationParts>): void {
  emit("update:modelValue", withParts(props.modelValue, { ...parts.value, ...next }));
}

function update(part: "latitude" | "longitude", raw: string): void {
  typed.value = { ...typed.value, [part]: raw };
  const pair = typedPair(typed.value.latitude, typed.value.longitude);
  if (pair === null) emit("update:modelValue", null);
  else if (pair !== undefined) change(pair);
}

/** The zoom of the map; empty leaves it to the website. It needs a place first. */
function updateZoom(raw: string): void {
  typed.value = { ...typed.value, zoom: raw };
  if (!place.value) return;
  if (raw.trim() === "") change({ zoom: null });
  else if (!Number.isNaN(Number(raw))) change({ zoom: Number(raw) });
}

/** Accepts "47.3769, 8.5417" as pasted from any mapping site. */
function onPaste(event: ClipboardEvent): void {
  if (locked.value) return;
  const text = event.clipboardData?.getData("text") ?? "";
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return;

  event.preventDefault();
  change({ latitude: Number(match[1]), longitude: Number(match[2]) });
}

const previewUrl = computed(() =>
  place.value
    ? `https://www.openstreetmap.org/?mlat=${place.value.latitude}&mlon=${place.value.longitude}#map=16/${place.value.latitude}/${place.value.longitude}`
    : null,
);
</script>

<template>
  <FieldShell
    as="group"
    :described-by="describedBy"
    :input-id="inputId"
    :label="label"
    :description="field.description"
    :required="field.required"
    :error="error"
    :hint-id="hintId"
    :error-id="errorId"
  >
    <div :class="['grid gap-2', field.map ? 'grid-cols-[1fr_1fr_5.5rem]' : 'grid-cols-2']">
      <div>
        <label :for="`${inputId}-lat`" class="sr-only">{{ t("Latitude") }}</label>
        <input
          :id="`${inputId}-lat`"
          type="number"
          step="any"
          min="-90"
          max="90"
          :placeholder="t('Latitude')"
          :value="typed.latitude"
          :readonly="locked"
          :class="['input font-mono text-[13px]', partError('latitude') && 'input-invalid']"
          @input="update('latitude', ($event.target as HTMLInputElement).value)"
          @paste="onPaste"
        />
      </div>
      <div>
        <label :for="`${inputId}-lng`" class="sr-only">{{ t("Longitude") }}</label>
        <input
          :id="`${inputId}-lng`"
          type="number"
          step="any"
          min="-180"
          max="180"
          :placeholder="t('Longitude')"
          :value="typed.longitude"
          :readonly="locked"
          :class="['input font-mono text-[13px]', partError('longitude') && 'input-invalid']"
          @input="update('longitude', ($event.target as HTMLInputElement).value)"
          @paste="onPaste"
        />
      </div>
      <div v-if="field.map">
        <label :for="`${inputId}-zoom`" class="sr-only">{{ t("Zoom") }}</label>
        <input
          :id="`${inputId}-zoom`"
          type="number"
          step="1"
          min="0"
          max="22"
          :placeholder="t('Zoom')"
          :title="t('The zoom of the map on the website')"
          :value="typed.zoom"
          :readonly="locked || !place"
          :class="['input font-mono text-[13px]', partError('zoom') && 'input-invalid']"
          @input="updateZoom(($event.target as HTMLInputElement).value)"
        />
      </div>
    </div>

    <p v-if="partError('latitude') || partError('longitude') || partError('zoom')" class="field-error">
      {{ partError("latitude") ?? partError("longitude") ?? partError("zoom") }}
    </p>

    <div class="mt-1.5 flex items-center gap-3 text-xs text-muted">
      <span>{{ t("Paste \"47.3769, 8.5417\" into either box to fill both.") }}</span>
      <a
        v-if="previewUrl"
        :href="previewUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="font-medium text-accent underline underline-offset-2"
      >
        {{ t("Check on the map") }}
      </a>
      <button
        v-if="place"
        type="button"
        class="ml-auto font-medium hover:text-ink disabled:opacity-40"
        :disabled="locked"
        @click="emit('update:modelValue', null)"
      >
        {{ t("Clear") }}
      </button>
    </div>

    <LocationMap
      v-if="field.map"
      :map="field.map"
      :value="place"
      :locked="locked"
      @pick="change"
    />
  </FieldShell>
</template>
