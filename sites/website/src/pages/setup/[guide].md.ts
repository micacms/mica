import type { APIRoute, GetStaticPaths } from "astro";

/** The guides that SETUP.md names, at an address that a person or an agent can read before the installation. */
const guides = import.meta.glob<string>("../../../../../packages/astro/setup/*.md", { query: "?raw", import: "default", eager: true });

export const getStaticPaths: GetStaticPaths = () =>
  Object.entries(guides).map(([file, text]) => ({ params: { guide: file.split("/").at(-1)!.replace(/\.md$/, "") }, props: { text } }));

export const GET: APIRoute<{ text: string }> = ({ props }) => new Response(props.text, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
