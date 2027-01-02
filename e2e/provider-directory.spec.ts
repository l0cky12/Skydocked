import { expect, test } from "@playwright/test";
import { openApp, openSettingsPage } from "./helpers";

test("adds named accounts from the searchable provider directory", async ({ page }) => {
  await openApp(page);
  const settings = await openSettingsPage(page, "providers");
  const search = settings.getByLabel("Search providers");
  for (const [query, brand] of [["Google", "gemini"], ["open router", "openrouter"], ["GLM", "zai"], ["Codex", "openai"]]) {
    await search.fill(query);
    await expect(settings.locator(`[data-provider="${brand}"]`)).toBeVisible();
  }
  await settings.locator('[data-provider="openai"]').press("Enter");
  await expect(settings.getByRole("heading", { name: "OpenAI", exact: true })).toBeFocused();
  const addKey = settings.getByRole("button", { name: "Add API key" });
  await addKey.click();
  await expect(settings.getByLabel("Account name")).toBeFocused();
  await settings.getByRole("button", { name: "Cancel" }).click();
  await expect(addKey).toBeFocused();
  for (const name of ["Work", "Personal"]) {
    await addKey.click();
    await settings.getByLabel("Account name").fill(name);
    await settings.getByLabel("OpenAI API key", { exact: true }).fill("sk-test-illustrative-key");
    await settings.getByRole("button", { name: "Verify and save" }).click();
    await expect(settings.getByRole("button", { name: new RegExp(`^${name}`) })).toContainText("Key saved");
  }
  const personal = settings.getByRole("button", { name: /^Personal/ });
  await personal.click();
  await settings.getByRole("button", { name: "Set default: Personal" }).click();
  await expect(personal).toBeFocused();
  await expect(personal).toContainText("Default");
  await settings.getByRole("button", { name: "Sign in: Codex" }).click();
  await expect(settings.getByRole("link", { name: "Open sign-in page" })).toBeVisible();
  const research = settings.getByRole("button", { name: /^Account 1/ });
  await expect(research).toContainText("Signed in", { timeout: 15_000 });
  await research.click();
  await settings.getByRole("button", { name: "Rename" }).click();
  await settings.getByLabel("Account name").fill("Research");
  await settings.getByRole("form", { name: "Rename account" }).getByRole("button", { name: "Rename" }).click();
  await expect(settings.getByRole("button", { name: /^Research/ })).toContainText("Codex");
});
