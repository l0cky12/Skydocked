import { $, $$, S, bayNow, cutPath, esc, icon, narrow, select, still } from "../chat-mockup/app.js";
import { V } from "./state.js";
import { acts, esc as esc2, ib, say2 } from "./kit.js";
import { forget, hush, openPage, pageOf, results, settings, shell } from "./core.js";

/** Settings take the place of the Bots in the sidebar. The open page keeps the same cut in the edge. */
export const GROUPS = [["general", "account"], ["providers", "voice", "boxes"], ["permissions", "vault"], ["memory", "usage"]];
let bay = null, run = 0;
function target() {
  const nav = $("#set-list"), on = $(".row[aria-current=page]", nav); if (!on || V.q) return [0, 0];
  const top = nav.offsetTop, y = top + on.offsetTop - nav.scrollTop;
  return [Math.max(y - 1, top + 4), Math.min(y + on.offsetHeight + 1, top + nav.clientHeight - 12)];
}
function cut(glide) {
  const path = $("#set-cut path"), to = target(), from = bay ?? to; cancelAnimationFrame(run);
  const put = (a) => { bay = a; path.setAttribute("d", cutPath(...a)); };
  if (!glide || still()) return put(to);
  const t0 = performance.now(), step = (t) => { const k = Math.min(1, (t - t0) / 300), e = 1 - (1 - k) ** 4, end = target(); put(from.map((v, i) => v + (end[i] - v) * e)); if (k < 1) run = requestAnimationFrame(step); };
  run = requestAnimationFrame(step);
}
// Skills left Settings. Their page stands in Apps, which uses the same frame.
const APPS = [["skills"]];
const nav = () => (pageOf(V.page).apart ? APPS : GROUPS).map((g) => `<div class="grp">${g.map((id) => {
  const p = pageOf(id), on = V.page === id;
  return `<button type="button" class="row"${on ? ' aria-current="page"' : ""} data-a="page" data-v="${id}" data-f="page:${id}">${icon(p.icon)}<span class="name">${p.label}</span></button>${on ? '<div class="parts" id="set-parts"></div>' : ""}`;
}).join("")}</div>`).join("");

shell.frame = () => `<aside id="set-side" aria-label="Settings"><svg id="set-cut" aria-hidden="true"><path/></svg>
  <div class="set-top">${ib("chevronLeft", "Back to the chat", "close", undefined, { tip: "Back to the chat  Esc" })}<b id="set-title">Settings</b></div>
  <div class="set-find">${icon("search")}<input type="text" id="set-q" data-f="set-q" placeholder="Search settings" aria-label="Search settings" autocomplete="off"><button type="button" class="ib sm" data-a="clearQ" aria-label="Clear search" hidden>${icon("close")}</button></div>
  <nav id="set-list" aria-label="Settings pages"></nav>
  <div class="set-foot"><button type="button" class="row" data-a="page" data-v="skills" data-f="page:skills">${icon("star")}<span class="name">Skills</span><small>In Apps</small></button><button type="button" class="row" data-a="invite" data-f="invite">${icon("people")}<span class="name">Invite teammates</span></button></div></aside>
  <main id="paper" tabindex="-1"></main>`;
// In a low window the rows stand closer and the links at the bottom scroll with the pages, so that the pages keep their room.
let foot = null;
function place() {
  const list = $("#set-list"), side = $("#set-side"); foot ??= $(".set-foot", settings);
  const low = side.clientHeight < 740, to = low ? list : side; side.classList.toggle("low", low); if (foot.parentNode !== to) to.append(foot);
  list.classList.toggle("more", list.scrollTop + list.clientHeight < list.scrollHeight - 2);
}
shell.paint = () => {
  const list = $("#set-list"), top = list.scrollTop, q = V.q.trim();
  list.innerHTML = q ? results(q) : nav(); list.scrollTop = top; $("[data-a=clearQ]", settings).hidden = !V.q; if (!V.q && $("#set-q").value) $("#set-q").value = "";
  const apart = !!pageOf(V.page).apart; foot ??= $(".set-foot", settings); $("#set-title").textContent = apart ? "Apps" : "Settings"; const back = $(".set-top .ib", settings), to = V.backTo && apart ? "Back to Settings" : "Back to the chat"; back.ariaLabel = to; back.dataset.tip = `${to}  Esc`; back.dataset.a = apart ? "away" : "close"; $(".set-find", settings).hidden = apart; foot.hidden = apart || !!q;
  const p = pageOf(V.page), inner = p.render.sub?.();
  $("#paper").innerHTML = `<div class="sheet-of"><div class="top">${inner ? ib("chevronLeft", `Back to ${p.label}`, "leave", undefined) : ib("chevronLeft", p.apart ? (V.backTo ? "Back to Settings" : "Back to the chat") : "All settings", p.apart ? "away" : "list")}<h1 tabindex="-1">${esc(inner?.title ?? p.label)}</h1></div>${V.saveErr ? say2("bad not-saved", esc2(V.saveErr)) : ""}<div class="body">${inner?.html ?? p.render()}</div></div>`;
  $("#paper .top").classList.toggle("deep", !!inner);
  const parts = $$("#paper [data-part]"), host = $("#set-parts");
  if (host && parts.length > 1) host.innerHTML = parts.map((el) => `<button type="button" data-a="part" data-v="${esc(`${V.page}/${el.dataset.part}`)}" data-f="part:${esc(el.dataset.part)}">${esc(el.dataset.part)}</button>`).join("");
  place(); spy();
};
shell.after = () => cut(true);
shell.moved = () => { settings.classList.add("in-page"); cut(true); $("#set-list .row[aria-current]")?.scrollIntoView({ block: "nearest" }); };
/** Marks the section you are reading. */
function spy() {
  const paper = $("#paper"), parts = $$("[data-part]", paper), edge = paper.getBoundingClientRect().top + 120;
  const end = paper.scrollTop + paper.clientHeight >= paper.scrollHeight - 4 && paper.scrollTop > 0;
  const on = V.part ?? (end ? parts.at(-1) : parts.filter((p) => p.getBoundingClientRect().top <= edge).at(-1) ?? parts[0])?.dataset.part;
  for (const b of $$("#set-parts button")) b.toggleAttribute("aria-current", b.dataset.f === `part:${on}`), b.hasAttribute("aria-current") && b.setAttribute("aria-current", "location");
}
let held = 0;
acts.toOld = () => openPage("permissions", { part: "Rules", k: "old-rules", hit: true });
const jump = acts.part; acts.part = (v) => { jump(v); V.part = v.slice(v.indexOf("/") + 1); held = Date.now(); spy(); };
acts.leave = () => { const from = V.deep; V.deep = V.sub = V.sure = V.item = null; acts.draw(); ($(`#paper [data-v="${CSS.escape(from)}"]`) ?? $("#paper h1")).focus(); };
acts.list = () => { settings.classList.remove("in-page"); cut(); $("#set-list .row[aria-current]")?.focus(); };
acts.clearQ = () => { V.q = ""; $("#set-q").value = ""; acts.draw("set-q"); };
acts.invite = () => acts.say("The real app opens Invite teammates here");

let built = false, from = null;
export function open(id = V.page, more) {
  V.page = id; V.backTo = null;
  from = document.activeElement?.closest?.("#app") ? document.activeElement : $("#account"); const keep = bayNow();
  if (!built) {
    built = true; settings.innerHTML = shell.frame();
    $("#set-q").addEventListener("input", (e) => { V.q = e.target.value; forget(); shell.paint(); cut(); });
    settings.addEventListener("keydown", (e) => {
      const rows = $$("#set-list :is(.row,.hit-row,#set-parts button)");
      if (e.target.id === "set-q" && e.key === "Enter") { e.preventDefault(); return $(".hit-row", settings)?.click(); }
      if (!/^Arrow(Up|Down)$/.test(e.key) || !(e.target.id === "set-q" || rows.includes(e.target))) return;
      e.preventDefault(); const i = rows.indexOf(e.target); (e.key === "ArrowUp" && i <= 0 ? $("#set-q") : rows[Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))])?.focus();
    });
    $("#paper").addEventListener("scroll", () => { if (Date.now() - held > 400) V.part = null; spy(); }, { passive: true });
    // The section with the focus is the one you work in, also when a different one is at the top.
    $("#paper").addEventListener("focusin", (e) => { const part = e.target.closest("[data-part]")?.dataset.part; if (part) { V.part = part; held = Date.now(); spy(); } });
    $("#set-list").addEventListener("scroll", () => { place(); cut(); });
    new ResizeObserver(() => { place(); cut(); }).observe($("#set-side"));
  }
  settings.hidden = false; for (const el of ["#side", "#main", "#panel"]) $(el).inert = true;
  bay = keep; openPage(id, more); if (!more && narrow()) { settings.classList.remove("in-page"); $("#set-list .row[aria-current]").focus(); }
}
export function close() {
  if (pageOf(V.page).apart) V.page = V.backTo ?? "general";
  settings.hidden = true; hush(); V.q = ""; for (const el of ["#side", "#main", "#panel"]) $(el).inert = false;
  select(S.sel, true); const to = from?.isConnected && from.offsetParent ? from : $("#account"); to.focus({ preventScroll: true });
}
acts.close = close;
/** Skills stands in Apps. When Settings led there, the way back leads to Settings. */
export const leave = acts.away = () => (V.backTo && pageOf(V.page).apart ? openPage(V.backTo) : close());
