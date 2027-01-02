// Walks through every page, in every state, and presses every control that it meets.
// It gives back the text it saw, and the controls that did nothing.
import { createRequire } from "node:module";
const require = createRequire(new URL("../../node_modules/", import.meta.url));
export const { chromium } = require("playwright-core");

const one = (name, values) => values.map((v) => ({ [name]: v }));
const CLOUD = one("cloud", ["out", "plans", "due", "hold", "leaving", "ended", "off"]), SYNC = one("sync", ["on", "waiting", "offline", "conflict", "expired", "damaged", "old"]);
const ANY = [{}, { data: "loading" }, { data: "error" }, { data: "old" }, { save: "fails" }, { save: "changed" }, { people: "worst" }, { where: "web" }, { where: "home" }];
export const STATES = {
  general: [...ANY, { hypr: true }, ...one("update", ["available", "download", "busy", "current", "refused", "offline"]), { provider: "none" }], account: [...ANY, ...CLOUD, ...SYNC, { where: "home", sync: "on" }, { where: "web", cloud: "out" }], providers: [...ANY, ...one("provider", ["failing", "none"]), { where: "home", provider: "readonly" }], voice: [...ANY, ...one("mic", ["blocked", "none"]), { provider: "none" }],
  boxes: [...ANY, ...one("boxes", ["starting", "broken", "none", "off", "managed"])], permissions: [...ANY, { rules: "none" }, { rules: "old" }], vault: [...ANY, ...one("vault", ["locked", "empty", "plain"]), { where: "home", vault: "locked" }, { where: "home", vault: "empty" }, { where: "home", vault: "fresh" }, { where: "web", vault: "locked" }],
  memory: [...ANY, { memory: "none" }], usage: [...ANY, { usage: "none" }], skills: ANY,
};

/** Runs in the page. Timers run 40 times faster, so that "Checking…" ends at once. */
function helpers() {
  const slow = window.setTimeout.bind(window); const due = new Set(), all = new Set(); let tick = 0;
  window.setTimeout = (f, ms = 0, ...a) => { const t = slow(() => { due.delete(t); f(...a); }, ms / 40); if (ms >= 5 && ms <= 3600) due.add(t); all.add(t); return t; };
  const beat = window.setInterval.bind(window), beats = new Set(); window.setInterval = (f, ms, ...a) => { const t = beat(f, ms, ...a); beats.add(t); return t; };
  const wasClear = window.clearTimeout.bind(window); window.clearTimeout = (t) => { due.delete(t); wasClear(t); };
  Date.now = () => 1798800000000 + tick++;
  const FILL = { email: "new@example.com", password: "long-enough-secret", url: "https://host.example.com", number: "4", date: "2027-02-01" };
  const NAMED = [[/pem/i, "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----"], [/limit|amount|tok(en)?s/i, "750k"], [/keys$|combo|shortcut/i, "Ctrl Alt K"], [/folder|slug/i, "new-skill"], [/command|cmd/i, "sample-agent@1.0.0"], [/pass|again|pw/i, "long-enough-secret"], [/mail/i, "new@example.com"], [/url|address|site|server|fAt$|web/i, "https://host.example.com"], [/env|variable/i, "SAMPLE_KEY"], [/card|number/i, "4242424242424242"], [/exp/i, "08/30"], [/cvc|cvv|zip/i, "941"]];
  const roots = () => [document.querySelector("#settings"), document.querySelector("#pop"), document.querySelector("#dialog")].filter((r) => r && !r.hidden && !(r.tagName === "DIALOG" && !r.open));
  const name = (el) => el.getAttribute("aria-label") ?? el.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
  const idOf = (el) => ((el.closest("#pop,#dialog") ? "pop:" : "") + (el.dataset.f ?? (el.dataset.a ? `${el.dataset.a}:${el.dataset.v ?? ""}` : el.dataset.in ? `in:${el.dataset.in}` : `${el.tagName}:${name(el)}`)) + (el.type === "submit" ? ":submit" : "")).replace(/\d{13}/g, "new");
  const shown = (el) => el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length;
  const controls = () => roots().flatMap((r) => [...r.querySelectorAll("button,input,textarea,select,summary,a[href]")]).filter((el) => !el.disabled && shown(el));
  const get = (id) => controls().find((el) => idOf(el) === id);
  const sig = () => { const r = document.documentElement; return [r.getAttribute("style"), r.dataset.theme, r.dataset.density, document.activeElement?.outerHTML.slice(0, 200), ...["#settings", "#pop", "#toast", "#controls", "#dialog"].map((s) => { const el = document.querySelector(s); return el ? `${el.hidden}${el.open}${el.innerHTML}` : ""; }), ...[...document.querySelectorAll("#settings :is(input,textarea)")].map((i) => i.value + i.checked + i.selectionStart), JSON.stringify(mock.V), JSON.stringify(mock.facts), document.querySelector("#paper")?.scrollTop, document.querySelector("#settings").className].join("\u0001"); };
  const V0 = structuredClone(mock.V), F0 = structuredClone(mock.facts), seen = new Set();
  const settle = async () => { const end = performance.now() + 250; await new Promise((ok) => slow(ok, 6)); while (due.size && performance.now() < end) await new Promise((ok) => slow(ok, 6)); };
  const fill = (el) => { const form = el.closest("form"); if (!form) return; for (const i of form.querySelectorAll("input,textarea")) { if (i.disabled || i.type === "file") continue; if (i.type === "checkbox") { if (!i.checked) i.click(); continue; } if (i.value && i.type !== "password") continue; const n = i.dataset.in ?? i.name ?? ""; i.value = FILL[i.type] ?? NAMED.find(([r]) => r.test(n))?.[1] ?? "Sample words"; i.dispatchEvent(new Event("input", { bubbles: true })); } };
  const texts = () => { const out = [], put = (t) => { t = t?.replace(/\s+/g, " ").trim(); if (t && t.length < 700 && !seen.has(t)) { seen.add(t); out.push(t); } }; for (const r of [...roots(), document.querySelector("#toast")]) for (const el of r.querySelectorAll("*")) { if (el.closest("svg")) continue; put(el.textContent); put(el.getAttribute("aria-label")); put(el.getAttribute("placeholder")); put(el.getAttribute("title")); put(el.dataset?.tip); if (el.tagName === "INPUT") put(el.value); } return out; };
  const press = (el, filled) => { el.scrollIntoView({ block: "center", behavior: "instant" }); if (filled && filled !== "none") fill(el); if (el.isConnected === false) return; if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && !/checkbox|radio|file/.test(el.type)) { el.focus(); el.value += filled === "none" ? "zzqx" : "a"; el.dispatchEvent(new Event("input", { bubbles: true })); } else el.click(); };
  window.X = {
    get, sig, controls, idOf, name, settle, press,
    async fresh(id, state) { tick = 0; due.clear(); for (const t of all) wasClear(t); all.clear(); for (const t of beats) clearInterval(t); beats.clear(); for (const k of Object.keys(mock.V)) if (!(k in V0)) delete mock.V[k]; Object.assign(mock.V, structuredClone(V0)); Object.assign(mock.facts, structuredClone(F0), state); document.querySelector("#dialog").open && document.querySelector("#dialog").close(); document.querySelector("#toast").innerHTML = ""; mock.show(id, "light", state); },
    async go(id, state, path) { await X.fresh(id, state); for (const step of path) { const el = get(step.id); if (!el) return false; press(el, step.fill); await settle(); } return true; },
    /** What can be pressed here, and the text that is new since the last call. */
    look() { return { page: mock.V.page, texts: texts(), all: controls().map((el) => ({ id: idOf(el), name: name(el), row: (el.closest(".set,.item,.sure,.say,.sheet") ?? el).textContent.replace(/\s+/g, " ").slice(0, 300), on: el.matches("[aria-checked=true],[aria-current],[aria-pressed=true]") && !el.matches("[role=switch]"), nav: !!el.closest("#set-side"), form: !!el.closest("form") && (el.type === "submit" || el.dataset.f?.startsWith("review")), type: el.tagName === "SUMMARY" ? "summary" : /^(INPUT|TEXTAREA)$/.test(el.tagName) ? (/checkbox|radio|file|color/.test(el.type) ? el.type : "text") : "button" })) }; },
    tag(id) { document.querySelectorAll("[data-x]").forEach((e) => e.removeAttribute("data-x")); const el = get(id); if (!el) return null; el.setAttribute("data-x", ""); el.scrollIntoView({ block: "center", behavior: "instant" }); const hit = el.matches("input[type=file],input.vh") ? el.closest("label") ?? el : el, r = hit.getBoundingClientRect(), at = [r.x + Math.min(r.width / 2, 400), r.y + r.height / 2], top = document.elementFromPoint(...at); return { at, clear: !!top && (hit.contains(top) || top.contains(hit)) , tab: el.tabIndex }; },
    watch() { X.sigs = [X.sig()]; if (!X.on) { X.on = true; for (const t of ["click", "input", "keyup"]) window.addEventListener(t, () => X.sigs.push(X.sig())); } },
    async changed() { X.sigs.push(X.sig()); await settle(); X.sigs.push(X.sig()); return new Set(X.sigs).size > 1; },
  };
}

export async function explore(file, { workers = +(process.env.TABS ?? 9), pages = Object.keys(STATES), part = [0, 1], depth = 3, note = () => {} } = {}) {
  const browser = await chromium.launch({ channel: "chrome" }), jobs = pages.flatMap((id) => STATES[id].filter((_, i) => i % part[1] === part[0]).map((state) => ({ id, state }))), known = new Set(), found = new Map(), corpus = Object.fromEntries(pages.map((id) => [id, new Set()])), errors = [], dead = [];
  const open = async () => { const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] })).newPage(); page.on("pageerror", (e) => errors.push(`${page.at ?? ""} ${e.message}`)); page.on("console", (m) => m.type() === "error" && errors.push(`${page.at ?? ""} ${m.text()}`)); await page.goto(file); await page.evaluate(helpers); return page; };
  const tabs = await Promise.all(Array.from({ length: workers }, open));
  await Promise.all(tabs.map(async (page) => {
    for (let job; (job = jobs.shift()); ) {
      const { id, state } = job, queue = [[]]; page.at = `${id} ${JSON.stringify(state)}`;
      while (queue.length) {
        const path = queue.shift(); page.at = `${id} ${JSON.stringify(state)} ${path.map((p) => p.id).join(" > ")}`; const got = await page.evaluate(async ([id, state, path]) => ((await X.go(id, state, path)) ? X.look() : null), [id, state, path]); if (!got || got.page !== id) continue;
        for (const t of got.texts) corpus[id].add(t);
        for (const c of got.all) {
          if (c.nav && path.length) continue;
          const key = [c.nav ? "" : id, c.id, c.nav ? "" : c.row, c.on, /^(deep|sub|new|item):/.test(c.id) && path.length < 2 && !["fails", "changed"].includes(state.save) ? JSON.stringify(state) : ""].join("|"); if (known.has(key)) continue; known.add(key);
          const short = `${c.nav ? "" : id}|${c.id}`; if (!found.has(short)) found.set(short, { page: id, state, path, ...c });
          if (c.type === "text" && !c.nav && !c.form && path.length < 2) queue.push([...path, { id: c.id, fill: "none" }]); // a search without a match
          if (c.nav || c.on || c.type === "text" || path.length >= depth) continue;
          queue.push([...path, { id: c.id }]); if (c.form) queue.push([...path, { id: c.id, fill: true }]);
        }
      }
      note(job);
    }
  }));
  // Every change that the page can refuse, pressed once while saving fails and once while somebody else changed the same thing.
  const no = await tabs[0].evaluate(() => mock.refusals), tries = [...found.values()].filter((c) => !c.nav).flatMap((c) => Object.entries(no).filter(([, names]) => names.includes(c.id.replace(/^submit:/, "").split(":")[0]) || /^(put|seg):mode=/.test(c.id)).map(([save]) => ({ ...c, save })));
  const once = {}, few = tries.filter((c) => (once[`${c.save}|${c.id.replace(/^submit:/, "").split(":")[0]}`] = (once[`${c.save}|${c.id.replace(/^submit:/, "").split(":")[0]}`] ?? 0) + 1) <= 3);
  await Promise.all(tabs.map(async (page) => {
    for (let c; (c = few.shift()); ) {
      const texts = await page.evaluate(async ({ id, page, state, path, save, form }) => { if (!(await X.go(page, state, path))) return []; mock.facts.save = save; const el = X.get(id); if (!el) return []; X.press(el, form); await X.settle(); return X.look().texts; }, c);
      for (const t of texts) corpus[c.page].add(t);
    }
  }));
  return { browser, tabs, found: [...found.values()], corpus: Object.fromEntries(Object.entries(corpus).map(([k, v]) => [k, [...v]])), errors, dead };
}

/** Presses each control with a real mouse, and then with real keys. Each must change something. */
export async function pressAll({ tabs, found }) {
  // Twenty facts have the same Delete button. Two of each kind are enough.
  const kinds = {}, kind = (c) => { const p = c.id.split(":"); return `${c.page}|${/^(put|seg|in|pop|flip|pick|sub|deep)/.test(c.id) ? c.id : `${p[0]}:${p.length > 2 ? p.slice(2).join(":") : ""}`}`; };
  const jobs = found.filter((c) => (kinds[kind(c)] = (kinds[kind(c)] ?? 0) + 1) <= 2), bad = []; pressAll.count = jobs.length;
  await Promise.all(tabs.map(async (page) => {
    for (let c; (c = jobs.shift()); ) for (const how of ["mouse", "keyboard"]) {
      if (c.type === "color" && how === "keyboard") continue; // The browser shows its own color window.
      page.at = `${c.page} ${JSON.stringify(c.state)} ${c.id}`; const say = (why) => bad.push({ how, page: c.page, state: c.state, path: c.path, id: c.id, name: c.name, why });
      if (c.type === "file") continue;
      let at; for (let n = 0; n < 2 && !at; n++) at = (await page.evaluate(async ([id, state, path]) => X.go(id, state, path), [c.page, c.state, c.path])) && (await page.evaluate((id) => X.tag(id), c.id)); if (!at) { say("not there any more"); continue; }
      await page.evaluate(() => X.watch());
      if (how === "mouse") { if (!at.clear) { say("something covers it"); continue; } await page.mouse.click(...at.at); if (c.type === "text") await page.keyboard.type("b"); }
      else { let ok = false; for (let n = 0; n < 3 && !ok; n++) ok = await page.evaluate(async (id) => { if (!X.tag(id)) await X.settle(), X.tag(id); const el = document.querySelector("[data-x]"); if (!el) return false; el.focus(); X.sigs = [X.sig()]; return document.activeElement === el && (el.tabIndex >= 0 || el.matches("[role=radio],[role^=menuitem]")); }, c.id); if (!ok) { say("the keyboard cannot reach it"); continue; } await page.keyboard.press(c.type === "text" ? "b" : c.type === "checkbox" || c.type === "radio" ? "Space" : "Enter"); }
      if (!(await page.evaluate(() => X.changed())) && !c.on) say("nothing changed");
      await page.mouse.move(2, 2);
    }
  }));
  return bad;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const t = Date.now(), r = await explore(new URL("../skydocked-settings.html", import.meta.url).href, { pages: process.argv[2] ? process.argv[2].split(",") : undefined, part: (process.env.PART ?? "0/1").split("/").map(Number) });
  console.log(`${r.found.length} controls, ${Object.values(r.corpus).reduce((n, c) => n + c.length, 0)} texts, ${Date.now() - t} ms`); for (const e of new Set(r.errors)) console.log("ERROR", e);
  const bad = await pressAll(r); console.log(`${bad.length} bad presses of ${pressAll.count} controls, ${Date.now() - t} ms`); for (const b of bad) console.log(b.how, b.page, JSON.stringify(b.state), b.path.map((p) => p.id + (p.fill ? "*" : "")).join(" > "), "|", b.id, "|", b.why);
  if (process.argv[3]) (await import("node:fs")).writeFileSync(process.argv[3], JSON.stringify({ corpus: r.corpus, found: r.found })); await r.browser.close();
}
