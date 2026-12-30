import { _ as baseService } from "./Page_C9attr6w.mjs";
// ../../packages/astro/dist/app-preview/image-service.js
/** Astro's image service for the bundle: an address with the size, and the host makes the picture when a page shows it. */
var service = {
	...baseService,
	getURL(options) {
		const src = typeof options.src === "string" ? options.src : options.src.src;
		if (!src.startsWith("/_media/")) return src;
		const query = new URLSearchParams();
		for (const [name, value] of [
			["w", options.width],
			["h", options.height],
			["fit", options.fit],
			["pos", options.position]
		]) if (value) query.set(name, String(value));
		return query.size > 0 ? `${src}?${query.toString()}` : src;
	},
	transform: async (data, options) => ({
		data,
		format: options.format
	})
};
export { service as default };
