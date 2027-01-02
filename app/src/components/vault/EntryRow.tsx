import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { agoOf, addressLine, hostOf, type Address, type CardEntry, type ContactEntry, type KeyEntry, type KeyPreset, type KeyTest, type LoginCode, type LoginEntry, type VaultEntry } from "../../core/vault";
import { copyText } from "../../ui/actions";
import { toast } from "../../ui/overlay-state";
import { Buttons, IconButton, Item, Status, Sure, Tell } from "../dialogs/setting-parts";
import { Fact, Row } from "../dialogs/setting-rows";
import { countryName, EditForm, hasSameAddress } from "./entry-forms";
import { change, isHome, readable, vault } from "./state";

export const entryIcons = { login: "globe", card: "card", api_key: "key", contact: "contact" } as const;

function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [isOnScreen, setOnScreen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watcher = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? false));
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [ref]);
  return isOnScreen;
}

/** Asks for a new code when the old one runs out, and only while the row is on the screen. */
function CodeRow({ entry }: { entry: LoginEntry }) {
  const place = useRef<HTMLSpanElement>(null);
  const isOnScreen = useOnScreen(place);
  const [shown, setShown] = useState<(LoginCode & { endsAt: number }) | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const secondsLeft = shown ? Math.max(0, Math.ceil((shown.endsAt - now) / 1_000)) : 0;
  const needsCode = isOnScreen && secondsLeft === 0;

  useEffect(() => {
    if (!isOnScreen) return;
    const ticks = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(ticks);
  }, [isOnScreen]);
  useEffect(() => {
    if (!needsCode) return;
    let isWanted = true;
    vault.code(entry.id).then(
      (code) => {
        if (!isWanted) return;
        setNow(Date.now());
        setShown({ ...code, endsAt: Date.now() + code.secondsLeft * 1_000 });
        setTrouble(null);
      },
      (error: unknown) => isWanted && setTrouble(readable(error)),
    );
    return () => {
      isWanted = false;
    };
  }, [needsCode, entry.id, entry.updatedAt]);

  const half = Math.ceil((shown?.code.length ?? 0) / 2);
  const left = `Changes in ${secondsLeft} ${secondsLeft === 1 ? "second" : "seconds"}`;
  return (
    <Row label="2FA code" note={trouble ? <span role="alert">{trouble}</span> : secondsLeft > 0 ? left : "Getting a new code"}>
      <span className="fact" ref={place}>
        <code data-code>{shown && secondsLeft > 0 ? `${shown.code.slice(0, half)} ${shown.code.slice(half)}` : "··· ···"}</code>
      </span>
      <IconButton icon="copy" label="Copy 2FA code" disabled={secondsLeft === 0} onClick={() => shown && void copyText(shown.code, "2FA code copied")} />
    </Row>
  );
}

const TESTED = {
  works: { kind: "on", text: "Works" },
  refused: { kind: "bad", text: "Refused" },
  unknown: { kind: "ask", text: "Not sure" },
} as const satisfies Record<KeyTest["result"], object>;

function KeyCheck({ entry, service }: { entry: KeyEntry; service: string }) {
  const [state, setState] = useState<"idle" | "busy" | KeyTest>("idle");
  useEffect(() => setState("idle"), [entry.updatedAt]);
  const run = () => {
    setState("busy");
    vault.test(entry.id).then(setState, (error: unknown) => setState({ result: "unknown", message: readable(error) }));
  };
  const test = typeof state === "object" ? state : null;
  return (
    <Row label="Test key" note={<span role="status" data-result={test?.result}>{test?.message ?? `Asks ${service} if it accepts this key`}</span>}>
      {test && <Status kind={TESTED[test.result].kind}>{TESTED[test.result].text}</Status>}
      <button type="button" className="pill" data-action="test-key" aria-label="Test this key" disabled={state === "busy"} onClick={run}>
        {state === "busy" ? "Testing" : test ? "Test again" : "Test"}
      </button>
    </Row>
  );
}

const Plain = ({ label, value }: { label: string; value: string }) => (value ? <Fact label={label} value={value} /> : null);
const Hidden = ({ label }: { label: string }) => (
  <Row label={label} note="Saved. Skydocked does not show it again."><span className="fact" data-hidden="" aria-hidden="true">••••••••</span></Row>
);

function LoginFacts({ entry }: { entry: LoginEntry }) {
  return (
    <>
      <Plain label="Website" value={entry.url} />
      <Plain label="User name or email" value={entry.username} />
      <Hidden label="Password" />
      {entry.hasTotp && <CodeRow entry={entry} />}
    </>
  );
}

const CardFacts = ({ entry }: { entry: CardEntry }) => (
  <>
    <Plain label="Name on the card" value={entry.cardholder} />
    <Hidden label="Card number" />
    <Plain label="Expires" value={entry.expiry} />
    <Plain label="Billing ZIP" value={entry.billingZip} />
  </>
);

const AddressFacts = ({ address: { street, street2, city, region, postalCode, country } }: { address: Address }) => (
  <>
    <Plain label="Address" value={[street, street2].filter(Boolean).join(", ")} />
    <Plain label="City" value={[city, region, postalCode].filter(Boolean).join(", ")} />
    <Plain label="Country" value={countryName(country)} />
  </>
);

const ContactFacts = ({ entry }: { entry: ContactEntry }) => (
  <>
    <Plain label="Full name" value={entry.title} />
    <Plain label="Email" value={entry.email} />
    <Plain label="Phone" value={entry.phone} />
    {entry.shipping && <AddressFacts address={entry.shipping} />}
    {entry.billing && <Plain label="Billing address" value={hasSameAddress(entry) ? "The same" : addressLine({ ...entry.billing, country: countryName(entry.billing.country) })} />}
  </>
);

interface EntryProps {
  entry: VaultEntry;
  presets: readonly KeyPreset[];
}
const serviceOf = ({ entry, presets }: EntryProps) => (entry.category === "api_key" ? presets.find(({ id }) => id === entry.provider) : undefined);

function Facts({ entry, presets }: EntryProps): ReactNode {
  switch (entry.category) {
    case "login": return <LoginFacts entry={entry} />;
    case "card": return <CardFacts entry={entry} />;
    case "contact": return <ContactFacts entry={entry} />;
    case "api_key": return (
      <>
        <Hidden label="Value" />
        {entry.provider && <KeyCheck entry={entry} service={serviceOf({ entry, presets })?.label ?? "the service"} />}
      </>
    );
  }
}

const detailOf = ({ entry, presets }: EntryProps) => {
  switch (entry.category) {
    case "login": return [hostOf(entry.url), entry.username].filter(Boolean).join(", ");
    case "card": return [entry.cardholder, entry.expiry && `expires ${entry.expiry}`].filter(Boolean).join(", ");
    case "contact": return [entry.email, entry.phone].filter(Boolean).join(", ");
    case "api_key": return serviceOf({ entry, presets })?.label ?? "Environment secret";
  }
};

const isRisky = (entry: VaultEntry) => !isHome && entry.isWeak;
const WEAK = { login: "password", api_key: "key", card: "card number", contact: "entry" } as const;
const weakText = ({ category }: VaultEntry) =>
  `This ${WEAK[category]} is too short or too common. Skydocked cannot hide it if a tool prints it.${category === "login" ? " Change it on the website, then edit it here." : ""}`;

interface EntryRowProps extends EntryProps {
  /** Puts the focus on the row after the form or its question closes. */
  onClosed: (id: string) => void;
  onDeleted: () => void;
}
function Inside({ entry, presets, onClosed, onDeleted }: EntryRowProps) {
  const [step, setStep] = useState<"facts" | "edit" | "delete">("facts");
  const [busy, setBusy] = useState(false);
  const { id, title, category, lastUsed } = entry;
  const close = () => {
    setStep("facts");
    onClosed(id);
  };
  if (step === "edit") return <EditForm entry={entry} presets={presets} onDone={close} onCancel={close} />;
  const remove = async () => {
    setBusy(true);
    try {
      await change(vault.remove(id));
      toast(`${title} deleted`);
      onDeleted();
    } catch (error) {
      toast(readable(error));
      setBusy(false);
    }
  };
  return (
    <>
      {isRisky(entry) && <Tell kind="warn">{weakText(entry)}</Tell>}
      <Facts entry={entry} presets={presets} />
      {lastUsed && <Fact label="Last used by" value={`${lastUsed.by}, ${agoOf(lastUsed.at)}`} />}
      {step === "delete" ? (
        <Sure confirm="Delete" busy={busy} onConfirm={() => void remove()} onCancel={close}>
          Delete {title}?{isHome && " It goes from Home on every device."} Only a backup can bring it back.
          {!isHome && category === "api_key" && " An MCP server that runs now keeps the key until it restarts."}
        </Sure>
      ) : (
        <Buttons end>
          <button type="button" className="pill" data-action="delete-entry" aria-label={`Delete ${title}`} onClick={() => setStep("delete")}>Delete</button>
          <button type="button" className="pill" data-action="edit-entry" aria-label={`Edit ${title}`} onClick={() => setStep("edit")}>Edit</button>
        </Buttons>
      )}
    </>
  );
}

export function EntryRow(props: EntryRowProps) {
  const { entry } = props;
  return (
    <Item
      id={entry.id} icon={entryIcons[entry.category]} mono={entry.category === "api_key"} label={<span data-entry={entry.title}>{entry.title}</span>} note={detailOf(props)}
      right={isRisky(entry) && <Status kind="ask">Weak {WEAK[entry.category]}</Status>}
    >
      <Inside {...props} />
    </Item>
  );
}
