import "./icons.js";
import { $, S, dialog, hidePop, plug, pop } from "../chat-mockup/app.js";
import { V } from "./state.js";
import { acts } from "./kit.js";
import { apply, look, settings } from "./core.js";
import { close, open } from "./sidebar.js";
import { bar } from "./bar.js";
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
  if (V.sub && $("#paper .deep")) return acts.leave();
  if (V.sub) return acts.back();
  close();
}, true);
acts.open = () => open();
apply(); bar();
if (location.hash.length > 1) open(location.hash.slice(1));
