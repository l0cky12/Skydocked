import { createContext, use, useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { textIn } from "../dialogs/form";
import { SettingField, Sheet, Tell } from "../dialogs/setting-parts";
import { readable } from "./state";

export type Read = (name: string) => string;

interface Trouble {
  readonly name: string;
  readonly text: string;
}
const TroubleContext = createContext<Trouble | null>(null);

function problemOf(field: HTMLInputElement | HTMLTextAreaElement): string {
  const { valueMissing, tooShort, patternMismatch, typeMismatch } = field.validity;
  if (valueMissing) return "Fill this in.";
  if (tooShort) return `Use at least ${field.minLength} characters.`;
  if (patternMismatch && field.title) return field.title;
  if (typeMismatch && field.type === "email") return "Enter an email address, such as sam@example.com.";
  return field.validationMessage;
}

function firstTrouble(form: HTMLFormElement): Trouble | null {
  for (const field of form.elements) {
    const isText = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement;
    if (isText && !field.checkValidity()) return { name: field.name, text: problemOf(field) };
  }
  return null;
}

interface SavingProps {
  /** Finds what the browser cannot check, such as two passphrases that differ. */
  check?: ((read: Read) => Trouble | null) | undefined;
  onSave: (read: Read) => Promise<unknown>;
}
/** Reads the fields only when somebody submits, so a secret never gets into the state of the page. */
export function useSaving({ check, onSave }: SavingProps) {
  const box = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [failure, setFailure] = useState("");
  const submit = async () => {
    const form = box.current?.querySelector("form");
    if (!form || busy) return;
    const typed = new FormData(form);
    const read: Read = (name) => textIn(typed, name);
    const found = firstTrouble(form) ?? check?.(read) ?? null;
    setTrouble(found);
    setFailure("");
    if (found) {
      form.querySelector<HTMLElement>(`[name="${CSS.escape(found.name)}"]`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSave(read);
    } catch (error) {
      setFailure(readable(error));
    }
    setBusy(false);
  };
  return { box, busy, trouble, failure, submit };
}

interface FormBoxProps {
  saving: ReturnType<typeof useSaving>;
  className?: string;
  children: ReactNode;
}
/** Shows the problem of a field under that field. */
export const FormBox = ({ saving, className, children }: FormBoxProps) => (
  <div ref={saving.box} className={cx("s-vault-form", className)}>
    <TroubleContext value={saving.trouble}>{children}</TroubleContext>
  </div>
);

interface VaultSheetProps extends SavingProps {
  title: string;
  confirm: string;
  busyText?: string;
  disabled?: boolean;
  onCancel: () => void;
  children: ReactNode;
}
export function VaultSheet({ title, confirm, busyText = "Saving", disabled = false, onCancel, children, ...work }: VaultSheetProps) {
  const saving = useSaving(work);
  const { box, busy, failure, submit } = saving;
  useEffect(() => {
    const fields = [...(box.current?.querySelectorAll<HTMLInputElement>("input:not([type=file], [type=checkbox])") ?? [])];
    (fields.find(({ value, required }) => required && value === "") ?? fields[0])?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, [box]);
  return (
    <FormBox saving={saving}>
      <Sheet title={title} confirm={busy ? busyText : confirm} disabled={busy || disabled} onSubmit={() => void submit()} onCancel={onCancel}>
        {children}
        {failure && <Tell kind="bad">{failure}</Tell>}
      </Sheet>
    </FormBox>
  );
}

interface TextFieldProps extends ComponentProps<"input"> {
  label: string;
  name: string;
  note?: ReactNode;
}
export function TextField({ label, name, note, ...input }: TextFieldProps) {
  const trouble = use(TroubleContext);
  return (
    <SettingField label={label} note={note} trouble={trouble?.name === name ? trouble.text : undefined}>
      {(ids) => <input autoComplete="off" {...input} {...ids} name={name} />}
    </SettingField>
  );
}

/** One button shows and hides what is typed in all secret fields of a form. */
export function useTyped() {
  const [isShown, setShown] = useState(false);
  const button = (
    <div className="s-under">
      <button type="button" className="pill" data-action="show-typed" onClick={() => setShown(!isShown)}>
        <Icon name={isShown ? "eyeOff" : "eye"} size={16} />
        {isShown ? "Hide what I type" : "Show what I type"}
      </button>
    </div>
  );
  return { type: isShown ? "text" : "password", button } as const;
}

export const Two = ({ children }: { children: ReactNode }) => <div className="s-two">{children}</div>;

/** Keeps the work of a submit button away from the page around a plain form. */
export const stop = (run: () => void) => (event: FormEvent) => {
  event.preventDefault();
  run();
};
