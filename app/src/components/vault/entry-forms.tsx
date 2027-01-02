import { useState, type ReactNode } from "react";
import type { Address, CardEntry, ContactEntry, KeyEntry, KeyPreset, LoginEntry, VaultCategory, VaultEntry, VaultFields } from "../../core/vault";
import { toast } from "../../ui/overlay-state";
import { Tick } from "../dialogs/setting-parts";
import { TextField, Two, useTyped, VaultSheet, type Read } from "./form-parts";
import { change, isHome, savedEntries, vault } from "./state";

const KEEP = "Leave empty to keep the saved one";

interface FormProps<T extends VaultEntry> {
  /** Without it, the form adds a new item. */
  entry?: T | undefined;
  /** Gets the id of the item, if the Vault already shows it. */
  onDone: (id: string | undefined) => void;
  onCancel: () => void;
}

async function save(entry: VaultEntry | undefined, category: VaultCategory, fields: VaultFields) {
  const before = new Set(savedEntries().map(({ id }) => id));
  await change(entry ? vault.update(entry.id, fields) : vault.add(category, fields));
  toast(entry ? "Changes saved" : "Saved in the Vault");
  return entry?.id ?? savedEntries().find(({ id }) => !before.has(id))?.id;
}

/** An empty secret means that the saved one stays, so it is left out of the change. */
const typed = (read: Read, name: string): VaultFields => (read(name) === "" ? {} : { [name]: read(name) });

export function KeyForm({ entry, preset, presets, onDone, onCancel }: FormProps<KeyEntry> & { preset?: KeyPreset; presets: readonly KeyPreset[] }) {
  const show = useTyped();
  const known = preset ?? presets.find(({ id }) => id === entry?.provider);
  const onSave = async (read: Read) => {
    const name = read("name").trim();
    const provider = known?.id ?? presets.find(({ keyName }) => keyName === name)?.id ?? null;
    onDone(await save(entry, "api_key", { name, provider, ...typed(read, "value") }));
  };
  return (
    <VaultSheet title={entry ? `Edit ${entry.title}` : preset ? `Add a key for ${preset.label}` : "Add an environment secret"} confirm={entry ? "Save changes" : "Save key"} onSave={onSave} onCancel={onCancel}>
      <TextField
        label="Variable" name="name" defaultValue={entry?.title ?? preset?.keyName} placeholder="WEATHER_KEY" pattern="[A-Za-z0-9_]+"
        title="Use letters, numbers and _ only, such as WEATHER_KEY." maxLength={100} spellCheck={false} required
      />
      <TextField label="Value" name="value" type={show.type} autoComplete="new-password" spellCheck={false} placeholder={entry && KEEP} required={!entry} />
      {show.button}
      {known && <a className="pill" href={known.keysPage} target="_blank" rel="noreferrer noopener">Get a key from {known.label}</a>}
    </VaultSheet>
  );
}

export function LoginForm({ entry, onDone, onCancel }: FormProps<LoginEntry>) {
  const show = useTyped();
  const [removesTotp, setRemovesTotp] = useState(false);
  const onSave = async (read: Read) => {
    const title = read("title").trim();
    onDone(await save(entry, "login", { title, url: read("url"), username: read("username"), ...typed(read, "password"), ...typed(read, "totp"), ...(removesTotp && { totp: null }) }));
  };
  return (
    <VaultSheet title={entry ? `Edit ${entry.title}` : "Add a login"} confirm={entry ? "Save changes" : "Save login"} onSave={onSave} onCancel={onCancel}>
      {!entry && <p className="s-about">For you only. Bots cannot sign in with it.</p>}
      <Two>
        <TextField label="Name" name="title" defaultValue={entry?.title} maxLength={200} required />
        <TextField label="Website" name="url" defaultValue={entry?.url} placeholder="example.com" inputMode="url" maxLength={2_000} spellCheck={false} />
      </Two>
      <TextField label="User name or email" name="username" defaultValue={entry?.username} maxLength={500} spellCheck={false} />
      <TextField label="Password" name="password" type={show.type} autoComplete="new-password" spellCheck={false} placeholder={entry && KEEP} required={!entry} />
      {show.button}
      <TextField
        label="2FA key" name="totp" type={show.type} autoComplete="new-password" spellCheck={false} placeholder={entry?.hasTotp ? KEEP : "Optional"}
        note="The setup key that the website shows with its QR code" disabled={removesTotp}
      />
      {entry?.hasTotp && <Tick on={removesTotp} onToggle={() => setRemovesTotp(!removesTotp)}>Remove the saved 2FA key</Tick>}
    </VaultSheet>
  );
}

// Keep free text for saved addresses that use a country name instead of an ISO code.
const regions = new Intl.DisplayNames(["en"], { type: "region" });
const countries = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ")
  .map((code) => ({ code, name: regions.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name));
export const countryName = (country: string) => countries.find(({ code }) => code === country.trim().toUpperCase())?.name ?? country;

function AddressFields({ prefix, address }: { prefix: "shipping" | "billing"; address: Address | null | undefined }) {
  const field = (name: keyof Address, label: string) => (
    <TextField
      label={label} name={`${prefix}.${name}`} defaultValue={address?.[name]} maxLength={name === "postalCode" ? 20 : 100}
      list={name === "country" ? "vault-countries" : undefined}
    />
  );
  return (
    <>
      {field("street", "Address")}
      {field("street2", "Address line 2")}
      <Two>{field("city", "City")}{field("region", "State or region")}</Two>
      <Two>{field("postalCode", "ZIP or postal code")}{field("country", "Country")}</Two>
    </>
  );
}

function readAddress(read: Read, prefix: string): Address | null {
  const value = (name: keyof Address) => read(`${prefix}.${name}`).trim();
  const address = { street: value("street"), street2: value("street2"), city: value("city"), region: value("region"), postalCode: value("postalCode"), country: value("country") };
  return Object.values(address).some(Boolean) ? address : null;
}

export const hasSameAddress = ({ shipping, billing }: ContactEntry) => JSON.stringify(shipping) === JSON.stringify(billing);

export function ContactForm({ entry, onDone, onCancel }: FormProps<ContactEntry>) {
  const [isSame, setSame] = useState(!entry || hasSameAddress(entry));
  const onSave = async (read: Read) => {
    const shipping = readAddress(read, "shipping");
    onDone(await save(entry, "contact", { fullName: read("fullName").trim(), email: read("email"), phone: read("phone"), shipping, billing: isSame ? shipping : readAddress(read, "billing") }));
  };
  return (
    <VaultSheet title={entry ? `Edit ${entry.title}` : "Add contact info"} confirm={entry ? "Save changes" : "Save contact"} onSave={onSave} onCancel={onCancel}>
      <p className="s-about">{isHome ? "Bots cannot read anything in the Home Vault." : "Your Bots can read your contact info to fill in forms and bookings."}</p>
      <TextField label="Full name" name="fullName" defaultValue={entry?.title} maxLength={200} required />
      <Two>
        <TextField label="Phone" name="phone" type="tel" defaultValue={entry?.phone} maxLength={50} />
        <TextField label="Email" name="email" type="email" defaultValue={entry?.email} maxLength={320} />
      </Two>
      <datalist id="vault-countries">{countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</datalist>
      <AddressFields prefix="shipping" address={entry?.shipping} />
      <Tick on={isSame} onToggle={() => setSame(!isSame)}>Billing address is the same</Tick>
      {!isSame && (
        <fieldset className="s-bill">
          <legend>Billing address</legend>
          <AddressFields prefix="billing" address={entry?.billing} />
        </fieldset>
      )}
    </VaultSheet>
  );
}

export function CardForm({ entry, onDone, onCancel }: FormProps<CardEntry>) {
  const show = useTyped();
  const onSave = async (read: Read) =>
    onDone(await save(entry, "card", { cardholder: read("cardholder"), expiry: read("expiry"), billingZip: read("billingZip"), ...typed(read, "number") }));
  return (
    <VaultSheet title={entry ? `Edit ${entry.title}` : "Add a card"} confirm={entry ? "Save changes" : "Save card"} onSave={onSave} onCancel={onCancel}>
      <TextField label="Name on the card" name="cardholder" defaultValue={entry?.cardholder} maxLength={200} required />
      <TextField label="Card number" name="number" type={show.type} autoComplete="new-password" spellCheck={false} inputMode="numeric" placeholder={entry && KEEP} required={!entry} />
      {show.button}
      <p className="s-about">Skydocked doesn’t store the security code.</p>
      <Two>
        <TextField
          label="Expires" name="expiry" defaultValue={entry?.expiry} placeholder="MM/YY" pattern="\s*(0[1-9]|1[0-2])\/[0-9]{2}\s*"
          title="Enter the month and year, such as 08/29." inputMode="numeric" required
        />
        <TextField label="Billing ZIP" name="billingZip" defaultValue={entry?.billingZip} maxLength={20} />
      </Two>
    </VaultSheet>
  );
}

interface EditProps {
  entry: VaultEntry;
  presets: readonly KeyPreset[];
  onDone: () => void;
  onCancel: () => void;
}
export function EditForm({ entry, presets, ...rest }: EditProps): ReactNode {
  switch (entry.category) {
    case "api_key": return <KeyForm entry={entry} presets={presets} {...rest} />;
    case "login": return <LoginForm entry={entry} {...rest} />;
    case "contact": return <ContactForm entry={entry} {...rest} />;
    case "card": return <CardForm entry={entry} {...rest} />;
  }
}

interface NewProps extends Omit<FormProps<VaultEntry>, "entry"> {
  category: VaultCategory;
  presets: readonly KeyPreset[];
}
export function NewForm({ category, presets, ...rest }: NewProps): ReactNode {
  switch (category) {
    case "api_key": return <KeyForm presets={presets} {...rest} />;
    case "login": return <LoginForm {...rest} />;
    case "contact": return <ContactForm {...rest} />;
    case "card": return <CardForm {...rest} />;
  }
}
