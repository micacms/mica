// ../../packages/astro/dist/preview/markers.js
/**
* Field markers for the live preview: invisible characters after a text value
* that name its document and its field. Only a dev server with `MICA_PREVIEW`
* adds them, so a build never has them. The preview script in the page reads
* them back from the text, and the editor opens the field that a click names.
*/
/** Starts a marker: INVISIBLE PLUS, which no text that people write has. */
var START = "⁤";
/** The digits, one for each four bits: the variation selectors VS1 to VS16, which show nothing. */
var FIRST_DIGIT = 65024;
/** Ends each part, also the last one: a marker that a template cut short has no end, and is left out. */
var SEPARATOR = "";
function encodeMarker(marker) {
	const parts = [
		marker.document,
		marker.id,
		marker.path,
		...marker.block === void 0 ? [] : [String(marker.block)]
	];
	const bytes = new TextEncoder().encode([...parts, ""].join(SEPARATOR));
	let out = START;
	for (const byte of bytes) out += String.fromCharCode(FIRST_DIGIT + (byte >> 4), FIRST_DIGIT + (byte & 15));
	return out;
}
/** A new expression each time: a global one keeps its position between calls. */
var markerPattern = () => new RegExp(`${START}([\\ufe00-\\ufe0f]+)`, "gu");
/** The value of `data-mica-field` on a marked element: the same in the loader's HTML and in the page's script. The field only, without a block. */
var markerKey = (marker) => JSON.stringify([
	marker.document,
	marker.id,
	marker.path
]);
/** A text without its markers, and the markers that it had. */
function splitMarkers(text) {
	if (!text.includes(START)) return {
		text,
		markers: []
	};
	return {
		text: text.replace(markerPattern(), ""),
		markers: decodeMarkers(text)
	};
}
/** The markers in a text, in order. A marker that a template cut short is left out. */
function decodeMarkers(text) {
	if (!text.includes(START)) return [];
	const found = [];
	for (const match of text.matchAll(markerPattern())) {
		const digits = match[1];
		if (digits.length % 2 !== 0) continue;
		const bytes = new Uint8Array(digits.length / 2);
		for (let index = 0; index < bytes.length; index++) bytes[index] = digits.charCodeAt(2 * index) - FIRST_DIGIT << 4 | digits.charCodeAt(2 * index + 1) - FIRST_DIGIT;
		try {
			const parts = new TextDecoder("utf-8", { fatal: true }).decode(bytes).split(SEPARATOR);
			if (parts.at(-1) !== "") continue;
			const [document, id, path, block] = parts;
			if (parts.length === 4) found.push({
				document,
				id,
				path
			});
			if (parts.length === 5 && /^\d+$/.test(block)) found.push({
				document,
				id,
				path,
				block: Number(block)
			});
		} catch {}
	}
	return found;
}
export { markerKey as n, splitMarkers as r, encodeMarker as t };
