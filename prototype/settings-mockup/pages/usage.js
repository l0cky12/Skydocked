import { V, facts, worst } from "../state.js";
import { acts, avatar, botOf, btn, changed, esc, field, icon, meter, pick, row, say2, section, sheet, shownBots, toast, wait } from "../kit.js";

const DAYS = ["Monday 28 December", "Tuesday 29 December", "Wednesday 30 December", "Thursday 31 December", "Friday 1 January", "Saturday 2 January", "Sunday 3 January"];
// Tokens of each group, day by day, in thousands. The color follows the group, not its place in the list.
const DATA = {
  source: [["You", 1, [310, 420, 280, 150, 190]], ["Routines", 2, [140, 140, 150, 140, 60]], ["Bot to Bot", 3, [60, 110, 40, 20, 30]]],
  bot: [["Marlow", 3, [200, 330, 190, 110, 120]], ["Pip", 2, [140, 130, 120, 90, 70]], ["Tally", 1, [90, 100, 90, 70, 50]], ["Quill", 4, [50, 70, 50, 20, 25]], ["Deleted Bots", 0, [30, 40, 20, 20, 15]]],
  routine: [["Morning summary", 1, [80, 80, 80, 80, 40]], ["Invoice check", 2, [60, 60, 70, 60, 20]], ["Not from a routine", 0, [370, 530, 320, 170, 220]]],
  provider: [["Claude Code", 1, [330, 440, 300, 190, 200]], ["Codex CLI", 2, [130, 170, 130, 90, 60]], ["Ollama", 3, [50, 60, 40, 30, 20]]],
  model: [["Opus 5.6", 1, [210, 280, 190, 110, 130]], ["Sonnet 5.6", 2, [120, 160, 110, 80, 70]], ["GPT 6.3 Astra", 3, [130, 170, 130, 90, 60]], ["llama-local 8B", 4, [50, 60, 40, 30, 20]]],
};
const MODELS = { "Claude Code": ["Opus 5.6", "Sonnet 5.6"], "Codex CLI": ["GPT 6.3 Astra"], Ollama: ["llama-local 8B"] };
const GROUPS = [["bot", "By Bot"], ["source", "By source"], ["routine", "By routine"], ["provider", "By provider"], ["model", "By model"]];
const makeLimits = () => [{ id: "tally", name: "Tally", used: 400, max: 500 }, { id: "routine", name: "Morning summary", routine: true, used: 360, max: 360 }];
let limits = makeLimits();
export const resetUsage = () => { limits = facts.usage === "none" ? [] : makeLimits(); if (worst() && limits.length) limits.push({ id: "invoice", name: "Interdepartmental procurement and reimbursement invoice check for every office", routine: true, used: 999000, max: 1000000 }); };
const short = (k) => (k >= 1000 ? `${(k / 1000).toFixed(k >= 10000 ? 0 : 1).replace(/\.0$/, "")}M` : `${k}k`), full = (k) => `${(k * 1000).toLocaleString("en-US")}`;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const rows = () => {
  let d = V.usageProvider ? DATA.model.filter(([n]) => MODELS[V.usageProvider].includes(n)) : DATA[V.group];
  if (worst() && V.group !== "source" && !V.usageProvider) d = [["Interdepartmental Procurement and Reimbursement Assistant", 1, [9000, 12000, 8000, 7000, 3000]], ...d, ...Array.from({ length: 10 }, (_, i) => [`Sample ${i + 1}`, 0, [4, 3, 2, 2, 1]])];
  // Below 3% of the week, a color is too thin to see. Those rows share the gray, so that no color stands for two things.
  const all = sum(d.map((r) => sum(r[2])));
  return d.map(([n, c, v]) => [n, sum(v) < all * 0.03 ? 0 : c, v]).sort((a, b) => sum(b[2]) - sum(a[2]));
};
// What a Bot or routine used this week, so that a limit can be chosen without a look at the chart first.
const usedBy = (name) => (facts.usage === "none" ? 0 : sum([...DATA.bot, ...DATA.routine].find(([n]) => n === name)?.[2] ?? [0]));
// The chart needs colors that stay apart for everyone, and two Bots may share a color. So the face stands beside the color.
const face = (name) => { const b = shownBots().find((x) => x.name === name); return b ? avatar(b, "idle", 22) : ""; };
const hue = (n) => (n ? `var(--s${n})` : "var(--s0)");
// Rounded shares that add up to 100: the biggest remainders go up.
const shares = (list, all) => { const p = list.map((n) => (n / (all || 1)) * 100), out = p.map(Math.floor), left = Math.round(sum(p)) - sum(out); p.map((n, i) => [n - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++); return out; };
function week() {
  if (facts.usage === "none") return section("This week", '<p class="none2">No tokens recorded this week.</p>', { note: "28 December to 3 January, in your local time" });
  const d = rows(), total = sum(d.map((r) => sum(r[2]))), days = DAYS.map((_, i) => sum(d.map((r) => r[2][i] ?? 0))), top = Math.max(...days), day = V.day === null ? null : +V.day, list = V.usageAll ? d : d.slice(0, 9), rest = d.slice(9);
  const value = (r) => (day === null ? sum(r[2]) : r[2][day] ?? 0), base = day === null ? total : days[day];
  const reached = () => { const full = limits.filter((l) => l.used >= l.max); return full.length ? `<button type="button" class="link err" data-a="part" data-v="usage/Weekly limits" data-f="part:reached">${esc(full.length === 1 ? `${full[0].name} reached its limit` : `${full.length} limits reached`)}</button>` : ""; };
  const shown = [...list, ...(rest.length && !V.usageAll ? [["", 0, DAYS.map((_, i) => sum(rest.map((r) => r[2][i] ?? 0)))]] : [])].map(value), parts = shares(shown, base);
  const share = (n) => { const p = (n / (base || 1)) * 100; return p > 0 && p < 1 ? "<1%" : `${parts[shown.indexOf(n)]}%`; };
  const line = ([name, color, v], open) => `<tr><th scope="row"><i class="sw-c" style="background:${hue(color)}"></i>${V.group === "bot" && !V.usageProvider ? face(name) : ""}${open ? `<button type="button" class="link" data-a="put" data-v="usageProvider=${esc(name)}" data-f="open:${esc(name)}" aria-label="Show the models of ${esc(name)}">${esc(name)}</button>` : esc(name)}</th><td>${full(value([0, 0, v]))}</td><td>${share(value([0, 0, v]))}</td></tr>`;
  return section("This week", `<p class="total" role="status"><b>${full(base)}</b> tokens${day === null ? "" : ` on ${DAYS[day]}`}</p>
    <div class="bar">${pick("Group by", "group", GROUPS, { set: (v) => { V.usageProvider = null; acts.put("group", v); } })}${V.usageProvider ? btn(`Clear: ${V.usageProvider}`, "put", "usageProvider=", { ic: "close", name: `Clear the provider filter ${V.usageProvider}` }) : ""}<span class="grow"></span>${day === null ? reached() : btn("Show the whole week", "pickDay", "")}</div>
    <div class="chart" role="group" aria-label="Tokens each day. Choose a day to see its numbers.">${DAYS.map((name, i) => `<button type="button" class="col" data-a="pickDay" data-v="${i}" data-f="pickDay:${i}" aria-pressed="${day === i}" aria-label="${name.replace(/^(...)[a-z]*/, "$1")}, ${i > 4 ? "still to come" : `${full(days[i])} tokens`}" data-tip="${i > 4 ? "Still to come" : `${full(days[i])} tokens`}"${i > 4 ? " disabled" : ""}><span class="stack" style="height:${(days[i] / top) * 100}%">${[[0, sum(d.filter((r) => !r[1]).map((r) => r[2][i] ?? 0))], ...d.filter((r) => r[1]).reverse().map((r) => [r[1], r[2][i]])].map(([c, n]) => (n ? `<i style="flex:${n};background:${hue(c)}"></i>` : "")).join("")}</span><small>${name.slice(0, 3)}</small></button>`).join("")}</div>
    <table class="split"><caption class="sr">Tokens ${GROUPS.find((g) => g[0] === V.group)[1].toLowerCase()}</caption><thead><tr><th scope="col">${V.usageProvider ? "Model" : GROUPS.find((g) => g[0] === V.group)[1].slice(3).replace(/^./, (c) => c.toUpperCase())}</th><th scope="col">Tokens</th><th scope="col">Share</th></tr></thead><tbody>${list.map((r) => line(r, V.group === "provider" && !V.usageProvider)).join("")}${rest.length && !V.usageAll ? `<tr><th scope="row"><i class="sw-c" style="background:${hue(0)}"></i>Other (${rest.length})</th><td>${full(sum(rest.map(value)))}</td><td>${share(sum(rest.map(value)))}</td></tr>` : ""}</tbody></table>
    ${rest.length ? `<div class="under">${btn(V.usageAll ? "Show fewer" : `Show all ${d.length}`, "flip", "usageAll")}</div>` : ""}
    ${d.filter((r) => !r[1]).length > 1 ? '<p class="about after">In the chart, gray is everything below 3% of the week.</p>' : ""}<p class="about after">Counts chats, rooms and routines. Screen questions, Computer Use and dictation cleanup are not in it. Includes estimates. 3 calls have no token count, so the real total is a little higher.</p>`, { note: "28 December to 3 January, in your local time" });
}
const parse = (t) => { const m = String(t).trim().replace(/,/g, "").match(/^(\d+(?:\.\d+)?)\s*([mk])?$/i); return m ? Math.round((+m[1] * { m: 1e6, k: 1e3 }[(m[2] ?? "").toLowerCase()] || +m[1]) / 1000) : 0; };
const form = (x, name) => sheet(`Weekly limit for ${name}`, field("Tokens each week", "fMax", { need: !x, hint: "3M or 500k", err: V.fErr, note: `The week starts on Monday. Local models never count.${x ? " Leave this empty to remove the limit." : ""}` }), "saveLimit", "Save", { cancel: "back" });
function weekly() {
  const free = [...shownBots().filter((b) => !b.group).map((b) => [b.id, b.name]), ["routine", "Morning summary", "Routine. "], ["invoice", "Invoice check", "Routine. "]].filter(([id]) => !limits.some((l) => l.id === id)).sort((a, b) => usedBy(b[1]) - usedBy(a[1])).map(([id, name, kind = ""]) => [id, name, `${kind}${usedBy(name) ? `${short(usedBy(name))} tokens this week` : "No tokens this week"}`]), home = facts.where === "home", adding = V.sub?.startsWith("limit:") && !limits.some((l) => `limit:${l.id}` === V.sub) ? [...free].find(([id]) => `limit:${id}` === V.sub) : null;
  return section("Weekly limits", limits.map((l) => { const done = l.used >= l.max; return row(l.name, `${l.routine ? "Routine. " : ""}${done ? `<span class="err">Limit of ${short(l.max)} reached. ${V.atLimit === "stop" ? "It stops until Monday." : "It goes on with llama-local 8B."}</span>` : `${short(l.used)} of ${short(l.max)} tokens used`}`, btn("Change", "sub", `limit:${l.id}`, { name: `Change the limit for ${l.name}` }), { k: `limit-${l.id}`, lead: l.routine ? `<span class="ic">${icon("clock")}</span>` : avatar(botOf(l.id)) }) + meter(`${l.name}, tokens used this week`, l.used, l.max, done ? "full" : l.used / l.max >= 0.8 ? "near" : "") + (V.sub === `limit:${l.id}` ? form(l, l.name) : ""); }).join("")
    + row("Add a limit", "For a Bot or a routine. A reply that already runs can go a little over.", pick("Add a limit", "newLimit", free, { value: "", set: (v) => { V.fMax = ""; acts.sub(`limit:${v}`); } })) + (adding ? form(null, adding[1]) : "")
    + row("At the limit", home ? "Skydocked Home decides this" : facts.provider === "none" ? "Start Ollama to choose a free model on this computer" : "A model on this computer is free, but slower and less capable", home ? '<span class="val">Stop until the new week starts</span>' : pick("At the limit", "atLimit", facts.provider === "none" ? [["stop", "Stop"]] : [["stop", "Stop", "Until the new week starts on Monday"], ["local", "Use llama-local 8B"]])),
  { note: `A limit stops a Bot or routine from using too much in one week. ${home ? "Limits apply on all your Home devices." : "Bots on a cloud box have no limit."}` });
}
export const usage = () => wait("your usage", () => week() + weekly());
V.newLimit = "";
const wasFill = changed.fill;
changed.fill = (s) => { wasFill?.(s); if (!s?.startsWith("limit:")) return; const l = limits.find((x) => x.id === s.slice(6)); V.fErr = ""; V.fMax = l ? (l.max % 1000 ? `${l.max}k` : `${l.max / 1000}M`) : ""; };
Object.assign(acts, {
  pickDay: (i) => { V.day = i === "" || V.day === i ? null : i; acts.draw(i === "" ? "pick:group" : `pickDay:${i}`); },
  saveLimit: () => { const id = V.sub.slice(6), old = limits.find((l) => l.id === id); if (old && !V.fMax.trim()) { limits = limits.filter((l) => l !== old); acts.back("pick:newLimit"); return toast(`Limit for ${old.name} removed`); } const max = parse(V.fMax); if (!max || max > 1e6) { V.fErr = max ? "Enter 1000M tokens or less." : "Enter a number of tokens, such as 3M or 500k."; return acts.draw("in:fMax"); } if (old) old.max = max; else limits.push({ id, name: { routine: "Morning summary", invoice: "Invoice check" }[id] ?? botOf(id).name, routine: /^(routine|invoice)$/.test(id), used: usedBy({ routine: "Morning summary", invoice: "Invoice check" }[id] ?? botOf(id).name), max }); V.fMax = ""; acts.back(`sub:limit:${id}:Change`); toast("Weekly limit saved"); },
});
