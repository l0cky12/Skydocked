import { $, avatar, botOf, copy, esc, hidePop, icon, menu, shownBots, toast } from "../chat-mockup/app.js";
import { V, facts } from "./state.js";

export { avatar, botOf, esc, icon, shownBots, toast };
export const acts = {}, changed = {};
let ids = 0;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const at = (a, v, more = "") => `data-a="${a}"${v === undefined ? "" : ` data-v="${esc(v)}"`} ${more}`;

// A voice command uses the words on the button, so the longer name has them too.
const spoken = (label, name) => (name.toLowerCase().includes(label.toLowerCase()) ? name : `${label}: ${name}`);
export const btn = (label, a, v, { main, bad, ic, off, name, busy } = {}) =>
  `<button type="button" class="pill${main ? " main" : ""}${bad ? " bad" : ""}" ${at(a, v)} data-f="${esc(`${a}:${v ?? ""}:${label}`)}"${off ? " disabled" : ""}${busy ? ' aria-busy="true"' : ""}${name ? ` aria-label="${esc(spoken(label, name))}"` : ""}>${ic ? icon(ic) : ""}<span>${esc(label)}</span></button>`;
export const ib = (ic, label, a, v, { off, tip = label, pressed, sm } = {}) =>
  `<button type="button" class="ib${sm ? " sm" : ""}" ${at(a, v)} data-f="${esc(`${a}:${v ?? ""}`)}" aria-label="${esc(label)}" data-tip="${esc(tip)}"${off ? " disabled" : ""}${pressed === undefined ? "" : ` aria-pressed="${pressed}"`}>${icon(ic)}</button>`;

/** A setting: its name and what it does on the left, its control on the right. */
export function row(label, note, control = "", { k, lead = "", state = "", wide, tag = "" } = {}) {
  const id = `r${++ids}`;
  return `<div class="set${wide ? " wide" : ""}${state ? ` is-${state}` : ""}" data-k="${k ?? slug(label)}" role="group" aria-labelledby="${id}">${lead}<div class="t"><b id="${id}">${esc(label)}${tag}</b>${note ? `<small>${note}</small>` : ""}</div>${control ? `<div class="c">${control}</div>` : ""}</div>`;
}
export const toggle = (label, note, name, { k, off } = {}) =>
  `<button type="button" class="set sw" role="switch" aria-checked="${!!V[name]}" data-k="${k ?? slug(label)}" ${at("flip", name)} data-f="flip:${name}"${off ? " disabled" : ""}><span class="t"><b>${esc(label)}</b>${note ? `<small>${note}</small>` : ""}</span><i></i></button>`;
/** A choice from a short list that opens as a menu. Options are texts or [value, label, note]. */
const lists = new Map();
export function pick(label, name, options, { set, value = V[name] } = {}) {
  lists.set(name, { options: options.map((o) => (Array.isArray(o) ? o : [o, o])), set, value });
  const now = lists.get(name).options.find((o) => o[0] === value);
  return `<button type="button" class="pick-one" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(`${label}: ${now?.[1] ?? (value || "Choose")}`)}" ${at("pick", name)} data-f="pick:${esc(name)}"><span>${esc(now?.[1] ?? (value || "Choose"))}</span>${icon("chevronDown")}</button>`;
}
acts.pick = (name, el) => {
  const { options, set, value } = lists.get(name);
  menu(el, options.map(([v, label, note], i) => ({
    run: () => (set ? set(v) : acts.put(name, v)),
    html: `<button class="mi" role="menuitemradio" aria-checked="${v === value}" data-mi="${i}"><span class="l">${esc(label)}${note ? `<small>${esc(note)}</small>` : ""}</span>${v === value ? icon("check") : ""}</button>`,
  })), "down-end");
};
/** Two to four short choices, all in view. */
export const seg = (label, name, options) =>
  `<div class="levels" role="radiogroup" aria-label="${esc(label)}">${options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o], on = V[name] === v; return `<button type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" ${at("seg", `${name}=${v}`)} data-f="seg:${name}=${esc(v)}">${esc(t)}</button>`; }).join("")}</div>`;
acts.seg = (pair) => { const i = pair.indexOf("="); acts.put(pair.slice(0, i), pair.slice(i + 1)); };
acts.flip = (name) => acts.put(name, !V[name]);

export const field = (label, name, { type = "text", note = "", hint = "", area, need, err, auto = "off", live, rows = 3, max, hide } = {}) => {
  const id = `f-${name}`, about = [note && `${id}-n`, err && `${id}-e`].filter(Boolean).join(" ");
  const common = `id="${id}" data-in="${name}" data-f="in:${name}"${live ? " data-live" : ""} placeholder="${esc(hint)}" autocomplete="${auto}"${need ? " required" : ""}${about ? ` aria-describedby="${about}"` : ""}${err ? ' aria-invalid="true"' : ""}${max ? ` maxlength="${max}"` : ""}`;
  return `<div class="fld"><label for="${id}"${hide ? ' class="sr"' : ""}>${esc(label)}${need || hide ? "" : ""}</label>${area ? `<textarea ${common} rows="${rows}">${esc(V[name] ?? "")}</textarea>` : `<input ${common} type="${type}" value="${esc(V[name] ?? "")}">`}${note ? `<small id="${id}-n">${note}</small>` : ""}${err ? `<small class="err" id="${id}-e" role="alert">${esc(err)}</small>` : ""}</div>`;
};
export const finder = (label, name) => `<div class="find-in">${icon("search")}<input type="text" id="f-${name}" data-in="${name}" data-f="in:${name}" data-live aria-label="${esc(label)}" placeholder="${esc(label)}" value="${esc(V[name] ?? "")}" autocomplete="off">${V[name] ? ib("close", "Clear search", "put", `${name}=`, { sm: true }) : ""}</div>`;
/** The place where you fill something in. It is stone, like the message box. */
export const sheet = (title, body, done, label, { cancel, off, bad, also = "" } = {}) =>
  `<form novalidate class="sheet" data-form="${done}" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${body}<div class="btns">${cancel ? btn("Cancel", cancel) : ""}${also}<button class="pill main${bad ? " bad" : ""}" data-f="submit:${done}"${off ? " disabled" : ""}>${esc(label)}</button></div></form>`;
/** A row that opens in place, with its actions inside. `side` stays in view beside it. */
export const item = (id, title, note, body, { ic, lead = `<span class="ic">${icon(ic)}</span>`, tag = "", right = "", side = "", mono, k = `item-${id}` } = {}) => {
  const on = V.item === id;
  return `<div class="item${on ? " open" : ""}" data-k="${esc(k)}"><div class="line"><button type="button" class="head" aria-expanded="${on}" data-a="put" data-v="item=${on ? "" : esc(id)}" data-f="item:${esc(id)}">${lead}<span class="l"><b${mono ? ' class="mono"' : ""}>${esc(title)}${tag}</b>${note ? `<small>${note}</small>` : ""}</span>${right}${icon("chevronDown")}</button>${side}</div>${on ? `<div class="inside">${body()}</div>` : ""}</div>`;
};
/** A row that leads to a page one level deeper. */
export const way = (label, note, v, { lead = "", right = "", tag = "", a = "deep", k } = {}) =>
  `<button type="button" class="set way" ${at(a, v)} data-f="${a}:${esc(v)}" data-k="${k ?? slug(label)}">${lead}<span class="t"><b>${esc(label)}${tag}</b>${note ? `<small>${note}</small>` : ""}</span>${right}${icon("chevronRight")}</button>`;
export const chip = (text) => (text ? ` <em class="chip-s">${esc(text)}</em>` : "");
export const two = (a, b) => `<div class="two">${a}${b}</div>`;
export const lbl = (label, control, note = "") => `<div class="fld"><span class="lbl">${esc(label)}</span>${control}${note ? `<small>${note}</small>` : ""}</div>`;
/** A few choices that each need a line of explanation. Options are [value, title, note]. */
export const bigs = (label, name, options, k) => `<div class="bigs" role="radiogroup" aria-label="${esc(label)}" data-k="${k ?? slug(label)}">${options.map(([v, t, note]) => `<button type="button" class="big" role="radio" aria-checked="${V[name] === v}" tabindex="${V[name] === v ? 0 : -1}" data-a="seg" data-v="${name}=${v}" data-f="seg:${name}=${v}"><span class="dot"></span><span class="t"><b>${t}</b><small>${note}</small></span></button>`).join("")}</div>`;
export const code = (text, name) => `<div class="code-line"><pre class="code">${esc(text)}</pre>${ib("copy", name, "copyText", text, { tip: "Copy" })}</div>`;
export const tick = (label, name) => `<label class="tick"><input type="checkbox" data-in="${name}" data-f="in:${name}"${V[name] ? " checked" : ""}><span>${label}</span></label>`;

/** A question before something that cannot be undone. */
export const sure = (text, yes, a, v, no, bad = true) => `<div class="sure" role="alertdialog" aria-label="${esc(text)}"><p>${esc(text)}</p><div class="btns">${btn("Cancel", no ?? "sure")}${btn(yes, a, v, bad ? { bad } : { main: true })}</div></div>`;
acts.copyText = (text) => copy(text, "Copied");
// The question scrolls into view and takes the focus. Cancel and Escape give it back to the button that asked.
let asked = null;
acts.sure = (key) => {
  if (key) asked = document.activeElement?.closest?.("#settings [data-f]")?.dataset.f ?? null;
  acts.put("sure", key || null, key ? undefined : asked ?? undefined);
  const box = key && document.querySelector("#paper .sure"); if (!box) return;
  box.querySelector("button").focus({ preventScroll: true }); box.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" });
};

/** `quiet` hides the title for the eye when the first row says the same. */
export const section = (title, body, { note, side = "", k } = {}) =>
  `<section class="part" data-part="${esc(title)}" data-k="${k ?? slug(title)}" aria-labelledby="h-${slug(title)}"><header><h2 id="h-${slug(title)}" tabindex="-1">${esc(title)}</h2>${side}</header>${note ? `<p class="about">${note}</p>` : ""}${body}</section>`;
export const fact = (label, value, k) => row(label, "", `<span class="val">${value}</span>`, { k });
export const say2 = (kind, text, button = "") => `<div class="tell ${kind}" role="${kind.startsWith("bad") ? "alert" : "status"}">${icon(kind.startsWith("bad") ? "warn" : kind === "ok" ? "check" : "info")}<p>${text}</p>${button}</div>`;
export const status = (text, kind = "") => `<span class="st ${kind}">${esc(text)}</span>`;
export const meter = (label, part, total, kind = "") => `<div class="meter ${kind}" role="meter" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${Math.min(part, total)}"><i style="width:${Math.min(100, (part / total) * 100)}%"></i></div>`;
export const shut = () => { hidePop(true); };

/** What a page shows while its data is on the way, or when it did not come. */
export function wait(what, body) {
  if (facts.data === "loading") return `<div class="loading" role="status"><p>Loading ${what}…</p><i></i><i></i><i></i><i></i></div>`;
  if (facts.data === "old") return say2("warn", `Update your Home server to see ${what} here. Nothing was changed.`);
  if (facts.data === "error") return say2("bad", `Skydocked could not load ${what}. Your settings are safe. Check your connection${facts.where === "home" ? " and that your Home server is up to date" : ""}, then try again.`, btn("Try again", "reload"));
  return body();
}
export const later = (ms, run) => setTimeout(run, ms);
export const focusOn = (f) => setTimeout(() => $(`#settings [data-f="${CSS.escape(f)}"]`)?.focus(), 0);
