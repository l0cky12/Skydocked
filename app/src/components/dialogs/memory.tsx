import { useEffect, useRef, useState, type ReactNode } from "react";
import { DUPLICATE_RULE, duplicateFinder, duplicateGroups } from "../../core/memories/duplicates";
import { doneIn, factCount, troubleIn, type Outcome } from "../../core/memories/store";
import { countEntries, exportMemories, readMemoryFile, type ImportEntry } from "../../core/memories/transfer";
import { dateText, endOf, limitsOf, ownerOf, SHARING_RULES, sourceText } from "../../core/memories/trace";
import { CATEGORY_NAMES, MEMORY_CATEGORIES, type Memory as SavedMemory, type MemoryCategory, type MemorySource, type OldMemory } from "../../core/memories/types";
import type { TransferFile } from "../../core/transfer";
import { troubleOf } from "../../native/bridge";
import { saveFile } from "../../ui/actions";
import { memories, useMemories } from "../../ui/memories";
import { closeDialog, toast } from "../../ui/overlay-state";
import { useWorld } from "../../ui/session";
import { Icon } from "../Icon";
import { openRoom } from "../multi-agent/state";
import { saveArchive } from "./export-parts";
import { LoadTrouble } from "./load-trouble";
import { openMessage } from "./open-message";
import { BigChoices, Buttons, Finder, IconButton, Loading, Log, None, Page, SettingField, Sheet, Sure, Tell, Tick, useItems } from "./setting-parts";
import { PickButton, Row, Section, type Choice } from "./setting-rows";
import "./memory.css";

const CATEGORY_CHOICES: readonly Choice<MemoryCategory>[] = MEMORY_CATEGORIES.map((value) => ({ value, label: CATEGORY_NAMES[value] }));
const FILTER_CHOICES: readonly Choice<MemoryCategory | null>[] = [{ value: null, label: "All" }, ...CATEGORY_CHOICES];
const FIRST_SHOWN = 40;

type Tool = "add" | "select" | "duplicates" | "done" | "export" | "import";
/** The button that was pressed can be gone after the change, so the focus moves to one that is still there. */
const focusTool = (tool: Tool) => setTimeout(() => document.querySelector<HTMLElement>(`.memories [data-memory-tool="${tool}"]`)?.focus());

export function AddFact({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("user_profile");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string>();
  const save = async () => {
    if (busy) return;
    const fact = text.replace(/\s+/g, " ").trim();
    const about = subject.trim();
    if (!fact) return setTrouble("Enter a fact.");
    setBusy(true);
    setTrouble(undefined);
    try {
      await memories.add({ text: fact, category, ...(about && { subject: about }) });
      toast("Saved to memory");
      onClose();
    } catch (error) {
      setTrouble(troubleOf(error));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Add a fact" confirm="Save fact" disabled={busy} onSubmit={() => void save()} onCancel={onClose}>
      <SettingField label="Fact" note="Don’t save passwords, keys or card numbers." trouble={trouble}>
        {(ids) => <textarea {...ids} name="fact" rows={2} maxLength={500} autoFocus disabled={busy} value={text} onChange={({ target }) => setText(target.value)} />}
      </SettingField>
      <div className="s-two">
        <SettingField label="Who or what it is about">
          {(ids) => <input {...ids} name="subject" maxLength={80} placeholder="Optional" autoComplete="off" disabled={busy} value={subject} onChange={({ target }) => setSubject(target.value)} />}
        </SettingField>
        <div className="s-field">
          <span className="s-label">Category</span>
          <PickButton label="Category" name="memory-category" disabled={busy} choices={CATEGORY_CHOICES} value={category} onPick={setCategory} />
        </div>
      </div>
    </Sheet>
  );
}

/** The names that the facts are shown with. */
function useNames(sources: readonly MemorySource[]) {
  const bots = useWorld((world) => world.bots);
  const nameOf = (id: string) => bots.find((bot) => bot.id === id)?.name ?? null;
  const sourcesOf = (id: number) => sources.filter(({ memoryId }) => memoryId === id);
  return {
    nameOf, sourcesOf,
    scopeOf: ({ scope }: SavedMemory) => (scope === null ? "All your Bots" : `Only ${nameOf(scope) ?? "a deleted Bot"}`),
    /** The Bot that can keep the fact for itself, if there is one. */
    ownerName: (id: number) => {
      const owner = ownerOf(sourcesOf(id));
      return owner === null ? null : nameOf(owner);
    },
  };
}
type Names = ReturnType<typeof useNames>;

const noteOf = (memory: SavedMemory, scope: string) =>
  [scope, memory.subject, CATEGORY_NAMES[memory.category], dateText(memory.updatedAt), ...limitsOf(memory)].filter(Boolean).join(" · ");

function openSource({ open }: MemorySource) {
  if (!open) return;
  // Settings covers the chat.
  closeDialog();
  if (open.kind === "room") openRoom(open.roomId);
  else openMessage(open.botId, open.itemId);
}

/** Who saved a fact and the way to where they heard it. The date only shows when the fact itself has another one. */
function Source({ source, known, nameOf }: { source: MemorySource; known: string; nameOf: Names["nameOf"] }) {
  const { label, note } = sourceText(source, nameOf);
  const canOpen = source.open?.kind === "room" || (source.open !== undefined && nameOf(source.open.botId) !== null);
  const more = note === known ? "" : ` · ${note.startsWith(`${known} · `) ? note.slice(known.length + 3) : note}`;
  return (
    <>
      {canOpen ? <button type="button" className="s-link" data-memory-source title={source.passage} onClick={() => openSource(source)}>{label}</button>
        : <span data-memory-source title={source.passage}>{label}</span>}
      {more}
    </>
  );
}

const removeFact = (memory: SavedMemory, done: () => void) =>
  void memories.remove(memory.id).then(
    () => {
      toast("Deleted from memory");
      done();
      focusTool("add");
    },
    (error: unknown) => toast(troubleOf(error)),
  );

const DeleteButton = ({ text, onClick }: { text: string; onClick: () => void }) => <IconButton icon="trash" label={`Delete: ${text}`} title="Delete" onClick={onClick} />;
const askedToDelete = ({ id }: SavedMemory) => `delete ${id}`;

function SureDelete({ memory }: { memory: SavedMemory }) {
  const { item, setItem } = useItems();
  const close = () => setItem(null);
  return item === askedToDelete(memory) && <li><Sure confirm="Delete" onConfirm={() => removeFact(memory, close)} onCancel={close}>Delete this fact? You cannot undo it.</Sure></li>;
}

interface FactProps {
  memory: SavedMemory;
  facts: readonly SavedMemory[];
  names: Names;
}
function FactRow({ memory, facts, names }: FactProps) {
  const { item, setItem } = useItems();
  const { nameOf, sourcesOf, scopeOf, ownerName } = names;
  const { id, text } = memory;
  const sources = sourcesOf(id);
  const owner = memory.scope === null ? ownerName(id) : null;
  const against = facts.find((each) => each.id === memory.disagreesWith)?.text;
  const isAsked = owner !== null && item === `private ${id}`;
  // The same fact, saved once more, that the other Bots can still use.
  const twin = isAsked ? facts.find((each) => each.id !== id && each.scope === null && duplicateFinder([each]).find(memory) !== undefined) : undefined;
  const keepPrivate = () =>
    void memories.makePrivate(id).then(
      () => {
        toast(twin ? `Only ${owner} uses this entry now. All your Bots can still use its duplicate.` : `Only ${owner} has the fact now`);
        setItem(null);
        setTimeout(() => document.querySelector<HTMLElement>(`[data-memory="${id}"] .s-ib`)?.focus());
      },
      (error: unknown) => toast(troubleOf(error)),
    );
  return (
    <>
      <li className="s-mem" data-memory={id}>
        <div className="s-name">
          <b>{text}</b>
          <small>{noteOf(memory, scopeOf(memory))}</small>
          {against && <small className="is-ask">Disagrees with “{against}”. Both stay.</small>}
          {sources.map((source, index) => (
            <small key={index}>
              <Source source={source} known={dateText(memory.updatedAt)} nameOf={nameOf} />
              {owner && index === sources.length - 1 && (
                <> · <button type="button" className="s-link" aria-label={`Keep with ${owner} only: ${text}`} onClick={() => setItem(`private ${id}`)}>Keep with {owner} only</button></>
              )}
            </small>
          ))}
        </div>
        <DeleteButton text={text} onClick={() => setItem(askedToDelete(memory))} />
      </li>
      {isAsked && (
        <li>
          <Sure plain confirm="Keep it private" onConfirm={keepPrivate} onCancel={() => setItem(null)}>
            Keep this fact with {owner} only? Your other Bots stop using this entry. If it replaced an earlier fact, that one comes back.
            {twin && " All your Bots can still use a duplicate of it. To remove that one, choose Find duplicates."}
          </Sure>
        </li>
      )}
      <SureDelete memory={memory} />
    </>
  );
}

type Mode =
  | { readonly kind: "list" }
  | { readonly kind: "select"; readonly chosen: ReadonlySet<number> }
  | { readonly kind: "duplicates"; readonly groups: readonly (readonly SavedMemory[])[] };
const LIST: Mode = { kind: "list" };

const groupCount = (count: number) => (count ? `${count} group${count === 1 ? "" : "s"} of near-duplicates: ${DUPLICATE_RULE}. Choose the fact to keep.` : "No near-duplicates.");

interface GroupProps {
  group: readonly SavedMemory[];
  names: Names;
  busy: boolean;
  onKeep: (kept: SavedMemory) => void;
}
function DuplicateGroup({ group, names, busy, onKeep }: GroupProps) {
  const { item, setItem } = useItems();
  const [keep, setKeep] = useState(group[0]?.id);
  const kept = group.find(({ id }) => id === keep);
  const asked = `keep ${group[0]?.id}`;
  const doomed = factCount(group.length - 1);
  const choices = group.map((memory) => {
    const from = names.sourcesOf(memory.id).map((source) => sourceText(source, names.nameOf).label);
    return { value: memory.id, label: memory.text, note: `${names.scopeOf(memory)} · ${[...from, dateText(memory.updatedAt)].join(", ")}` };
  });
  return (
    <div className="s-sub" data-duplicate-group>
      <BigChoices label="Keep the chosen fact" name={asked} choices={choices} value={keep} onPick={setKeep} disabled={busy} />
      {item === asked && kept ? (
        <Sure confirm="Delete" busy={busy} onConfirm={() => onKeep(kept)} onCancel={() => setItem(null)}>Delete {doomed}? Keeps “{kept.text}”.</Sure>
      ) : (
        <Buttons end><button type="button" className="pill" data-memory-tool="keep-one" disabled={busy || !kept} onClick={() => setItem(asked)}>Delete {doomed}</button></Buttons>
      )}
    </div>
  );
}

interface SavedProps {
  found: readonly SavedMemory[];
  shown: readonly SavedMemory[];
  names: Names;
  query: string;
  trouble: string | null;
  category: MemoryCategory | null;
  onCategory: (category: MemoryCategory | null) => void;
  mode: Mode;
  onMode: (mode: Mode) => void;
}
function SavedFacts({ found, shown, names, query, trouble, category, onCategory, mode, onMode }: SavedProps) {
  const { item, setItem } = useItems();
  const [isAdding, setAdding] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isFiltered = query.trim() !== "" || category !== null;
  const chosen = mode.kind === "select" ? mode.chosen : null;
  const picked = chosen ? shown.filter(({ id }) => chosen.has(id)) : [];
  const allPicked = shown.length > 0 && picked.length === shown.length;
  const listed = showsAll ? shown : shown.slice(0, FIRST_SHOWN);

  const show = (next: Mode) => {
    setNotice(null);
    setItem(null);
    if (next.kind !== "list") setAdding(false);
    onMode(next);
    if (next.kind !== mode.kind) focusTool(next.kind !== "list" ? "done" : mode.kind === "duplicates" ? "duplicates" : "select");
  };
  const select = (ids: Iterable<number>) => onMode({ kind: "select", chosen: new Set(ids) });
  const toggle = (id: number) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    select(next);
  };
  const findDuplicates = () =>
    memories.everything().then(
      (all) => show({ kind: "duplicates", groups: duplicateGroups(all) }),
      (error: unknown) => setNotice(troubleOf(error)),
    );
  const removeMany = async (doomed: readonly SavedMemory[], then: (outcome: Outcome<SavedMemory>) => unknown) => {
    setBusy(true);
    try {
      const outcome = await memories.removeMany(doomed);
      setItem(null);
      await then(outcome);
      if (outcome.done) toast(doneIn(outcome, "Deleted"));
      setNotice(troubleIn(outcome, "Deleted"));
    } finally {
      setBusy(false);
    }
  };
  const deletePicked = () => void removeMany(picked, ({ failed }) => (failed.length ? select(failed.map(({ fact }) => fact.id)) : show(LIST)));
  const keepOnly = (group: readonly SavedMemory[], kept: SavedMemory) =>
    void removeMany(group.filter(({ id }) => id !== kept.id), async () => {
      await findDuplicates();
      focusTool("done");
    });
  const closeAdd = () => {
    setAdding(false);
    focusTool("add");
  };
  const done = <button type="button" className="pill" data-memory-tool="done" disabled={busy} onClick={() => show(LIST)}>Done</button>;
  const problem = notice ?? trouble;

  return (
    <Section
      title="Saved facts"
      about="All your Bots use a fact that you add here. Bots also save useful facts themselves, and each fact shows where it came from."
      side={mode.kind === "list" && <button type="button" className="pill" data-memory-tool="add" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add a fact</button>}
    >
      {mode.kind === "duplicates" ? (
        <>
          <div className="s-bar"><p className="s-about" role="status">{groupCount(mode.groups.length)}</p>{done}</div>
          {problem && <Tell kind="bad">{problem}</Tell>}
          {mode.groups.map((group) => (
            <DuplicateGroup key={group.map(({ id }) => id).join()} group={group} names={names} busy={busy} onKeep={(kept) => keepOnly(group, kept)} />
          ))}
        </>
      ) : (
        <>
          <div className="s-bar">
            <Finder label="Search memory" value={query} onType={(text) => void memories.search(text)} />
            <PickButton label="Show" name="memory-filter" choices={FILTER_CHOICES} value={category} onPick={onCategory} />
            {!chosen && (
              <>
                <button type="button" className="pill" data-memory-tool="select" disabled={!shown.length} onClick={() => show({ kind: "select", chosen: new Set() })}>Select</button>
                <button type="button" className="pill" data-memory-tool="duplicates" disabled={!found.length && !isFiltered} onClick={() => void findDuplicates()}>Find duplicates</button>
              </>
            )}
          </div>
          {isAdding && <AddFact onClose={closeAdd} />}
          {chosen && (
            <div className="s-bar s-picked">
              <Tick on={allPicked} disabled={busy || !shown.length} onToggle={() => select(allPicked ? [] : shown.map(({ id }) => id))}>Select all shown</Tick>
              <span role="status">{picked.length} selected</span>
              <button type="button" className="pill" data-memory-tool="delete-selected" disabled={busy || !picked.length} onClick={() => setItem("delete picked")}>Delete selected</button>
              {done}
            </div>
          )}
          {chosen && picked.length > 0 && item === "delete picked" && (
            <Sure confirm="Delete" busy={busy} onConfirm={deletePicked} onCancel={() => setItem(null)}>Delete {factCount(picked.length)}? You cannot undo it.</Sure>
          )}
          {problem && <Tell kind="bad">{problem}</Tell>}
          {shown.length > 0 ? (
            <ul className="s-mems" aria-label="Saved facts">
              {listed.map((memory) => chosen ? (
                <li className="s-mem" data-memory={memory.id} key={memory.id}>
                  <label>
                    <input type="checkbox" disabled={busy} checked={chosen.has(memory.id)} onChange={() => toggle(memory.id)} />
                    <span className="s-name"><b>{memory.text}</b><small>{CATEGORY_NAMES[memory.category]}</small></span>
                  </label>
                </li>
              ) : <FactRow key={memory.id} memory={memory} facts={found} names={names} />)}
            </ul>
          ) : isFiltered ? <div role="status"><None>No fact matches.</None></div>
            : <Tell>Nothing is saved yet. Add a fact, or chat with a Bot and it saves what is useful.</Tell>}
          {shown.length > listed.length && (
            <div className="s-under"><button type="button" className="pill" onClick={() => setShowsAll(true)}>Show all {shown.length.toLocaleString()}</button></div>
          )}
        </>
      )}
    </Section>
  );
}

const SharingRules = () => (
  <Section title="What your Bots share" about="Skydocked decides this for every fact. To change one fact, use the link under it to keep it with one Bot.">
    {SHARING_RULES.map(([title, rules]) => (
      <Log title={title} key={title}><ul className="s-list">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul></Log>
    ))}
  </Section>
);

const entryNote = (entry: ImportEntry) =>
  entry.state === "invalid"
    ? `Skipped: it ${entry.reason}`
    : entry.state === "duplicate"
      ? `Skipped: matches “${entry.like}”`
      : ["New", entry.fact.subject, CATEGORY_NAMES[entry.fact.category]].filter(Boolean).join(" · ");

/** A form that only has buttons to press. */
const Panel = ({ title, children }: { title: string; children: ReactNode }) => <div className="s-sheet" role="group" aria-label={title}><h3>{title}</h3>{children}</div>;

function TooBig({ file, onClose }: { file: TransferFile; onClose: () => void }) {
  const parts = file.parts ?? [];
  return (
    <Panel title="This export is too big for one file">
      <p className="s-about">Import takes up to 1,000 facts or 1 MB a file.{parts.length > 0 && " Save the parts and import each one."}</p>
      <div className="s-buttons is-start">
        {parts.map((part, index) => (
          <button type="button" className="pill" key={part.name} title={part.warning} onClick={() => (part.warning ? saveArchive(part) : saveFile(part))}>
            Save part {index + 1} of {parts.length}{part.warning && " (archive only)"}
          </button>
        ))}
        <button type="button" className="pill" onClick={() => saveArchive(file)}>Save full archive</button>
      </div>
      <p className="s-about">The full archive is only for keeping. You cannot import it here.</p>
      <Buttons><button type="button" className="pill" data-escape="" onClick={onClose}>Close</button></Buttons>
    </Panel>
  );
}

type Upload =
  | { readonly kind: "preview"; readonly name: string; readonly entries: readonly ImportEntry[] }
  | { readonly kind: "trouble"; readonly text: string };

function MoveFacts({ shown, isFiltered }: { shown: readonly SavedMemory[]; isFiltered: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [big, setBig] = useState<TransferFile | null>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [busy, setBusy] = useState(false);
  const exportShown = () => {
    const made = exportMemories(shown, new Date());
    if (made.warning) return setBig(made);
    setBig(null);
    saveFile(made);
  };
  const read = async (chosen: File) => {
    const refuse = (reason: string) => setUpload({ kind: "trouble", text: `${chosen.name} was not imported. ${reason}` });
    try {
      const made = await readMemoryFile(chosen, await memories.everything());
      if (made.ok) setUpload({ kind: "preview", name: chosen.name, entries: made.entries });
      else refuse(made.reason);
    } catch (error) {
      refuse(troubleOf(error));
    }
  };
  const leave = (next: Upload | null) => {
    setUpload(next);
    focusTool("import");
  };
  const importNew = async (entries: readonly ImportEntry[]) => {
    setBusy(true);
    try {
      const outcome = await memories.addMany(entries.flatMap((entry) => (entry.state === "new" ? [entry.fact] : [])));
      if (outcome.done) toast(doneIn(outcome, "Imported"));
      const trouble = troubleIn(outcome, "Imported");
      leave(trouble === null ? null : { kind: "trouble", text: trouble });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Move your facts">
      <Row label="Export" note={isFiltered ? "Saves only the facts that match your search" : "Saves every fact in one file"}>
        <button type="button" className="pill" data-memory-tool="export" disabled={!shown.length} onClick={exportShown}>{isFiltered ? "Export shown" : "Export all"}</button>
      </Row>
      {big && <TooBig file={big} onClose={() => { setBig(null); focusTool("export"); }} />}
      <Row label="Import" note="From a file that Skydocked exported">
        <button type="button" className="pill" data-memory-tool="import" aria-label="Import facts" disabled={busy} onClick={() => file.current?.click()}>Import</button>
      </Row>
      {upload?.kind === "trouble" && <Tell kind="bad">{upload.text}</Tell>}
      {upload?.kind === "preview" && <ImportPreview {...upload} busy={busy} onImport={() => void importNew(upload.entries)} onCancel={() => leave(null)} />}
      <input
        ref={file} type="file" accept=".json,application/json" hidden data-memory-file
        onChange={({ currentTarget }) => {
          const chosen = currentTarget.files?.[0];
          currentTarget.value = "";
          if (chosen) void read(chosen);
        }}
      />
    </Section>
  );
}

interface PreviewProps {
  name: string;
  entries: readonly ImportEntry[];
  busy: boolean;
  onImport: () => void;
  onCancel: () => void;
}
function ImportPreview({ name, entries, busy, onImport, onCancel }: PreviewProps) {
  const count = countEntries(entries);
  return (
    <div data-import-preview>
      <Panel title={name}>
        <p className="s-about" role="status">{count.new} new, {count.duplicate} already saved, {count.invalid} invalid. Imported facts reach every Bot.</p>
        <ul className="s-rulelist" tabIndex={0} aria-label="Facts in the file">
          {entries.map((entry, index) => (
            <li data-import-entry={entry.state} key={index}>
              <span className="s-name">{entry.state === "invalid" ? `Entry ${entry.position}` : entry.fact.text}<small>{entryNote(entry)}</small></span>
            </li>
          ))}
        </ul>
        <Buttons>
          <button type="button" className="pill" data-escape="" disabled={busy} onClick={onCancel}>Cancel</button>
          <button type="button" className="pill is-solid" data-memory-tool="import-new" disabled={busy || !count.new} onClick={onImport}>Import {factCount(count.new)}</button>
        </Buttons>
      </Panel>
    </div>
  );
}

function EarlierFacts({ history, facts, names }: { history: readonly OldMemory[]; facts: readonly SavedMemory[]; names: Names }) {
  const { setItem } = useItems();
  return (
    <Section title="Earlier facts">
      <Log title={`${factCount(history.length)} that no Bot uses now`}>
        <ul className="s-mems">
          {history.map((memory) => [
            <li className="s-mem" data-old-memory={memory.id} key={memory.id}>
              <div className="s-name">
                <b>{memory.text}</b>
                <small>{noteOf(memory, names.scopeOf(memory))}</small>
                <small>{endOf(memory, [...facts, ...history])}</small>
              </div>
              <DeleteButton text={memory.text} onClick={() => setItem(askedToDelete(memory))} />
            </li>,
            <SureDelete key={`sure ${memory.id}`} memory={memory} />,
          ])}
        </ul>
      </Log>
    </Section>
  );
}

function Facts() {
  const { found, query, trace, trouble } = useMemories();
  const names = useNames(trace.sources);
  const [category, setCategory] = useState<MemoryCategory | null>(null);
  const [mode, setMode] = useState<Mode>(LIST);
  useEffect(() => void memories.search(""), []);
  if (!found) return trouble ? <LoadTrouble what="your memory" reason={trouble} onRetry={() => void memories.search("")} /> : <Loading what="your memory" />;
  const shown = found.filter((memory) => !category || memory.category === category);
  const isFiltered = query.trim() !== "" || category !== null;
  return (
    <div className="memories">
      <SavedFacts found={found} shown={shown} names={names} query={query} trouble={trouble} category={category} onCategory={setCategory} mode={mode} onMode={setMode} />
      <SharingRules />
      <MoveFacts shown={shown} isFiltered={isFiltered} />
      {mode.kind === "list" && !isFiltered && trace.history.length > 0 && <EarlierFacts history={trace.history} facts={found} names={names} />}
    </div>
  );
}

export const Memory = () => <Page title="Memory"><Facts /></Page>;
