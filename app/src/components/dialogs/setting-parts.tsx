import {
  createContext, use, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type FormEvent, type ReactNode, type RefObject,
} from "react";
import { calm } from "../../lib/calm";
import { cx } from "../../lib/cx";
import type { IconName } from "../../lib/icon-paths";
import { copyText } from "../../ui/actions";
import { menuOpen, topDialog } from "../../ui/overlay-state";
import { Icon } from "../Icon";
import type { Target } from "./settings-search";
import { moveRadio, SettingText, type Choice, type RowText } from "./setting-rows";

/** What a page can do with the window around it. */
interface Frame {
  readonly page: RefObject<HTMLDivElement | null>;
  /** On a phone, leads back to the list of pages. */
  readonly toList?: (() => void) | undefined;
  readonly visit: (target: Target) => void;
}
export const SettingsFrame = createContext<Frame | null>(null);

/** Opens another place in Settings, such as a section of a different page. */
export function useVisit() {
  const frame = use(SettingsFrame);
  return (target: Target) => frame?.visit(target);
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> {
  icon: IconName;
  label: string;
  small?: boolean;
}
export const IconButton = ({ icon, label, small, className, title = label, ...rest }: IconButtonProps) => (
  <button type="button" {...rest} className={cx("s-ib", small && "is-small", className)} aria-label={label} title={title}>
    <Icon name={icon} size={small ? 16 : 20} />
  </button>
);

interface PageProps {
  title: string;
  /** The page that this one belongs to. */
  back?: { readonly label: string; readonly go: () => void } | undefined;
  children: ReactNode;
}
/** One page with its title. Only one of its `Item`s is open at a time. */
export function Page({ title, back, children }: PageProps) {
  const toList = use(SettingsFrame)?.toList;
  const heading = useRef<HTMLHeadingElement>(null);
  const isDeep = back !== undefined;
  useLayoutEffect(() => {
    if (isDeep) heading.current?.focus({ preventScroll: true });
  }, [isDeep]);
  return (
    <div className="settings-sheet">
      <div className="s-top">
        {back ? <IconButton icon="chevronLeft" label={`Back to ${back.label}`} data-action="settings-back" data-escape="" onClick={back.go} />
          : toList && <IconButton className="is-list" icon="chevronLeft" label="All settings" onClick={toList} />}
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
      </div>
      <Items>{children}</Items>
    </div>
  );
}

/**
 * The page one level deeper, if one is open. Leaving it puts the scroll position back,
 * and the focus on the `Way` or other `[data-way]` button that led there.
 */
export function useDeep<T extends string>(first?: T) {
  const page = use(SettingsFrame)?.page;
  const [deep, setDeep] = useState<T | undefined>(first);
  const left = useRef<{ readonly id: string; readonly top: number } | null>(null);
  useLayoutEffect(() => {
    const root = page?.current;
    if (!root) return;
    const from = left.current;
    if (deep !== undefined) root.scrollTop = 0;
    else if (from) {
      root.scrollTop = from.top;
      (root.querySelector<HTMLElement>(`[data-way="${CSS.escape(from.id)}"]`) ?? root.querySelector<HTMLElement>("h2"))?.focus({ preventScroll: true });
      left.current = null;
    }
  }, [deep, page]);
  const open = (id: T) => {
    left.current = { id, top: page?.current?.scrollTop ?? 0 };
    setDeep(id);
  };
  const leave = () => {
    left.current ??= deep === undefined ? null : { id: deep, top: 0 };
    setDeep(undefined);
  };
  return { deep, open, leave };
}

interface OpenItem {
  readonly item: string | null;
  readonly setItem: (id: string | null) => void;
}
const ItemContext = createContext<OpenItem | null>(null);

/** Keeps one of the `Item`s inside it open. */
export function Items({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<string | null>(null);
  const value = useMemo(() => ({ item, setItem }), [item]);
  return <ItemContext value={value}>{children}</ItemContext>;
}

export function useItems() {
  const items = use(ItemContext);
  if (!items) throw new Error("An Item needs Items around it");
  return items;
}

interface ItemProps extends RowText {
  id: string;
  icon?: IconName;
  /** Stands in place of the icon, such as an avatar. */
  lead?: ReactNode;
  mono?: boolean;
  /** Text at the end of the row, such as a `Status`. */
  right?: ReactNode;
  /** A control that stays in view beside the row. */
  side?: ReactNode;
  children: ReactNode;
}
/** A row that opens in place, with its actions inside. */
export function Item({ id, icon, lead = icon && <Glyph icon={icon} />, mono, right, side, children, ...text }: ItemProps) {
  const { item, setItem } = useItems();
  const isOpen = item === id;
  return (
    <div className="s-item" data-item={id}>
      <div className="s-item-line">
        <button type="button" className="s-item-head" aria-expanded={isOpen} onClick={() => setItem(isOpen ? null : id)}>
          {lead}
          <SettingText {...text} mono={mono} />
          {right}
          <Icon name="chevronDown" size={16} />
        </button>
        {side}
      </div>
      {isOpen && <div className="s-inside">{children}</div>}
    </div>
  );
}

interface WayProps extends RowText {
  /** The name of the page it leads to, as in `useDeep`. */
  to: string;
  onOpen: () => void;
  lead?: ReactNode;
  right?: ReactNode;
  disabled?: boolean;
  data?: Readonly<Record<`data-${string}`, string>>;
}
/** A row that leads to a page one level deeper, or to another page. */
export const Way = ({ to, onOpen, lead, right, disabled, data, ...text }: WayProps) => (
  <button type="button" className="setting-row s-way" data-way={to} disabled={disabled} onClick={onOpen} {...data}>
    {lead}
    <SettingText {...text} />
    {right}
    <Icon name="chevronRight" size={16} />
  </button>
);

export const Glyph = ({ icon }: { icon: IconName }) => <span className="s-ic"><Icon name={icon} size={20} /></span>;
export const Chip = ({ children }: { children: ReactNode }) => <em className="s-chip">{children}</em>;
export const Status = ({ kind, children }: { kind?: "on" | "ask" | "bad" | undefined; children: ReactNode }) => (
  <span className={cx("s-status", kind && `is-${kind}`)}>{children}</span>
);

const TELL_ICONS = { info: "info", good: "check", warn: "warn", bad: "warn" } as const satisfies Record<string, IconName>;
interface TellProps {
  kind?: keyof typeof TELL_ICONS;
  /** The button that solves it. */
  side?: ReactNode;
  children: ReactNode;
}
/** Says how things are. Only a problem interrupts a screen reader. */
export const Tell = ({ kind = "info", side, children }: TellProps) => (
  <div className={cx("s-tell", `is-${kind}`)} role={kind === "bad" ? "alert" : "status"}>
    <Icon name={TELL_ICONS[kind]} size={18} />
    <p>{children}</p>
    {side}
  </div>
);

export const Buttons = ({ end, children }: { end?: boolean; children: ReactNode }) => <div className={cx("s-buttons", end && "is-end")}>{children}</div>;
export const None = ({ children }: { children: ReactNode }) => <p className="s-none">{children}</p>;

export const Loading = ({ what }: { what: string }) => (
  <div className="s-loading" role="status"><p>Loading {what}…</p><i /><i /><i /><i /></div>
);

interface MeterProps {
  label: string;
  part: number;
  total: number;
  kind?: "near" | "full" | undefined;
}
export const Meter = ({ label, part, total, kind }: MeterProps) => (
  <div className={cx("meter", kind && `is-${kind}`)} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(part, total)}>
    <i style={{ width: `${total > 0 ? Math.min(100, (part / total) * 100) : 0}%` }} />
  </div>
);

interface SureProps {
  /** The question, with what happens. */
  children: ReactNode;
  confirm: string;
  /** Plain, for a step that the user can take back. */
  plain?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}
/** A question in place, before something that cannot be undone. Cancel and Escape give the focus back to the button that asked. */
export function Sure({ children, confirm, plain, busy, onConfirm, onCancel }: SureProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<Element | null>(null);
  useLayoutEffect(() => {
    from.current = document.activeElement;
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest", behavior: calm() ? "instant" : "smooth" });
  }, []);
  const cancel = () => {
    onCancel();
    const asked = from.current;
    if (asked instanceof HTMLElement) setTimeout(() => asked.isConnected && asked.focus());
  };
  return (
    <div className="s-sure" role="alertdialog" aria-labelledby={id} ref={box}>
      <p id={id}>{children}</p>
      <Buttons>
        <button type="button" className="pill" data-escape="" onClick={cancel}>Cancel</button>
        <button type="button" className={plain ? "pill is-solid" : "pill is-danger"} disabled={busy} onClick={onConfirm}>{confirm}</button>
      </Buttons>
    </div>
  );
}

interface SheetProps {
  title: string;
  confirm: string;
  onSubmit: () => void;
  onCancel?: (() => void) | undefined;
  disabled?: boolean | undefined;
  danger?: boolean;
  /** Another button beside the ones of the form. */
  also?: ReactNode;
  children: ReactNode;
}
/** The place where you fill something in. */
export function Sheet({ title, confirm, onSubmit, onCancel, disabled, danger, also, children }: SheetProps) {
  const id = useId();
  const [opener] = useState(() => globalThis.document?.activeElement);
  // When the form goes away with the focus in it, the button that opened it takes the focus back.
  useEffect(() => () => {
    if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) opener.focus();
  }, [opener]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form noValidate className="s-sheet" aria-labelledby={id} onSubmit={submit}>
      <h3 id={id}>{title}</h3>
      {children}
      <Buttons>
        {onCancel && <button type="button" className="pill" data-escape="" onClick={onCancel}>Cancel</button>}
        {also}
        <button type="submit" className={danger ? "pill is-danger" : "pill is-solid"} disabled={disabled}>{confirm}</button>
      </Buttons>
    </form>
  );
}

interface FieldIds {
  readonly id: string;
  readonly "aria-describedby": string | undefined;
  readonly "aria-invalid": true | undefined;
}
interface SettingFieldProps {
  label: string;
  /** For a field that stands alone, where the title around it says the same. */
  hideLabel?: boolean;
  note?: ReactNode;
  trouble?: string | undefined;
  /** Gets what ties the input to its label, its note and its problem. */
  children: (ids: FieldIds) => ReactNode;
}
export function SettingField({ label, hideLabel, note, trouble, children }: SettingFieldProps) {
  const id = useId();
  const noteId = note ? `${id}n` : undefined;
  const troubleId = trouble ? `${id}t` : undefined;
  return (
    <div className="s-field">
      <label htmlFor={id} className={hideLabel ? "sr" : undefined}>{label}</label>
      {children({ id, "aria-describedby": cx(noteId, troubleId) || undefined, "aria-invalid": trouble ? true : undefined })}
      {note && <small id={noteId}>{note}</small>}
      {trouble && <small className="is-trouble" id={troubleId} role="alert">{trouble}</small>}
    </div>
  );
}

export function Finder({ label, value, onType }: { label: string; value: string; onType: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onType("");
    input.current?.focus();
  };
  return (
    <div className="s-find">
      <Icon name="search" size={17} />
      <input ref={input} type="text" aria-label={label} placeholder={label} autoComplete="off" value={value} onChange={({ target }) => onType(target.value)} />
      {value && <IconButton small icon="close" label="Clear search" data-escape="" onClick={clear} />}
    </div>
  );
}

interface BigProps<T> {
  label: string;
  name: string;
  choices: readonly (Choice<T> & { readonly note: string })[];
  value: T | undefined;
  onPick: (value: T) => void;
  disabled?: boolean | undefined;
}
/** A few choices that each need a line of explanation. */
export function BigChoices<T>({ label, name, choices, value, onPick, disabled }: BigProps<T>) {
  const known = choices.some((choice) => choice.value === value);
  return (
    <div className="s-bigs" role="radiogroup" aria-label={label} data-pick={name} onKeyDown={moveRadio}>
      {choices.map((choice, index) => (
        <button
          key={index} type="button" className="s-big" role="radio" aria-checked={choice.value === value} disabled={disabled}
          tabIndex={choice.value === value || (!known && index === 0) ? 0 : -1} onClick={() => onPick(choice.value)}
        >
          <i />
          <span><b>{choice.label}</b><small>{choice.note}</small></span>
        </button>
      ))}
    </div>
  );
}

export const Tick = ({ on, onToggle, disabled, children }: { on: boolean; onToggle: () => void; disabled?: boolean; children: ReactNode }) => (
  <label className="s-tick"><input type="checkbox" checked={on} disabled={disabled} onChange={onToggle} /><span>{children}</span></label>
);

/** Text to read on demand, such as release notes. */
export const Log = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <details className="s-log"><summary>{title}</summary>{children}</details>
);

/** A command or a text to copy. */
export const CodeLine = ({ text, copyLabel, copied = "Copied" }: { text: string; copyLabel: string; copied?: string }) => (
  <div className="s-code-line">
    <pre className="s-code">{text}</pre>
    <IconButton icon="copy" label={copyLabel} title="Copy" onClick={() => void copyText(text, copied)} />
  </div>
);

/** Escape first leaves the question, the form or the deeper page that is open last. Only then does it close the window. */
export function useEscapeSteps(page: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || menuOpen()) return;
      const root = page.current;
      if (!root || root.closest("dialog") !== topDialog()) return;
      const last = [...root.querySelectorAll<HTMLElement>("[data-escape]")].at(-1);
      if (!last) return;
      event.preventDefault();
      if (!event.repeat) last.click();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [page]);
}
