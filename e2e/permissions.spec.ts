import { readFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { openApp } from "./helpers";

async function openPermissions(page: Page) {
  await page.keyboard.press("Control+,");
  await page.locator('.settings-nav [data-page="permissions"]').click();
  await expect(page.getByRole("heading", { name: "Approvals", exact: true })).toBeVisible();
}

const mode = (page: Page, name: string) => page.getByRole("radiogroup", { name: "Review mode" }).getByRole("radio", { name: new RegExp(`^${name}`) });
const rules = (page: Page, list: "Never allow" | "Ask first" | "Never ask") => page.getByRole("list", { name: list });

async function addRule(page: Page, list: string, text: string) {
  const form = page.getByRole("form", { name: "Add a rule" });
  await form.getByRole("textbox", { name: "Rule" }).fill(text);
  await form.getByRole("radio", { name: list }).click();
  await form.getByRole("button", { name: "Add rule" }).click();
}

async function screenshot(page: Page, info: TestInfo, name: string) {
  await page.getByRole("dialog", { name: "Settings" }).screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
}

test.describe("Permissions settings", () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await openPermissions(page);
  });

  test("saves and deletes exception rules, and keeps saved settings after reload", async ({ page }, info) => {
    await screenshot(page, info, "permissions");
    await expect(page.getByText("Reviewer model", { exact: true })).toBeVisible();
    await mode(page, "Run everything").click();
    const question = page.getByRole("alertdialog");
    await expect(mode(page, "Auto-review")).toBeChecked();
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(mode(page, "Auto-review")).toBeChecked();
    await mode(page, "Run everything").click();
    await question.getByRole("button", { name: "Turn on Run everything" }).click();
    await expect(mode(page, "Run everything")).toBeChecked();
    await expect(page.getByText("Reviewer model", { exact: true })).toHaveCount(0);

    await addRule(page, "Ask first", "Purchases over $50");
    await expect(rules(page, "Ask first")).toContainText("Purchases over $50");
    await screenshot(page, info, "ask-first");
    await addRule(page, "Never ask", "Emails to my team at example.test");
    await expect(rules(page, "Never ask")).toContainText("Emails to my team at example.test");

    await page.reload();
    await expect(page.locator("#composer-input")).toBeVisible();
    await openPermissions(page);
    await expect(mode(page, "Run everything")).toBeChecked();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(rules(page, "Never ask")).toContainText("Emails to my team at example.test");

    const edit = page.getByRole("form", { name: "Edit rule" });
    const open = page.getByRole("button", { name: "Edit rule: Purchases over $50" });
    await open.click();
    await edit.getByRole("textbox", { name: "Rule" }).fill("Something else");
    await edit.getByRole("button", { name: "Cancel" }).click();
    await expect(rules(page, "Ask first")).toContainText("Purchases over $50");
    await open.click();
    await edit.getByRole("textbox", { name: "Rule" }).fill("Purchases over $75");
    await edit.getByRole("button", { name: "Save rule" }).click();
    await expect(rules(page, "Ask first")).toContainText("Purchases over $75");
    await page.getByRole("button", { name: "Delete rule: Purchases over $75" }).click();
    await expect(rules(page, "Ask first")).toHaveCount(0);
  });

  test("exports history without exposing old permission controls", async ({ page }) => {
    await expect(page.getByText("App permissions")).toHaveCount(0);
    await expect(page.getByText("On this computer")).toHaveCount(0);
    await expect(page.getByText("Tool rules")).toHaveCount(0);
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save approval history as JSON" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^skydocked-approvals-.+\.json$/);
    expect(JSON.parse(await readFile(await download.path(), "utf8")).entries).toHaveLength(2);
  });

  test("shows the cloud route and adds, inspects and removes a test CA", async ({ page }, info) => {
    await page.locator('.settings-nav [data-page="account"]').click();
    const routing = page.getByRole("switch", { name: "Route through this computer" });
    await expect(page.getByText("Direct cloud internet")).toBeVisible();
    await routing.click();
    const activeRoute = page.getByText("Through this computer", { exact: true });
    await expect(activeRoute).toBeVisible();
    await activeRoute.scrollIntoViewIfNeeded();
    await screenshot(page, info, "cloud-network");
    await routing.click();
    await expect(page.getByText("Direct cloud internet")).toBeVisible();
    await page.getByRole("button", { name: "Add certificate" }).click();
    const input = page.getByRole("textbox", { name: "PEM certificate" });
    await input.fill("-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----");
    await page.getByRole("button", { name: "Save certificate" }).click();
    await expect(page.getByRole("alert")).toContainText("Private keys are not accepted.");
    const pem = await readFile(new URL("./fixtures/permissions-test-ca.pem", import.meta.url), "utf8");
    await input.fill(pem);
    await page.getByRole("button", { name: "Save certificate" }).click();
    await page.reload();
    await expect(page.locator("#composer-input")).toBeVisible();
    await openPermissions(page);
    await page.locator('.settings-nav [data-page="account"]').click();
    await page.getByRole("button", { name: "Inspect Skydocked Permissions Test CA" }).click();
    await expect(page.getByText("Skydocked Permissions Test CA", { exact: true })).toBeVisible();
    await expect(page.getByText("Expires", { exact: false })).toBeVisible();
    await expect(page.locator(".permission-pem")).toContainText("BEGIN CERTIFICATE");
    await screenshot(page, info, "trusted-ca");
    await page.getByRole("button", { name: "Remove Skydocked Permissions Test CA" }).click();
    await expect(page.getByText("Skydocked Permissions Test CA", { exact: true })).toHaveCount(0);
  });

  test("shows Tailscale only after a Marketplace account connects", async ({ page }) => {
    await page.locator('.settings-nav [data-page="account"]').click();
    await expect(page.getByText("Tailscale", { exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+Shift+m");
    const marketplace = page.getByRole("dialog", { name: "Apps" });
    await marketplace.getByRole("combobox").fill("Tailscale");
    await marketplace.getByRole("button", { name: "Connect Tailscale" }).click();
    const connector = page.getByRole("dialog", { name: "Tailscale", exact: true });
    await connector.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(connector.locator('[data-account-state="connected"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await marketplace.getByRole("button", { name: "Close" }).click();
    await openPermissions(page);
    await page.locator('.settings-nav [data-page="account"]').click();
    await expect(page.getByText("Tailscale", { exact: true })).toBeVisible();
    await expect(page.getByText("Connected in Marketplace", { exact: true })).toBeVisible();
  });

  test("wraps 100 long rules, then clears old blocks without losing them", async ({ page }, info) => {
    await page.evaluate(() => {
      sessionStorage.setItem("skydocked.demo.permissions", JSON.stringify({
        mode: "auto", askFirst: [], neverAsk: [], neverAllow: Array.from({ length: 100 }, (_, i) => i + "x".repeat(995)),
        computer: "deny", groups: { "mcp__calendar:writes": "deny" }, routeThroughComputer: false, certs: [], cloud: true,
      }));
      sessionStorage.setItem("skydocked.demo.tool-rules", JSON.stringify({ write_file: "deny" }));
    });
    await page.reload();
    await expect(page.locator("#composer-input")).toBeVisible();
    await openPermissions(page);
    await page.setViewportSize({ width: 390, height: 800 });
    const form = page.getByRole("form", { name: "Add a rule" });
    await form.getByRole("radio", { name: "Never allow" }).click();
    await expect(form.getByRole("button", { name: "Add rule" })).toBeDisabled();
    await expect(page.getByRole("button", { name: /^Clear the block on/ })).toHaveCount(3);
    expect(await page.locator(".settings-page").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await screenshot(page, info, "long-rules");
    for (const label of ["write_file", "Calendar writes", "Files and commands on this computer"]) {
      await page.getByRole("button", { name: "Clear the block on " + label }).click();
    }
    await expect(page.getByRole("button", { name: /^Clear the block on/ })).toHaveCount(0);
    await expect(rules(page, "Never allow").getByRole("listitem")).toHaveCount(100);
  });

  test("keeps settings controls within the dialog at mobile width", async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const panel = page.locator(".settings-page");
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await addRule(page, "Ask first", "Purchases over $50");
    await expect(rules(page, "Ask first")).toContainText("Purchases over $50");
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await screenshot(page, info, "permissions-mobile");
  });

});
