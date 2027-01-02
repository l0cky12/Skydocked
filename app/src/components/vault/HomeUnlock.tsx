import { useEffect, useState } from "react";
import { shell } from "../../native/bridge";
import { Icon } from "../Icon";
import { Buttons, Loading, Tell } from "../dialogs/setting-parts";
import { FormBox, stop, TextField, useSaving, useTyped } from "./form-parts";
import { unlock } from "./home";

export function HomeUnlock() {
  const [exists, setExists] = useState<boolean>();
  const [hasFailed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    shell.homeVault<{ initialized: boolean }>({ action: "status" }).then(({ initialized }) => setExists(initialized), () => setFailed(true));
  };
  useEffect(load, []);
  if (hasFailed) {
    return <Tell kind="bad" side={<button type="button" className="pill" onClick={load}>Try again</button>}>Skydocked could not check the Home Vault. Check your connection, then try again.</Tell>;
  }
  return exists === undefined ? <Loading what="the Vault" /> : <Door isNew={!exists} />;
}

function Door({ isNew }: { isNew: boolean }) {
  const show = useTyped();
  const saving = useSaving({
    check: (read) => (!isNew || read("passphrase") === read("confirm") ? null : { name: "passphrase", text: "The passphrases are not the same." }),
    onSave: (read) => {
      saving.box.current?.querySelector("form")?.reset();
      return unlock(read("passphrase"));
    },
  });
  const { box, busy, failure, submit } = saving;
  useEffect(() => {
    if (document.activeElement === document.body || failure) box.current?.querySelector("input")?.focus();
  }, [box, failure]);
  return (
    <div className="s-door home-unlock">
      <span className="s-lockmark"><Icon name="lock" size={30} /></span>
      <h3 id="home-vault-door">{isNew ? "Create your Home Vault" : "The Home Vault is locked"}</h3>
      <p>Home keeps these items apart from your computer’s Vault. Bots can never read or use them.</p>
      <FormBox saving={saving}>
        <form noValidate className="s-sheet" aria-labelledby="home-vault-door" onSubmit={stop(() => void submit())}>
          <TextField
            label="Vault passphrase" name="passphrase" type={show.type} autoComplete={isNew ? "new-password" : "current-password"} minLength={8} maxLength={1000} required
            note={isNew && "At least 8 characters. There is no way to recover a lost passphrase."}
          />
          {isNew && <TextField label="Repeat passphrase" name="confirm" type={show.type} autoComplete="new-password" minLength={8} maxLength={1000} required />}
          {show.button}
          {failure && <Tell kind="bad">{failure}</Tell>}
          <Buttons><button type="submit" className="pill is-solid" disabled={busy}>{busy ? "Opening…" : isNew ? "Create Vault" : "Unlock"}</button></Buttons>
        </form>
      </FormBox>
      <small>
        Continue only if you trust this server. It gets your passphrase and can read these items while the Vault is open. Unlocking here locks it on your other devices.
      </small>
    </div>
  );
}
