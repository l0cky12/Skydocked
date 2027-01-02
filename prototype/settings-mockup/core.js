import { $, $$, esc, hidePop, icon, pop, root, say, still } from "../chat-mockup/app.js";
import { findSettings, markedParts, reasonFor } from "../../app/src/components/dialogs/settings-search.ts";
import { V, facts } from "./state.js";
import { acts, changed } from "./kit.js";
import { refusal, refuse } from "./saves.js";
import { WORDS } from "./words.js";

/** The shell decides where the page stands and how you move between pages. */
export const shell = { pages: [], frame: () => "", after: () => {}, moved: () => {} };
export const settings = $("#settings"), pageOf = (id) => shell.pages.find((p) => p.id === id);
const paper = () => $("#paper", settings);

const keyOf = (el) => el?.closest?.("[data-f]")?.dataset.f;
acts.draw = (focus) => {
  const at = document.activeElement, mine = settings.contains(at), was = mine && at.matches(".sw") ? at.ariaChecked : null, key = focus ?? (mine ? keyOf(at) : null), caret = !focus && mine && at.selectionStart != null && at.type !== "color" ? [at.selectionStart, at.selectionEnd] : null;
  const top = paper()?.scrollTop ?? 0;
  apply(); shell.paint();
  if (paper()) paper().scrollTop = top;
  if (key) { const el = $(`[data-f="${CSS.escape(key)}"]`, settings) ?? (mine ? nearby(key) : null); el?.focus({ preventScroll: !focus }); if (el?.disabled) heading(el); slide(el, was); if (caret && el?.setSelectionRange) try { el.setSelectionRange(...caret); } catch {} }
  shell.after();
};
// The page is drawn again after each press. The switch starts from its old side, so that it still slides.
function slide(el, was) {
  if (!was || !el?.matches(".sw") || el.ariaChecked === was) return;
  const now = el.ariaChecked; el.ariaChecked = was; el.lastElementChild.getBoundingClientRect(); getComputedStyle(el.lastElementChild, "::after").transform; el.ariaChecked = now;
}
// A button that the press turned off cannot keep the focus. The heading above it takes it, so that Tab goes on from there.
const heading = (el) => { const h = $("h2", el.closest("[data-part]") ?? undefined) ?? $("#paper h1", settings); h.tabIndex = -1; h.focus({ preventScroll: true }); };
// A button that the press removed hands the focus to what replaced it, so that the keyboard keeps its place.
const nearby = (key) => $(`[data-v="${CSS.escape(key.split(":").slice(1, -1).join(":"))}"]`, settings) ?? $("#paper h1", settings);
acts.put = (name, v, focus) => {
  if (v === undefined || v instanceof Element) { const i = name.indexOf("="); [name, v] = [name.slice(0, i), name.slice(i + 1)]; }
  V[name] = v; acts.draw(focus);
};
// Cancel, Escape and Save give the focus back to the control that opened the form.
let opener = null;
acts.sub = (sub) => { if (!V.sub) opener = keyOf(document.activeElement); V.sub = sub; V.sure = null; changed.fill?.(sub); acts.draw(); const first = $(".sheet :is(input,textarea):not([disabled])", settings); first?.focus({ preventScroll: true }); $(".sheet", settings)?.scrollIntoView({ block: "nearest", behavior: still() ? "instant" : "smooth" }); };
acts.back = (focus) => { const was = V.sub; V.sub = null; V.fErr = ""; acts.draw(focus || undefined); if (!focus) ($(`[data-f="${CSS.escape(opener ?? "")}"]`, settings) ?? $(`[data-a="sub"][data-v="${CSS.escape(was ?? "")}"]`, settings))?.focus(); };
// A deeper page has its own title. `sub` stays free for the form that is open on it.
acts.deep = (v) => { V.saveErr = ""; V.deep = v; V.sub = V.sure = V.item = null; V.fErr = ""; changed.deep?.(v); acts.draw(); paper().scrollTop = 0; $("#paper h1", settings)?.focus({ preventScroll: true }); };
acts.reload = () => { facts.data = "loading"; acts.bar(); acts.draw(); setTimeout(() => { facts.data = "ready"; acts.bar(); acts.draw(); }, 800); };
acts.bar = () => {};

const HEX = { red: ["#c2202c", "#ff8087"], orange: ["#b34a00", "#ff9a4d"], amber: ["#8f5f00", "#f2b63c"], green: ["#0b7a43", "#4fd08b"], teal: ["#0b766b", "#45cdbd"], blue: ["#1259c3", "#7fb2ff"], purple: ["#5b3bd6", "#a08bff"], pink: ["#b81868", "#ff85bd"] };
export const TONE = { pip: "purple", marlow: "green", quill: "purple", tally: "blue", sprocket: "orange", juno: "pink", fern: "teal", crew: "green" };
export const look = { bot: () => "marlow" };
/** Puts the look on the whole mock-up, so that a choice shows at once. */
export function apply() {
  const dark = V.theme === "system" ? matchMedia("(prefers-color-scheme:dark)").matches : V.theme === "dark", tone = V.accent === "bot" ? TONE[look.bot()] ?? "purple" : V.accent;
  root.dataset.theme = dark ? "dark" : "light"; root.dataset.density = V.density;
  root.style.setProperty("--brand", HEX[tone][dark ? 1 : 0]);
  // The color of a Bot belongs to its chat. The dot for a new message keeps the color of the app.
  root.style.setProperty("--dot", HEX[V.accent === "bot" ? "purple" : V.accent][dark ? 1 : 0]);
}

/** A message belongs to the page where it came up. */
export const hush = () => $("#toast").classList.remove("on");
export function openPage(id, { part, k, keep, hit, deep, item, f } = {}) {
  if (pageOf(id)?.apart && V.page !== id) V.backTo = V.page;
  if (!keep) V.sub = V.deep = null; V.sure = null; V.page = id; V.part = null; V.want = V.saveErr = ""; hidePop(); hush();
  if (deep) { changed.deep?.(deep); V.deep = deep; } if (item) V.item = item;
  acts.draw(); if (paper()) paper().scrollTop = 0; shell.moved(part);
  const own = f && $(`#paper [data-f="${CSS.escape(f)}"]`, settings), target = own?.closest("[data-k]") || (k && ($(`#paper [data-k="${CSS.escape(k)}"]`, settings))) || (part && $(`#paper [data-part="${CSS.escape(part)}"]`, settings));
  if (!target) { $("#paper h1", settings)?.focus({ preventScroll: true }); return say(pageOf(id)?.label ?? ""); }
  target.scrollIntoView({ block: k ? "center" : "start", behavior: "instant" });
  if (k || hit) { const mark = k ? target : $("h2", target); mark.classList.add("found"); setTimeout(() => mark.classList.remove("found"), 1800); }
  const to = (own && !own.disabled && own) || (k && target.dataset.part === undefined && (target.matches("button") ? target : $("button:not([disabled]),input,textarea", target))) || $("h2,h3", target) || target; if (!to.matches("button,input,textarea")) to.tabIndex = -1; to.focus({ preventScroll: true });
}
acts.page = (id) => openPage(id);
acts.part = (v) => { const [id, part] = v.split("/"); openPage(id, { part }); };

const words = (text) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
let places = null, more = null;
/** Reads the pages themselves, so a result can never lead to a setting that is not there. `more` has the buttons and the deeper pages. They come after every other result. */
export function index() {
  const box = document.createElement("div"), place = (kind, page, path, label, note, go) => ({ key: [...path, label].join(" › "), kind, label, path, note, target: { page: page.id, ...go }, fields: [label, WORDS[label] ?? "", note, path.join(" ")].map(words) });
  const own = [V.sub, V.deep, V.item], extra = shell.extra(), found = extra.map((e) => place("page", { id: e.id }, e.path ?? [], e.label, e.note, { act: e.act, icon: e.icon })); V.sub = V.deep = V.item = null; more = [];
  const buttons = (el, page, path, go) => { for (const b of $$(".pill", el)) { const label = b.textContent.trim(); if (!b.closest(".sheet,.chips,.order,.tell") && ![...found, ...more].some((e) => e.label === label && e.path.join() === path.join())) more.push(place("setting", page, path, label, "", { ...go, k: b.closest("[data-k]")?.dataset.k, f: b.dataset.f })); } };
  found.forEach((e, i) => { e.fields[1] = words(extra[i].words); });
  for (const page of shell.pages) {
    if (page.apart) continue;
    found.push(place("page", page, [], page.label, "", {})); box.innerHTML = page.render();
    for (const el of $$("[data-part]", box)) {
      const part = el.dataset.part; if (part !== page.label) found.push(place("section", page, [page.label], part, $(".about:not(.fine)", el)?.textContent ?? "", { part }));
      for (const it of $$(".set,.big,.rules,.does li,[data-place]", el)) {
        if (it.closest(".sheet,.item,.drawer")) continue;
        const name = $("b,h3,.l", it), label = it.dataset.place ?? [...name.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim();
        if (label && label !== part) found.push(place("setting", page, [page.label, part], label, $("small", it)?.textContent ?? "", { part, k: it.dataset.k ?? it.closest("[data-k]").dataset.k }));
      }
      buttons(el, page, part === page.label ? [part] : [page.label, part], { part });
    }
    for (const [deep, item] of page.render.deeps?.() ?? []) {
      V.deep = deep; V.item = item; const inner = page.render.sub(); box.innerHTML = inner.html;
      for (const el of $$("[data-part]", box)) {
        const part = el.dataset.part, path = [page.label, inner.title], go = { part, deep, item };
        more.push(place("section", page, path, part, $(".about:not(.fine)", el)?.textContent ?? "", go));
        for (const it of $$(".set", el)) { const label = $("b", it).textContent.trim(); if (!it.closest(".sheet,.item") && label !== part) more.push(place("setting", page, [...path, part], label, $("small", it)?.textContent ?? "", { ...go, k: it.dataset.k, f: it.dataset.f })); }
        buttons(el, page, [...path, part], go);
      }
      V.deep = V.item = null;
    }
  }
  [V.sub, V.deep, V.item] = own; return (places = found);
}
// "Speech to text" and "text to speech" have the same words, so the first one gets a word of its own.
// "API keys" also finds "API key", and "colour" finds "color". What fits the exact word comes first.
const asked = (q) => q.replace(/(?:speech|voice)[\s-]*to[\s-]*text/gi, "stt").replace(/colour/gi, "color"), single = (q) => asked(q).replace(/(\p{L}{2,}[^s\s])s\b/giu, "$1");
export const find = (q) => { const all = places ?? index(); return [...new Set([all, more].flatMap((l) => [...findSettings(asked(q), l), ...findSettings(single(q), l)]))]; };
export const forget = () => (places = null);
export function results(q) {
  const hits = find(q).slice(0, 12), key = single(q), mark = (t) => markedParts(t, key).map((p, i) => (i % 2 ? `<mark>${esc(p)}</mark>` : esc(p))).join("");
  return hits.length ? `<div class="hits" role="list">${hits.map((h, i) => `<div role="listitem"><button type="button" class="hit-row" data-a="go" data-v="${i}" data-f="go:${i}">${icon(h.target.icon ?? pageOf(h.target.page)?.icon ?? "star")}<span class="l"><b>${mark(h.label)}</b><small>${mark(h.path.join(", ") || (h.target.act ? "Below the pages" : pageOf(h.target.page)?.apart ? "In Apps" : "Page"))}</small>${reasonFor(h, key) ? `<small class="why">${mark(reasonFor(h, key))}</small>` : ""}</span></button></div>`).join("")}</div>` : `<p class="none2">No setting matches “${esc(q)}”. Try another word, such as “sound” or “password”.</p>`;
}
acts.go = (i) => { const q = V.q, h = find(q)[i]; V.q = ""; if (!h.target.act) { openPage(h.target.page, { ...h.target, hit: true }); V.want = h.target.page === "vault" ? q : ""; return; } acts.clearQ(); acts[h.target.act](); };

/** The search found something behind the lock. Once the Vault is open, the page goes there. */
acts.resume = () => { const q = V.want; V.want = ""; forget(); const h = q && find(q).find((x) => x.target.page === "vault" && x.target.part && x.target.k !== "lock-vault"); if (h) openPage("vault", { ...h.target, hit: true }); };

// What is missing shows under its field, in the same place and look as every other error.
function missing(form) {
  const bad = $$("input,textarea", form).filter((el) => { if (!el.value.trim()) el.value = ""; return !el.validity.valid; });
  for (const el of $$("input,textarea", form)) fine(el);
  for (const el of bad) {
    const name = $(`label[for="${CSS.escape(el.id)}"]`, form)?.textContent ?? "", note = document.createElement("small"); note.className = "err need"; note.id = `${el.id}-need`; note.setAttribute("role", "alert");
    note.textContent = el.validity.valueMissing ? `Fill in “${name}”.` : el.type === "email" ? "Enter an email address, such as sam@example.com." : "Enter an address that starts with https://.";
    el.ariaInvalid = "true"; el.setAttribute("aria-describedby", `${el.getAttribute("aria-describedby") ?? ""} ${note.id}`.trim()); (el.closest(".fld") ?? el.parentElement).append(note);
  }
  bad[0]?.focus(); return bad.length;
}
function fine(el) {
  const note = $(`#${CSS.escape(el.id)}-need`, settings); if (!note) return;
  note.remove(); el.removeAttribute("aria-invalid"); el.setAttribute("aria-describedby", el.getAttribute("aria-describedby").replace(`${el.id}-need`, "").trim());
}

// A press that the chosen state refuses leaves everything as it was and says why.
function press(name, v, el) {
  const no = refusal(name, v, el); V.saveErr = "";
  if (!no) { $(".not-saved", settings)?.remove(); return acts[name]?.(v, el); }
  refuse(no); acts.draw();
}
settings.addEventListener("click", (e) => {
  const el = e.target.closest("[data-a]"); if (!el || el.disabled) return;
  press(el.dataset.a, el.dataset.v, el);
});
settings.addEventListener("submit", (e) => { e.preventDefault(); const [name, v] = e.target.dataset.form.split(":"); for (const el of $$("[data-in]", e.target)) V[el.dataset.in] ??= ""; if (missing(e.target)) return; press(name, v, e.target); });
settings.addEventListener("input", (e) => { const n = e.target.dataset.in; if (!n) return; fine(e.target); V[n] = e.target.type === "checkbox" ? e.target.checked : e.target.value; if (changed[n]) return changed[n](); if (e.target.type === "checkbox" || e.target.dataset.live !== undefined) acts.draw(); });
settings.addEventListener("keydown", (e) => {
  const radio = e.target.closest("[role=radio]"); if (!radio || !/^Arrow/.test(e.key)) return;
  e.preventDefault(); const all = $$("[role=radio]", radio.closest("[role=radiogroup]")), next = all[(all.indexOf(radio) + (/Right|Down/.test(e.key) ? 1 : all.length - 1)) % all.length]; next.click(); $(`[data-f="${CSS.escape(next.dataset.f)}"]`, settings)?.focus();
});
// The menu stands outside Settings, and its choice may redraw the button that opened it.
pop.addEventListener("click", () => setTimeout(() => { if (settings.hidden || !pop.hidden || document.activeElement !== document.body) return; $("#paper h1", settings)?.focus({ preventScroll: true }); }));
