/**
 * Type rich text in the local editor, save, and compare the `.mdoc` file
 * that it writes. No Docker: `mica start` runs from the local build on a
 * temporary Git repository with the starter's content. See ../README.md.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { startLocalEditor, type LocalEditor } from "./editor.js";

let editor: LocalEditor;

/** The starter's text field, with two blocks that it permits. */
function permitBlocks(content: string): void {
  const path = join(content, ".mica/schema.json");
  const model = JSON.parse(readFileSync(path, "utf8"));
  model.collections.posts.fields.body.blocks = ["quote", "callout"];
  model.blocks = {
    ...model.blocks,
    quote: {
      type: "block",
      name: "quote",
      label: "Quote",
      titleField: "name",
      fields: { text: { kind: "textarea", label: "Words", required: true }, name: { kind: "text", label: "Name" } },
    },
    callout: { type: "block", name: "callout", label: "Callout", fields: { text: { kind: "richText", label: "Note" } } },
  };
  writeFileSync(path, `${JSON.stringify(model, null, 2)}\n`);
}

test.beforeAll(async () => {
  editor = await startLocalEditor({ prepare: permitBlocks });
});

test.afterAll(() => editor?.stop());

test("rich text typed in the editor is saved as Markdoc", async ({ page }) => {
  const head = editor.git("rev-parse", "HEAD");

  await page.goto(`${editor.address}/admin/collections/posts/hello-world`);
  await expect(page.getByRole("heading", { name: "Hello, world" })).toBeVisible();

  // Replace the text: a heading, a paragraph with bold, and a list, typed with the Markdown shortcuts.
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  await text.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("## Typed in a browser");
  await page.keyboard.press("Enter");
  await page.keyboard.type("It has **bold** words.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");

  // The form saves by itself, with all the text that the field held back.
  await expect(page.getByRole("button", { name: /^Saved, (new|changed)/ })).toBeVisible();

  const body = readFileSync(join(editor.site, "content/posts/hello-world/body.mdoc"), "utf8");
  expect(body).toBe("## Typed in a browser\n\nIt has **bold** words.\n\n- one\n- two\n");

  // Saved is not published: the repository has not moved, and the change waits in the working tree.
  expect(editor.git("rev-parse", "HEAD")).toBe(head);
  expect(editor.git("status", "--porcelain", "--", "content/posts/hello-world/body.mdoc")).toBe("M content/posts/hello-world/body.mdoc");
});

test("a block in a text is a card with a form, and is saved as a tag", async ({ page }) => {
  const body = () => readFileSync(join(editor.site, "content/posts/hello-world/body.mdoc"), "utf8");

  await page.goto(`${editor.address}/admin/collections/posts/hello-world`);
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  await text.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("Before");
  await page.keyboard.press("Enter");
  await page.keyboard.type("After");
  await page.keyboard.press("ArrowUp");

  // The menu puts the block after the paragraph with the cursor, open, with the focus in its first field.
  await page.getByRole("button", { name: "Add block" }).click();
  await page.getByRole("list", { name: "Blocks" }).getByRole("button", { name: "Quote" }).click();
  await expect(page.getByRole("textbox", { name: "Words" })).toBeFocused();
  await page.keyboard.type('It "works".');
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Anna");
  await expect.poll(body).toBe('Before\n\n{% quote\n   text="It \\"works\\"."\n   name="Anna" /%}\n\nAfter\n');

  // A step down: the card stays open, and the arrow at the end of the text gives the focus to the other one.
  await page.getByRole("button", { name: "Move “Anna” down" }).click();
  await expect(page.getByRole("button", { name: "Move “Anna” up" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Words" })).toBeVisible();
  await expect.poll(body).toBe('Before\n\nAfter\n\n{% quote\n   text="It \\"works\\"."\n   name="Anna" /%}\n');

  // The keys in a card are for its form: Backspace in an empty field does not remove the block.
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("");
  await name.press("Backspace");
  await expect.poll(body).toBe('Before\n\nAfter\n\n{% quote text="It \\"works\\"." /%}\n');

  // A text in a block is a text of its own.
  await page.getByRole("button", { name: "Remove \"Quote 1\"" }).click();
  await page.getByRole("button", { name: "Add block" }).click();
  await page.getByRole("list", { name: "Blocks" }).getByRole("button", { name: "Callout" }).click();
  await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();
  await page.keyboard.type("Some **bold** words.");
  await expect.poll(body).toContain("{% callout %}\nSome **bold** words.\n{% /callout %}");

  // The saved text opens as the same cards.
  await expect(page.getByRole("button", { name: /^Saved, (new|changed)/ })).toBeVisible();
  const saved = body();
  // A link to a field in a block opens its card.
  await page.goto(`${editor.address}/admin/collections/posts/hello-world?field=body.0.text`);
  await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveText("Some bold words.");
  expect(body()).toBe(saved);
});

test("typing goes on after a new image and after a button of the toolbar", async ({ page }) => {
  const body = () => readFileSync(join(editor.site, "content/posts/hello-world/body.mdoc"), "utf8");

  await page.goto(`${editor.address}/admin/collections/posts/hello-world`);
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  await text.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");

  // No wait between the click and the keys: the focus does not leave the text.
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await page.keyboard.type("A plan");
  await page.keyboard.press("Enter");

  await page.getByRole("button", { name: "Image", exact: true }).click();
  await page.getByRole("dialog", { name: "Media" }).getByRole("button", { name: /cover\.jpg/ }).first().click();
  await page.getByRole("textbox", { name: "Alt text", exact: true }).fill("The plan");
  await page.getByRole("button", { name: "Add the image" }).click();
  await expect(text.locator("img")).toBeVisible();
  await page.keyboard.type("Below the image.");

  await expect.poll(body).toMatch(/^## A plan\n\n!\[The plan\]\(\/media\/\S*cover\.jpg\)\n\nBelow the image\.\n$/);
});
