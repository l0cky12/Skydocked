import { expect, test, type Page } from "@playwright/test";
import { openApp, openSettingsPage } from "./helpers";

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await openSettingsPage(page, "vault");
});

const items = (page: Page) => page.locator("[data-item]");
const itemOf = (page: Page, name: string) => items(page).filter({ has: page.locator(`[data-entry="${name}"]`) });
const headOf = (page: Page, name: string) => itemOf(page, name).locator("button[aria-expanded]");
const finder = (page: Page) => page.getByRole("textbox", { name: "Search saved items" });

test("keyboard lock hides entries and clears the previous search", async ({ page }) => {
  await finder(page).fill("github");
  await expect(items(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Lock Vault" }).press("Enter");
  const unlock = page.getByRole("button", { name: "Unlock Vault" });
  await expect(unlock).toBeFocused();
  await expect(items(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Vault tools" })).toHaveCount(0);
  await expect(finder(page)).toHaveCount(0);
  await unlock.press("Space");
  await expect(page.getByRole("button", { name: "Lock Vault" })).toBeFocused();
  await expect(finder(page)).toHaveValue("");
  await expect(items(page)).toHaveCount(6);
});

test("Vault filters the current section and keeps it after the search is cleared", async ({ page }) => {
  await expect(items(page)).toHaveCount(6);
  const tab = (name: RegExp) => page.getByRole("group", { name: "Show" }).getByRole("button", { name });
  await expect(tab(/All.*6/)).toHaveAttribute("aria-pressed", "true");
  const input = finder(page);
  await input.fill("ANA");
  await expect(items(page)).toHaveCount(4);
  await tab(/For you only.*2/).click();
  await expect(items(page)).toHaveCount(2);
  await tab(/Payments.*1/).press("Enter");
  await expect(tab(/Payments.*1/)).toHaveAttribute("aria-pressed", "true");
  await expect(items(page)).toHaveCount(1);
  await input.fill("github");
  await expect(page.getByText("Nothing matches.")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(input).toBeFocused();
  await expect(items(page)).toHaveCount(1);
  await headOf(page, "Visa ending in 4242").click();
  await expect(items(page)).toContainText("08/29");
  await expect(items(page).locator("[data-hidden]")).toHaveText("••••••••");
});

test("Add item opens a masked entry, supports editing, and confirms removal", async ({ page }) => {
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([/^Login/, "Card", "Contact info", "Environment secret", "Import"]);
  await page.getByRole("menuitem", { name: "Environment secret" }).click();
  await page.getByLabel("Variable", { exact: true }).fill("DEMO_KEY");
  const fakeValue = "fake-only-for-this-test";
  const value = page.getByLabel("Value", { exact: true });
  await value.fill(fakeValue);
  await expect(value).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(headOf(page, "DEMO_KEY")).toBeFocused();
  await expect(headOf(page, "DEMO_KEY")).toHaveAttribute("aria-expanded", "true");
  await expect(itemOf(page, "DEMO_KEY").locator("[data-hidden]")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(fakeValue);
  await page.getByRole("button", { name: "Edit DEMO_KEY" }).click();
  await expect(value).toHaveValue("");
  await page.getByLabel("Variable", { exact: true }).fill("RENAMED_KEY");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(headOf(page, "RENAMED_KEY")).toBeFocused();
  const remove = page.getByRole("button", { name: "Delete RENAMED_KEY" });
  const question = page.getByRole("alertdialog", { name: /^Delete RENAMED_KEY\?/ });
  await remove.click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(itemOf(page, "RENAMED_KEY")).toHaveCount(1);
  await remove.click();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(itemOf(page, "RENAMED_KEY")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add item" })).toBeFocused();
});

test("Contact edits retain separate billing and shipping addresses at narrow widths", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  const head = headOf(page, "Ana Example");
  await head.click();
  await page.getByRole("button", { name: "Edit Ana Example" }).click();
  const form = page.getByRole("form", { name: "Edit Ana Example" });
  await expect(form.getByLabel("Full name")).toHaveValue("Ana Example");
  await expect(form.getByLabel("Full name")).toBeFocused();
  await form.getByLabel("Billing address is the same").uncheck();
  await form.locator('[name="billing.city"]').fill("Seattle");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(head).toBeFocused();
  const details = itemOf(page, "Ana Example");
  await expect(details).toContainText("Portland");
  await expect(details).toContainText("Seattle");
  await expect(page.locator("[data-action=restore-vault]")).toBeVisible();
});
