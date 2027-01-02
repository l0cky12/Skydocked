// Checks the finished mock-up in headless Chrome. Usage: node tests/check.mjs [check,check] [--break name]
// list (with words), press, search, keys, layout, axe. Every run also fails on a console error.
// PAGES=general,voice walks and compares only those pages, so that the long list check can run in parts.
// --break puts a fault into a copy of the mock-up, to prove that the check can fail. `tests/prove.sh` does this for each check.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { chromium, explore, pressAll, STATES } from "./explore.mjs";
import { BREAKS } from "./breaks.mjs";
const require = createRequire(new URL("../../node_modules/", import.meta.url)), axePath = require.resolve("axe-core/axe.min.js");
const args = process.argv.slice(2), at = args.indexOf("--break"), broken = at >= 0 ? args.splice(at, 2)[1] : null, only = args[0]?.split(","), on = (name) => !only || only.includes(name);
let file = new URL("../skydocked-settings.html", import.meta.url).href;
if (broken) { const html = readFileSync(new URL(file), "utf8"), [from, to] = BREAKS[broken]; if (!html.includes(from)) throw Error(`The fault "${broken}" found nothing to change`); const copy = `${tmpdir()}/skydocked-broken-${broken}.html`; writeFileSync(copy, html.replaceAll(from, to)); file = `file://${copy}`; }
const IDS = Object.keys(STATES), THEMES = ["light", "dark"], results = {}, t0 = Date.now();
const fail = (check, text) => (results[check] ??= []).push(text), begin = (check) => (results[check] ??= []);
const norm = (t) => t.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}€$%]+/gu, " ").trim();

const browser = await chromium.launch({ channel: "chrome" });
const open = async (view = {}) => { const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", ...view })).newPage(); begin("console"); page.on("pageerror", (e) => fail("console", `${page.name ?? ""} ${e.message}`)); page.on("console", (m) => m.type() === "error" && fail("console", `${page.name ?? ""} ${m.text()}`)); await page.goto(file); return page; };
const show = async (page, id, theme, facts, click) => { await showTop(page, id, theme, facts); if (click) await page.evaluate(async (f) => { document.querySelector(`#paper [data-f="${CSS.escape(f)}"]`)?.click(); await new Promise(requestAnimationFrame); }, click); page.name += click ? ` ${click}` : ""; };
const showTop = (page, id, theme, facts) => { page.name = `${id} ${theme} ${JSON.stringify(facts)}`; return page.evaluate(async ([id, theme, facts, all]) => { window.F0 ??= structuredClone(mock.facts); mock.show(id, theme, { ...window.F0, ...facts }); await document.fonts.ready; await new Promise(requestAnimationFrame); }, [id, theme, facts]); };
const spread = async (jobs, tabs, view, run) => { const left = [...jobs]; await Promise.all(Array.from({ length: tabs }, async () => { const page = await open(view); for (let j; (j = left.shift()); ) await run(page, j); await page.context().close(); })); };

// Every setting of the old app has its place, and every control does something.
async function listAndPress() {
  const r = await explore(file, { workers: +(process.env.TABS ?? 9), ...(only?.includes("routes") ? { pages: [] } : process.env.PAGES ? { pages: process.env.PAGES.split(",") } : {}) }); begin("console"); for (const e of new Set(r.errors)) fail("console", e);
  if (on("list") || only?.includes("routes")) {
    begin("list"); const list = JSON.parse(readFileSync(new URL("../list/settings.json", import.meta.url), "utf8")), seen = Object.fromEntries(Object.entries(r.corpus).map(([k, v]) => [k, v.map(norm).join(" | ")]));
    // A message that two clicks do not reach has its own route: the state of the mock-up, and the steps in it.
    const hard = list.filter((e) => e.now?.steps !== undefined), texts = new Map(); await Promise.all(r.tabs.map(async (page) => {
      for (let e; (e = hard.shift()); ) texts.set(e.id, await page.evaluate(async ([to, facts, steps]) => {
        await X.fresh(to, facts); const V = mock.V, acts = mock.acts, step = (start) => { const el = [...document.querySelectorAll("#settings [data-f]")].find((b) => b.dataset.f.replace(/^submit:/, "").startsWith(start)); if (!el) throw Error(`no control ${start}`); el.click(); };
        try { new Function("V", "facts", "acts", "X", steps)(V, mock.facts, acts, step); } catch (err) { return `failed: ${err.message}`; } { const s = document.querySelector("#settings"); return s.textContent + [...s.querySelectorAll("[aria-label],[placeholder]")].map((n) => ` ${n.getAttribute("aria-label") ?? ""} ${n.placeholder ?? ""}`).join(""); }
      }, [e.now.page, e.now.facts, e.now.steps]));
    }));
    for (const e of list) {
      if (!["keep", "move", "merge", "remove"].includes(e.verdict)) fail("list", `${e.id}: no verdict`); if (!e.reason) fail("list", `${e.id}: no reason`); if (e.verdict === "remove" || (process.env.PAGES && !process.env.PAGES.split(",").includes(e.now.page))) continue;
      const own = texts.get(e.id); if (!own && only?.includes("routes")) continue; const text = own ?? seen[e.now.page] ?? ""; if (!norm(text).includes(norm(e.now.text))) fail("list", `${e.id}: “${e.now.text}” is not on ${e.now.page}${own?.startsWith("failed") ? `, ${own}` : ""}`);
    }
    results.list.count = list.length;
  }
  // A text that shows code is a fault of the mock-up.
  begin("words"); for (const [id, all] of Object.entries(r.corpus)) for (const t of all) { const code = t.match(/\$\{|\[object|=>|\b(undefined|NaN|null)\b/); if (code) fail("words", `${id}: “${t.slice(Math.max(0, code.index - 40), code.index + 60)}”`); }
  if (on("press")) { begin("press"); for (const b of await pressAll(r)) fail("press", `${b.how} ${b.page} ${JSON.stringify(b.state)} ${[...b.path.map((p) => p.id), b.id].join(" > ")}: ${b.why}`); results.press.count = pressAll.count; }
  await r.browser.close();
}

// Every search of the real app finds its setting. `list/searches.json` has the names that changed, with a reason.
async function search() {
  begin("search"); const page = await open(), queries = JSON.parse(readFileSync(new URL("../../../app/test/settings-queries.json", import.meta.url), "utf8")), moved = JSON.parse(readFileSync(new URL("../list/searches.json", import.meta.url), "utf8"));
  for (const { query, top, build } of queries) for (const where of build ? [build] : ["desktop", "web"]) {
    await show(page, "general", "light", { where }); await page.fill("#set-q", query);
    const got = await page.evaluate(() => { const r = document.querySelector("#set-list .hit-row"); if (!r) return null; const at = r.querySelector("small").textContent; return [...(["Page", "In Apps"].includes(at) ? [] : at.split(", ")), r.querySelector("b").textContent].join(" › "); }), want = top === null ? null : moved[top]?.now ?? top;
    if (got !== want) { fail("search", `“${query}” in ${where}: ${got}, and not ${want}`); continue; } if (!got) continue;
    await page.click("#set-list .hit-row"); const name = got.split(" › ").at(-1);
    const there = await page.evaluate((name) => { const e = document.activeElement, box = document.querySelector("#paper .found") ?? e.closest(".top") ?? e, r = box.getBoundingClientRect(); return { text: `${box.dataset?.part ?? ""} ${box.textContent}`, seen: r.bottom > 0 && r.top < innerHeight, left: document.querySelector("#set-q").value }; }, name);
    if (!there.text.includes(name) || !there.seen || there.left) fail("search", `“${query}” in ${where} does not land on ${name}: ${there.text.slice(0, 60)}`);
  }
  // Buttons, rows without a control and the deeper pages. Each one is in the results, and a click lands on it.
  const MORE = [["reconnect", "Reconnect"], ["test connection", "Test connection"], ["GPT 6.3 Sol", "GPT 6.3 Sol"], ["manage billing", "Manage billing"], ["billing", "Manage billing"], ["create box", "Create box"], ["create computer", "Create computer"], ["guests", "Create an event with guests, or move an event"], ["send email", "Send a message or email to someone"], ["spend money", "Spend money"], ["weak password", "Saved items"], ["bubblewrap", "Commands on this computer"], ["post public issue", "Public issue"], ["credit card", "Saved items"], ["payment", "Saved items"], ["visa", "Saved items"], ["log out", "Sign out"], ["logout", "Sign out"], ["delete memory", "Memory"], ["clear memory", "Memory"], ["abilities", "Skills"], ["categories", "Skills"], ["passphrase", "Lock Vault"]];
  for (const [query, label] of MORE) {
    await show(page, "general", "light", { where: "desktop" }); await page.fill("#set-q", query);
    const row = page.locator("#set-list .hit-row").filter({ has: page.locator("b", { hasText: new RegExp(`^${label}$`) }) }).first();
    if (!(await row.count())) { fail("search", `“${query}” does not find ${label}`); continue; }
    await row.click(); const there = await page.evaluate(() => { const box = document.querySelector("#paper .found") ?? document.activeElement, r = box.getBoundingClientRect(); return { text: `${box.dataset.part ?? ""} ${box.textContent}`, seen: r.bottom > 0 && r.top < innerHeight }; });
    if (!there.text.includes(label) || !there.seen) fail("search", `“${query}” does not land on ${label}: ${there.text.slice(0, 60)}`);
  }
  results.search.count = queries.length + MORE.length; await page.context().close();
}

// Opening, Escape, focus, and a walk with Tab through each page.
async function keys() {
  begin("keys"); const no = (t) => fail("keys", t), focus = (p) => p.evaluate(() => { const e = document.activeElement; return e.getAttribute("aria-label") ?? e.id ?? e.textContent; }), shut = (p) => p.evaluate(() => document.querySelector("#settings").hidden);
  const first = async () => {
    const p = await open(); p.setDefaultTimeout(5000); await p.click("#input"); await p.keyboard.press("Control+Comma"); if (await shut(p)) return no("Ctrl+comma does not open Settings");
    await p.keyboard.press("Escape"); if (!(await shut(p))) no("Escape does not close Settings"); if ((await p.evaluate(() => document.activeElement.id)) !== "input") no(`After Ctrl+comma and Escape the focus is on ${await focus(p)}`);
    const who = p.locator("#account, [data-act=account], .account").first(); await who.focus(); const before = await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)); await p.keyboard.press("Enter"); await p.locator("#pop .mi", { hasText: "Settings" }).first().click(); if (await shut(p)) no("The account menu does not open Settings");
    await p.keyboard.press("Escape"); if (!(await shut(p))) no("Escape does not close Settings after the account menu"); const back = await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)); if (back.slice(0, 30) !== before.slice(0, 30)) no(`After the account menu the focus is on ${back}`);
    // Escape leaves one thing at a time.
    for (const [name, id, open] of [["a menu", "general", "[data-f^='pick:']"], ["a form", "usage", "[data-f^='sub:limit']"], ["a question", "account", "[data-a=sure]"], ["a deeper page", "providers", ".way"], ["a list", "voice", "[data-f^='flip:speechAll']"], ["an open row", "vault", ".item .head"], ["a link", "boxes", "[data-f^='connect:']"]]) { await show(p, id, "light", {}); const was = await p.evaluate(() => document.querySelectorAll("#paper :is(.sheet,.sure,.top.deep,.drawer,.item.open),#pop:not([hidden])").length); await p.locator(`#paper ${open}`).first().click(); const now = () => p.evaluate(() => document.querySelectorAll("#paper :is(.sheet,.sure,.top.deep,.drawer,.item.open),#pop:not([hidden])").length); if ((await now()) <= was) { no(`${name} did not open`); continue; } await p.keyboard.press("Escape"); if (await shut(p)) { no(`Escape closes all of Settings when ${name} is open`); await p.evaluate(() => mock.acts.open()); } else if ((await now()) !== was) no(`Escape does not close ${name}`); else if (await p.evaluate(() => document.activeElement === document.body)) no(`Escape on ${name} loses the focus`); }
    // No press on a switch or a button leaves the keyboard without a place.
    for (const id of IDS) { await show(p, id, "light", {}); for (const f of await p.evaluate(() => [...document.querySelectorAll("#paper :is([role=switch],[data-a=put],[data-a=flip]):not([disabled])")].map((e) => e.dataset.f))) { await show(p, id, "light", {}); const at = await p.evaluate((f) => { const e = document.querySelector(`#paper [data-f="${CSS.escape(f)}"]`); e?.focus(); e?.click(); return !!e && document.activeElement === document.body; }, f); if (at) no(`${id}: ${f} loses the focus`); } }
    // The search finds what stands behind the lock, and the unlocked page goes there.
    await show(p, "general", "light", { vault: "locked" }); await p.fill("#set-q", "Service keys"); await p.keyboard.press("Enter"); await p.locator("#paper [data-f^='unlock:']").click(); await p.waitForTimeout(300); const y = await p.evaluate(() => [...document.querySelectorAll("#paper h2")].find((h) => h.textContent === "Service keys")?.getBoundingClientRect().y ?? -1); if (y < 0 || y > 850) no(`After unlocking, Service keys stands at ${y}`); await show(p, "general", "light", { vault: "open" });
    // What is missing in a form shows under the field.
    await show(p, "vault", "light", {}); await p.locator("#paper [data-f^='newSite:']").first().click(); await p.locator("#paper .sheet .main").first().click(); const said = await p.evaluate(() => [...document.querySelectorAll("#paper .sheet .err")].map((e) => e.textContent).join(" ")); if (!/Fill in “Website”/.test(said)) no(`An empty form says “${said}”`);
    // A question that cannot be undone is in view and has the focus, and its answer gives the focus back.
    for (const id of IDS) { await show(p, id, "light", {}); for (const f of await p.evaluate(() => [...document.querySelectorAll("#paper [data-a=sure]:not([disabled])")].map((e) => e.dataset.f))) { await show(p, id, "light", {}); await p.evaluate((f) => document.querySelector(`[data-f="${CSS.escape(f)}"]`).focus(), f); await p.keyboard.press("Enter"); await p.waitForTimeout(350); const r = await p.evaluate(() => { const q = document.querySelector("#paper .sure"), b = q?.getBoundingClientRect(); return !q ? "does not ask" : b.bottom > innerHeight || b.top < 0 ? "asks out of view" : q.contains(document.activeElement) ? "" : "leaves the focus behind"; }); if (r) no(`${id}, ${f} ${r}`); await p.keyboard.press("Escape"); const at = await p.evaluate(() => document.activeElement.dataset.f); if (at !== f) no(`${id}: after the question of ${f} the focus is on ${at}`); } }
    await p.context().close();
  };
  await Promise.all([first().catch((e) => no(e.message.split("\n")[0])), spread(IDS, 4, {}, async (p, id) => {
    await show(p, id, "light", {}); await p.evaluate(() => document.querySelector("#paper h1").focus());
    const want = await p.evaluate(() => { let n = 0; for (const e of document.querySelectorAll("#paper :is(button,input,textarea,select,summary)")) if (!e.disabled && e.tabIndex >= 0 && e.checkVisibility()) e.dataset.walk = n++; return n; }), got = new Set();
    for (let i = 0; i < want + 3; i++) { await p.keyboard.press("Tab"); const r = await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e), box = e.getBoundingClientRect(); const ring = (x) => { const c = getComputedStyle(x); return (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 1) || c.boxShadow !== "none"; }; return { n: e.dataset.walk, name: e.getAttribute("aria-label") ?? e.textContent.slice(0, 40), ring: ring(e) || (e.parentElement && e.matches("input,textarea") && ring(e.parentElement)) || (e.closest(".say") && ring(e.closest(".say"))) || (e.labels?.[0] && ring(e.labels[0])), seen: box.bottom > 0 && box.top < innerHeight }; }); if (r.n === undefined) break; got.add(r.n); if (!r.ring) no(`${id}: no focus ring on ${r.name}`); if (!r.seen) no(`${id}: ${r.name} has the focus out of view`); }
    if (got.size !== want) no(`${id}: Tab reaches ${got.size} of ${want} controls`);
  })]);
}

const LOOKS = IDS.flatMap((id) => STATES[id].map((facts) => [id, facts]));
// Every form, open row, question, menu and deeper page too, with long names in it.
if (on("layout") || on("axe")) await spread(IDS, 5, {}, async (p, id) => { const facts = { people: "worst" }; await show(p, id, "light", facts); for (const f of await p.evaluate(() => [...new Set([...document.querySelectorAll("#paper :is([data-f^='deep:'],[data-f^='sub:'],[data-f^='item:'],[data-a=sure],[data-f^='pick:'],[data-f*='All:'])")].filter((e) => !e.disabled).map((e) => e.dataset.f))])) LOOKS.push([id, facts, f]); });
// Nothing scrolls sideways, nothing is cut off, and nothing lies on top of something else. 200% zoom is half the width at twice the pixels.
const layout = async () => { begin("layout"); const SIZES = [[1440, 900, 1], [1024, 768, 1], [390, 844, 1], [720, 450, 2]];
  await Promise.all(SIZES.map(([width, height, zoom]) => spread(LOOKS, 2, { viewport: { width, height }, deviceScaleFactor: zoom }, async (p, [id, facts, click]) => {
    await show(p, id, "light", facts, click); const check = () => p.evaluate(() => {
      const bad = [], vis = (e) => e.checkVisibility() && e.getClientRects().length, what = (e) => `${e.tagName.toLowerCase()}.${e.className?.baseVal ?? e.className} “${e.textContent.trim().slice(0, 50)}”`;
      for (const e of [document.querySelector("#app"), document.querySelector("#settings")]) if (e.scrollHeight > e.clientHeight + 1) bad.push(`${e.id} holds more than the window, so a jump can push Settings out of place (${e.scrollHeight} of ${e.clientHeight})`);
      if (document.documentElement.scrollWidth > innerWidth) bad.push(`the window scrolls sideways (${document.documentElement.scrollWidth})`);
      for (const r of ["#paper", "#set-list"]) { const e = document.querySelector(r); if (e && vis(e) && e.scrollWidth > e.clientWidth + 1) bad.push(`${r} scrolls sideways (${e.scrollWidth} of ${e.clientWidth})`); }
      for (const e of document.querySelectorAll("#settings *")) { if (e.closest("svg,.sr,pre") || !vis(e)) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) { if ((s.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1) || (s.overflowY !== "visible" && e.scrollHeight > e.clientHeight + 2)) if (!e.matches("textarea")) bad.push(`cut off: ${what(e)}`); const paper = e.closest("#paper,#set-side")?.getBoundingClientRect(); if (paper && (r.right > paper.right + 1 || r.left < paper.left - 1)) bad.push(`out of the page: ${what(e)}`); } }
      for (const row of document.querySelectorAll("#paper :is(.set,.line,.sure,.bar,.btns,.top)")) { const kids = [...row.children].filter((k) => vis(k) && getComputedStyle(k).position !== "absolute").map((k) => [k, k.getBoundingClientRect()]); for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) { const [a, x] = kids[i], [b, y] = kids[j], w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 2 && h > 2) bad.push(`${what(a)} lies over ${what(b)}`); } }
      return [...new Set(bad)]; });
    for (const b of await check()) fail("layout", `${zoom > 1 ? "200%" : width} ${id} ${JSON.stringify(facts)} ${click ?? ""}: ${b}`);
  }))); results.layout.count = LOOKS.length * SIZES.length; };

const axe = async () => { begin("axe"); const jobs = LOOKS.flatMap((l) => THEMES.map((t) => [t, ...l])), src = readFileSync(axePath, "utf8");
  await spread(jobs, 6, {}, async (p, [theme, id, facts, click]) => { await show(p, id, theme, facts, click); if (!p.hasAxe) { await p.evaluate(src); p.hasAxe = true; }
    for (const v of await p.evaluate(async () => (await axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.length}, such as ${v.nodes[0].html.slice(0, 140)} ${v.nodes[0].any[0]?.message ?? ""}`))) fail("axe", `${id} ${theme} ${JSON.stringify(facts)} ${click ?? ""}: ${v}`); }); results.axe.count = jobs.length; };

// The quick checks share one browser. The long walk has its own.
await Promise.all([on("search") && search(), on("keys") && keys(), on("layout") && layout(), on("axe") && axe(), (on("list") || on("press") || only?.includes("routes")) && listAndPress()]);
await browser.close();
let bad = 0; for (const [name, list] of Object.entries(results)) { const all = [...new Set(list)]; bad += all.length; console.log(`${all.length ? "FAIL" : "ok  "} ${name}${list.count ? ` (${list.count})` : ""}${all.length ? `: ${all.length}` : ""}`); for (const l of all.slice(0, +(process.env.MAX ?? 15))) console.log(`     ${l}`); }
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
