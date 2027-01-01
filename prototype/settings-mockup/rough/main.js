import "../icons.js";
import "../pages.js";
import { $, $$, S, esc, hidePop, icon, plug, pop } from "../../chat-mockup/app.js";
import { V } from "../state.js";
import { acts, finder } from "../kit.js";
import { apply, forget, look, openPage, pageOf, results, settings, shell } from "../core.js";
import * as A from "../sidebar.js";
import { stub } from "./stubs.js";

const which = new URLSearchParams(location.search).get("v") ?? "a", skills = { id: "skills", label: "Skills", icon: "star", render: stub("skills") }, all = [...(shell.pages = [...shell.pages.map((p) => (["account", "providers", "boxes", "memory", "usage"].includes(p.id) ? { ...p, render: stub(p.id) } : p)), skills])], by = (id) => all.find((p) => p.id === id);
const show = (on) => { settings.hidden = !on; for (const el of ["#side", "#main", "#panel"]) $(el).inert = on; if (!on) { V.q = ""; $("#account").focus(); } };
let open = A.open, close = A.close;

if (which === "a") { const frame = shell.frame; shell.frame = () => frame().replace('<div class="set-foot">', `<div class="set-foot"><button type="button" class="row" data-a="page" data-v="skills">${icon("star")}<span class="name">Skills of your Bots</span></button>`); }
if (which === "b") {
  const join = (id, label, ic, ...ids) => ({ id, label, icon: ic, render: () => ids.map((i) => by(i).render()).join("") });
  shell.pages = [by("general"), by("account"), by("providers"), by("voice"), by("boxes"), join("safety", "Safety", "shield", "permissions", "vault"), join("activity", "Activity", "bars", "usage", "memory"), skills];
  settings.className = "b"; let tab = null;
  shell.moved = (part) => { if (part) { tab = part; shell.paint(); } };
  shell.after = () => {};
  shell.paint = () => {
    const p = pageOf(V.page), q = V.q.trim();
    settings.innerHTML = `<div class="win"><nav class="left" aria-label="Settings pages">${finder("Search settings", "q")}${q ? results(q) : shell.pages.map((x) => `<button type="button"${x === p ? ' aria-current="page"' : ""} data-a="page" data-v="${x.id}" data-f="page:${x.id}">${icon(x.icon)}${x.label}</button>`).join("")}</nav><main id="paper"><div class="sheet-of"><div class="top"><h1 tabindex="-1">${p.label}</h1><button class="ib shut" data-a="close" aria-label="Close">${icon("close")}</button></div><div class="body">${p.render()}</div></div></main></div>`;
    const parts = $$("[data-part]", settings), names = parts.map((x) => x.dataset.part), on = names.includes(tab) ? tab : names[0]; for (const x of parts) x.hidden = x.dataset.part !== on;
    $(".body", settings).insertAdjacentHTML("afterbegin", `<div class="tabs" role="group" aria-label="Parts of this page">${names.map((n) => `<button class="tab" aria-pressed="${n === on}" data-a="tab" data-v="${esc(n)}" data-f="tab:${esc(n)}">${esc(n)}</button>`).join("")}</div>`);
  };
  acts.tab = (t) => { tab = t; acts.draw(); }; const page = acts.page; acts.page = (id) => { tab = null; page(id); };
  open = () => { show(true); forget(); openPage("general"); }; close = () => show(false);
}
if (which === "c") {
  const Q = [["Your Bots", [["What may Bots do without asking?", "permissions/Approvals", () => (V.mode === "auto" ? "A reviewer checks each action" : "Everything runs")], ["Which rules do Bots follow?", "permissions/Rules", () => "5 rules"], ["Which passwords and cards can Bots use?", "vault/Saved items", () => "7 items"], ["Which AI accounts do they use?", "providers/AI accounts", () => "3 accounts"], ["Where do they work?", "boxes/Your hosts", () => "On this computer"], ["What do they remember?", "memory/Saved facts", () => "12 facts"], ["How much have they used?", "usage/This week", () => "1.2M tokens this week"], ["How much may each Bot use?", "usage/Weekly limits", () => "No limits"], ["Which skills do they have?", "skills/Work", () => "9 skills"]]],
    ["Talking and listening", [["Which microphone do I use?", "voice/Microphone", () => V.micOrder[0]], ["How is my speech turned into text?", "voice/Speech model", () => "Parakeet v3"], ["Which voice reads aloud?", "voice/Read aloud", () => "Kokoro"], ["How are words spelled?", "voice/Your dictionary", () => `${V.words.length} words`], ["How do calls work?", "voice/Calls", () => "Calls stay ready"]]],
    ["This app", [["How does it look?", "general/Appearance", () => `${V.theme}, ${V.density}`], ["How do I type and send?", "general/Typing", () => V.send], ["When does it notify me?", "general/Notifications", () => (V.notify ? "On, with a sound" : "Off")], ["How do I open Quick Chat?", "general/Quick Chat", () => V.shortcut], ["How do I back up, update or get help?", "general/Updates and help", () => "Version 0.41.2"], ["Who am I signed in as?", "account/Skydocked Cloud", () => "sam@example.com"], ["Do my devices share settings?", "account/Skydocked Home", () => "Not signed in to Skydocked Home"], ["How do I start over?", "account/Start over", () => "Empties every conversation"]]]];
  settings.className = "c"; let home = true;
  shell.moved = () => {}; shell.after = () => {};
  shell.paint = () => {
    const p = pageOf(V.page), q = V.q.trim();
    settings.innerHTML = `<main id="paper"><div class="sheet-of"><div class="top"><button class="ib" data-a="${home ? "close" : "home"}" aria-label="${home ? "Back to the chat" : "All settings"}">${icon("chevronLeft")}</button><h1 tabindex="-1">${home ? "Settings" : p.label}</h1></div><div class="body">${home ? finder("What do you want to change?", "q") + (q ? results(q) : Q.map(([t, list]) => `<div class="grp2"><h2>${t}</h2>${list.map(([a, go, now]) => `<button class="q" data-a="ask" data-v="${go}" data-f="ask:${go}"><span class="l"><b>${a}</b><small>${esc(now())}</small></span>${icon("chevronRight")}</button>`).join("")}</div>`).join("")) : p.render()}</div></div></main>`;
  };
  acts.ask = (v) => { home = false; acts.part(v); }; const go = acts.go; acts.go = (i) => { home = false; go(i); }; acts.home = () => { home = true; acts.draw(); };
  const part = acts.part; void part; acts.part = (v) => { const [id, name] = v.split("/"); openPage(id, { part: name }); };
  open = () => { show(true); home = true; forget(); openPage("general"); }; close = () => show(false);
}
acts.close = close; look.bot = () => S.sel; plug.open = () => !settings.hidden;
plug.account.push(null, { icon: "gear", label: "Settings", key: "Ctrl ,", run: () => open() });
plug.controls = () => ($("#controls").innerHTML = `<b>Rough versions</b><span id="which">${[["a", "A: in the sidebar"], ["b", "B: a window"], ["c", "C: questions"]].map(([v, t]) => `<button aria-pressed="${v === which}" onclick="location.search='v=${v}'">${t}</button>`).join("")}</span>`);
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.key === ",") { e.preventDefault(); return open(); }
  if (e.key !== "Escape" || settings.hidden) return; e.stopPropagation(); if (!pop.hidden) return hidePop(true); close();
}, true);
apply(); plug.controls();
