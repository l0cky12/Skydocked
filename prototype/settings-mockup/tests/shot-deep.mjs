// Saves a picture of every deeper page and every form. Usage: node tests/shot-deep.mjs OUT [light|dark] [width]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../node_modules/", import.meta.url)), { chromium } = require("playwright-core");
const [out, theme = "light", width = "1440"] = process.argv.slice(2), file = new URL("../skydocked-settings.html", import.meta.url).href;
// page, what to open (button labels in order), facts
const STEPS = {
  "account-sync": ["account", ["Same settings on every device"]], "account-conflict": ["account", ["sam@example.com:way"], { sync: "conflict" }], "account-signin": ["account", [], { cloud: "out" }], "account-reset": ["account", ["Start over"]], "account-cert": ["account", ["Add certificate"]],
  "providers-openai": ["providers", ["Anthropic"]], "providers-fail": ["providers", ["OpenAI"], { provider: "failing" }], "providers-new": ["providers", ["Gemini"]], "providers-agent": ["providers", ["Add your own agent"]], "providers-goose": ["providers", ["Goose"]],
  "voice-models": ["voice", ["Change the speech model"]], "voice-voices": ["voice", ["Change the voice"]], "voice-clean": ["voice", ["Clean up transcripts"]],
  "boxes-open": ["boxes", ["Studio"]], "boxes-connect": ["boxes", ["Connect to Studio"]], "boxes-new": ["boxes", ["Create computer"]], "boxes-host": ["boxes", ["Add host"]], "boxes-move": ["boxes", ["Pip"]], "boxes-rent": ["boxes", ["Create box on Hetzner"]],
  "permissions-edit": ["permissions", ["Edit"]], "permissions-run": ["permissions", ["Run everything"]],
  "vault-item": ["vault", ["Corner Grocer"]], "vault-add": ["vault", ["Add item"]], "vault-login": ["vault", ["Add website login"]], "vault-import": ["vault", ["Import"]], "vault-key": ["vault", ["Add a key for Stripe"]], "vault-backup": ["vault", ["Back up"]], "vault-home": ["vault", [], { where: "home", vault: "locked" }],
  "memory-add": ["memory", ["Add a fact"]], "memory-twins": ["memory", ["Find duplicates"]], "memory-pick": ["memory", ["Select"]], "usage-limit": ["usage", ["Change"]], "usage-day": ["usage", ["Tuesday"]], "general-bug": ["general", ["Report a bug"]], "general-keys": ["general", ["Change the keyboard shortcut"]], "skills-new": ["skills", ["New skill"]],
  "account-sync-on": ["account", ["Same settings on every device"], { sync: "on" }], "providers-account": ["providers", ["Anthropic", "Personal"]], "providers-key": ["providers", ["Gemini", "Add API key"]], "boxes-broken": ["boxes", ["Studio"], { boxes: "broken" }], "boxes-existing": ["boxes", ["Pip", "Use an existing computer"]], "boxes-detach": ["boxes", ["Detach"]], "voice-key": ["voice", ["Change the voice", "Add key"]], "vault-card": ["vault", ["Visa ending in 4242"]], "vault-token": ["vault", ["GITHUB_TOKEN"]], "vault-drop": ["vault", ["Delete"]], "vault-lock": ["vault", ["Lock Vault"]], "skills-open": ["skills", ["Spreadsheets"]],
};
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" }), jobs = Object.entries(STEPS);
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => {
  for (let job; (job = jobs.shift()); ) {
    const [name, [id, clicks, facts = {}]] = job, page = await browser.newPage({ viewport: { width: +width, height: 900 } });
    page.on("pageerror", (e) => console.log("ERROR", name, e.message));
    await page.goto(file); await page.evaluate(([id, theme, facts]) => window.mock.show(id, theme, facts), [id, theme, facts]);
    for (const label of clicks) {
      const ok = await page.evaluate((label) => { const all = [...document.querySelectorAll("#paper button")], text = (b) => b.getAttribute("aria-label") ?? b.querySelector("b")?.firstChild?.data?.trim() ?? b.textContent.trim(), [l, way] = label.split(":"); const b = all.find((b) => (!way || b.matches(".way")) && text(b) === l) ?? all.find((b) => (!way || b.matches(".way")) && text(b).startsWith(l)); b?.click(); return !!b; }, label);
      if (!ok) console.log("NO BUTTON", name, label);
    }
    const high = await page.evaluate(() => { const p = document.querySelector("#paper"); return p.scrollHeight - p.clientHeight; });
    await page.setViewportSize({ width: +width, height: 900 + high }); await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${name}.png` }); await page.close();
  }
}));
await browser.close();
