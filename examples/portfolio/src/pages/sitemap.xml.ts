/** The sitemap, from the collections that the pages use. Each page is in each language. */
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

import { locales, pathIn } from "../lib/site";

export const GET: APIRoute = async ({ site }) => {
  const [projects, posts, talks, pages] = await Promise.all([getCollection("projects"), getCollection("posts"), getCollection("talks"), getCollection("pages")]);
  const paths = [
    ...["/", "/projects/", "/journal/", "/talks/"],
    ...projects.map(({ id }) => `/projects/${id}/`),
    ...posts.map(({ id }) => `/journal/${id}/`),
    ...talks.map(({ id }) => `/talks/${id}/`),
    ...pages.map(({ id }) => `/${id}/`),
  ];
  const urls = locales.flatMap((locale) => paths.map((path) => `  <url><loc>${new URL(pathIn(locale, path), site)}</loc></url>`));
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8" } });
};
