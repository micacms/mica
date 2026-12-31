/** The slides of the talks. Astro copies no file that is not an image: `mediaFile` finds it, and this page writes it. */
import { readFile } from "node:fs/promises";

import { mediaFile } from "@micacms/astro";
import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";

import { site } from "../../mica";

export const getStaticPaths = (async () => {
  const talks = await getCollection("talks");
  return talks.flatMap(({ data }) => (data.slides ? [{ params: { path: data.slides.path.slice(1) } }] : []));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => new Response(await readFile(mediaFile(site, params.path!)));
