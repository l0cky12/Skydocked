import { useEffect, useRef, useState, type FormEvent } from "react";
import { copyText } from "../../ui/actions";
import { providers } from "../../ui/models";
import { useRequest } from "./provider-cli";
import type { Flow } from "./provider-entries";
import { Buttons, CodeLine, Log, SettingField, Tell } from "./setting-parts";

export function InstallerOutput({ text }: { text: string }) {
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => void box.current?.scrollTo({ top: box.current.scrollHeight }), [text]);
  return <Log title="Installer output"><pre className="s-code installer-output" role="log" aria-label="Installer output" tabIndex={0} ref={box}>{text}</pre></Log>;
}

function LoginSteps({ cli, login: { url, code, acceptsCode }, account }: Extract<Flow, { kind: "login" }>) {
  const [typed, setTyped] = useState("");
  const [busy, run] = useRequest();
  const { provider, name } = cli;
  const cancel = <button type="button" className="pill" disabled={busy}
    onClick={() => void run(account ? providers.account(provider, { action: "cancel", id: account }) : providers.cancel(provider))}>Cancel</button>;
  if (!url) return <Tell side={cancel}>Waiting for the sign-in page from {name}…</Tell>;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = typed.trim();
    if (!value || busy) return;
    setTyped("");
    void run(account ? providers.account(provider, { action: "submit", id: account, code: value }) : providers.submit(provider, value));
  };
  return (
    <form noValidate className="s-sheet sign-in-steps" aria-label={`Sign in with ${name}`} onSubmit={submit}>
      <h3>Sign in with {name}</h3>
      {code ? <>
        <p className="s-about">Open the page on any device and type this code.</p>
        <CodeLine text={code} copyLabel="Copy code" copied="Copied device code" />
      </> : <p className="s-about">Open the sign-in page and follow its steps.{acceptsCode && " If it gives you a code, paste it here."}</p>}
      <div className="s-buttons is-start">
        <a className="pill is-solid" href={url} target="_blank" rel="noreferrer noopener">Open sign-in page</a>
        <button type="button" className="pill" onClick={() => void copyText(url, "Copied sign-in link")}>Copy link</button>
      </div>
      <p className="s-about">The page opens at <span className="s-mono">{url}</span>. Check the address before you sign in.</p>
      {acceptsCode && (
        <SettingField label={`Sign-in code for ${name}`}>
          {(ids) => <input {...ids} type="text" autoComplete="off" spellCheck={false} value={typed} onChange={({ target }) => setTyped(target.value)} />}
        </SettingField>
      )}
      <Buttons>
        {cancel}
        {acceptsCode && <button type="submit" className="pill" disabled={busy || !typed.trim()}>Submit code</button>}
      </Buttons>
    </form>
  );
}

/** What an install or a sign-in asks for while it waits. */
export function Steps({ flow }: { flow: Flow }) {
  const root = useRef<HTMLDivElement>(null);
  const [busy, run] = useRequest();
  const stage = flow.kind === "install" ? "install" : flow.login.url ? "open" : "wait";
  // The button that started this is gone, and it took the focus with it.
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<HTMLElement>(stage === "open" ? "a" : "button")?.focus();
  }, [stage]);
  return (
    <div ref={root} data-steps={stage}>
      {flow.kind === "login" ? <LoginSteps {...flow} /> : <>
        <Tell side={<button type="button" className="pill" disabled={busy} onClick={() => void run(providers.cancelInstall(flow.cli.provider))}>Cancel</button>}>
          Installing {flow.cli.name}.{flow.cli.methods.length > 0 && " Sign-in starts when it is done."}
        </Tell>
        {flow.run.output && <InstallerOutput text={flow.run.output} />}
      </>}
    </div>
  );
}
