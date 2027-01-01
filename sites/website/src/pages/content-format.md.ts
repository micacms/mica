import type { APIRoute } from "astro";

import format from "../../../../docs/content-format.md?raw";

/** The rules of the files that Mica writes, for a person or an agent that writes them with a script. */
export const GET: APIRoute = () => new Response(format, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
