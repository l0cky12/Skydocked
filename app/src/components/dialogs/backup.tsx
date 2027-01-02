import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { exportConversation, exportWorkspace, loadedItems, type ExportFormat } from "../../core/export";
import {
  countMessages, previewImport, readImport, type ImportedConversation, type ImportedCopy, type ImportState,
} from "../../core/import";
import type { TransferFile } from "../../core/transfer";
import type { World } from "../../core/types";
import { saveFile } from "../../ui/actions";
import { addCopies, currentCopies, followCopies, MAX_COPIES_MB, removeCopy, useCopies } from "../../ui/imports";
import { toast } from "../../ui/overlay-state";
import { core, currentBot, useWorld } from "../../ui/session";
import { Avatar } from "../Avatar";
import { Icon } from "../Icon";
import { conversationHtml, exportHtml } from "../conversation-html";
import "../transcript.css";
import "./backup.css";
import { ExportParts, TOO_BIG } from "./export-parts";
import { Buttons, Glyph, None, Status, Sure, Tell } from "./setting-parts";
import { PickButton, Row, Section, type Choice } from "./setting-rows";

const FORMATS: readonly Choice<ExportFormat | "html">[] = [
  { value: "html", label: "HTML", note: "To read or print" },
  { value: "md", label: "Markdown", note: "For notes" },
  { value: "json", label: "JSON", note: "Can be imported again" },
];

const STATES = {
  new: "New", current: "Already in Skydocked", imported: "Already imported", repeated: "Twice in this file", empty: "No messages",
  unloaded: "Not compared yet",
} satisfies Record<ImportState, string>;

const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
const day = (date: string) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const isLoaded = (world: World) => ({ id }: { readonly id: string }) => loadedItems(world, id) !== null;

interface TooBig {
  readonly from: "workspace" | "conversation";
  readonly file: TransferFile;
}

function SaveSection() {
  const world = useWorld((value) => value);
  const [chosen, setChosen] = useState(() => currentBot()?.id);
  const [format, setFormat] = useState<ExportFormat | "html">("html");
  const [tooBig, setTooBig] = useState<TooBig | null>(null);
  const missing = world.bots.filter((bot) => !isLoaded(world)(bot));
  const bot = world.bots.find(({ id }) => id === chosen) ?? world.bots[0];

  const save = (from: TooBig["from"], file: TransferFile | null) => {
    if (!file) return;
    if (!file.warning) {
      setTooBig(null);
      return saveFile(file);
    }
    setTooBig(tooBig?.from === from ? null : { from, file });
  };
  const saveConversation = () => {
    if (!bot) return;
    save("conversation", format === "html" ? exportHtml(core.snapshot(), bot.id) : exportConversation(core.snapshot(), bot.id, format, new Date(), MAX_COPIES_MB));
  };
  const parts = (from: TooBig["from"]) => tooBig?.from === from && <div className="s-sub"><h3>{TOO_BIG}</h3><ExportParts file={tooBig.file} /></div>;

  return (
    <Section title="Save a copy">
      <Row
        label="Every conversation"
        note={missing.length > 0
          ? <span role="status">A backup needs every conversation. Not loaded yet: {missing.map(({ name }) => name).join(", ")}</span>
          : `${counted(world.bots.length, "conversation")} in JSON, without routine runs and shared files`}
      >
        <button
          type="button" className="pill" data-action="save-workspace" disabled={missing.length > 0 || !bot}
          onClick={() => save("workspace", exportWorkspace(core.snapshot(), new Date(), MAX_COPIES_MB))}
        >
          Save backup
        </button>
      </Row>
      {parts("workspace")}
      {bot && (
        <Row label="One conversation" note="Only JSON can be imported again">
          <PickButton
            label="Conversation" name="backup-bot" value={bot.id} choices={world.bots.map(({ id, name }) => ({ value: id, label: name }))}
            onPick={(id) => {
              setChosen(id);
              setTooBig(null);
            }}
          />
          <PickButton
            label="Format" name="backup-format" value={format} choices={FORMATS}
            onPick={(value) => {
              setFormat(value);
              setTooBig(null);
            }}
          />
          <button
            type="button" className="pill" data-action="save-conversation" aria-label={`Save the conversation with ${bot.name}`}
            disabled={!loadedItems(world, bot.id)} onClick={saveConversation}
          >
            Save
          </button>
        </Row>
      )}
      {parts("conversation")}
    </Section>
  );
}

function Preview({ fileName, conversations, saving, onCancel, onImport }: {
  fileName: string;
  conversations: readonly ImportedConversation[];
  saving: boolean;
  onCancel: () => void;
  onImport: () => void;
}) {
  const copies = useCopies();
  const world = useWorld((value) => value);
  const entries = useMemo(() => previewImport(conversations, world, copies), [conversations, world, copies]);
  const count = (...states: readonly ImportState[]) => entries.filter(({ state }) => states.includes(state)).length;
  const waiting = count("unloaded");
  const fresh = count("new");
  const here = count("current", "imported");
  const outcome = [
    fresh > 0 && `${fresh} will be added.`,
    fresh > 0 && here > 0 && `${here} ${here === 1 ? "is" : "are"} already here.`,
    waiting > 0 && `${waiting} cannot be compared until the current conversation has loaded.`,
  ].filter(Boolean).join(" ") || "There is nothing new to add.";
  return (
    <div className="s-sheet" role="group" aria-label="Import conversations" data-import-preview="">
      <h3>{fileName} has {counted(entries.length, "conversation")}</h3>
      <p className="s-about" role="status">{outcome}</p>
      <ul className="s-rulelist">
        {entries.map(({ conversation: { bot, exportedAt }, messages, state }, i) => (
          <li key={i}>
            <span className="s-name">{bot.name}<small>{counted(messages, "message")}, exported {day(exportedAt)}</small></span>
            <Status>{STATES[state]}</Status>
          </li>
        ))}
      </ul>
      <Buttons>
        <button type="button" className="pill" data-action="cancel-import" data-escape="" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="button" className="pill is-solid" data-action="confirm-import" autoFocus disabled={saving || !fresh} onClick={onImport}>
          {fresh ? `Import ${counted(fresh, "conversation")}` : "Nothing to import"}
        </button>
      </Buttons>
    </div>
  );
}

const UNSAVED = {
  full: `was not imported. Imported copies can take up to ${MAX_COPIES_MB} MB together. Remove a copy to make room.`,
  unsaved: "was not imported. The copies could not be saved.",
  unsure: "may not be imported. The disk confirmed neither the copies nor their removal, so look here again after you restart Skydocked.",
};

interface Chosen {
  readonly fileName: string;
  readonly trouble?: string;
  readonly conversations?: readonly ImportedConversation[];
}

function ImportSection({ button }: { button: RefObject<HTMLButtonElement | null> }) {
  const input = useRef<HTMLInputElement>(null);
  const reading = useRef(0);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [saving, setSaving] = useState(false);

  const choose = async (file: File) => {
    const turn = ++reading.current;
    setChosen(null);
    const result = await readImport(file, MAX_COPIES_MB);
    if (turn !== reading.current) return;
    setChosen({ fileName: file.name, ...(result.ok ? { conversations: result.conversations } : { trouble: `was not imported. ${result.reason}` }) });
  };
  const close = () => {
    setChosen(null);
    button.current?.focus();
  };
  const add = async (file: Chosen, conversations: readonly ImportedConversation[]) => {
    setSaving(true);
    const result = await addCopies(conversations);
    setSaving(false);
    if (typeof result === "string") return setChosen({ ...file, trouble: UNSAVED[result] });
    const { added } = result;
    close();
    toast(added ? `Imported ${counted(added, "conversation")}` : "There was nothing new to import");
  };

  return (
    <Section title="Import">
      <Row
        label="A JSON file from Skydocked"
        note={`A backup or one conversation, up to ${MAX_COPIES_MB} MB. It is kept as a read-only copy, and your current conversations do not change.`}
      >
        <input
          ref={input} type="file" accept=".json,application/json" hidden data-import-file
          onChange={({ currentTarget }) => {
            const file = currentTarget.files?.[0];
            currentTarget.value = "";
            if (file) void choose(file);
          }}
        />
        <button type="button" className="pill" data-action="choose-import" ref={button} disabled={saving} onClick={() => input.current?.click()}>
          <Icon name="page" size={16} />
          Choose file
        </button>
      </Row>
      {chosen?.trouble && <Tell kind="bad">{chosen.fileName} {chosen.trouble}</Tell>}
      {chosen?.conversations && (
        <Preview
          fileName={chosen.fileName} conversations={chosen.conversations} saving={saving}
          onCancel={close} onImport={() => void add(chosen, chosen.conversations ?? [])}
        />
      )}
    </Section>
  );
}

const NOT_REMOVED = {
  unsaved: "could not be removed",
  unsure: "may not be removed. Look here again after you restart Skydocked",
};

function Transcript({ copy: { bot, items } }: { copy: ImportedCopy }) {
  const html = useMemo(() => {
    const names = new Map([...currentCopies().map((copy) => copy.bot), ...core.snapshot().bots].map(({ id, name }) => [id, name]));
    return conversationHtml(items, bot.name, (id) => names.get(id) ?? "Another Bot");
  }, [bot, items]);
  return (
    <div className="s-pre-copy" role="group" aria-label={`Copy of ${bot.name}`}>
      <div className="transcript imported-transcript scrolls" tabIndex={0} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function Copy({ copy, onRemoved }: { copy: ImportedCopy; onRemoved: () => void }) {
  const { id, bot, items, exportedAt, importedAt } = copy;
  const own = useWorld(({ bots }) => bots.find((each) => each.id === bot.id));
  const [isOpen, setOpen] = useState(false);
  const [asks, setAsks] = useState(false);
  const [removing, setRemoving] = useState(false);
  const remove = async () => {
    setRemoving(true);
    const saving = await removeCopy(id);
    setRemoving(false);
    setAsks(false);
    toast(saving === "saved" ? "Copy removed" : `The copy of ${bot.name} ${NOT_REMOVED[saving]}`);
    if (saving === "saved") onRemoved();
  };
  return (
    <>
      <Row
        lead={own ? <Avatar bot={own} size="36px" still /> : <Glyph icon="bot" />} label={bot.name}
        note={`${counted(countMessages(items), "message")}, exported ${day(exportedAt)}, imported ${day(importedAt)}`}
      >
        <button
          type="button" className="pill" data-action="view-copy" aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "View"} the copy of ${bot.name}`}
          onClick={() => setOpen(!isOpen)}
        >
          {isOpen ? "Hide" : "View"}
        </button>
        <button type="button" className="pill" data-action="remove-copy" aria-label={`Remove the copy of ${bot.name}`} onClick={() => setAsks(true)}>Remove</button>
      </Row>
      {isOpen && <Transcript copy={copy} />}
      {asks && (
        <Sure confirm="Remove" busy={removing} onConfirm={() => void remove()} onCancel={() => setAsks(false)}>
          Remove the copy of {bot.name}? Only this imported copy is removed. The Bot and its current conversation stay as they are.
        </Sure>
      )}
    </>
  );
}

function Copies({ onRemoved }: { onRemoved: () => void }) {
  const copies = useCopies();
  useEffect(followCopies, []);
  return (
    <Section title="Imported copies" about="Read-only. You cannot reply in a copy, and your Bots do not see it.">
      {copies.length ? copies.map((copy) => <Copy key={copy.id} copy={copy} onRemoved={onRemoved} />) : <None>No imported copies</None>}
    </Section>
  );
}

export function Backup() {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <SaveSection />
      <ImportSection button={button} />
      <Copies onRemoved={() => button.current?.focus()} />
    </>
  );
}
