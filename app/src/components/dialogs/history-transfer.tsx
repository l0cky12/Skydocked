import { useState } from "react";
import { previewImport } from "../../core/import";
import { shell } from "../../native/bridge";
import { decryptChat, encryptChat, type HistorySlot } from "../../native/home-history";
import type { Enrollment } from "../../native/preference-sync";
import { addCopies, currentCopies } from "../../ui/imports";
import { toast } from "../../ui/overlay-state";
import { core, preferences, useCurrentBot } from "../../ui/session";
import { allFilled, useEntry } from "./entry";
import { Sheet, Sure, Tell } from "./setting-parts";
import { Row, Section } from "./setting-rows";

const SHORTEST_PASSPHRASE = 16;

const problemOf = (error: unknown) =>
  error === "conflict" ? "The copy changed. Check Home again."
  : error === "unsupported" ? "This Home does not support encrypted copies."
  : "Could not complete the transfer. Check Home and try again.";

/** What came of one step. Only `trouble` stays on the page. */
type Outcome = { readonly kind: "nothing" } | { readonly kind: "done" | "trouble"; readonly text: string };
const trouble = (text: string): Outcome => ({ kind: "trouble", text });
const done = (text: string): Outcome => ({ kind: "done", text });

interface SendProps {
  email: string;
  busy: boolean;
  onSend: (passphrase: string) => void;
  onCancel: () => void;
}
function SendCopy({ email, busy, onSend, onCancel }: SendProps) {
  const bot = useCurrentBot();
  const repeat = useEntry({ name: "repeat", label: "Repeat passphrase", type: "password", autoComplete: "new-password" });
  const passphrase = useEntry({
    name: "passphrase", label: "Copy passphrase", type: "password", autoComplete: "new-password", note: `At least ${SHORTEST_PASSPHRASE} characters. Home cannot recover it.`,
    refuse: (value) => value.trim().length < SHORTEST_PASSPHRASE ? `Use at least ${SHORTEST_PASSPHRASE} characters.`
      : repeat.value && value !== repeat.value ? "The two passphrases are different." : undefined,
  });
  const send = () => {
    if (!allFilled(passphrase, repeat)) return;
    onSend(passphrase.value);
    passphrase.clear();
    repeat.clear();
  };
  return (
    <Sheet title={`Send the chat with ${bot?.name ?? "your Bot"}`} confirm="Encrypt and send" disabled={busy} onSubmit={send} onCancel={onCancel}>
      <p className="s-about">Home has no copy. Read the chat for anything private before you send it to {email}.</p>
      <div className="s-two">{passphrase.field}{repeat.field}</div>
    </Sheet>
  );
}

function TakeCopy({ busy, onTake }: { busy: boolean; onTake: (passphrase: string) => void }) {
  const passphrase = useEntry({
    name: "passphrase", label: "Copy passphrase", type: "password", note: "The passphrase that you chose on the other device. The copy becomes an ordinary chat here.",
  });
  const take = () => {
    if (!allFilled(passphrase)) return;
    onTake(passphrase.value);
    passphrase.clear();
  };
  return <Sheet title="A copy is available" confirm="Import copy" disabled={busy} onSubmit={take}>{passphrase.field}</Sheet>;
}

export function HistoryTransfer({ account: { session, key, email } }: { account: Enrollment }) {
  const [slot, setSlot] = useState<HistorySlot>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [asks, setAsks] = useState(false);
  const bot = useCurrentBot();
  const ciphertext = slot?.ciphertext;
  const active = () => preferences.status.get().account?.session === session;

  async function run(step: () => Promise<Outcome>) {
    if (busy || !active()) return;
    setBusy(true);
    setProblem("");
    try {
      const outcome = await step();
      if (outcome.kind === "done") toast(outcome.text);
      if (outcome.kind === "trouble") setProblem(outcome.text);
    } catch (error) {
      setSlot(undefined);
      setProblem(problemOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function check(): Promise<Outcome> {
    setSlot(await shell.history(session));
    return { kind: "nothing" };
  }

  async function take(copied: string, passphrase: string): Promise<Outcome> {
    const copy = await decryptChat(copied, key, passphrase).catch(() => null);
    if (!copy) return trouble("Cannot open this copy. Check the passphrase and account.");
    if (!active()) return trouble("Disconnected.");
    const state = previewImport([copy], core.snapshot(), currentCopies())[0]?.state;
    if (state === "unloaded") return trouble("Open the matching local chat first so Skydocked can check for duplicates.");
    const result = await addCopies([copy]);
    if (typeof result === "string") return trouble("Could not save the copy. Check local storage and try again.");
    return done(result.added ? "Saved to Imported copies on this device" : "This chat is already here or empty");
  }

  async function send(revision: number, passphrase: string): Promise<Outcome> {
    if (!bot) return trouble("Open a chat first.");
    const world = core.snapshot();
    const chat = world.conversations[bot.id];
    if (chat?.phase !== "ready" || !chat.items.length) return trouble("Open a chat with messages first.");
    const encrypted = await encryptChat(world, bot.id, key, passphrase).catch(() => null);
    if (!encrypted) return trouble("Cannot encrypt this chat. Load the full history and check that it fits in 2 MiB.");
    if (!active()) return trouble("Disconnected.");
    setSlot(await shell.history(session, { revision, ciphertext: encrypted }));
    return done("Copy sent. Use the same passphrase on your other device.");
  }

  async function remove(revision: number): Promise<Outcome> {
    setSlot(await shell.history(session, { revision, ciphertext: null }));
    return done("Removed the copy from Home");
  }

  return (
    <Section title="Transfer chat history">
      <Row
        label="One encrypted copy"
        note="Sends a read-only copy of the open chat through Home. The original stays here. The other device runs no commands from it."
      >
        <button type="button" className="pill" disabled={busy || slot !== undefined} onClick={() => void run(check)}>Check for a copy</button>
      </Row>
      {problem && <Tell kind="bad">{problem}</Tell>}
      {slot && !ciphertext && (
        <SendCopy email={email} busy={busy} onSend={(passphrase) => void run(() => send(slot.revision, passphrase))} onCancel={() => setSlot(undefined)} />
      )}
      {slot && ciphertext && (
        <>
          <TakeCopy busy={busy} onTake={(passphrase) => void run(() => take(ciphertext, passphrase))} />
          <Row label="Copy on Home" note="Other devices can download it">
            <button type="button" className="pill" disabled={busy} onClick={() => setAsks(true)}>Remove from Home</button>
          </Row>
          {asks && (
            <Sure
              confirm="Remove copy" busy={busy} onCancel={() => setAsks(false)}
              onConfirm={() => {
                setAsks(false);
                void run(() => remove(slot.revision));
              }}
            >
              Remove the copy from Home? Other devices can no longer download it. Copies that are already on a device stay there.
            </Sure>
          )}
        </>
      )}
    </Section>
  );
}
