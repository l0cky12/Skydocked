import { expect, test } from "@playwright/test";
import { openApp, openSettingsPage } from "./helpers";

test.use({ locale: "en-US", timezoneId: "America/Chicago" });

test("explains the busiest day, then filters the same week by provider", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-24T18:00:00Z"));
  await openApp(page);
  const dialog = await openSettingsPage(page, "usage");
  const picker = dialog.getByRole("button", { name: /^Group by/ });
  const table = dialog.getByRole("table");
  const rows = table.locator("tbody tr");
  const chart = dialog.getByRole("group", { name: /^Tokens each day/ });
  const total = dialog.locator(".s-total");
  const capture = (name: string) => dialog.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  const group = async (name: string, tokens = "1,000") => {
    await picker.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
    await expect(picker).toHaveText(name);
    await expect(total).toHaveText(tokens + " tokens");
    await expect(dialog.getByText("December 21 to December 27, in your local time")).toBeVisible();
  };

  await expect(picker).toHaveText("By Bot");
  await expect(dialog.getByText("Demo data")).toBeVisible();
  await expect(rows.filter({ hasText: "Deleted Bots" })).toHaveText("Deleted Bots707%");
  await expect(chart.getByRole("button", { disabled: true })).toHaveCount(3);
  await capture("bot");
  await group("By source");
  await expect(rows).toHaveText([/^You525/, /^Routines/, /^Bot to Bot/]);
  const tuesday = chart.getByRole("button", { name: "Tue December 22, 580 tokens" });
  await picker.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(tuesday).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tuesday).toHaveAttribute("aria-pressed", "true");
  await expect(total).toHaveText("580 tokens on Tuesday, December 22");
  await expect(rows).toHaveText([/^You300/, /^Routines120/, /^Bot to Bot160/]);
  await capture("tuesday");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(total).toHaveText("135 tokens on Thursday, December 24");
  await dialog.getByRole("button", { name: "Show the whole week" }).click();
  await expect(picker).toBeFocused();

  await group("By routine");
  await expect(table).toContainText("Deleted routines5<1%");
  await expect(table).toContainText("Bot to Bot285");
  await expect(table).toContainText("Not from a routine525");
  await capture("routine");
  await group("By model");
  await expect(table).toContainText("gpt-4.1 · OpenRouter250");
  await expect(table).toContainText("gpt-4.1 · OpenAI600");
  await capture("model");
  await group("By provider");
  await capture("provider");
  await dialog.getByRole("button", { name: "Show the models of OpenAI" }).click();
  await expect(picker).toHaveText("By model");
  await expect(picker).toBeFocused();
  await expect(total).toHaveText("750 tokens");
  await expect(rows).toHaveText(["gpt-4.160080%", "gpt-4.1-mini15020%"]);
  await expect(chart.getByRole("button", { name: "Tue December 22, 490 tokens" })).toBeVisible();
  await capture("filtered");
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  expect(await dialog.locator(".settings-page").evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await capture("narrow");
  await group("By source", "750");
  await dialog.getByRole("button", { name: "Clear the provider filter OpenAI" }).click();
  await expect(total).toHaveText("1,000 tokens");
  await expect(table).toContainText("You525");
});

test("limits a Bot and a routine, picks what happens then, and removes a limit", async ({ page }, info) => {
  await openApp(page);
  const dialog = await openSettingsPage(page, "usage");
  const limit = async (item: RegExp, title: string, tokens: string) => {
    await dialog.getByRole("button", { name: /^Add a limit/ }).click();
    await page.getByRole("menuitem", { name: item }).click();
    const form = dialog.getByRole("form", { name: "Weekly limit for " + title });
    await form.getByLabel("Tokens each week").fill(tokens);
    await form.getByRole("button", { name: "Save" }).click();
    return form;
  };
  const after = dialog.getByRole("button", { name: /^At the limit/ });
  await expect(after).toHaveText("Stop");

  const form = await limit(/^Marlow/, "Marlow", "lots");
  await expect(form.getByRole("alert")).toHaveText("Enter a number of tokens, such as 3M or 500k.");
  await form.getByLabel("Tokens each week").fill("3M");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await expect(dialog.getByText("0 of 3M tokens used")).toBeVisible();
  await expect(after).toHaveText("Use qwen3:8b");

  await limit(/^Morning brief/, "Morning brief", "500k");
  await expect(dialog.getByText(/0 of 500k tokens used/)).toBeVisible();
  await after.click();
  await page.getByRole("menuitemradio", { name: "Use llama3.2:3b" }).click();
  await expect(after).toHaveText("Use llama3.2:3b");
  await after.scrollIntoViewIfNeeded();
  await dialog.screenshot({ path: info.outputPath("limits.png"), animations: "disabled" });

  await dialog.getByRole("button", { name: "Change the limit for Marlow" }).click();
  const again = dialog.getByRole("form", { name: "Weekly limit for Marlow" });
  await expect(again.getByLabel("Tokens each week")).toHaveValue("3M");
  await again.getByLabel("Tokens each week").fill("");
  await again.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("0 of 3M tokens used")).toBeHidden();
});
