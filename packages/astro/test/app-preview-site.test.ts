import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { withoutFolder } from "../src/app-preview/site.js";

test("takes the folder of the project out of the paths of files, and leaves the addresses of the website", (context) => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), "mica (site) ")));
  context.after(() => rmSync(project, { recursive: true, force: true }));
  mkdirSync(join(project, "src"));
  writeFileSync(join(project, "src/a.astro"), "");
  const code = (folder: string, url: string) => `file("${folder}/src/a.astro?x"); root("${url}/"); other("${url}-2/")`;
  assert.equal(withoutFolder(code(project, pathToFileURL(project).href), `${project}/`), code("/site", "file:///site").replace("file:///site-2", `${pathToFileURL(project).href}-2`));
  const links = `<a href="${project}/">, "${project}/src/", "${project}/not-there.css"`;
  assert.equal(withoutFolder(links, project), links);
});
