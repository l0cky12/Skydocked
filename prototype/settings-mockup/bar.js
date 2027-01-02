import { $, S, menu, setSize } from "../chat-mockup/app.js";
import { V, facts } from "./state.js";
import { acts } from "./kit.js";
import { forget, settings } from "./core.js";
import { resetRules } from "./pages/permissions.js";
import { resetVault } from "./pages/vault.js";
import { resetProviders } from "./pages/providers.js";
import { resetBoxes } from "./pages/boxes.js";
import { resetMemory } from "./pages/memory.js";
import { resetAccount } from "./pages/account.js";
import { resetSkills } from "./pages/skills.js";
import { resetCopies } from "./pages/general-more.js";
import { resetUsage } from "./pages/usage.js";

// The bar outside the app. Each menu puts Settings in a state that is hard to reach by hand.
const STATES = {
  where: ["App", { desktop: "On this computer", web: "In the browser", home: "Skydocked Home" }], data: ["Data", { ready: "Loaded", loading: "Loading", error: "Cannot load", old: "Home is too old" }], save: ["Saving", { works: "Works", fails: "Fails", changed: "Changed meanwhile" }],
  update: ["Update", { ready: "Ready", available: "Available", download: "Downloading", busy: "Ready, Bots busy", current: "Up to date", refused: "Refused", offline: "No connection" }],
  vault: ["Vault", { open: "Unlocked", locked: "Locked", plain: "No keychain", empty: "Empty", fresh: "New on Home" }], mic: ["Microphone", { ok: "Works", blocked: "Blocked", none: "Missing" }],
  provider: ["Providers", { connected: "Connected", failing: "One fails", none: "None", readonly: "Read-only Home" }], boxes: ["Boxes", { some: "Running", starting: "One starts", broken: "One fails", none: "None", off: "Not allowed", managed: "Home too old" }],
  rules: ["Rules", { some: "Some", none: "None", old: "Old blocks" }], cloud: ["Cloud", { in: "Signed in", out: "Signed out", plans: "No plan", due: "Payment failed", hold: "On hold", leaving: "Canceled", ended: "Ended", off: "Not set up" }], sync: ["Sync", { off: "Off", on: "On", waiting: "Waiting", offline: "Offline", conflict: "Needs review", expired: "Signed out", damaged: "Damaged", old: "Home too old" }], memory: ["Memory", { some: "Some", none: "Empty" }], usage: ["Usage", { some: "Some", none: "Empty" }], hypr: ["Desktop", { false: "Other", true: "Hyprland" }], people: ["Text", { everyday: "Everyday", worst: "Worst case" }],
};
export const RESET = { rules: resetRules, vault: resetVault, provider: resetProviders, boxes: resetBoxes, memory: resetMemory, usage: resetUsage, cloud: resetAccount, skills: resetSkills, save: resetCopies, update: () => { V.update = facts.update; V.updatePart = 40; } };
const seg = (name, opts, now) => `<span class="set" role="group" aria-label="${name}">${Object.entries(opts).map(([v, t]) => `<button type="button" data-bar="${name}=${v}" aria-pressed="${now === v}">${t}</button>`).join("")}</span>`;
export function bar() {
  const shown = V.theme === "system" ? "" : V.theme;
  $("#controls").innerHTML = `<b>Mock-up</b>${settings.hidden ? '<button type="button" data-bar="open">Open Settings</button>' : ""}${seg("theme", { light: "Light", dark: "Dark" }, shown)}${seg("size", { desktop: "Desktop", phone: "Phone" }, S.size)}${Object.entries(STATES).map(([k, [label, opts]]) => `<button type="button" class="state" aria-haspopup="menu" data-state="${k}"><span>${label}</span> ${opts[String(facts[k])]}</button>`).join("")}`;
}
$("#controls").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.bar === "open") return acts.open();
  if (b.dataset.bar) { const [k, v] = b.dataset.bar.split("="); if (k === "size") setSize(v); else V.theme = v; acts.draw(); bar(); return $(`[data-bar="${k}=${v}"]`).focus(); }
  if (!b.dataset.state) return;
  const k = b.dataset.state, opts = STATES[k][1];
  menu(b, Object.entries(opts).map(([v, t], i) => ({ run: () => { facts[k] = k === "hypr" ? v === "true" : v; if (v === "fresh") facts.where = "home"; else if (k === "where" && facts.vault === "fresh") facts.vault = "empty"; for (const [n, run] of Object.entries(RESET)) if (k === n || k === "people") run(); V.sub = V.deep = V.sure = V.item = null; forget(); bar(); if (!settings.hidden) acts.draw(); $(`[data-state="${k}"]`).focus(); }, html: `<button class="mi" role="menuitemradio" aria-checked="${String(facts[k]) === v}" data-mi="${i}"><span class="l">${t}</span></button>` })), "down");
});
