/**
 * Admin routes for entries and singletons. The content store holds every rule;
 * these routes only parse and serialize. The API path is the repository path,
 * Git is the history, and `revision` makes concurrent edits safe.
 */

import { compareEntries, entryFolder, entryTitle } from "@micacms/core/internal";
import { Hono } from "hono";
import { z } from "zod";

import { entryMatches, entrySummaries } from "../lib/entry-list.js";
import { badRequest, notFound } from "../lib/errors.js";
import { editorOf, type Env } from "../http.js";
import { adviceOn } from "../services/advice.js";
import type { RuntimeContext } from "../context.js";
import type { EntryDetail, EntrySummary, SingletonDetail } from "./responses.js";

const saveSchema = z.object({
  data: z.record(z.string(), z.unknown()),
  id: z.string().max(120).optional(),
  /**
   * The revision the editor opened. `null` asserts that the entry does not
   * exist, so two parallel creates cannot overwrite.
   */
  revision: z.string().nullable().optional(),
  /** The editor saw that a colleague saved since, and chose to save over it. Logged. */
  keepMine: z.boolean().optional(),
  /** On an ID change: other entries and settings pages that link here follow the new ID. */
  updateLinks: z.boolean().optional(),
});

const singletonSchema = z.object({
  data: z.record(z.string(), z.unknown()),
  /** The revision the editor opened; absent writes unconditionally. */
  revision: z.string().nullable().optional(),
  /** The editor saw that a colleague saved since, and chose to save over it. Logged. */
  keepMine: z.boolean().optional(),
});

const reorderSchema = z.object({
  ids: z.array(z.string().min(1)).max(2000),
  /** The revision of the order the editor saw; `null`: the collection had no order file. */
  revision: z.string().nullable(),
});

async function jsonBody(c: { req: { json(): Promise<unknown> } }): Promise<unknown> {
  return c.req.json().catch(() => {
    throw badRequest("The request body must be valid JSON.");
  });
}

const adviceDeps = ({ site, services, logger }: RuntimeContext) => ({
  plugins: site.plugins,
  named: site.model.plugins ?? [],
  entries: async (collection: string) => (await services.content.listReadable(collection)).entries.map(({ id, data }) => ({ id, data })),
  logger,
});

export function adminContentRoutes(): Hono<Env> {
  const app = new Hono<Env>();

  // `?q=` keeps the entries that have the text in one of their values.
  app.get("/collections/:collection/entries", async (c) => {
    const { services, site } = c.get("ctx");
    const { content } = services;
    const collection = c.req.param("collection");
    const def = content.requireCollection(collection);
    const term = c.req.query("q") ?? "";

    // Before the list: the revision is never newer than the order the editor sees.
    const orderRevision = await content.orderRevision(collection);
    const { entries, unreadable } = await content.listReadable(collection);
    const items: EntrySummary[] = entries
      .filter((entry) => entryMatches(def, entry, term))
      .sort(compareEntries(def))
      .map(entrySummaries(site.model, def));

    return c.json({ items, total: items.length, unreadable, orderRevision });
  });

  app.post("/collections/:collection/entries", async (c) => {
    const { content } = c.get("ctx").services;
    const parsed = saveSchema.safeParse(await jsonBody(c));
    if (!parsed.success) throw badRequest("The entry payload is malformed.");

    const saved = await content.save(c.req.param("collection"), {
      data: parsed.data.data,
      expectedRevision: parsed.data.revision ?? null,
    });

    return c.json(saved, 201);
  });

  app.post("/collections/:collection/reorder", async (c) => {
    const { content } = c.get("ctx").services;
    const parsed = reorderSchema.safeParse(await jsonBody(c));
    if (!parsed.success) throw badRequest("Expected a list of entry IDs and the revision of the order.");

    const revision = await content.reorder(c.req.param("collection"), parsed.data.ids, parsed.data.revision);
    return c.json({ ok: true, revision });
  });

  /** Server-side ID generation, so the ID that the editor sees is the one that is saved. */
  app.get("/collections/:collection/id", async (c) => {
    const { content } = c.get("ctx").services;
    const source = c.req.query("source") ?? "";
    if (!source.trim()) return c.json({ id: "" });

    return c.json({
      id: await content.suggestId(c.req.param("collection"), source, c.req.query("except")),
    });
  });

  app.get("/collections/:collection/entries/:id", async (c) => {
    const { content } = c.get("ctx").services;
    const collection = c.req.param("collection");
    const id = c.req.param("id");

    const entry = await content.get(collection, id);
    if (!entry) throw notFound("This entry no longer exists.");

    const def = content.requireCollection(collection);

    return c.json({
      collection,
      id: entry.id,
      title: entryTitle(def, entry.data),
      data: entry.data,
      path: entryFolder(collection, entry.id),
      revision: await content.revisionOf(collection, id),
    } satisfies EntryDetail);
  });

  app.put("/collections/:collection/entries/:id", async (c) => {
    const { content } = c.get("ctx").services;
    const parsed = saveSchema.safeParse(await jsonBody(c));
    if (!parsed.success) throw badRequest("The entry payload is malformed.");

    const saved = await content.save(c.req.param("collection"), {
      data: parsed.data.data,
      id: c.req.param("id"),
      expectedRevision: parsed.data.revision,
      ...(parsed.data.updateLinks ? { updateLinks: true } : {}),
    });
    if (parsed.data.keepMine) {
      c.get("ctx").logger.info("Kept own version over a newer save", {
        entry: `${c.req.param("collection")}/${c.req.param("id")}`,
        editor: editorOf(c),
      });
    }

    return c.json(saved);
  });

  app.delete("/collections/:collection/entries/:id", async (c) => {
    const { content } = c.get("ctx").services;

    // The revision the editor saw: a colleague's later save is not deleted unseen.
    const revision = c.req.query("revision");
    if (!revision) throw badRequest("Send the revision of the entry that you delete.");
    await content.remove(c.req.param("collection"), c.req.param("id"), { expectedRevision: revision });

    return c.json({ ok: true });
  });

  /** Entries elsewhere that point at this one — shown before a delete. */
  app.get("/collections/:collection/entries/:id/references", async (c) => {
    const { content } = c.get("ctx").services;
    const references = await content.findReferences(c.req.param("collection"), c.req.param("id"));

    return c.json({ references });
  });

  /** The advice of the plugins about the saved entry. It never stops a save or Publish. */
  app.get("/collections/:collection/entries/:id/advice", async (c) => {
    const ctx = c.get("ctx");
    const { content } = ctx.services;
    const collection = c.req.param("collection");
    const entry = await content.get(collection, c.req.param("id"));
    if (!entry) throw notFound("This entry no longer exists.");
    const { fields } = content.requireCollection(collection);
    return c.json(await adviceOn(adviceDeps(ctx), { kind: "entry", collection, id: entry.id }, fields, entry.data));
  });

  app.get("/singletons/:name/advice", async (c) => {
    const ctx = c.get("ctx");
    const { content } = ctx.services;
    const name = c.req.param("name");
    const { fields } = content.requireSingleton(name);
    return c.json(await adviceOn(adviceDeps(ctx), { kind: "singleton", name }, fields, await content.getSingleton(name)));
  });

  app.get("/singletons/:name", async (c) => {
    const { content } = c.get("ctx").services;
    const name = c.req.param("name");
    const def = content.requireSingleton(name);

    return c.json({
      name,
      label: def.label,
      path: entryFolder(name),
      data: await content.getSingleton(name),
      revision: await content.revisionOfSingleton(name),
    } satisfies SingletonDetail);
  });

  app.put("/singletons/:name", async (c) => {
    const { content } = c.get("ctx").services;
    const parsed = singletonSchema.safeParse(await jsonBody(c));
    if (!parsed.success) throw badRequest("The settings payload is malformed.");

    const saved = await content.saveSingleton(c.req.param("name"), parsed.data.data, {
      expectedRevision: parsed.data.revision,
    });
    if (parsed.data.keepMine === true) {
      c.get("ctx").logger.info("Kept own version over a newer save", { singleton: c.req.param("name"), editor: editorOf(c) });
    }

    return c.json(saved);
  });

  return app;
}
