import { micaCollections } from "@micacms/astro";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

import { site } from "./mica";

const notes = defineCollection({ loader: glob({ pattern: "*.md", base: "./src/notes" }), schema: ({ image }) => z.object({ title: z.string(), cover: image() }) });
export const collections = { ...micaCollections(site), notes };
