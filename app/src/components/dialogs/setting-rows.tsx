import { useId, type KeyboardEvent, type ReactNode } from "react";
import { openMenu } from "../../ui/overlay-state";
import { useView, view } from "../../ui/session";
import type { Prefs, Toggle } from "../../ui/state";
import { cssVars } from "../Avatar";
import { Icon } from "../Icon";
import { Switch } from "../Switch";

interface SectionProps {
  title?: string;
  /** What the whole section does, above its rows. */
  about?: ReactNode;
  /** Stands at the end of the title, such as a button that adds something. */
  side?: ReactNode;
  children?: ReactNode;
}
export function Section({ title, about, side, children }: SectionProps) {
  const id = useId();
  return (
    <section data-part={title} aria-labelledby={title && id}>
      {title && <header className="s-head"><h3 id={id} tabIndex={-1}>{title}</h3>{side}</header>}
      {about && <p className="s-about">{about}</p>}
      <div className="setting-card">{children}</div>
    </section>
  );
}

export interface RowText {
  label: ReactNode;
  note?: ReactNode;
  source?: string;
}
export const SettingText = ({ label, note, source, mono }: RowText & { mono?: boolean | undefined }) => (
  <span className="setting-text">
    <b className={mono ? "s-mono" : undefined}>{label}</b>
    {note && <small>{note}</small>}
    {source && <code>{source}</code>}
  </span>
);

interface RowProps extends RowText {
  lead?: ReactNode;
  children?: ReactNode;
}
export const Row = ({ lead, children, ...text }: RowProps) => (
  <div className="setting-row">
    {lead}
    <SettingText {...text} />
    {children && <div className="setting-side">{children}</div>}
  </div>
);

export const Fact = ({ label, value, note }: Omit<RowProps, "children" | "lead"> & { value: string }) => (
  <Row label={label} note={note}>
    <span className="fact">{value}</span>
  </Row>
);

export const setPref = <K extends keyof Prefs>(key: K, value: Prefs[K]) => view.set({ prefs: { ...view.get().prefs, [key]: value } });

interface SwitchRowProps {
  label: string;
  note?: ReactNode;
  on: boolean;
  onToggle: () => void;
  disabled?: boolean | undefined;
  /** Stands before the switch, such as the keys that it turns on. */
  beside?: ReactNode;
  data?: Readonly<Record<`data-${string}`, string>>;
}
/** A click anywhere on the row turns the switch. */
export const SwitchRow = ({ label, note, disabled = false, beside, ...rest }: SwitchRowProps) => (
  <label className="setting-row" data-off={disabled || undefined}>
    <SettingText label={label} note={note} />
    {beside}
    <Switch large label={label} disabled={disabled} type="button" {...rest} />
  </label>
);

export function ToggleRow({ name, ...row }: { label: string; name: Toggle; note?: ReactNode; disabled?: boolean; beside?: ReactNode }) {
  const on = useView((v) => v.prefs[name]);
  return <SwitchRow {...row} on={on} data={{ "data-toggle": name }} onToggle={() => setPref(name, !on)} />;
}

export interface Choice<T> {
  readonly value: T;
  readonly label: string;
  /** Explains the choice in its menu. */
  readonly note?: string;
}
interface PickProps<T> {
  label: string;
  name: string;
  choices: readonly Choice<T>[];
  value: T;
  onPick: (value: T) => void;
  disabled?: boolean;
}
export function PickButton<T>({ label, name, choices, value, onPick, disabled }: PickProps<T>) {
  const entries = choices.map((choice) => ({ label: choice.label, note: choice.note, checked: choice.value === value, run: () => onPick(choice.value) }));
  const chosen = choices.find((choice) => choice.value === value)?.label;
  return (
    <button
      type="button"
      className="select"
      data-pick={name}
      disabled={disabled}
      aria-haspopup="menu"
      aria-label={`${label}: ${chosen}`}
      onClick={(event) => openMenu(event.currentTarget, entries, { side: "end", width: choices.some((choice) => choice.note) ? 230 : 170 })}
    >
      {chosen}
      <Icon name="chevronDown" size={13} />
    </button>
  );
}

export const PickRow = <T,>({ note, ...pick }: PickProps<T> & { note?: ReactNode }) => (
  <Row label={pick.label} note={note}>
    <PickButton {...pick} />
  </Row>
);

export interface Swatch<T> extends Choice<T> {
  readonly tone: string;
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function moveRadio(event: KeyboardEvent<HTMLElement>) {
  const step = STEPS[event.key];
  if (!step) return;
  const radios = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')];
  const next = radios.at((radios.findIndex((radio) => radio === event.target) + step) % radios.length);
  next?.focus();
  next?.click();
  event.preventDefault();
}

/** Two to four short choices, all in view. */
export function Levels<T>({ label, name, choices, value, onPick, disabled }: PickProps<T>) {
  const known = choices.some((choice) => choice.value === value);
  return (
    <div className="s-levels" role="radiogroup" aria-label={label} data-pick={name} onKeyDown={moveRadio}>
      {choices.map((choice, index) => (
        <button
          key={choice.label} type="button" role="radio" aria-checked={choice.value === value} disabled={disabled}
          tabIndex={choice.value === value || (!known && index === 0) ? 0 : -1} onClick={() => onPick(choice.value)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

export const LevelRow = <T,>({ note, ...pick }: PickProps<T> & { note?: ReactNode }) => (
  <Row label={pick.label} note={note}>
    <Levels {...pick} />
  </Row>
);

interface SwatchProps<T> extends Omit<PickProps<T>, "choices"> {
  choices: readonly Swatch<T>[];
  note?: ReactNode;
  /** A control for a color that is not in the list. */
  children?: ReactNode;
}
export function SwatchRow<T>({ label, name, choices, value, onPick, note, children }: SwatchProps<T>) {
  const chosen = choices.find((choice) => choice.value === value);
  return (
    <Row label={label} note={note ?? chosen?.label}>
      <div className="swatches" role="radiogroup" aria-label={label} data-pick={name} onKeyDown={moveRadio}>
        {choices.map((choice, index) => (
          <button
            key={choice.label}
            type="button"
            role="radio"
            aria-checked={choice === chosen}
            aria-label={choice.label}
            title={choice.label}
            tabIndex={choice === chosen || (!chosen && index === 0) ? 0 : -1}
            style={cssVars({ "--tone": choice.tone })}
            onClick={() => onPick(choice.value)}
          />
        ))}
        {children}
      </div>
    </Row>
  );
}
