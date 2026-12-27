/**
 * A collection entry from start to end, through the editor UI (#138): create it
 * with an image, change its ID, discard another edit, publish, and delete it.
 *
 * Runs against the OIDC test stack — see README.md. The order of entries is in
 * editor.spec.ts.
 */

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const FORGEJO = `http://localhost:${process.env["FORGEJO_PORT"] ?? "3000"}/api/v1/repos/editor/site`;
const FORGEJO_AUTH = `Basic ${Buffer.from("editor:Forgejo-test-password-not-for-production").toString("base64")}`;

/** A 1×1 PNG: the upload checks the bytes, not the name. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** Whether a file is on `main` of the repository. */
async function published(request: APIRequestContext, path: string): Promise<boolean> {
  const response = await request.get(`${FORGEJO}/contents/${path}?ref=main`, { headers: { authorization: FORGEJO_AUTH } });
  expect([200, 404], `Forgejo: ${path} answered ${response.status()}`).toContain(response.status());
  return response.status() === 200;
}

async function publishedFile(request: APIRequestContext, path: string): Promise<string> {
  const response = await request.get(`${FORGEJO}/raw/${path}?ref=main`, { headers: { authorization: FORGEJO_AUTH } });
  expect(response.ok(), `Forgejo: ${path} answered ${response.status()}`).toBe(true);
  return response.text();
}

async function signIn(page: Page): Promise<void> {
  await page.goto("/admin/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.locator("input[name=login]").fill("alice@gmail.com");
  await page.locator("input[name=password]").fill("password");
  await page.locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\/admin\/$/);
}

/** Publishes what is chosen on the Publish page, and waits until nothing is left. */
async function publish(page: Page, message: string): Promise<void> {
  await page.getByRole("complementary").getByRole("link", { name: /Publish/ }).click();
  await page.getByLabel("Say what changed").fill(message);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Your website is being rebuilt now.")).toBeVisible();
}

test("an editor creates an entry with an image, changes its ID, discards another edit, publishes, and deletes it", async ({ page, request }) => {
  const stamp = Date.now().toString(36);
  const name = `Browser Tester ${stamp}`;
  const id = `moved-${stamp}`;
  const folder = `content/team/${id}`;
  // The folder of the ID that the entry had at the upload.
  const image = `media/team/browser-tester-${stamp}/portrait-${stamp}.png`;
  const taglineBefore = (JSON.parse(await publishedFile(request, "content/general/index.json")) as { tagline: unknown }).tagline;

  await signIn(page);

  // Create. The bytes are new ones: the media library keeps one file for the same bytes.
  await page.goto("/admin/collections/team");
  await page.getByRole("link", { name: "New team member" }).click();
  await page.getByRole("textbox", { name: "Name (required)" }).fill(name);
  // The ID follows the name after a moment, and the image goes into the folder of that ID.
  await expect(page.getByLabel("ID", { exact: true })).toHaveValue(`browser-tester-${stamp}`);
  await page.getByLabel("Portrait").click();
  const picker = page.getByRole("dialog", { name: "Media" });
  await picker.locator("input[type=file]").setInputFiles({ name: `portrait-${stamp}.png`, mimeType: "image/png", buffer: Buffer.concat([PNG, Buffer.from(stamp)]) });
  await expect(picker).toBeHidden();
  await page.getByLabel("Alt text").fill("A test portrait");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("button", { name: /^Saved, (new|changed)/ })).toBeVisible();

  // Change the ID: it waits for its button, and the entry moves, and its image stays in the media library.
  await page.getByLabel("ID", { exact: true }).fill(id);
  await page.getByRole("button", { name: "Change ID" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/collections/team/${id}$`));
  await expect(page.getByRole("button", { name: /^Saved, (new|changed)/ })).toBeVisible();

  // Another edit, which the editor then discards on the Publish page.
  await page.getByRole("complementary").getByRole("link", { name: "General" }).click();
  // It saves by itself.
  await page.getByLabel("Tagline").fill(`Not to be published ${stamp}`);
  await expect(page.getByRole("button", { name: /^Saved, (new|changed)/ })).toBeVisible();

  await page.getByRole("complementary").getByRole("link", { name: /Publish/ }).click();
  await expect(page.getByRole("checkbox", { name: `Publish Team member: ${name}` })).toBeChecked();
  await page
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { name: "Publish General" }) })
    .getByRole("button", { name: "Discard" })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Publish General" })).toBeHidden();

  // Publish the new entry: its data and its image reach the repository, the discarded edit does not.
  await publish(page, `Add ${name}`);
  expect(JSON.parse(await publishedFile(request, `${folder}/index.json`))).toMatchObject({
    name,
    portrait: { path: `/${image}`, alt: "A test portrait" },
  });
  expect(await published(request, `content/${image}`)).toBe(true);
  expect((JSON.parse(await publishedFile(request, "content/general/index.json")) as { tagline: unknown }).tagline).toEqual(taglineBefore);

  // Delete it and publish the deletion.
  await page.goto(`/admin/collections/team/${id}`);
  await page.getByRole("button", { name: "Delete this team member" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/collections\/team$/);
  await publish(page, `Remove ${name}`);
  expect(await published(request, `${folder}/index.json`)).toBe(false);
  expect(await published(request, `content/${image}`)).toBe(true);
});

test("an editor makes a new entry from a relation field, and the form keeps its place", async ({ page }) => {
  const name = `Relation Tester ${Date.now().toString(36)}`;
  await signIn(page);

  await page.goto("/admin/collections/projects/order-to-cash-review");
  const team = page.getByRole("combobox", { name: /Team/ });
  await team.fill(name);
  await page.getByRole("option", { name: `New team member: “${name}”` }).click();

  const dialog = page.getByRole("dialog", { name: "New team member" });
  await expect(dialog.getByRole("textbox", { name: "Name (required)" })).toHaveValue(name);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/order-to-cash-review$/);
  await expect(page.getByRole("button", { name: `Edit "${name}"` })).toBeVisible();

  // Both go back to how they were: the other tests use the same website.
  await page.getByRole("button", { name: `Remove "${name}"` }).click();
  await expect(page.getByRole("button", { name: `Edit "${name}"` })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Saved/ })).toBeVisible();
  await page.goto("/admin/collections/team");
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Delete this team member" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/collections\/team$/);
});
