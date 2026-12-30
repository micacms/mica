# Usual features of Astro in the preview bundle

Files that `scripts/pack-test.mjs` puts over the starter, to test the preview
bundle ([ADR 60](../../docs/adr/0060-preview-pages-from-a-bundle.md)) with what
the example website does not use: `base`, a server adapter, pages on demand,
actions, a server island, redirects, languages with a fallback, a collection
that Mica does not edit, files and folders that a page reads, and Node's modules. The test
runs with the oldest version of Astro that `mica preview` takes, and with the
newest one. Add a page here when a website finds a feature that does not work.
