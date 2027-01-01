import "./icons.js";
import { $, S, dialog, hidePop, plug, pop } from "../chat-mockup/app.js";
import { V, facts } from "./state.js";
import { acts } from "./kit.js";
import { apply, forget, look, openPage, settings } from "./core.js";
import { close, open } from "./sidebar.js";
import { bar, RESET } from "./bar.js";
import "./pages.js";

look.bot = () => S.sel;
plug.open = () => !settings.hidden;
plug.account.push(null, { icon: "gear", label: "Settings", key: "Ctrl ,", run: () => open() });
plug.controls = bar; acts.bar = bar;
// This runs before the keys of the chat, so that Escape leaves one thing at a time.
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === ",") { e.preventDefault(); if (dialog.open) return; return settings.hidden ? open() : $("#set-q").focus(); }
  if (settings.hidden || e.key !== "Escape" || dialog.open) return;
  e.preventDefault(); e.stopPropagation();
  if (!pop.hidden) return hidePop(true);
  if (V.q) return acts.clearQ();
  if (V.sure) return acts.put("sure", null);
  if (V.ruleEdit) return acts.stopRule();
  if (V.sub) return acts.back();
  if (V.deep) return acts.leave();
  close();
}, true);
acts.open = () => open();
apply(); bar();
if (location.hash.length > 1) open(location.hash.slice(1));
// For the checks in tests/: shows a page in a state, without the clicks that lead there.
window.mock = { V, facts, acts, show: (id, theme = V.theme, to = {}) => { Object.assign(facts, to); for (const run of Object.values(RESET)) run(); forget(); V.sub = V.deep = V.sure = V.item = null; V.theme = theme; V.q = ""; if (settings.hidden) acts.open(); openPage(id); acts.bar(); } };
