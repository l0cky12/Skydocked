import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { BoxConnection } from "../../core/boxes/types";
import { troubleOf } from "../../native/bridge";
import { Buttons, CodeLine, Tell } from "../dialogs/setting-parts";
import { Row } from "../dialogs/setting-rows";
import { Icon } from "../Icon";

function PhoneAccess({ about, phone: { address, token } }: { about: string; phone: NonNullable<BoxConnection["phone"]> }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <p className="s-about">{about}</p>
      <CodeLine text={address} copyLabel="Copy address" copied="Copied the address" />
      {visible && <CodeLine text={token} copyLabel="Copy token" copied="Copied the token" />}
      <div className="s-under">
        <button type="button" className="pill" data-action="show-token" onClick={() => setVisible(!visible)}>
          <Icon name={visible ? "eyeOff" : "eye"} />{visible ? "Hide the token" : "Show the token"}
        </button>
      </div>
    </>
  );
}

interface ConnectProps {
  title: string;
  /** What it reaches, as in "Reaching studio…". */
  name: string;
  help?: string;
  /** Says how to use it from a phone. Without it, the sheet says nothing about phones. */
  phones?: string;
  load: () => Promise<BoxConnection>;
  onClose: () => void;
}
/** The way to a desktop, in place. */
export function Connect({ title, name, help = "", phones, load, onClose }: ConnectProps) {
  const [start] = useState(() => load);
  const [connection, setConnection] = useState<BoxConnection | null>(null);
  const [trouble, setTrouble] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<Element | null>(null);
  useEffect(() => {
    let watching = true;
    start().then(
      (answer) => watching && setConnection(answer),
      (error: unknown) => watching && setTrouble(troubleOf(error)),
    );
    return () => { watching = false; };
  }, [start]);
  useLayoutEffect(() => {
    from.current = document.activeElement;
    box.current?.querySelector("h3")?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); }, [connection, trouble]);
  const close = () => {
    onClose();
    const opener = from.current;
    if (opener instanceof HTMLElement) setTimeout(() => opener.isConnected && opener.focus());
  };
  const ready = (answer: BoxConnection): ReactNode => (
    <>
      <Row label="Open the desktop" note={`Opens in your browser. The link works for 10 minutes, and an open desktop stays open. ${help}`.trim()}>
        <a className="pill is-solid" href={answer.desktopUrl} target="_blank" rel="noreferrer noopener" data-action="open-desktop">Open</a>
      </Row>
      {phones && (answer.phone ? <PhoneAccess about={phones} phone={answer.phone} />
        : <p className="s-about">Phones cannot reach this computer, because its host has no Tailscale address.</p>)}
    </>
  );
  return (
    <div ref={box} className="s-sheet" role="group" aria-label={title} data-connection={name}>
      <h3 tabIndex={-1}>{title}</h3>
      {trouble ? <Tell kind="bad">{trouble}</Tell> : connection ? ready(connection) : <Tell>{`Reaching ${name}…`}</Tell>}
      <Buttons><button type="button" className="pill" data-escape="" onClick={close}>Close</button></Buttons>
    </div>
  );
}
