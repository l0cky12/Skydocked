import { createContext, use, useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { troubleOf } from "../../native/bridge";
import { Buttons, SettingField, Tell } from "../dialogs/setting-parts";
import { Section } from "../dialogs/setting-rows";

/** Runs a request once at a time. `done` is skipped when the user left the page in the meantime. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  const run = async (action: () => void | Promise<void>, done?: () => void, failed?: (error: unknown) => boolean) => {
    setBusy(true);
    setTrouble("");
    try {
      await action();
      if (here.current) done?.();
    } catch (error) {
      if (!failed?.(error)) setTrouble(troubleOf(error));
    } finally {
      setBusy(false);
    }
  };
  return { busy, trouble, run };
}

/** A problem that belongs to one field of a form. */
export class FieldTrouble extends Error {
  constructor(readonly field: string, message: string) {
    super(message);
  }
}

type Troubles = Readonly<Record<string, string>>;
const TroubleContext = createContext<Troubles>({});

interface TextFieldProps extends ComponentProps<"input"> {
  label: string;
  name: string;
  note?: ReactNode;
}
export function TextField({ label, note, ...input }: TextFieldProps) {
  return (
    <SettingField label={label} note={note} trouble={use(TroubleContext)[input.name]}>
      {(ids) => <input type="text" autoComplete="off" spellCheck={false} {...input} {...ids} />}
    </SettingField>
  );
}

export const NameField = ({ label = "Name", ...input }: { label?: string; defaultValue?: string; placeholder?: string }) => (
  <TextField label={label} name="name" pattern="[a-z0-9]([a-z0-9\-]{0,30}[a-z0-9])?" maxLength={32} title="Use lowercase letters, digits and hyphens" required {...input} />
);

/** A control that is not a text field, such as a menu. It names itself for a screen reader. */
export const Labelled = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="s-field"><span className="s-label">{label}</span>{children}</div>
);

const inputsOf = (form: HTMLFormElement) => [...form.querySelectorAll("input")];

function wrongIn(form: HTMLFormElement): Troubles {
  return Object.fromEntries(inputsOf(form).filter((input) => !input.validity.valid)
    .map((input) => [input.name, input.validity.valueMissing ? `Fill in ${input.labels?.[0]?.textContent ?? input.name}.` : `${input.title}.`]));
}

function showField(form: HTMLFormElement, name: string) {
  const input = inputsOf(form).find((each) => each.name === name);
  const details = input?.closest("details");
  if (details) details.open = true;
  input?.focus();
}

interface FormProps {
  title: string;
  /** For a form that fills a page with the same title. */
  hideTitle?: boolean;
  confirm: string;
  busyLabel?: string;
  disabled?: boolean | undefined;
  /** Keeps what was typed while a later step shows. */
  hidden?: boolean;
  submit: (form: FormData) => void | Promise<void>;
  done?: () => void;
  onCancel: () => void;
  children: ReactNode;
}
export function Form({ title, hideTitle, confirm, busyLabel = confirm, disabled, hidden = false, submit, done, onCancel, children }: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const wasHidden = useRef(hidden);
  const [troubles, setTroubles] = useState<Troubles>({});
  const { busy, trouble, run } = useAction();
  useEffect(() => {
    // A page with this form has the focus on its own title.
    if (!hideTitle) form.current?.querySelector("input")?.focus();
  }, [hideTitle]);
  useEffect(() => {
    if (wasHidden.current && !hidden) form.current?.querySelector<HTMLElement>("input, button")?.focus();
    wasHidden.current = hidden;
  }, [hidden]);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const wrong = wrongIn(target);
    setTroubles(wrong);
    const first = Object.keys(wrong)[0];
    if (first !== undefined) return showField(target, first);
    const values = new FormData(target);
    void run(() => submit(values), done, (error) => {
      if (!(error instanceof FieldTrouble)) return false;
      setTroubles({ [error.field]: error.message });
      showField(target, error.field);
      return true;
    });
  };
  return (
    <form ref={form} noValidate className="s-sheet" aria-label={title} hidden={hidden} onSubmit={onSubmit}>
      {!hideTitle && <h3>{title}</h3>}
      <TroubleContext value={troubles}>{children}</TroubleContext>
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      <Buttons>
        <button type="button" className="pill" data-escape="" onClick={onCancel}>Cancel</button>
        <button type="submit" className="pill is-solid" disabled={busy || disabled} aria-busy={busy || undefined}>{busy ? busyLabel : confirm}</button>
      </Buttons>
    </form>
  );
}

interface StageProps {
  title: string;
  about?: ReactNode;
  children?: ReactNode;
}
/** One step of a page. It takes the focus when it replaces the step before it. */
export function Stage(section: StageProps) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.closest(".settings-page")?.scrollTo(0, 0);
    if (!root.current?.closest(".settings-sheet")?.querySelector("h2:focus")) root.current?.querySelector("h3")?.focus({ preventScroll: true });
  }, []);
  return <div ref={root}><Section {...section} /></div>;
}

interface ConfirmProps {
  back: () => void;
  backLabel?: string;
  confirm: string;
  busyLabel?: string;
  disabled?: boolean | undefined;
  act: () => void | Promise<void>;
  done?: () => void;
}
/** The end of a step, with what went wrong. */
export function Confirm({ back, backLabel = "Back", confirm, busyLabel = confirm, disabled, act, done }: ConfirmProps) {
  const { busy, trouble, run } = useAction();
  return (
    <>
      {trouble && <Tell kind="bad">{trouble}</Tell>}
      <Buttons end>
        <button type="button" className="pill" data-escape="" disabled={busy} onClick={back}>{backLabel}</button>
        <button type="button" className="pill is-solid" disabled={busy || disabled} aria-busy={busy || undefined} onClick={() => void run(act, done)}>{busy ? busyLabel : confirm}</button>
      </Buttons>
    </>
  );
}
