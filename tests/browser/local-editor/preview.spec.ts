/**
 * The live preview beside the form: the example site runs with
 * `MICA_PREVIEW=1 astro dev`, and the local editor shows its pages. See ../README.md.
 */

import { expect, test } from "@playwright/test";

import { startPreviewSite, type PreviewSite } from "./preview-site.js";

let site: PreviewSite;

test.beforeAll(async () => {
  test.setTimeout(120_000);
  site = await startPreviewSite();
});

test.afterAll(() => site?.stop());

test("a click in the preview opens the field, and a save shows on the page", async ({ page }) => {
  test.setTimeout(90_000);
  const head = site.git("rev-parse", "HEAD");

  await page.goto(`${site.address}/admin/collections/pages/about`);
  const preview = page.frameLocator('iframe[title="Preview of the page"]');
  // The texts end with invisible markers: match their start.
  const heading = preview.getByRole("heading", { level: 1, name: /^About me/ });
  await expect(heading).toBeVisible({ timeout: 30_000 });

  // Edit mode: the label names the field, and a click puts the cursor in it.
  // A hover before the script marks the heading finds no field: a person's next move would.
  await expect(heading).toHaveAttribute("data-mica-field", /"title\.en"/);
  await heading.hover();
  await expect(preview.locator("#mica-preview-label")).toContainText("Title");
  await heading.click();
  await expect(page.getByRole("textbox", { name: "Title (required)" })).toBeFocused();

  // A text of another document, a link of the menu: its form opens over this one, and goes back.
  const contact = preview.getByRole("banner").getByRole("link", { name: /^Contact/ });
  await contact.click();
  const overlay = page.getByRole("region", { name: "Edit Contact and menu" });
  await expect(overlay).toBeVisible();
  await overlay.getByRole("button", { name: /^Back to page About me/ }).click();
  await expect(overlay).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/collections\/pages\/about$/);

  // A row of a list that the template reads: the link in the footer opens the settings at its row.
  const newsletter = preview.getByRole("contentinfo").getByRole("link", { name: /^Newsletter/ });
  await newsletter.click();
  const settings = page.getByRole("region", { name: "Edit Contact and menu" });
  await expect(settings.getByRole("group", { name: /^Elsewhere/ }).getByRole("textbox", { name: /^Name/ }).nth(1)).toBeFocused();
  await settings.getByRole("button", { name: /^Back to page About me/ }).click();
  await expect(settings).toBeHidden();

  // A link with a marked text offers its address as a second button in the label.
  await newsletter.hover();
  const actions = preview.locator("#mica-preview-label").getByRole("button");
  await expect(actions).toHaveText([/Name/, /Address/]);
  await actions.nth(1).click();
  await expect(settings.getByRole("group", { name: /^Elsewhere/ }).getByRole("textbox", { name: /^Address/ }).nth(1)).toBeFocused();
  await settings.getByRole("button", { name: /^Back to page About me/ }).click();
  await expect(settings).toBeHidden();

  // The space of a section around its heading and text: the section's own field, the side of its image.
  const section = preview.locator("section", { has: preview.getByRole("heading", { name: /^Hello, I am Mira/ }) });
  await expect(section).toHaveAttribute("data-mica-field", /"sections\.0\.side"/);
  // The list around all sections shows its rows inside: it offers nothing of its own.
  await expect(section.locator("xpath=..")).not.toHaveAttribute("data-mica-field");
  const [outer, inner] = [await section.boundingBox(), await section.locator(":scope > div").boundingBox()];
  await section.click({ position: { x: 4, y: inner!.y + inner!.height - outer!.y - 12 } });
  await expect(page.getByRole("group", { name: /^Sections/ }).getByRole("combobox", { name: /^Side of the image/ }).first()).toBeFocused();

  // The form saves by itself, the page loads again with the new text, and marks it as not published.
  const intro = "Typed in the browser, and shown in the preview.";
  await page.getByRole("textbox", { name: "Introduction" }).fill(intro);
  await expect(page.getByRole("button", { name: /^Saved, (new|changed)/ })).toBeVisible();
  await expect(preview.locator("[data-mica-changed]", { hasText: intro })).toBeVisible({ timeout: 15_000 });
  expect(site.git("rev-parse", "HEAD")).toBe(head);

  // A click on a paragraph puts the cursor in that paragraph of the text.
  const content = page.getByRole("group", { name: /^Sections/ }).getByRole("textbox", { name: "Text", exact: true }).first();
  await preview.getByText(/^I studied graphic design/).click();
  await expect(content).toBeFocused();

  // A rich text has one frame, also when only one paragraph changed.
  const paragraph = "Typed into the first paragraph.";
  await content.getByText(/^I studied graphic design/).click();
  await page.keyboard.press("End");
  await page.keyboard.type(` ${paragraph}`);
  const text = preview.locator(".words[data-mica-changed]", { hasText: paragraph });
  await expect(text).toBeVisible({ timeout: 15_000 });
  const whole = (await text.boundingBox())!.height;
  const frames = preview.locator("#mica-preview-changes > div");
  // One frame for the introduction, one for the text.
  await expect(frames).toHaveCount(2);
  const heights = await frames.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
  expect(Math.max(...heights)).toBeGreaterThan(whole);

  // Browse mode: a link goes to its page, and back in Edit mode the form follows it.
  const modes = page.getByRole("group", { name: "What a click does" });
  await modes.getByRole("button", { name: "Browse" }).click();
  await contact.click();
  await expect(preview.getByRole("heading", { level: 1, name: /^Contact/ })).toBeVisible({ timeout: 15_000 });
  await modes.getByRole("button", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/admin\/collections\/pages\/contact$/);
  await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
});
