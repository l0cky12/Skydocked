import { expect, test, type Page } from "@playwright/test";
import { sampleClient } from "../app/src/components/connectors/sample";

async function marketplace(page: Page, theme = "dark") {
  await page.goto(`/?demo&theme=${theme}`);
  await expect(page.locator("#composer-input")).toBeVisible();
  await page.keyboard.press("Control+Shift+m");
  const dialog = page.getByRole("dialog", { name: "Apps" });
  await expect(dialog.getByRole("combobox", { name: /^Search/ })).toBeFocused();
  await expect(dialog.getByText("Google Sites", { exact: true })).toBeVisible();
  return dialog;
}

const closed = (page: Page) => expect(page.locator(".apps-detail-page")).toHaveCount(0);

const details = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

const packItem = (page: Page, id: string) => page.locator(`.skills-look [data-item$="/${id}"]`);

async function selectSkills(page: Page) {
  await page.locator('[data-nav="Skills"]:visible').click();

}

test("legacy Workspace setup is absent from browse, suggestions and search", async ({ page }) => {
  const dialog = await marketplace(page);
  const setup = dialog.locator('[data-preset="google-workspace"]');
  await expect(setup).toHaveCount(0);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("Google");
  await expect(dialog.getByRole("option", { name: "Google Calendar", exact: true })).toBeVisible();
  await expect(dialog.getByRole("option", { name: "Google Workspace", exact: true })).toHaveCount(0);
  await search.fill("Google Workspace");
  await expect(dialog.getByText("No matches")).toBeVisible();
  await expect(dialog.getByRole("listbox")).toHaveCount(0);
  await search.press("Enter");
  await expect(setup).toHaveCount(0);
  await closed(page);
});

test("existing Workspace connections can still be managed", async ({ page }) => {
  await page.goto("/?demo");
  await expect(page.locator("#composer-input")).toBeVisible();
  await page.evaluate(async () => {
    const modulePath = "/src/components/connectors/state.ts";
    const { change } = await import(modulePath);
    await change((client: import("../app/src/components/connectors/client").ConnectorsClient) => client.add({
      preset: "google-workspace", values: { service: "calendar", clientId: "sample-id", clientSecret: "sample-secret" },
    }));
  });
  await page.keyboard.press("Control+Shift+m");
  const dialog = page.getByRole("dialog", { name: "Apps" });
  await dialog.getByRole("combobox", { name: /^Search/ }).fill("Google Workspace");
  await expect(dialog.locator('[data-preset="google-workspace"]')).toHaveCount(0);
  await dialog.getByRole("option", { name: /Calendar/ }).click();
  const detail = details(page, "Calendar");
  await expect(detail.locator(".google-tile svg")).toBeVisible();
  await expect(detail.getByText("google-calendar", { exact: true })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Disconnect" })).toBeVisible();
  await expect(page.locator(".connector-page")).toBeVisible();
});

test("search, filter and open a skill or a custom connector", async ({ page }) => {
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("no match for this query");
  await expect(dialog.getByText("No matches")).toBeVisible();
  await search.clear();
  await dialog.locator("#sort").selectOption("Name A–Z");
  await expect(dialog.getByText("GitHub", { exact: true })).toBeVisible();
  await dialog.locator('[data-nav="Communication"]:visible').click();
  await expect(dialog.locator("[data-google-service]")).toHaveCount(1);
  await dialog.getByRole("button", { name: "View Slack" }).click();
  await expect(details(page, "Slack")).toBeVisible();
  await page.keyboard.press("Escape");
  await dialog.locator('[data-nav="Marketplace"]:visible').click();
  await dialog.getByRole("button", { name: "Add a custom app" }).click();
  await expect(details(page, "Add a custom connector")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await closed(page);
  await expect(dialog.getByRole("button", { name: "Add a custom app" })).toBeFocused();
  await search.fill("meeting notes");
  await dialog.getByRole("button", { name: "Open Meeting notes" }).click();
  await expect(dialog.locator('[data-item="own:meeting-notes"] .s-item-head')).toBeFocused();
  await expect(dialog.locator('aside [data-nav="Skills"]')).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
});

test("connect and remove a simulated account, then open the templates website", async ({ page }) => {
  const dialog = await marketplace(page);
  await page.getByRole("button", { name: "View Gmail" }).click();
  await dialog.getByRole("button", { name: "Connect Gmail" }).click();
  await expect(details(page, "Gmail").getByText("Finish signing in with Google in your browser")).toBeVisible();
  await expect(dialog.locator("[data-google-remove]")).toBeVisible();
  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "Your apps" }).click();
  await expect(dialog.locator("[data-google-service]")).toHaveCount(1);
  await dialog.getByRole("button", { name: "View Gmail" }).click();
  await dialog.getByRole("button", { name: "Remove an*******@example.com from Gmail" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await dialog.getByRole("button", { name: "Back to apps" }).click();
  await expect(dialog.getByText("No connected apps")).toBeVisible();
  await page.context().route("https://www.skydocked.com/bots", (route) => route.fulfill({ body: "Catalog" }));
  const opened = page.context().waitForEvent("page");
  await dialog.getByRole("button", { name: "Bot templates" }).click();
  await dialog.locator("[data-template]").first().click();
  await page.getByRole("button", {name:"Browse templates online"}).click();
  const catalog = await opened;
  await expect(catalog).toHaveURL(/^https:\/\/www\.skydocked\.com\/bots#from=[a-f0-9-]{36}$/);
  await catalog.close();
  await expect(dialog.locator("[data-template]")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
});

test("search matches packs and apps across categories and includes bot templates", async ({ page }) => {
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("skills");
  await expect(dialog.getByRole("button", { name: "View Obsidian" })).toBeVisible();
  const matt = dialog.getByRole("button", { name: "Connect Matt Pocock Skills" });
  await expect(matt).toBeVisible();
  await expect(matt.locator("img")).toHaveAttribute("src", /matt-pocock\.jpg/);
  await expect(dialog.locator("[data-template]")).toHaveCount(0);
  await search.fill("Copy editor");
  await expect(dialog.locator('[data-template="editor"]')).toContainText("Bot template");
  await search.clear();

  await expect(page.getByRole("button", { name: "Password managers" })).toHaveCount(0);
  await page.getByRole("button", { name: "Writing" }).click();
  await expect(dialog.getByRole("button", { name: "Connect Humanizer" })).toBeVisible();
  await expect(dialog.locator("[data-pack]")).toHaveCount(1);
});

test("read, connect and uninstall a whole skill pack", async ({ page }, info) => {
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("P-Stack");
  await search.press("Tab");
  await selectSkills(page);
  await expect(search).toHaveValue("P-Stack");
  const pack = packItem(page, "pstack");
  await expect(dialog.locator('[data-item^="pack:"]')).toHaveCount(1);
  await expect(pack).toContainText("Not connected");
  await pack.locator(".s-item-head").click();
  await expect(pack.locator("[data-pack-skill]")).toHaveCount(5);
  await pack.getByText("Developer information").click();
  await expect(pack.getByText("Lauren Tan and Michael Denyer")).toBeVisible();
  await info.attach("pack-detail", { body: await pack.screenshot(), contentType: "image/png" });
  await pack.getByRole("button", { name: "Show 1 more" }).click();
  await expect(pack.locator("[data-pack-skill]")).toHaveCount(6);
  await pack.getByRole("button", { name: "Read skill: Document" }).click();
  await expect(pack.getByRole("region", { name: "Skill instructions" })).toContainText("Sample instructions for Document");
  await pack.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(pack.getByText("Connected for all Bots.")).toBeVisible();
  const confirm = pack.getByRole("alertdialog", { name: /^Uninstall P-Stack\?/ });
  await pack.getByRole("button", { name: "Uninstall", exact: true }).click();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(pack.getByText("Connected for all Bots.")).toBeVisible();
  await pack.getByRole("button", { name: "Uninstall", exact: true }).click();
  await confirm.getByRole("button", { name: "Uninstall" }).click();
  await expect(pack).toContainText("Not connected");
  await search.clear();
  await expect(dialog.locator('[data-item="own:weekly-report"]')).toBeVisible();
});

test("declining a pack update keeps the installed copy", async ({ page }) => {
  // Publish a second catalog version through the demo service after the first install.
  await page.route("**/src/core/skills/sample-market.ts", (route) => route.fulfill({
    contentType: "text/javascript",
    body: `
      import { createSampleMarket as original } from "/src/core/skills/sample-market.ts?original";
      const next = (pack) => pack.id === "pstack" ? {
        ...pack, version: "next", description: "A newer pack",
        skills: [...pack.skills, { id: "new-skill", name: "New skill", description: "A new entry.", sha256: "sample" }],
      } : pack;
      const publish = (market) => ({ ...market, catalogs: market.catalogs.map((catalog) => ({ ...catalog, packs: catalog.packs.map(next) })) });
      export function createSampleMarket() {
        const service = original();
        return {
          ...service,
          async refreshSkillPacks() {
            const market = await service.refreshSkillPacks();
            return market.downloads.some(({ pack }) => pack.id === "pstack") ? publish(market) : market;
          },
          async changeSkillPack(change) {
            const market = await service.changeSkillPack(change);
            if (!change.skills?.includes("new-skill")) return market;
            return { ...publish(market), downloads: market.downloads.map((each) => ({ ...each, pack: next(each.pack) })) };
          },
        };
      }
    `,
  }));
  const dialog = await marketplace(page);
  await selectSkills(page);
  const pack = packItem(page, "pstack");
  await pack.locator(".s-item-head").click();
  await pack.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(pack.getByText("Connected for all Bots.")).toBeVisible();
  await dialog.getByRole("button", { name: "Refresh the catalog" }).click();
  await expect(pack).toContainText("Update ready");
  await expect(pack).toContainText("An update is ready. It adds 1 skill. Bots keep using the installed copy until you approve.");
  await expect(pack.getByRole("button", { name: "Show 2 more" })).toBeVisible();
  await pack.getByRole("button", { name: "Decline update" }).click();
  await expect(pack.getByRole("button", { name: "Show 1 more" })).toBeVisible();
  await expect(pack.getByRole("button", { name: "Approve update" })).toHaveCount(0);
  await expect(pack.getByText("Connected for all Bots.")).toBeVisible();
  await pack.getByRole("button", { name: "Review update" }).click();
  await pack.getByRole("button", { name: "Approve update" }).click();
  await expect(pack.getByRole("button", { name: "Show 2 more" })).toBeVisible();
  await expect(pack.getByRole("button", { name: "Approve update" })).toHaveCount(0);
});

for (const width of [390, 1280]) {
  test(`catalog fits at ${width}px and Back preserves browse state`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width < 780 ? 530 : 760 });
    const dialog = await marketplace(page);
    const results = dialog.locator("main");
    await expect.poll(() => results.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    const tiles = dialog.locator("#results .item");
    const columns = await tiles.evaluateAll(nodes => new Set(nodes.map(node => Math.round(node.getBoundingClientRect().x))).size);
    expect(columns).toBe(width < 780 ? 1 : 2);
    await dialog.screenshot({ path: info.outputPath(`apps-${width}.png`) });

    const search = dialog.getByRole("combobox", { name: /^Search/ });
    if(width===390) await dialog.locator("#menu").click();
    await dialog.locator('[data-nav="Productivity"]:visible').click();
    await search.fill("Google");
    await search.press("Tab");
    const calendar = dialog.getByRole("button", { name: "View Google Calendar" });
    await calendar.scrollIntoViewIfNeeded();
    if (width === 390) {
      await results.evaluate(el => el.scrollBy(0, 24));
      await expect.poll(() => results.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    }
    const scroll = await results.evaluate(el => el.scrollTop);
    await calendar.click();
    const detail = details(page, "Google Calendar");
    const back = detail.getByRole("button", { name: "Back to apps" });
    await expect(back).toBeFocused();
    await expect(detail.getByRole("tablist")).toHaveCount(0);
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(dialog.locator(".apps-browse")).toHaveAttribute("inert", "");
    await dialog.screenshot({ path: info.outputPath(`detail-${width}.png`) });
    await detail.getByRole("link", { name: "calendar.google.com" }).scrollIntoViewIfNeeded();
    await dialog.screenshot({ path: info.outputPath(`information-${width}.png`) });
    await back.click();
    await expect(search).toHaveValue("Google");
    await expect(dialog.locator('aside [data-nav="Productivity"]')).toHaveAttribute("aria-current", "page");
    await expect(calendar).toBeFocused();
    await expect.poll(() => results.evaluate(el => el.scrollTop)).toBe(scroll);
  });
}

for (const [theme, width] of [["light", 390], ["dark", 1280]] as const) {
  test(`Obsidian connects, keeps its choices and uninstalls in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const dialog = await marketplace(page, theme);
    await dialog.getByRole("combobox", { name: /^Search/ }).fill("oBsIdIaN");
    const row = dialog.locator(".item");
    await expect(row).toHaveCount(1);
    await expect.poll(() => row.locator("img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await row.click();
    await dialog.getByRole("button",{name:"Connect Obsidian"}).click();
    const detail = details(page, "Obsidian");
    await expect(detail.getByText("It does not link a vault")).toBeVisible();
    await expect(detail.getByRole("switch", { checked: true })).toHaveCount(8);

    await detail.getByRole("switch", { name: "knap" }).click();
    await expect(detail.getByRole("switch", { name: "knap" })).not.toBeChecked();
    const all = detail.getByRole("switch", { name: "Obsidian skills" });
    await all.click();
    await expect(detail.getByRole("switch", { checked: true })).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "Uninstall", exact: true })).toBeVisible();
    await all.click();
    await expect(detail.getByRole("switch", { checked: true })).toHaveCount(7);
    await expect(detail.getByRole("switch", { name: "knap" })).not.toBeChecked();
    await page.keyboard.press("Escape");
    await closed(page);
    await expect(row).toContainText("Connected");
    await row.click();
    await expect(detail.getByRole("switch", { name: "knap" })).not.toBeChecked();

    await detail.getByRole("button", { name: "Uninstall", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "Uninstall Obsidian?" });
    await expect(confirm.getByText(/vaults and files stay in place/)).toBeVisible();
    await confirm.getByRole("button", { name: "Uninstall" }).click();
    await expect(detail.getByRole("switch")).toHaveCount(0);
    await expect(detail.getByRole("button", { name: "Connect Obsidian" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(row).toContainText("Available");
  });
}

test("Obsidian connects and changes with only the keyboard", async ({ page }) => {
  const dialog = await marketplace(page);
  await page.keyboard.type("obsidian");
  await page.keyboard.press("Enter");
  const detail = details(page, "Obsidian");
  const reach = async (name: string, role: "button" | "switch") => {
    const target = detail.getByRole(role, { name });
    for (let i = 0; i < 20 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
  };
  await reach("Connect Obsidian", "button");
  await page.keyboard.press("Enter");
  await expect(detail.getByRole("switch", { checked: true })).toHaveCount(8);
  await reach("Obsidian skills", "switch");
  await page.keyboard.press("Space");
  await expect(detail.getByRole("switch", { checked: true })).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(detail.getByRole("switch", { checked: true })).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("combobox", { name: /^Search/ })).toBeFocused();
});

test("skills from providers are in Apps and work without an approval", async ({ page }) => {
  const dialog = await marketplace(page);
  await selectSkills(page);
  await expect(dialog.getByRole("button", { name: "New skill" })).toBeVisible();
  await expect(dialog.getByText("Waiting for your approval")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Reject|Review/ })).toHaveCount(0);
  await expect(dialog.getByRole("switch", { checked: true })).toHaveCount(3);
  await dialog.getByRole("button", { name: /^Who can use Work skills/ }).click();
  await page.getByRole("dialog", { name: "Who can use Work skills" }).getByRole("button", { name: "Quill" }).click();
  await page.keyboard.press("Escape");
  const work = dialog.locator('[data-category="work"] [data-item]');
  await expect(work.first()).toContainText("Quill only");

  for (let left = await work.count(); left > 0; left--) {
    const id = await work.first().getAttribute("data-item");
    await work.first().locator(".s-item-head").focus();
    await page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "Category: Work" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitemradio", { name: "Work" })).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitemradio", { name: "Personal" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(work).toHaveCount(left - 1);
    await expect(dialog.locator(`[data-category="personal"] [data-item="${id}"] .s-item-head`)).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(dialog.locator('[data-category="work"]')).toHaveCount(0);
});

test("review and edit a Dr. Eggbot proposal before creating the bot", async ({ page }) => {
  await page.goto("/?demo");
  await expect(page.locator("#composer-input")).toBeVisible();
  await page.evaluate(() => {
    const skydocked = window.Skydocked!;
    const id = skydocked.current()!.id;
    skydocked.data.bots = skydocked.data.bots.map((bot) => bot.id === id ? { ...bot, templateId: "dr-eggbot", name: "Dr. Eggbot" } : bot);
    skydocked.data.conversations = {
      [id]: [{ kind: "text", id: "proposal", from: "bot", md: "````skydocked-bot\nNotes bot\nSummarizes notes.\nReport tasks and owners.\n```\nTask: owner\n```\nNever guess.\n````" }],
    };
  });
  await page.getByRole("button", { name: "Review bot: Notes bot" }).click();
  const form = page.getByRole("dialog", { name: "Review bot" });
  await expect(form.getByLabel("Name", { exact: true })).toHaveValue("Notes bot");
  await expect(form.getByLabel("Description")).toHaveValue("Summarizes notes.");
  await expect(form.getByLabel("Instructions")).toHaveValue("Report tasks and owners.\n```\nTask: owner\n```\nNever guess.");
  await form.getByLabel("Instructions").fill("List open tasks. Never assign an owner.");
  await form.getByRole("button", { name: "Create", exact: true }).click();
  await expect(form).not.toBeVisible();
  const created = await page.evaluate(() => window.Skydocked!.current());
  expect(created?.name).toBe("Notes bot");
  expect(created?.instructions).toBe("List open tasks. Never assign an owner.");
  expect(created?.templateId).toBeUndefined();
});

test("app suggestions wrap, stay visible, and preview Google permissions without signing in", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 570 });
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("app");
  const options = dialog.getByRole("listbox").getByRole("option");
  await expect(options).toHaveCount(8);
  await search.press("ArrowUp");
  await expect(options.last()).toHaveAttribute("aria-selected", "true");
  await expect(options.last()).toBeInViewport({ ratio: 0.95 });
  await expect(search).toBeFocused();
  await search.press("ArrowDown");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await search.fill("Google Drive");
  await search.press("Enter");
  await expect(dialog.getByRole("listbox")).toHaveCount(0);
  const drive = details(page, "Google Drive");
  await expect(drive.getByText(/other metadata across Drive/)).toBeVisible();
  await expect(drive.getByRole("button", { name: "Connect Google Drive" })).toBeEnabled();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await drive.getByRole("button", { name: "Connect Google Drive" }).click();
  await expect(drive.getByText("Connecting...")).toBeVisible();
  await drive.getByRole("button", { name: "Cancel" }).click();
  await expect(drive.getByRole("button", { name: "Connect Google Drive" })).toBeEnabled();
});

test("Obsidian suggestions open its page before anything is connected", async ({ page }) => {
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("ob");
  await search.press("s");
  await dialog.getByRole("option", { name: "Obsidian" }).click();
  const detail = details(page, "Obsidian");
  await expect(detail.getByText("obsidian-markdown", { exact: true })).toBeVisible();
  await expect(detail.getByRole("switch")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("obs");
  await expect(dialog.getByRole("button", { name: "View Obsidian" })).toBeVisible();
  await closed(page);
  await search.press("ArrowDown");
  await search.press("Enter");
  await detail.getByRole("button", { name: "Connect Obsidian" }).click();
  await expect(detail.getByRole("switch", { name: "obsidian-markdown" })).toBeChecked();
});

test("app suggestions obey category, dismiss on Tab and open a matching pack by skill", async ({ page }) => {
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await dialog.locator('[data-nav="Communication"]:visible').click();
  await search.fill("obs");
  await expect(dialog.getByRole("listbox")).toHaveCount(0);
  await dialog.locator('[data-nav="Marketplace"]:visible').click();
  await search.fill("sharpen");
  await expect(dialog.getByRole("option", { name: /P-Stack/ })).toBeVisible();
  await search.press("Tab");
  await expect(dialog.getByRole("listbox")).toHaveCount(0);
  await search.click();
  await search.press("Enter");
  await expect(details(page, "P-Stack")).toBeVisible();
});

test("every app opens its own detail page from the catalog and search", async ({ page }) => {
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  const apps = [
    ["GitHub", "GitHub", "Developer tools", "https://github.com/"],
    ["Tailscale", "Tailscale", "Developer tools", "https://tailscale.com/"],
    ["Vercel", "Vercel", "Developer tools", "https://vercel.com/"],
    ["Obsidian", "Obsidian", "Productivity", "https://obsidian.md/"],
    ["Slack", "Slack", "Communication", "https://slack.com/"],
    ["Gmail", "Google", "Communication", "https://mail.google.com/"],
    ["Google Calendar", "Google", "Productivity", "https://calendar.google.com/"],
    ["Google Sheets", "Google", "Productivity", "https://workspace.google.com/products/sheets/"],
    ["Google Sites", "Google", "Productivity", "https://workspace.google.com/products/sites/"],
    ["Google Docs", "Google", "Productivity", "https://workspace.google.com/products/docs/"],
    ["Google Drive", "Google", "Productivity", "https://workspace.google.com/products/drive/"],
    ["Google Slides", "Google", "Productivity", "https://workspace.google.com/products/slides/"],
    ["Google Tasks", "Google", "Productivity", "https://workspace.google.com/products/tasks/"],
    ["Google Contacts", "Google", "Productivity", "https://contacts.google.com/"],
  ];
  for (const [name, developer, category, website] of apps) {
    const detail = details(page, name);
    await dialog.getByRole("button", { name: `View ${name}` }).click();
    await expect(detail.locator(".app-detail > .setting-row b")).toHaveText(name);
    const information = detail.locator(".app-detail > section").last();
    await expect(information.getByRole("heading", { name: "Information" })).toBeVisible();
    await expect(information.locator(".setting-row").filter({ has: page.getByText("Developer", { exact: true }) }).locator(".fact")).toHaveText(developer);
    await expect(information.locator(".setting-row").filter({ has: page.getByText("Category", { exact: true }) }).locator(".fact")).toHaveText(category);
    await expect(information.getByRole("link")).toHaveAttribute("href", website);
    await page.keyboard.press("Escape");
    await closed(page);
    await search.fill(name);
    await search.press("Enter");
    await expect(detail.locator(".app-detail > .setting-row b")).toHaveText(name);
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(search).toHaveValue(name);
    await search.clear();
  }
  await dialog.getByRole("button", { name: "Your apps" }).click();
  await expect(dialog.getByText("No connected apps")).toBeVisible();
});

test("GitHub shows capabilities before setup and reflects a new connection", async ({ page }) => {
  const dialog = await marketplace(page);
  const logo = await dialog.getByRole("button", { name: "View GitHub" }).locator("img").evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return img.src;
  });
  await dialog.getByRole("combobox", { name: /^Search/ }).fill("GitHub");
  const option = dialog.getByRole("option", { name: /GitHub/ });
  await expect(option.locator("img")).toHaveJSProperty("src", logo);
  await option.click();
  const detail = details(page, "GitHub");
  await expect(detail.locator(".app-tile img")).toHaveJSProperty("src", logo);
  await expect(detail.getByText("Pull requests", { exact: true })).toBeVisible();
  await expect(page.locator(".connector-page")).toHaveCount(0);
  await detail.getByRole("button", { name: "Connect" }).click();
  await expect(page.locator(".dialog-connector")).toHaveCount(0);
  await expect(detail.locator(".connector-page")).toBeVisible();
  await expect(detail.getByRole("link", { name: "github.com" })).toBeVisible();
  await detail.getByRole("button", { name: "Uninstall" }).click();
  const confirm = page.getByRole("dialog", { name: "Uninstall GitHub?" });
  await confirm.getByRole("button", { name: "Uninstall" }).click();
  await expect(detail.getByRole("button", { name: "Connect", exact: true })).toBeVisible();
});

test("Slack uninstall removes all workspaces and preserves Obsidian", async ({ page }) => {
  const apps = await marketplace(page);
  await apps.getByRole("button",{name:"View Obsidian"}).click();
  await apps.getByRole("button", { name: "Connect Obsidian" }).click();
  await expect(details(page, "Obsidian").getByRole("button", { name: "Uninstall" })).toBeVisible();
  await page.keyboard.press("Escape");
  await closed(page);
  await apps.getByRole("button", { name: "View Slack" }).click();
  const slack = details(page, "Slack");
  for (const button of ["Connect a workspace", "Add another workspace"]) {
    await slack.getByRole("button", { name: button }).click();
    const setup = page.locator("dialog[open]").last();
    await setup.getByLabel(/Bot token, from OAuth/).fill("xoxb-demo");
    await setup.getByLabel(/App-level token/).fill("xapp-demo");
    await setup.getByRole("button", { name: "Connect", exact: true }).click();
  }
  await expect(slack.locator("[data-slack-workspace]")).toHaveCount(2);
  await expect(slack.getByText("Tool permissions")).toHaveCount(0);

  await expect(slack.getByRole("combobox", { name: "Post message" })).toBeVisible();
  await slack.getByRole("button", { name: "Uninstall" }).click();
  const confirm = page.getByRole("dialog", { name: "Uninstall Slack?" }).and(page.locator("dialog[open]"));
  await expect(confirm.getByText(/every Slack workspace connection/)).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(slack.locator("[data-slack-workspace]")).toHaveCount(2);
  await slack.getByRole("button", { name: "Uninstall" }).click();
  await confirm.getByRole("button", { name: "Uninstall" }).click();
  await expect(slack.getByRole("button", { name: "Connect a workspace" })).toBeVisible();
  await expect(slack.getByText("Tool permissions")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(apps.locator(".item[data-app=obsidian]")).toContainText("Connected");
});

test("a custom connector at a web address needs only a name and a URL", async ({ page }) => {
  const apps = await marketplace(page);
  await apps.getByRole("button", { name: "Add a custom app" }).click();
  const setup = details(page, "Add a custom connector");
  const add = setup.getByRole("button", { name: "Add plugin" });
  await expect(setup.getByLabel("Type", { exact: true })).toHaveValue("http");
  await expect(add).toBeDisabled();
  await setup.getByLabel("Name", { exact: true }).fill("t3");
  await setup.getByLabel("Server URL").fill("http://127.0.0.1:3773/mcp");
  await expect(add).toBeEnabled();
  await setup.getByLabel("Header key").fill("X-Api-Key");
  await expect(add).toBeDisabled();
  await setup.getByLabel("Header key").clear();
  await expect(setup.getByLabel("Redirect address")).toHaveCount(0);
  await setup.getByLabel("Client ID").focus();
  await expect(setup.getByLabel("Redirect address")).toHaveValue(/oauth\/callback$/);
  await add.click();
  await closed(page);
  await expect(page.locator(".connector-page")).toContainText("Connected, 3 tools");

  await expect(page.getByRole("combobox", { name: "Create item" })).toBeVisible();
});

test("custom connector uninstall keeps other custom servers connected", async ({ page }) => {
  const apps = await marketplace(page);
  for (const name of ["notes-one", "notes-two"]) {
    await apps.getByRole("button", { name: "Add a custom app" }).click();
    const setup = details(page, "Add a custom connector");
    await setup.getByLabel("Name", { exact: true }).fill(name);
    await setup.getByLabel("Type", { exact: true }).selectOption({ label: "Local command" });
    await expect(setup.getByRole("button", { name: "Add plugin" })).toBeDisabled();
    await setup.getByLabel("Command", { exact: true }).fill("demo");
    await setup.getByRole("button", { name: "Add plugin" }).click();
    await expect(page.locator(".connector-page")).toBeVisible();
    await page.keyboard.press("Escape");
    await closed(page);
  }
  await apps.getByRole("button", { name: "Manage notes-one" }).click();
  const detail = details(page, "notes-one");
  await detail.getByRole("button", { name: "Uninstall" }).click();
  await page.getByRole("dialog", { name: "Uninstall notes-one?" }).getByRole("button", { name: "Uninstall" }).click();
  await expect(detail.getByRole("button", { name: "Connect", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(apps.getByRole("button", { name: "Manage notes-one" })).toHaveCount(0);
  await expect(apps.getByRole("button", { name: "Manage notes-two" })).toBeVisible();
});

test("Tailscale uninstall clears both tailnet accounts", async ({ page }) => {
  const apps = await marketplace(page);
  await apps.getByRole("combobox", { name: /^Search/ }).fill("Tailscale");
  await apps.getByRole("option", { name: /Tailscale/ }).click();
  const detail = details(page, "Tailscale");
  await detail.getByRole("button", { name: "Connect", exact: true }).click();
  const manage = page.locator(".dialog-connector[open]");
  await manage.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(manage.locator('[data-account-state="connected"]')).toHaveCount(1);
  await manage.getByRole("button", { name: "Add another account" }).click();
  await expect(manage.locator('[data-account-state="connected"]')).toHaveCount(2);
  await expect(manage.getByText("yo*******@example.com · Default")).toBeVisible();
  await expect(manage.getByText("yo*******@work.example")).toBeVisible();
  await expect(manage).not.toContainText("you@");
  await page.keyboard.press("Escape");
  await detail.getByRole("button", { name: "Uninstall" }).click();
  await page.getByRole("dialog", { name: "Uninstall Tailscale?" }).getByRole("button", { name: "Uninstall" }).click();
  await detail.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(manage.locator('[data-account-state="connected"]')).toHaveCount(0);
  await expect(manage.getByRole("button", { name: "Connect", exact: true })).toBeVisible();
});

test("shows Gmail access and confirms uninstall without removing Calendar", async ({ page }, info) => {
  const apps = await marketplace(page);
  await page.getByRole("button", { name: "View Gmail" }).click();
  await apps.getByRole("button", { name: "Connect Gmail", exact: true }).click();
  await expect(apps.locator("[data-google-remove]")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "View Google Calendar" }).click();
  await apps.getByRole("button", { name: "Connect Google Calendar", exact: true }).click();
  await page.getByRole("button", { name: "Use ana@example.com" }).click();
  await expect(apps.locator("[data-google-remove]")).toBeVisible();
  await page.keyboard.press("Escape");
  await apps.getByRole("button", { name: "View Gmail" }).click();
  const gmail = details(page, "Gmail");
  await expect(gmail.getByText("Tool permissions")).toHaveCount(0);
  await expect(gmail.getByText("Google account access", { exact: true })).toBeVisible();
  await gmail.getByRole("button", { name: "Uninstall", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Uninstall Gmail?" }).and(page.locator("dialog[open]"));
  await expect(confirmation.getByText(/Other Google apps and other computers keep their connections/)).toBeVisible();
  await confirmation.screenshot({ path: info.outputPath("uninstall-gmail.png") });
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(gmail.locator("[data-account-state=connected]")).toBeVisible();
  await gmail.getByRole("button", { name: "Uninstall", exact: true }).click();
  await confirmation.getByRole("button", { name: "Uninstall", exact: true }).click();
  await expect(gmail.getByRole("button", { name: "Connect Gmail" })).toBeVisible();
  await gmail.getByRole("button", { name: "Back to apps" }).click();
  await apps.getByRole("button", { name: "View Google Calendar" }).click();
  await expect(details(page, "Google Calendar").locator("[data-account-state=connected]")).toBeVisible();
});

async function browserApp(name: string) {
  if (name === "Vercel") {
    const sample = sampleClient();
    const preset = (await sample.overview()).presets.find(item => item.id === "vercel")!;
    const connector = await sample.add({ preset: preset.id, values: {} });
    return { preset, connector, consent: "https://vercel.com/oauth/authorize" };
  }
  const preset = {
    id: "canva", label: "Canva", category: "Design & media", description: "Edit designs",
    fields: [], cli: null, setup: "Sign in with Canva.", setupUrl: "https://www.canva.com/help/canva-mcp-server/",
  };
  const connector = {
    name: preset.id, preset: preset.id, enabled: true, status: "needs_sign_in", tools: [], toolCount: null,
    health: { checkedAt: null, latencyMs: null, toolErrors: [] }, error: null,
    server: { type: "http", url: "https://mcp.example/mcp", auth: { type: "oauth", hasClient: false, signedIn: false } },
  };
  return { preset, connector, consent: "https://signin.example/authorize" };
}

for (const name of ["Canva", "Vercel"]) test(`${name} opens sign-in once and keeps a single catalog entry when cancelled`, async ({ page }) => {
  const { preset, connector, consent } = await browserApp(name);
  const added: unknown[] = [];
  let login: null | { state: string; url: string } = null;
  const opened: string[] = [];
  await page.context().route(/^https:\/\/(signin\.example|vercel\.com)\//, route => {
    opened.push(route.request().url());
    return route.fulfill({ body: "Test sign-in" });
  });
  await page.route("**/v1/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/v1/google") return route.fulfill({ json: { configured: true, services: [], login: null } });
    if (path === "/v1/slack") return route.fulfill({ json: { workspaces: [] } });
    if (path === "/v1/connectors" && request.method() === "GET") {
      return route.fulfill({ json: { presets: [preset], connectors: added.length ? [{ ...connector, login }] : [] } });
    }
    if (path === "/v1/connectors") added.push(request.postDataJSON());
    else if (path === `/v1/connectors/${preset.id}/login`) login = { state: "pending", url: consent };
    else if (path === `/v1/connectors/${preset.id}/login/cancel`) login = null;
    else return route.fulfill({ status: 404 });
    return route.fulfill({ json: { connector: { ...connector, login } } });
  });
  await page.goto("/?demo&agentd");
  await expect(page.locator("#composer-input")).toBeVisible();
  await page.keyboard.press("Control+Shift+m");
  const row = page.getByRole("button", { name: `View ${name}` });
  await row.click();
  const detail = details(page, name);
  if (name === "Canva") await expect(detail.getByRole("link", { name: "www.canva.com" })).toHaveAttribute("href", preset.setupUrl);
  else await expect(detail.getByText(/choose which teams and projects/)).toBeVisible();
  await detail.getByRole("button", { name: "Connect", exact: true }).click();
  await expect.poll(() => opened).toEqual([consent]);
  expect(added).toEqual([{ preset: preset.id, values: {} }]);
  await expect(page.getByLabel("Access token")).toHaveCount(0);
  await expect(page.locator('a[href*="/account/settings/tokens"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open the sign-in page" })).toHaveCount(0);
  await expect(page.locator(".dialog-connector")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to apps" }).click();
  await expect(page.locator(`.item[data-app="${preset.id}"]`)).toHaveCount(1);
  expect(opened).toHaveLength(1);
});

test("Docker shows all eleven skills, installs in one click and can be removed", async ({ page }, info) => {
  await page.setViewportSize({ width: 1600, height: 980 });
  const dialog = await marketplace(page);
  const search = dialog.getByRole("combobox", { name: /^Search/ });
  await search.fill("docker-compose-patterns");
  await dialog.getByRole("option", { name: /Docker/ }).click();
  const docker = details(page, "Docker");
  await expect(docker.getByRole("heading", { name: "Skills 11" })).toBeVisible();
  await expect(docker.locator("[data-pack-skill]")).toHaveCount(11);
  await expect(docker.locator("[data-pack-skill]").first()).toContainText("docker-agent-config");
  await expect(docker.locator("[data-pack-skill]").last()).toContainText("docker-sandboxes-network-credentials");
  await expect(docker.getByText("docker-sandboxes-env", { exact: true })).toBeVisible();
  await info.attach("Docker", { body: await docker.screenshot(), contentType: "image/png" });
  await docker.getByText("Availability").scrollIntoViewIfNeeded();
  await expect(docker.getByRole("button", { name: "Add", exact: true })).toBeInViewport();
  for (const name of ["Capabilities", "11 skills", "Developer", "Developer tools", "Public"]) {
    await expect(docker.getByText(name, { exact: true })).toBeInViewport();
  }
  await expect(docker.getByRole("link", { name: "docker.com" })).toHaveAttribute("href", "https://docker.com/");
  await info.attach("Docker information", { body: await docker.screenshot(), contentType: "image/png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => docker.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.setViewportSize({ width: 1600, height: 980 });
  await docker.getByRole("button", { name: "Read docker-compose-patterns" }).click();
  await expect(docker.getByRole("region", { name: "Skill instructions" })).toContainText("docker-compose-patterns");
  await docker.getByRole("button", { name: "Add", exact: true }).click();
  await closed(page);
  await dialog.getByRole("button", { name: "Manage Docker" }).click();
  await expect(docker.getByText("Connected for all Bots.")).toBeVisible();
  await docker.getByRole("button", { name: "Uninstall", exact: true }).click();
  await page.getByRole("dialog", { name: "Uninstall Docker?" }).getByRole("button", { name: "Uninstall" }).click();
  await closed(page);
  await expect(dialog.locator('[data-pack="docker"]')).toBeVisible();
});

test("app permissions confirm grants, keep groups independent and fit narrow screens", async ({ page }, info) => {
  const apps = await marketplace(page);
  await page.getByRole("button", { name: "View Gmail" }).click();
  await apps.getByRole("button", { name: "Connect Gmail", exact: true }).click();
  await expect(apps.locator("[data-google-remove]")).toBeVisible();
  const gmail = details(page, "Gmail");
  const panel = gmail.locator(".app-permissions");
  const header = panel.locator(":scope > summary");
  const send = panel.getByRole("combobox", { name: "Send message" });
  await expect(send).toBeVisible();
  await header.click();
  await expect(send).toBeHidden();
  await header.click();
  await expect(send).toHaveValue("default");
  await send.selectOption("allow");
  const confirm = page.getByRole("dialog", { name: /Always allow for/ });
  await expect(confirm.getByRole("listitem")).toHaveText("Send message");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(send).toHaveValue("default");
  await send.selectOption("allow");
  await confirm.getByRole("button", { name: "Always allow" }).click();
  await expect(send).toHaveValue("allow");
  await panel.getByLabel("Set all Reads permissions").selectOption("deny");
  const deny = page.getByRole("dialog", { name: "Never allow for 2 actions?" });
  await expect(deny.getByRole("listitem")).toHaveCount(2);
  await expect(deny.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await deny.getByRole("button", { name: "Never allow" }).click();
  await expect(panel.locator('select[data-rule="deny"]')).toHaveCount(2);
  await header.click();
  await expect(header).toContainText("1 always allowed");
  await header.click();
  await expect(send).toHaveValue("allow");
  await expect(panel.getByRole("combobox", { name: "Create draft" })).toHaveValue("default");
  await header.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("permissions.png") });
  await page.setViewportSize({ width: 320, height: 740 });
  await send.scrollIntoViewIfNeeded();
  await expect.poll(() => panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.screenshot({ path: info.outputPath("narrow.png") });
  await send.selectOption("default");
  await expect(send).toHaveValue("default");
});

test("Cloudflare exposes its own actions in one inline detail page", async ({ page }) => {
  const apps = await marketplace(page, "light");
  await apps.getByRole("combobox", { name: /^Search/ }).fill("Cloudflare");
  await apps.getByRole("option", { name: "Cloudflare" }).click();
  const detail = details(page, "Cloudflare");
  await detail.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(detail.locator(".app-permissions")).toBeVisible();
  await expect(page.locator(".dialog-connector[open]")).toHaveCount(0);

  await expect(detail.getByText(/within the scope of your Cloudflare sign-in/)).toBeVisible();
  const mixed = detail.locator(".permission-group").filter({ hasText: "Writes & mixed" });
  await expect(mixed.getByRole("combobox", { name: "Execute" })).toBeVisible();
  await expect(detail.getByRole("combobox", { name: "Send message" })).toHaveCount(0);
  await mixed.getByRole("button", { name: /Writes/ }).click();
  await expect(mixed.locator("select[data-rule]")).toBeHidden();
});

test("a stale app permission is reported and reloaded without changing other servers", async ({ page }) => {
  const { preset, connector } = await browserApp("Canva");
  const action = { name: "mcp__canva__export", available: true, readOnly: false, rule: null, description: "Export a design" };
  const writes: unknown[] = [];
  await page.route("**/v1/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/v1/google") return route.fulfill({ json: { configured: true, services: [], login: null } });
    if (path === "/v1/slack") return route.fulfill({ json: { workspaces: [] } });
    if (path === "/v1/connectors") return route.fulfill({ json: { presets: [preset], connectors: [{ ...connector, status: "connected" }] } });
    if (path === "/v1/tools") return route.fulfill({ json: { tools: [
      { ...action, rule: writes.length ? "deny" : null },
      { ...action, name: "mcp__canva-extra__delete" },
      { ...action, name: "mcp__canva__archive", available: false },
    ] } });
    if (path === "/v1/permissions" && request.method() === "PUT") {
      writes.push(request.postDataJSON());
      return route.fulfill({ status: 409, json: { error: "The action changed." } });
    }
    if (path === "/v1/permissions") return route.fulfill({ json: { groups: {}, mode: "auto" } });
    return route.fulfill({ status: 404 });
  });
  await page.goto("/?demo&agentd");
  await expect(page.locator("#composer-input")).toBeVisible();
  await page.keyboard.press("Control+Shift+m");
  await page.getByRole("button", { name: "Manage Canva" }).click();
  const panel = details(page, "Canva").locator(".app-permissions");

  const actionMenu = panel.locator("select[data-rule]");
  await expect(actionMenu).toHaveCount(1);
  await actionMenu.selectOption("deny");
  await expect(panel.getByRole("alert")).toContainText("The action changed.");
  await expect(actionMenu).toHaveValue("deny");
  await expect(actionMenu).toBeDisabled();
  await panel.getByRole("button", { name: "Reload" }).click();
  await expect(actionMenu).toHaveValue("deny");
  expect(writes).toEqual([{ actions: [{ name: action.name, readOnly: false, previous: null }], rule: "deny" }]);
});

for (const width of [320, 801]) test(`templates stay separate and searchable at ${width}px`, async ({page}) => {
  await page.setViewportSize({width, height: 800});
  const apps = await marketplace(page);
  const count = await apps.locator("#total span").innerText();
  if (width <= 800) await apps.locator("#menu").click();
  const templates = apps.locator('h2 + [data-nav="Bot templates"]:visible');
  await expect(templates).toContainText("2");
  await templates.click();
  await apps.locator("#sort").selectOption("Name A–Z");
  await apps.getByRole("button", {name:"Cards", exact:true}).click();
  await expect(apps.locator(".item").first()).toContainText("Code reviewer");
  const search = apps.locator("input[type=search]");
  await search.fill("drafts");
  await search.press("Enter");
  await expect(page.getByRole("dialog",{name:"Copy editor"})).toContainText("Preserve facts");
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await search.fill("gmail");
  await apps.locator("#broaden").click();
  await expect(search).toHaveValue("gmail");
  await expect(apps.locator(".item[data-app=gmail]")).toBeVisible();
  await search.fill("developer tools");
  await expect(apps.locator(".item").first()).toHaveAttribute("data-app", /.+/);
  await expect(apps.locator(".item").last()).toContainText("Bot template");
  await apps.locator("#filter").selectOption("Available");
  await expect(apps.locator("[data-template]")).toHaveCount(0);
  await search.clear();
  await apps.locator("#filter").selectOption("All apps");
  await expect(apps.locator("#total span")).toHaveText(count);
});

test("Calendar saves exceptions and keeps a saved preference under a write block", async ({page}) => {
  const apps = await marketplace(page);
  const calendar = apps.locator(".item[data-app=calendar]");
  await calendar.click();
  const panel = details(page, "Google Calendar");
  await panel.getByRole("button",{name:"Connect Google Calendar"}).click();
  const remove = panel.getByLabel("Delete event", {exact:true});
  await remove.selectOption("deny");
  await expect(remove).toHaveValue("deny");
  const all = panel.getByLabel("Set all Reads permissions");
  await all.selectOption("deny");
  await page.getByRole("button",{name:"Cancel",exact:true}).click();
  await expect(panel.getByLabel("List events",{exact:true})).toHaveValue("default");
  await all.selectOption("deny");
  await page.getByRole("button",{name:"Never allow",exact:true}).click();
  await expect(panel.getByLabel("List events",{exact:true})).toHaveValue("deny");
  await page.keyboard.press("Escape");
  await expect(calendar).toBeFocused();
  await calendar.click();
  await expect(remove).toHaveValue("deny");
  await page.keyboard.press("Escape");
  await page.evaluate(async () => {
    const path = "/src/components/dialogs/rules-client.ts";
    const {client} = await import(path);
    const tools = await client.list();
    const action = tools.find((tool: {name:string})=>tool.name.endsWith("__delete_event"));
    const group = action.name.split("__").slice(0,2).join("__") + ":writes";
    const settings = await client.getPermissions();
    await client.setPermissions({...settings,groups:{...settings.groups,[group]:"deny"}});
  });
  await calendar.click();
  await expect(remove).toBeDisabled();
  await expect(remove).toHaveValue("deny");
  await expect(panel.getByText(/Writes blocked in Settings/)).toBeVisible();
});


test("an empty Skills search can broaden without losing the query", async ({ page }) => {
  const apps = await marketplace(page);
  await selectSkills(page);
  const search = apps.getByRole("combobox", { name: "Search skills" });
  await search.fill("gmail");
  await apps.getByRole("button", { name: "Search marketplace", exact: true }).click();
  await expect(apps.locator("input[type=search]")).toHaveValue("gmail");
  await expect(apps.locator(".item[data-app=gmail]")).toBeVisible();
});

test("Settings opens the Skills page in Apps and keeps its place on return", async ({ page }) => {
  await page.goto("/?demo&theme=dark");
  await expect(page.locator("#composer-input")).toBeVisible();
  await page.keyboard.press("Control+,");
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.locator('[data-page="providers"]').click();
  await expect(settings.getByRole("textbox", { name: "Search providers" })).toBeVisible();
  await settings.locator('[data-action="skills"]').click();
  const apps = page.getByRole("dialog", { name: "Apps", exact: true });
  await expect(apps.locator('aside [data-nav="Skills"]')).toHaveAttribute("aria-current", "page");
  await expect(apps.locator('[data-item="own:weekly-report"]')).toBeVisible();
  await apps.getByRole("button", { name: "Back to Settings" }).click();
  await expect(apps).toHaveCount(0);
  await expect(settings.getByRole("textbox", { name: "Search providers" })).toBeVisible();
});
