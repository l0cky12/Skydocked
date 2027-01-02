import { useRef, useState, type ReactNode } from "react";
import type { KeyStatus } from "../../core/providers/types";
import { toast } from "../../ui/overlay-state";
import { keyTroubleOf, sourceOf } from "./provider-keys";
import { Chip, IconButton, SettingField, Sheet, Sure } from "./setting-parts";
import { Row } from "./setting-rows";

interface KeySheetProps {
  name: string;
  status: KeyStatus | undefined;
  sends: string;
  onSave: (value: string) => Promise<void>;
  onClose: () => void;
}
function KeySheet({ name, status, sends, onSave, onClose }: KeySheetProps) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  const has = status !== undefined && (status.configured || status.shadowedBy !== null);
  const kept = !status ? "Checking the saved key…" : has ? sourceOf(status) : "Skydocked keeps it encrypted on the computer that runs agentd.";
  const save = async () => {
    const key = value.trim();
    if (!key) return setTrouble("Paste the key first");
    setBusy(true);
    setTrouble(undefined);
    try {
      await onSave(key);
      toast(`Saved the ${name} key`);
      onClose();
    } catch (error) {
      setTrouble(keyTroubleOf(error));
      setBusy(false);
    }
  };
  return (
    <Sheet title={`Key for ${name}`} confirm={has ? "Replace key" : "Save key"} disabled={busy || !status} onSubmit={() => void save()} onCancel={onClose}>
      <SettingField label="API key" note={`${kept} ${sends}`} trouble={trouble}>
        {(ids) => (
          <input
            {...ids} type="password" name="key" autoFocus autoComplete="off" spellCheck={false} placeholder={has ? "Paste a new key" : "Paste the key"}
            value={value} onChange={({ target }) => setValue(target.value)}
          />
        )}
      </SettingField>
    </Sheet>
  );
}

interface OnlineRowProps {
  name: string;
  note: ReactNode;
  /** What leaves this computer, in one sentence. */
  sends: string;
  /** Who else loses the key when it is removed. */
  shared: string;
  status: KeyStatus | undefined;
  isReady: boolean;
  data: Readonly<Record<`data-${string}`, string>>;
  onSave: (value: string) => Promise<void>;
  onDelete: () => Promise<void>;
  onDeleted: () => void;
  /** The button that chooses it, or that it is in use. */
  children: ReactNode;
}
/** A model or a voice of an online service, with its key. */
export function OnlineRow({ name, note, sends, shared, status, isReady, data, onSave, onDelete, onDeleted, children }: OnlineRowProps) {
  const [open, setOpen] = useState<"key" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const isSaved = status !== undefined && ((status.configured && status.source !== "environment") || status.shadowedBy !== null);
  const remove = async () => {
    setBusy(true);
    try {
      await onDelete();
      toast(`Deleted the ${name} key`);
      onDeleted();
    } catch (error) {
      toast(keyTroubleOf(error));
    }
    setBusy(false);
    setOpen(null);
  };
  const close = () => {
    setOpen(null);
    opener.current?.focus();
  };
  return (
    <>
      <Row label={<>{name}<Chip>Online</Chip></>} note={note}>
        {isSaved && <IconButton icon="trash" label={`Remove the key for ${name}`} onClick={() => setOpen("delete")} />}
        <button
          ref={opener} type="button" className="pill" {...data} aria-expanded={open === "key"}
          aria-label={isReady ? `Manage the key for ${name}` : `Add a key for ${name}`} onClick={() => setOpen(open === "key" ? null : "key")}
        >
          {isReady ? "Key" : "Add key"}
        </button>
        {children}
      </Row>
      {open === "key" && <KeySheet name={name} status={status} sends={sends} onSave={onSave} onClose={close} />}
      {open === "delete" && (
        <Sure confirm="Remove" busy={busy} onConfirm={() => void remove()} onCancel={() => setOpen(null)}>
          Remove the key for {name}? {shared}
        </Sure>
      )}
    </>
  );
}

const CHATS = "Chats, dictation and voices that use this key lose it too.";
const SPEECH = "Dictation and Read aloud both lose it.";
export const sharedBy = (provider: string) => (provider === "deepgram" || provider === "elevenlabs" ? SPEECH : CHATS);
