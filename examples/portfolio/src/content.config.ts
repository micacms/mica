import { micaCollections } from "@micacms/astro";
import { file } from "astro/loaders";
import { defineCollection } from "astro:content";
import { z } from "astro/zod";

import { site } from "./mica";

/** A collection that Mica does not own: a file of the website. The model names it, so that a project can point to an item. */
const techniques = defineCollection({ loader: file("src/reference/techniques.json"), schema: z.object({ en: z.string(), de: z.string() }) });

export const collections = { ...micaCollections(site), techniques };
