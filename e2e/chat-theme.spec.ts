import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expandDetails, openApp } from "./helpers";

const THEMES = ["dark", "light"] as const;
const QUICK = { palette: [680, 420], panel: [400, 680], card: [380, 460], strip: [920, 220] } as const;

const background = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor);

/** Contrast of a border, or of the focus ring, with the fill next to it. */
const edgeContrast = (page: Page, selector: string, ring?: string) =>
  page.locator(selector).evaluate((el, ring) => {
    const light = (color: string) => {
      const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map((part) => Number(part) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
    };
    const { borderLeftColor, backgroundColor } = getComputedStyle(el);
    const line = ring ? getComputedStyle(el.querySelector(ring)!).outlineColor : borderLeftColor;
    const [edge, fill] = [light(line), light(backgroundColor)];
    return Math.max(edge, fill) / Math.min(edge, fill);
  }, ring);

/** The chat used to have its own blue greys. Saturated colors, such as an app icon or an accent, are not surfaces. */
const coolSurfaces = (page: Page) =>
  page.evaluate(() => {
    const found = new Set<string>();
    for (const el of document.querySelectorAll("#chat, #chat *, .menu, .menu *")) {
      if (el.closest(".avatar, svg, .app-icon") || !el.getClientRects().length) continue;
      const style = getComputedStyle(el);
      const colors = { background: style.backgroundColor, text: style.color, border: parseFloat(style.borderTopWidth) ? style.borderTopColor : "" };
      for (const [part, color] of Object.entries(colors)) {
        const [r = 0, g = 0, b = 0, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
        if (alpha > 0 && b - r > 8 && b - r < 80 && g >= r && b > g) found.add(`${el.className || el.tagName} ${part} ${color}`);
      }
    }
    return [...found];
  });

async function expectNoAxeFaults(page: Page, scope: string) {
  /* A card that still fades in has less contrast than it ends with. */
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((each) => each.playState === "running" && each.effect?.getComputedTiming().iterations !== Infinity).length)).toBe(0);
  const { violations } = await new AxeBuilder({ page }).include(scope).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.flatMap(({ id, nodes }) => nodes.map((node) => `${id} ${node.target.join(" ")} ${node.any[0]?.message ?? ""}`))).toEqual([]);
}

async function openRoom(page: Page, theme: string) {
  const members = ["Weather", "Research"].map((name) => ({ id: name, name, sessionId: name, status: "idle" }));
  const messages = [
    { id: "one", kind: "user", text: "@Weather will it rain?" },
    { id: "two", kind: "agent", text: "Dry until **four**, then `rain`.", authorName: "Weather", authorId: "Weather", requestId: "one" },
    { id: "three", kind: "agent", text: "| Day | Rain |\n| --- | --- |\n| Monday | 20% |", authorName: "Research", authorId: "Research", requestId: "one" },
  ];
  const room = { id: "morning", title: "Morning", members, lastMessage: null, approvals: [], subagents: [] };
  await page.route("**/v1/rooms", (route) => route.fulfill({ json: { rooms: [room] } }));
  await page.route("**/v1/rooms/morning", (route) => route.fulfill({ json: { room: { ...room, messages } } }));
  await openApp(page, `/?demo&agentd&theme=${theme}`);
  await page.locator('[data-room="morning"]').click();
  await expect(page.locator(".room-pane .bubble").last()).toBeVisible();
}

/** Opens the Quick Chat window with a stand-in for the desktop shell. `talking` replays one finished turn. */
async function openQuickChat(page: Page, layout: keyof typeof QUICK, theme: string, talking: boolean) {
  await page.addInitScript((talking) => {
    const callbacks = new Map<number, (value: unknown) => void>();
    const at = "2026-11-01T09:00:00.000Z";
    const answers: Record<string, (args: { updates: { id: number } }) => unknown> = {
      chat_reminders: () => ({ items: [] }),
      claim_reminders: () => ({ bots: [] }),
      home_status: () => ({ kind: "local" }),
      load_documents: () => ({}),
      provider_overview: () => ({
        configured: { provider: "fake", model: null, effort: null },
        cli: [{ provider: "claude-cli", name: "Claude Code", path: "/bin/claude", version: "2.1.0", problem: null, signedIn: true, login: null, methods: ["browser"], install: { command: "install claude", run: null }, models: [{ id: "opus", name: "Opus", efforts: ["low"], defaultEffort: null }] }],
      }),
      desktop_status: () => ({ agentd: { state: "connected", url: "http://127.0.0.1" }, shortcut: { state: "off" }, trayShown: false, notifications: null, hyprland: null, openAtLogin: false }),
      follow: ({ updates }) => {
        const send = callbacks.get(updates.id);
        send?.({ index: 0, message: { kind: "opening", lastSeq: talking ? 1 : 0 } });
        if (talking) send?.({ index: 1, message: { kind: "events", events: [{ seq: 1, at, kind: "turn_started", turnId: "one", text: "Hello there" }] } });
        return null;
      },
    };
    Object.assign(window, {
      isTauri: true,
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: "main" } },
        transformCallback: (run: (value: unknown) => void) => callbacks.set(callbacks.size + 1, run).size,
        unregisterCallback() {},
        invoke: async (command: string, args: never) => answers[command]?.(args) ?? null,
      },
    });
  }, talking);
  const [width, height] = QUICK[layout];
  await page.setViewportSize({ width, height });
  await page.goto(`/?theme=${theme}&quick=${layout}`);
  await expect(page.locator(`.quick.is-${layout}`)).toBeVisible();
}

for (const theme of THEMES) {
  test.describe(`chat look, ${theme}`, () => {
    for (const bot of ["marlow", "tally", "sprocket"]) {
      test(`${bot}'s chat has the colors of the sidebar`, async ({ page }) => {
        await openApp(page, `/?demo&theme=${theme}&bot=${bot}`);
        await expect(page.locator(".bot-chat .msg").last()).toBeVisible();
        expect(await background(page, "#composer")).toBe(await background(page, "#sidebar"));
        expect(await coolSurfaces(page)).toEqual([]);
        await expectNoAxeFaults(page, "#chat");
      });
    }

    for (const accent of ["Bot color", "Blue"]) {
      test(`my messages and the Voice and Send buttons have the accent, ${accent}`, async ({ page }) => {
        await openApp(page, `/?demo&theme=${theme}&bot=sprocket`);
        await page.evaluate((accent) => {
          const { Skydocked } = window as unknown as { Skydocked: { state: { prefs: object }; set(patch: object): void } };
          Skydocked.set({ prefs: { ...Skydocked.state.prefs, accent } });
        }, accent);
        const fill = accent === "Blue" ? "rgb(15, 96, 204)" : "rgb(192, 76, 10)";
        await expect(page.locator(".from-user .bubble").first()).toHaveCSS("background-color", fill);
        await expect(page.locator(".from-bot .bubble").first()).toHaveCSS("background-color", await background(page, "#sidebar"));
        await expect(page.locator(".voice-button")).toHaveCSS("background-color", fill);
        await page.locator("#composer-input").fill("Hello");
        await expect(page.locator(".send-button")).toHaveCSS("background-color", fill);
      });
    }

    test("a reply bar joins the message box only when it touches it", async ({ page }) => {
      await openApp(page, `/?demo&theme=${theme}`);
      const composer = page.locator("#composer");
      await composer.locator("textarea").focus();
      expect(await edgeContrast(page, "#composer")).toBeGreaterThan(3);
      await page.locator(".msg").last().hover();
      await page.locator('.msg [data-action="reply"]').last().click();
      await expect(composer).toHaveCSS("border-top-left-radius", "0px");
      expect(await edgeContrast(page, "#reply-bar")).toBeGreaterThan(3);
      await composer.evaluate((el) => el.before(document.createElement("p")));
      await expect(composer).toHaveCSS("border-top-left-radius", "20px");
      await expect(page.locator("#reply-bar")).toHaveCSS("border-bottom-left-radius", "20px");
    });

    test("a draft that waits for you is stone", async ({ page }) => {
      await openApp(page, `/?demo&theme=${theme}&bot=pip`);
      expect(await background(page, ".card.draft")).toBe(await background(page, "#sidebar"));
      await expectNoAxeFaults(page, ".card.draft");
    });

    test("code, links, quotes and tables stay readable in every bubble", async ({ page }) => {
      await openApp(page, `/?demo&theme=${theme}&bot=sprocket`);
      await page.evaluate(() => {
        const { Skydocked } = window as unknown as { Skydocked: { state: { selected: string }; data: { conversations: Record<string, unknown> } } };
        const md = "Run `npm test`, see https://example.com/a and [the guide](https://example.com/b)\n\n> Quoted\n\n```js\n// note\nconst a = call(1, 'two');\n```\n\n| Day | Rain |\n| --- | --- |\n| Monday | 20% |\n\n- [x] Done\n- [ ] Open";
        const messages = ["user", "bot"].flatMap((from) => [md, "https://youtu.be/dQw4w9WgXcQ"].map((md, i) => ({ id: from + i, kind: "text", from, md })));
        Skydocked.data.conversations = { ...Skydocked.data.conversations, [Skydocked.state.selected]: messages };
      });
      for (const from of ["user", "bot"]) {
        await expect(page.locator(`.from-${from} .code`)).toBeVisible();
        await expectNoAxeFaults(page, `.from-${from} .bubble`);
        await page.locator(`.from-${from} a.cite`).first().hover();
        await expectNoAxeFaults(page, `.from-${from} .bubble`);
        await page.keyboard.press("Tab");
        await page.locator(`.from-${from} a.cite`).first().focus();
        await expect(page.locator(`.from-${from} a.cite`).first()).toHaveCSS("outline", /^2px solid /);
        expect(await edgeContrast(page, `.from-${from} .bubble:has(.cite)`, "a.cite")).toBeGreaterThan(3);
      }
    });

    test("a picked answer that the Bot recommends stays readable", async ({ page }) => {
      await openApp(page, `/?demo&theme=${theme}`);
      await page.evaluate(() => {
        const { Skydocked } = window as unknown as { Skydocked: { state: { selected: string }; data: { conversations: Record<string, unknown> } } };
        const options = [{ id: "a", label: "Harbor Hall", style: "primary" }, { id: "b", label: "The Glasshouse" }, { id: "c", label: "Cancel it", style: "danger" }];
        const card = { callId: "q", questions: [{ id: "one", prompt: "Which halls?", options, select: "multiple" }], settlement: null };
        const question = { id: "q:q1", kind: "question", title: "Which halls?", options: options.map(({ label }) => label), state: "open", card };
        Skydocked.data.conversations = { ...Skydocked.data.conversations, [Skydocked.state.selected]: [question] };
      });
      await expectNoAxeFaults(page, ".question-card");
      await page.locator('[data-option="a"]').click();
      await page.locator('[data-option="c"]').click();
      await expect(page.locator('[data-option="a"]')).toHaveAttribute("aria-checked", "true");
      await expectNoAxeFaults(page, ".question-card");
    });

    test("routine setup has the colors of the chat", async ({ page }) => {
      await openApp(page, `/?demo&theme=${theme}`);
      await expandDetails(page, "More details");
      await page.getByRole("button", { name: "Create a routine", exact: true }).click();
      await page.locator("#composer-input").press("End");
      await page.locator("#composer-input").pressSequentially(" to check the weather for me every day");
      await page.locator("#composer-input").press("Enter");
      await expect(page.getByRole("region", { name: "Routine setup" })).toBeVisible();
      expect(await coolSurfaces(page)).toEqual([]);
      await expectNoAxeFaults(page, "#chat");
    });

    test("a room has the colors of the sidebar", async ({ page }) => {
      await openRoom(page, theme);
      const stone = await background(page, "#sidebar");
      expect(await background(page, "#composer")).toBe(stone);
      expect(await background(page, ".bubble >> nth=1")).toBe(stone);
      expect(await coolSurfaces(page)).toEqual([]);
      await expectNoAxeFaults(page, "#chat");
    });

    test("the menus of the message box have the colors of the chat", async ({ page }) => {
      await openApp(page, `/?demo&theme=${theme}`);
      await page.locator('[data-action="model-picker"]').click();
      await expect(page.locator(".picker-menu")).toBeVisible();
      await expectNoAxeFaults(page, ".picker-menu");
      expect(await coolSurfaces(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await page.locator('[data-action="composer-menu"]').click();
      await expect(page.locator(".menu")).toBeVisible();
      await expectNoAxeFaults(page, ".menu");
      expect(await coolSurfaces(page)).toEqual([]);
    });

    for (const layout of Object.keys(QUICK) as (keyof typeof QUICK)[]) {
      test(`Quick Chat ${layout} has the colors of the sidebar`, async ({ page }) => {
        await openApp(page, `/?demo&theme=${theme}`);
        const stone = await background(page, "#sidebar");
        const paper = await background(page, "#chat");
        await openQuickChat(page, layout, theme, true);
        if (layout === "palette") {
          expect(await background(page, ".palette-field")).toBe(stone);
          await page.locator("#composer-input").fill("And again");
          await page.locator("#composer-input").press("Enter");
        } else expect(await background(page, "#composer")).toBe(stone);
        expect(await background(page, "#chat")).toBe(paper);
        await expect(page.locator(".bubble", { hasText: "Hello there" })).toBeVisible();
        await expect(page.locator(".status-label")).toBeVisible();
        expect(await coolSurfaces(page)).toEqual([]);
        await expectNoAxeFaults(page, "#chat");
      });
    }
  });
}
