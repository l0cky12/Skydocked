import { useRef, useState } from "react";
import { isEmail } from "../../core/bug-report";
import { SettingField } from "./setting-parts";

interface EntryProps {
  name: string;
  label: string;
  type: "email" | "password" | "url";
  autoComplete?: string;
  maxLength?: number;
  placeholder?: string;
  note?: string;
  /** Says what else is wrong with a value that is there. */
  refuse?: (value: string) => string | undefined;
}

function problemWith({ label, type, refuse }: EntryProps, value: string): string | undefined {
  if (!value.trim()) return `Fill in “${label}”.`;
  if (type === "email" && !isEmail(value.trim())) return "Enter an email address, such as sam@example.com.";
  if (type === "url" && !URL.canParse(value.trim())) return "Enter an address that starts with https://.";
  return refuse?.(value);
}

/** One field that has to be filled in, with its value and what is wrong with it. */
export function useEntry(props: EntryProps) {
  const { name, label, type, autoComplete = "off", maxLength, placeholder, note } = props;
  const [value, setValue] = useState("");
  const [trouble, setTrouble] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const change = (text: string) => {
    setValue(text);
    setTrouble(undefined);
  };
  const check = () => {
    const problem = problemWith(props, value);
    setTrouble(problem);
    if (problem) input.current?.focus();
    return !problem;
  };
  const field = (
    <SettingField label={label} note={note} trouble={trouble}>
      {(ids) => (
        <input
          {...ids} ref={input} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} placeholder={placeholder} required
          value={value} onChange={({ target }) => change(target.value)}
        />
      )}
    </SettingField>
  );
  return { value, field, check, clear: () => change("") };
}

/** Names every problem, and leaves the focus on the first one. */
export const allFilled = (...entries: readonly { readonly check: () => boolean }[]) =>
  entries.toReversed().map(({ check }) => check()).every(Boolean);
