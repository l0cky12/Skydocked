import { expect, test } from "@playwright/test";
import { openApp, openSettingsPage } from "./helpers";

test("reviews a registry entry and manages a local command in the demo", async ({ page }, info) => {
  await openApp(page);
  const settings = await openSettingsPage(page, "providers");
  const button = (name: string | RegExp) => settings.getByRole("button", { name, exact: typeof name === "string" });
  await button(/^Add your own agent/).click();
  const registry = { agents: [
    { name: "Example assistant", distribution: { npx: { package: "@example/demo@1.0.0", args: ["one two", ""] } } },
    { name: "Unpinned", distribution: { npx: { package: "demo@latest" } } },
  ] };
  await settings.getByLabel("List of agents").setInputFiles({
    name: "registry.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(registry)),
  });
  await settings.getByLabel("Search agents").fill("example");
  await button("Use Example assistant").click();
  await expect(settings.getByLabel("Command", { exact: true })).toHaveValue("@example/demo@1.0.0");
  const args = settings.getByLabel("Arguments", { exact: true });
  await expect(args).toHaveValue("one two\n");
  await args.fill("one two\n--demo");
  const trust = settings.getByRole("checkbox", { name: /^I trust/ });
  await trust.check();
  await settings.getByLabel("Command", { exact: true }).fill("/opt/demo/agent");
  await expect(trust).not.toBeChecked();
  await settings.getByText("Advanced settings", { exact: true }).click();
  await settings.getByLabel("Accent color").fill("#2266ff");
  await button("Add agent").click();
  await expect(trust).toBeFocused();
  await trust.check();
  await page.screenshot({ path: info.outputPath("acp-command-demo.png") });
  await button("Add agent").click();
  await button("Disable agent").click();
  await expect(button("Test connection")).toBeDisabled();
  await button("Enable agent").click();
  await button("Test connection").click();
  await expect(settings.getByText(/The demo cannot run commands/)).toBeVisible();
  await button("Edit agent").click();
  await expect(args).toHaveValue("one two\n--demo");
  await settings.getByLabel("Name", { exact: true }).fill("Renamed assistant");
  await button("Save agent").click();
  await expect(settings.getByRole("heading", { name: "Renamed assistant" })).toBeVisible();
  await button("Remove this agent").click();
  await button("Remove agent").click();
  await expect(button(/^Add your own agent/)).toBeVisible();
});
