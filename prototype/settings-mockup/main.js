import "./icons.js";
import { $, S, dialog, hidePop, plug, pop } from "../chat-mockup/app.js";
import { V, facts } from "./state.js";
import { acts } from "./kit.js";
import { apply, forget, look, openPage, settings } from "./core.js";
import { leave, open } from "./sidebar.js";
import { bar, RESET } from "./bar.js";
import { refusal, refusals, refuse } from "./saves.js";
import "./pages.js";

look.bot = () => S.sel;
plug.open = () => !settings.hidden;
plug.skills = () => open("skills");
plug.account.push(null, { icon: "gear", label: "Settings", key: "Ctrl ,", run: () => open() });
// Bot changes that are not in Skydocked Home yet show above the chat, also while Settings is closed.
function homeNote() {
  const box = $("#home-note"), on = facts.where === "home" && V.saved !== "1"; box.hidden = !on; if (!on) return (box.innerHTML = "");
  box.innerHTML = V.saved === "busy" ? "<span>Saving Bot changes…</span>" : `<span><b>2 Bot changes are not saved to Home yet</b>${V.saveErr ? `<small>${V.saveErr}</small>` : ""}</span><button type="button" class="pill" data-note="open">Open settings</button><button type="button" class="pill main" data-note="save">${V.saveErr ? "Try again" : "Save now"}</button>`;
}
$("#home-note").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.note === "open") return open("account", { part: "On this device" }); const no = refusal("saveBots"); if (no) refuse(no); else { V.saveErr = ""; acts.saveBots(); } homeNote(); $("#home-note button:last-child")?.focus(); });
plug.controls = acts.bar = () => { bar(); homeNote(); };
const draw = acts.draw; acts.draw = (...a) => { draw(...a); homeNote(); };
// What opened inside the page closes before the page does: a small form, a list, a row. Each has its own button for it.
function closeOne() {
  const all = (q) => [...document.querySelectorAll(`#paper ${q}`)], says = (b, ...w) => w.includes(b.textContent.trim());
  const b = all(".sheet button").find((b) => says(b, "Cancel", "Close")) ?? all("button").find((b) => says(b, "Close list", "Hide list")) ?? all(".bar button").find((b) => says(b, "Done")) ?? (V.item === V.shown ? undefined : all(".item.open .head")[0]);
  b?.click(); return b;
}
// This runs before the keys of the chat, so that Escape leaves one thing at a time.
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === ",") { e.preventDefault(); if (dialog.open) return; return settings.hidden ? open() : $("#set-q").focus(); }
  if (settings.hidden || e.key !== "Escape" || dialog.open) return;
  e.preventDefault(); e.stopPropagation();
  if (!pop.hidden) return hidePop(true);
  if (V.q) return acts.clearQ();
  if (V.sure) return acts.sure(null);
  if (V.ruleEdit) return acts.stopRule();
  if (V.sub) return acts.back();
  if (closeOne()) return;
  if (V.deep) return acts.leave();
  leave();
}, true);
acts.open = () => open();
apply(); acts.bar();
if (location.hash.length > 1) open(location.hash.slice(1));
// For the checks in tests/: shows a page in a state, without the clicks that lead there.
window.mock = { V, facts, acts, refusals, show: (id, theme = V.theme, to = {}) => { Object.assign(facts, to); if (to.vault === "fresh") facts.where = "home"; for (const run of Object.values(RESET)) run(); forget(); V.sub = V.deep = V.sure = V.item = null; V.theme = theme; V.q = ""; if (settings.hidden) acts.open(); openPage(id); acts.bar(); } };
