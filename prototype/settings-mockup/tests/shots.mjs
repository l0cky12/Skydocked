// Saves a picture of every page. Usage: node tests/shots.mjs OUT [light|dark|both] [page,page] [width] [facts as JSON]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../node_modules/", import.meta.url)), { chromium } = require("playwright-core");
const [out, themes = "both", only, width = "1440", facts = "{}"] = process.argv.slice(2), file = new URL("../skydocked-settings.html", import.meta.url).href;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" }), all = "general,account,providers,voice,boxes,permissions,vault,memory,usage,skills".split(",");
await Promise.all((themes === "both" ? ["light", "dark"] : [themes]).map(async (theme) => {
  const page = await browser.newPage({ viewport: { width: +width, height: +width < 700 ? 844 : 950 } });
  page.on("pageerror", (e) => console.log("ERROR", theme, e.message));
  await page.goto(file);
  for (const id of only ? only.split(",") : all) {
    await page.evaluate(([id, theme, facts]) => window.mock.show(id, theme, facts), [id, theme, JSON.parse(facts)]);
    const high = await page.evaluate(() => { const p = document.querySelector("#paper"); return p.scrollHeight - p.clientHeight; });
    await page.setViewportSize({ width: +width, height: (+width < 700 ? 844 : 950) + high });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${id}-${theme}.png` });
    await page.setViewportSize({ width: +width, height: +width < 700 ? 844 : 950 });
  }
}));
await browser.close();
