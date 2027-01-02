import { useEffect, useState } from "react";
import type { SiteLogins } from "../../core/browser/types";
import { isNative, shell, troubleOf } from "../../native/bridge";
import { toast } from "../../ui/overlay-state";
import { Icon } from "../Icon";
import { TextField, Two, useTyped, VaultSheet } from "../vault/form-parts";
import { Glyph, Loading, None, Sure, Tell } from "./setting-parts";
import { Row, Section } from "./setting-rows";

const ABOUT = "A Bot can sign in to a website with one of these. It asks you each time, and it never sees the user name or password.";
const PLACES = {
  "secret-service": "They are encrypted with the keychain of this computer.",
  "encrypted-file":
    "This computer has no keychain, so the logins are encrypted in the folder of the service, with the key in the same folder. Anyone who can read that folder can read them.",
} satisfies Record<SiteLogins["store"], string>;

interface LoginFormProps {
  onSaved: () => Promise<void>;
  onClose: () => void;
}
function LoginForm({ onSaved, onClose }: LoginFormProps) {
  const show = useTyped();
  return (
    <VaultSheet
      title="Add a website login" confirm="Save login" onCancel={onClose}
      onSave={async (read) => {
        const site = read("site").trim();
        await shell.saveSiteLogin({ site, username: read("username"), password: read("password") });
        toast(`Saved the login for ${site}`);
        onClose();
        await onSaved();
      }}
    >
      <Two>
        <TextField label="Website" name="site" placeholder="https://example.com" note="example.com and www.example.com are two sites" spellCheck={false} required />
        <TextField label="User name" name="username" spellCheck={false} required />
      </Two>
      <TextField label="Password" name="password" type={show.type} minLength={8} placeholder="8 characters or more" autoComplete="new-password" spellCheck={false} required />
      {show.button}
    </VaultSheet>
  );
}

interface WebsiteLoginsProps {
  isAdding: boolean;
  onAdd: () => void;
  onClose: () => void;
}
function SavedLogins({ isAdding, onAdd, onClose }: WebsiteLoginsProps) {
  const [saved, setSaved] = useState<SiteLogins | null>(null);
  const [trouble, setTrouble] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setSaved(await shell.listSiteLogins());
      setTrouble("");
    } catch (error) {
      setTrouble(troubleOf(error));
    }
  };
  useEffect(() => void load(), []);

  const remove = async (site: string) => {
    setBusy(true);
    try {
      await shell.deleteSiteLogin(site);
      toast(`Deleted the login for ${site}`);
      setAsked(null);
      onClose();
      await load();
    } catch (error) {
      toast(troubleOf(error));
    }
    setBusy(false);
  };

  return (
    <Section
      title="Website logins" about={saved ? `${ABOUT} ${PLACES[saved.store]}` : ABOUT}
      side={<button type="button" className="pill" data-action="add-site-login" onClick={onAdd}><Icon name="plus" size={16} />Add website login</button>}
    >
      {isAdding && <LoginForm onSaved={load} onClose={onClose} />}
      {trouble && <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void load()}>Try again</button>}>{trouble}</Tell>}
      {!saved && !trouble && <Loading what="your website logins" />}
      {saved?.logins.length === 0 && <None>No logins saved</None>}
      {saved?.logins.map(({ site, username }) => (
        <div key={site} className="s-site">
          <Row lead={<Glyph icon="globe" />} label={site} note={`Signs in as ${username}`}>
            <button type="button" className="pill" data-delete-login={site} aria-label={`Delete the login for ${site}`} hidden={asked === site} onClick={() => setAsked(site)}>Delete</button>
          </Row>
          {asked === site && (
            <Sure confirm="Delete" busy={busy} onConfirm={() => void remove(site)} onCancel={() => setAsked(null)}>
              Delete the login for {site}? A page that is already open stays signed in.
            </Sure>
          )}
        </div>
      ))}
    </Section>
  );
}

export function WebsiteLogins(props: WebsiteLoginsProps) {
  if (isNative) return <SavedLogins {...props} />;
  return <Section title="Website logins" about={ABOUT}><Tell>Website logins need the desktop app</Tell></Section>;
}
