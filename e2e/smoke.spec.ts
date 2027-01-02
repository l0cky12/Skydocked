import { expect, test } from "@playwright/test";
import { openApp, openOnboarding, SAMPLE_BOT, sendChat, waitForBotReply } from "./helpers";

test.describe("Skydocked smoke", () => {
  test("loads the sample conversation and composer", async ({ page }) => {
    await openApp(page);
    await expect(page).toHaveTitle("Skydocked");
    await expect(page.locator("#identity")).toContainText(SAMPLE_BOT);
    await expect(page.locator("#composer-input")).toHaveAttribute("placeholder", `Message ${SAMPLE_BOT}`);
    await expect(page.locator(".msg-note")).toHaveText("Simulated conversation. No model is connected.");
    await expect(page.locator("#sidebar [data-bot]")).toHaveCount(8);
    await expect(page.locator('[data-action="model-picker"]')).toBeVisible();
  });

  test("walks through onboarding and reaches the chat", async ({ page }) => {
    await openOnboarding(page);
    const wizard = page.getByRole("dialog", { name: "Set up Skydocked" });
    await expect(wizard.getByRole("heading", { name: "Welcome to Skydocked" })).toBeVisible();
    await expect(wizard.getByRole("button", { name: "Try the offline demo" })).toBeVisible();
    await wizard.getByRole("textbox", { name: "Your name" }).fill("Sam");
    await wizard.getByRole("button", { name: "Continue" }).click();
    await expect(wizard.getByRole("heading", { name: "Sam" })).toBeVisible();
    await expect(wizard.locator(".onboarding-status")).toContainText("This preview simulates the answers. No model is connected.");
    await wizard.getByRole("button", { name: "Set up later" }).click();
    await expect(wizard).toHaveCount(0);
    await expect(page.locator("#composer-input")).toBeVisible();
    await expect(page.locator("#composer-input")).toBeFocused();
  });

  test("sends a chat message and renders the mock reply", async ({ page }) => {
    await openApp(page);
    const message = "Hello from Playwright";
    await sendChat(page, message);
    await expect(page.locator(".msg.from-user .bubble", { hasText: message })).toBeVisible();
    await expect(page.locator("#status .status-label")).toHaveText("Thinking");
    await waitForBotReply(page, message);
    const reply = page.locator(".msg.from-bot .bubble").last();
    await expect(reply).toBeVisible();
    await expect(reply).not.toHaveText("");
    await expect(page.locator("#composer-input")).toHaveValue("");
  });

  test("sends a chat message with the Send button", async ({ page }) => {
    await openApp(page);
    const message = "Hello from Playwright";
    const input = page.locator("#composer-input");
    await input.fill(message);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await waitForBotReply(page, message);
    await expect(input).toHaveValue("");
  });

  test("switches models from the chat bar picker", async ({ page }) => {
    await openApp(page);
    const trigger = page.locator('[data-action="model-picker"]');
    await expect(trigger).toHaveAttribute("aria-label", /^Model: /);
    await expect(trigger).not.toHaveAttribute("aria-label", /Sonnet/);
    await trigger.click();
    const picker = page.getByRole("dialog", { name: "Choose a model" });
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("textbox", { name: "Search models" })).toBeVisible();
    await picker.locator('.picker-model[data-model="claude-cli:claude-sonnet-5-6"]').click();
    await expect(trigger).toContainText("Sonnet");
    await expect(trigger).toHaveAttribute("aria-label", /Model: Sonnet/);
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(trigger).toContainText("Sonnet");
  });

  test("opens Settings and shows provider controls", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("Control+,");
    const settings = page.getByRole("dialog", { name: "Settings" });
    await expect(settings).toBeVisible();
    await expect(settings.getByRole("heading", { name: "General" })).toBeVisible();
    await expect(settings.locator('[data-pick="theme"]')).toBeVisible();
    await settings.locator('.settings-nav [data-page="providers"]').click();
    await expect(settings.getByRole("heading", { name: "Providers", exact: true })).toBeVisible();
    const list = settings.locator(".settings-page");
    const back = settings.getByRole("button", { name: "Back to Providers" });
    const anthropic = settings.locator('[data-provider="anthropic"]');
    await expect(anthropic).toContainText("2 accounts, 5 models");
    await expect(settings.locator('[data-provider="openai"]')).toContainText("ChatGPT Plus, $20 a month, or an API key");
    await expect(settings.locator('[data-provider="github-copilot"]')).toContainText("Not connected");
    await anthropic.click();
    await expect(anthropic).toHaveCount(0);
    await expect(settings.getByRole("heading", { name: "Anthropic", exact: true })).toBeFocused();
    await settings.getByRole("button", { name: /^Saved key/, expanded: false }).click();
    await expect(settings.getByText("The key is saved and encrypted on the computer that runs Skydocked’s service.")).toBeVisible();
    await expect(settings.getByRole("button", { name: "Test connection" })).toBeVisible();
    await settings.getByRole("button", { name: "Add API key" }).click();
    await expect(settings.getByLabel("Account name")).toBeFocused();
    await settings.getByLabel("Anthropic API key", { exact: true }).fill("sample-key-for-preview");
    await settings.getByRole("button", { name: "Verify and save" }).click();
    const second = settings.getByRole("button", { name: /^Account 2/ });
    await expect(second).toContainText("Key saved");
    await second.click();
    await settings.getByRole("button", { name: "Set default: Account 2" }).click();
    await expect(second).toBeFocused();
    await expect(second).toContainText("Default");
    await settings.getByRole("button", { name: /^Saved key/ }).click();
    await expect(settings.getByRole("button", { name: "Set default: Saved key" })).toBeVisible();
    await back.click();
    await expect(anthropic).toContainText("3 accounts");
    await expect(anthropic).toBeFocused();
    await expect(settings.getByText("Account 2")).toHaveCount(0);
    await anthropic.press("Enter");
    await expect(second).toContainText("Default");
    await back.click();
    await settings.getByRole("button", { name: /^Show all/ }).click();
    const position = await list.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    expect(position).toBeGreaterThan(0);
    await settings.locator('[data-provider="zai"]').click({ position: { x: 20, y: 10 } });
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
    await back.click();
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(position);
  });
  test("finds a provider, signs in with one click and adds an agent", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("Control+,");
    const settings = page.getByRole("dialog", { name: "Settings" });
    await settings.locator('.settings-nav [data-page="providers"]').click();
    const search = settings.getByLabel("Search providers");
    const rows = settings.locator("[data-provider]");
    const back = settings.getByRole("button", { name: "Back to Providers" });
    const groq = settings.locator('[data-provider="groq"]');
    await expect(groq).toHaveCount(0);
    await settings.getByRole("button", { name: /^Show all/ }).click();
    await expect(groq).toContainText("API key");
    await search.fill("chatgpt");
    await expect(rows).toHaveCount(1);
    await rows.click();
    await expect(settings.getByRole("button", { name: "Add API key" })).toBeVisible();
    await settings.getByRole("button", { name: "Sign in: Codex" }).click();
    await expect(settings.getByRole("link", { name: "Open sign-in page" })).toBeVisible();
    await expect(settings.getByLabel("Account name")).toHaveCount(0);
    await back.click();
    await expect(settings.locator('[data-provider="openai"]')).toContainText("Signing in");

    await search.fill("openrouter");
    await settings.getByRole("button", { name: /^OpenRouter/ }).click();
    await expect(settings.getByRole("button", { name: "Add API key" })).toBeVisible();
    await expect(settings.getByRole("button", { name: /^Sign in/ })).toHaveCount(0);
    await back.click();

    await search.fill("no such provider");
    await expect(settings.getByText("No matching providers")).toBeVisible();
    await settings.getByRole("button", { name: "Add your own agent" }).click();
    await settings.getByLabel("Name", { exact: true }).fill("Test agent");
    await settings.getByLabel("Command", { exact: true }).fill("test-agent@1.0.0");
    await settings.getByRole("checkbox", { name: /^I trust/ }).check();
    await settings.getByRole("button", { name: "Add agent" }).click();
    await expect(settings.getByRole("heading", { name: "Test agent" })).toBeVisible();
    await settings.getByRole("button", { name: "Remove this agent" }).click();
    await settings.getByRole("button", { name: "Remove agent" }).click();
    await search.fill("test agent");
    await expect(settings.getByText("No matching providers")).toBeVisible();
  });
});
