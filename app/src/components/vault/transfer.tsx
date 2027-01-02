import { useEffect, useRef, useState } from "react";
import { importReader, savedText, type ImportPreview, type ImportRow, type VaultImport } from "../../core/vault";
import { saveFile } from "../../ui/actions";
import { toast } from "../../ui/overlay-state";
import { Icon } from "../Icon";
import { SettingField, Sheet, Status, Tell, Tick } from "../dialogs/setting-parts";
import { TextField, Two, useTyped, VaultSheet } from "./form-parts";
import { change, isHome, readable, vault } from "./state";

const SOURCES: Readonly<Record<ImportPreview["source"], string>> = { env: ".env file", "1password": "1Password export", bitwarden: "Bitwarden export", chrome: "Chrome export" };
const STATUSES: Readonly<Record<ImportRow["status"], string>> = { new: "New", changed: "Changed", duplicate: "Already saved", skipped: "Skipped" };
const canSave = ({ status }: ImportRow) => status === "new" || status === "changed";

interface PlaceProps {
  onDone: () => void;
  onCancel: () => void;
}

function FileButton({ accept, label, disabled, onChoose }: { accept: string; label: string; disabled?: boolean; onChoose: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input} type="file" accept={accept} hidden data-vault-file
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          currentTarget.value = "";
          if (file) onChoose(file);
        }}
      />
      <button type="button" className="pill" data-action="choose-vault-file" disabled={disabled} onClick={() => input.current?.click()}>
        <Icon name="page" size={16} />
        {label}
      </button>
    </>
  );
}

function ChooseRows({ read, onBack, onDone, onCancel }: PlaceProps & { read: VaultImport; onBack: () => void }) {
  const { source, rows } = read.preview;
  const [picked, setPicked] = useState(read.suggested);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input:not(:disabled), button")?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const usable = rows.filter(canSave);
  const hasAll = usable.length > 0 && usable.every(({ index }) => picked.has(index));
  const toggle = (index: number) => {
    const next = new Set(picked);
    if (!next.delete(index)) next.add(index);
    setPicked(next);
  };
  const save = async () => {
    setBusy(true);
    setTrouble("");
    try {
      const saved = await change(read.save(picked));
      toast(savedText(saved));
      onDone();
    } catch (error) {
      setTrouble(readable(error));
      setBusy(false);
    }
  };
  const tally = (["new", "changed", "duplicate", "skipped"] as const)
    .map((status) => [rows.filter((row) => row.status === status).length, STATUSES[status].toLowerCase()] as const)
    .filter(([count]) => count > 0)
    .map(([count, word]) => `${count} ${word}`)
    .join(", ");
  return (
    <div ref={box} className="s-vault-form" data-import="choose">
      <Sheet title="Choose what to save" confirm={busy ? "Saving" : `Save ${picked.size}`} disabled={busy || picked.size === 0} onSubmit={() => void save()} onCancel={onCancel}>
        <p className="s-about" role="status">{SOURCES[source]}: {tally}</p>
        <Tick on={hasAll} disabled={usable.length === 0} onToggle={() => setPicked(new Set(hasAll ? [] : usable.map(({ index }) => index)))}>Select all</Tick>
        <ul className="s-rulelist">
          {rows.map((row) => (
            <li key={row.index} data-status={row.status}>
              <label>
                <input type="checkbox" checked={picked.has(row.index)} disabled={!canSave(row)} onChange={() => toggle(row.index)} />
                <span className="s-name">
                  <span className={source === "env" ? "s-mono" : undefined}>{row.title}</span>
                  {[row.detail, row.note !== STATUSES[row.status] && row.note].filter(Boolean).map((text) => <small key={String(text)}>{text}</small>)}
                </span>
              </label>
              <Status kind={canSave(row) ? "on" : undefined}>{STATUSES[row.status]}</Status>
            </li>
          ))}
        </ul>
        <Tell kind="warn">An export holds your passwords as plain text. Delete the file after you import it.</Tell>
        {trouble && <Tell kind="bad">{trouble}</Tell>}
        <div className="s-under"><button type="button" className="pill" disabled={busy} onClick={onBack}>Back to the file</button></div>
      </Sheet>
    </div>
  );
}

export function ImportSheet(place: PlaceProps) {
  const [read, setRead] = useState<VaultImport | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const [load] = useState(() => importReader(vault, (result) => {
    setRead(result);
    setBusy(false);
  }, (error) => {
    setTrouble(readable(error));
    setBusy(false);
  }));
  useEffect(() => {
    if (read) return;
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, [read]);
  const show = (source: File | string) => {
    setBusy(true);
    setTrouble("");
    void load(source);
  };
  if (read) return <ChooseRows key={read.id} read={read} onBack={() => setRead(null)} {...place} />;
  return (
    <div ref={box} className="s-vault-form" data-import="read">
      <Sheet title="Import" confirm={busy ? "Reading" : "Preview"} disabled={busy || text.trim() === ""} onSubmit={() => show(text)} onCancel={place.onCancel}>
        <p className="s-about">A .env file, or a CSV file from 1Password, Bitwarden or Chrome. Nothing is saved until you choose what to keep.</p>
        <div className="s-under"><FileButton accept=".env,.csv,.txt,text/plain,text/csv" label="Choose file" disabled={busy} onChoose={show} /></div>
        <SettingField label="Or paste its text">
          {(ids) => <textarea rows={4} spellCheck={false} autoComplete="off" placeholder="MAPS_KEY=…" value={text} onChange={({ target }) => setText(target.value)} {...ids} />}
        </SettingField>
        {isHome && <Tell kind="warn">The preview sends the whole file or text, including passwords, to your Home server.</Tell>}
        {trouble && <Tell kind="bad">{trouble}</Tell>}
      </Sheet>
    </div>
  );
}

export function BackupSheet({ onDone, onCancel }: PlaceProps) {
  const show = useTyped();
  return (
    <VaultSheet
      title="Back up the Vault" confirm="Save backup" busyText="Encrypting" onCancel={onCancel}
      check={(read) => (read("passphrase").length < 8 ? { name: "passphrase", text: "Use at least 8 characters." }
        : read("passphrase") === read("again") ? null : { name: "again", text: "The two passphrases are different." })}
      onSave={async (read) => {
        const text = await vault.backUp(read("passphrase"));
        saveFile({ name: `skydocked-vault-${new Date().toLocaleDateString("en-CA")}.json`, type: "application/json", text });
        onDone();
      }}
    >
      <Two>
        <TextField label="Passphrase" name="passphrase" type={show.type} autoComplete="new-password" spellCheck={false} note="At least 8 characters" required />
        <TextField label="Passphrase again" name="again" type={show.type} autoComplete="new-password" spellCheck={false} required />
      </Two>
      {show.button}
      <p className="s-about">Keep the passphrase somewhere safe. Nobody can open the backup without it.</p>
    </VaultSheet>
  );
}

export function RestoreSheet({ onDone, onCancel }: PlaceProps) {
  const show = useTyped();
  const [file, setFile] = useState<{ readonly name: string; readonly text: string } | null>(null);
  return (
    <VaultSheet
      title="Restore a backup" confirm="Restore" busyText="Decrypting" disabled={!file} onCancel={onCancel}
      onSave={async (read) => {
        const saved = await change(vault.restore(file?.text ?? "", read("passphrase")));
        toast(`Restored the backup: ${savedText(saved)}`);
        onDone();
      }}
    >
      <div className="s-under">
        <FileButton accept=".json,application/json" label="Choose backup" onChoose={(chosen) => void chosen.text().then((text) => setFile({ name: chosen.name, text }))} />
        <span className="s-chosen" role="status">{file ? file.name : "No file chosen"}</span>
      </div>
      <TextField label="Passphrase" name="passphrase" type={show.type} spellCheck={false} required />
      {show.button}
      {isHome && <Tell kind="warn">Restore sends the backup and passphrase to your Home server. Restore backups with forms from Bots on your computer instead.</Tell>}
    </VaultSheet>
  );
}
