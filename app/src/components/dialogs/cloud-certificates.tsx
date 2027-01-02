import "reflect-metadata";
import { BasicConstraintsExtension, X509Certificate } from "@peculiar/x509";
import { useRef, useState } from "react";
import { troubleOf } from "../../native/bridge";
import { toast } from "../../ui/overlay-state";
import { None, SettingField, Sheet } from "./setting-parts";
import { Row } from "./setting-rows";

function readCertificate(pem: string) {
  if (!/^-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END CERTIFICATE-----$/.test(pem)) {
    throw new Error("Paste one PEM certificate. Private keys are not accepted.");
  }
  const certificate = new X509Certificate(pem);
  if (!certificate.getExtension(BasicConstraintsExtension)?.ca) throw new Error("This certificate is not a certificate authority.");
  return certificate;
}

function certificateDetails(pem: string) {
  try {
    const certificate = readCertificate(pem);
    return {
      name: certificate.subjectName.getField("CN").join(", ") || certificate.subject || "CA certificate",
      note: `Expires ${new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" }).format(certificate.notAfter)}`,
    };
  } catch {
    return { name: "Unreadable certificate", note: "Skydocked cannot read when it expires" };
  }
}

type Save = (change: (certs: readonly string[]) => string[]) => Promise<boolean>;

const isSame = (one: string, other: string) => one.replace(/\s/g, "") === other.replace(/\s/g, "");

function checked(text: string, certs: readonly string[]): string {
  const pem = text.trim().replaceAll("\r\n", "\n");
  if (!pem) throw new Error("Fill in “PEM certificate”.");
  const certificate = readCertificate(pem);
  if (certs.some((each) => isSame(each, pem))) throw new Error("This certificate is already trusted.");
  if (certificate.notAfter <= new Date()) throw new Error("This certificate has expired.");
  return pem;
}

function AddCertificate({ certs, busy, save, onDone }: { certs: readonly string[]; busy: boolean; save: Save; onDone: () => void }) {
  const [draft, setDraft] = useState("");
  const [trouble, setTrouble] = useState<string>();
  const area = useRef<HTMLTextAreaElement>(null);
  const add = async () => {
    try {
      const pem = checked(draft, certs);
      if (!(await save((now) => [...now, pem]))) return;
      onDone();
      toast("Certificate saved");
    } catch (error) {
      setTrouble(troubleOf(error));
      area.current?.focus();
    }
  };
  return (
    <Sheet title="Add certificate" confirm="Save certificate" disabled={busy} onSubmit={() => void add()} onCancel={onDone}>
      <SettingField label="PEM certificate" trouble={trouble}>
        {(ids) => (
          <textarea
            {...ids} ref={area} rows={5} autoFocus required spellCheck={false} placeholder="-----BEGIN CERTIFICATE-----" disabled={busy} value={draft}
            onChange={({ target }) => {
              setDraft(target.value);
              setTrouble(undefined);
            }}
          />
        )}
      </SettingField>
    </Sheet>
  );
}

function Certificate({ pem, busy, save }: { pem: string; busy: boolean; save: Save }) {
  const [shows, setShows] = useState(false);
  const { name, note } = certificateDetails(pem);
  const remove = async () => {
    if (await save((now) => now.filter((each) => each !== pem))) toast(`${name} removed`, () => void save((now) => [...now, pem]));
  };
  return (
    <>
      <Row label={name} note={note}>
        <button type="button" className="pill" aria-label={`${shows ? "Hide" : "Inspect"} ${name}`} aria-expanded={shows} onClick={() => setShows(!shows)}>
          {shows ? "Hide" : "Inspect"}
        </button>
        <button type="button" className="pill" aria-label={`Remove ${name}`} disabled={busy} onClick={() => void remove()}>Remove</button>
      </Row>
      {shows && <pre className="s-code">{pem}</pre>}
    </>
  );
}

export default function CloudCertificates({ certs, busy, save }: { certs: readonly string[]; busy: boolean; save: Save }) {
  const [adds, setAdds] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setAdds(false);
    requestAnimationFrame(() => button.current?.focus());
  };
  return (
    <>
      <Row
        label="CA certificates"
        note="For a company network with its own certificate authority. A change closes the browser tabs that are open in the cloud."
      >
        <button ref={button} type="button" className="pill" disabled={busy || adds} onClick={() => setAdds(true)}>Add certificate</button>
      </Row>
      {adds && <AddCertificate certs={certs} busy={busy} save={save} onDone={close} />}
      {certs.map((pem) => <Certificate key={pem} pem={pem} busy={busy} save={save} />)}
      {certs.length === 0 && !adds && <None>No certificates of your own</None>}
    </>
  );
}
