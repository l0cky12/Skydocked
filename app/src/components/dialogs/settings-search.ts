import type { SettingsPage } from "./settings";

/** What decides which settings this window shows. A result must never lead to a setting that is not there. */
export interface Facts {
  readonly desktop: boolean;
  /** Signed in to Skydocked Home. */
  readonly home: boolean;
  /** Skydocked Home lets this device use BYO Cloud. */
  readonly homeClouds: boolean;
  readonly hyprland: boolean;
  readonly suggestions: boolean;
  /** The build comes from a release channel that downloads updates before it installs them. */
  readonly staged: boolean;
  readonly cleanup: boolean;
  /** "Auto-review" is on, which shows the choice of its model. */
  readonly reviewer: boolean;
  readonly cloudNetwork: boolean;
  /** This device syncs its settings with Skydocked Home while it stays local. */
  readonly synced: boolean;
  /** Null until the Vault of this device answers. A locked one hides its tools. */
  readonly vaultLocked: boolean | null;
}

interface Entry {
  /** The same text that the page shows. `scripts/lint/settings-search.test.mjs` compares the two. */
  readonly label: string;
  readonly note?: string;
  /** Other words that people type for it. Nobody sees them. */
  readonly words?: string;
  readonly when?: (facts: Facts) => boolean;
  /** A selector, for a place that has no heading or row with this label. */
  readonly at?: string;
}
interface Group extends Omit<Entry, "label"> {
  readonly page: SettingsPage;
  /** What the page needs to show this part, as in `openSettings`. */
  readonly find?: string;
  /** The names between the page and the rows, such as a tab and a section. */
  readonly path: readonly string[];
  readonly rows?: readonly Entry[];
}

const desktop = (facts: Facts) => facts.desktop;
const web = (facts: Facts) => !facts.desktop;
const local = (facts: Facts) => !facts.home;
const synced = (facts: Facts) => facts.desktop && !facts.home && facts.synced;
const openVault = (facts: Facts) => !facts.home && facts.vaultLocked === false;

const PAGE_WORDS: Readonly<Record<SettingsPage, string>> = {
  general: "preferences options",
  providers: "api key model account sign in login subscription claude anthropic openai chatgpt codex gemini google grok opencode openrouter ollama local agent",
  voice: "speech dictation talk audio",
  meetings: "google meet calls recording transcript notes report",
  account: "profile email sign in login",
  usage: "tokens cost spending quota",
  memory: "remember facts knowledge",
  boxes: "computers servers hosts docker proxmox virtual machine container",
  permissions: "security approve approvals allow deny rules",
  vault: "passwords logins cards payments secrets credentials 2fa contact",
};

const SKILLS: Entry = { label: "Skills", words: "skill abilities categories packs commands teach marketplace claude code codex grok opencode" };

const GROUPS: readonly Group[] = [
  {
    page: "general", path: ["Appearance"], words: "look style display",
    rows: [
      { label: "Theme", words: "dark mode light mode night system color scheme" },
      { label: "Accent", words: "color highlight swatch" },
      { label: "Density", note: "Space between messages and list rows", words: "compact cozy spacing size" },
      { label: "Use this look on your other devices", when: local, note: "Sync settings is in Account" },
    ],
  },
  {
    page: "general", path: ["Typing"], words: "input keyboard composer",
    rows: [
      { label: "Check spelling while typing", words: "spellcheck spell checker grammar" },
      { label: "Word wrap", note: "Wrap long lines while typing a message" },
      { label: "Send message with", words: "enter ctrl enter return key newline shortcut" },
      { label: "Exit computer viewer", note: "Press twice to give control back", words: "alt key shortcut" },
    ],
  },
  {
    page: "general", path: ["Notifications"], words: "alerts",
    rows: [
      { label: "Desktop notifications", note: "When a Bot finishes or needs you", words: "alerts popups banner" },
      { label: "Play a sound", words: "audio mute chime" },
    ],
  },
  {
    page: "general", path: ["Quick Chat"], when: desktop, words: "popup launcher window",
    rows: [
      { label: "Layout", note: "Changes the window and the tray menu", words: "palette side panel corner card bottom strip" },
      { label: "Try it", note: "Opens Quick Chat over this window", words: "open quick chat" },
      { label: "Keyboard shortcut", words: "hotkey global keys" },
      { label: "Show in system tray", words: "icon bar" },
      { label: "Open at login", note: "Starts in the background when you sign in to this computer", words: "autostart startup boot launch minimized" },
      { label: "Start a voice chat when Quick Chat opens" },
    ],
  },
  {
    page: "general", path: ["Point and Chat"], when: (facts) => !facts.desktop && !facts.home, words: "popup launcher window",
    rows: [
      { label: "Keyboard shortcut", note: "Opens Point and Chat from any app", words: "hotkey global keys" },
      { label: "Shortcut keys", words: "hotkey super space" },
      { label: "Show in system tray", words: "icon bar" },
      { label: "Open at login", note: "Starts in the background when you sign in to this computer", words: "autostart startup boot launch" },
      { label: "Start a voice chat when Point and Chat opens" },
    ],
  },
  {
    page: "general", path: ["Quick Chat", "Hyprland"], when: (facts) => facts.hyprland,
    rows: [
      { label: "Version" },
      { label: "Monitor scale", words: "display" },
      { label: "Example", note: "Skydocked never changes your Hyprland configuration. Quick Chat works best as a floating, pinned window.", words: "config window rules" },
    ],
  },
  {
    page: "general", path: ["Computer Use"], when: desktop, words: "screen pointer desktop control",
    rows: [
      { label: "Control this computer", words: "browser tab window mouse screenshots" },
      { label: "Color", words: "border pointer pill cursor any custom picker shade" },
    ],
  },
  {
    page: "general", path: ["Conversations"], words: "chats history",
    rows: [
      { label: "Backup and import", note: "Save conversations as files, or read a file back in", words: "export restore download json" },
      { label: "Set up Skydocked", note: "Connect an AI account and check that your Bots can answer", words: "onboarding first run wizard welcome setup" },
      {
        label: "Suggest routines", when: (facts) => facts.suggestions, words: "suggestions schedule automation",
        note: "Skydocked can suggest a schedule for repeated private reminders, open Google Tasks and today’s Google Calendar. It keeps times, source and a fingerprint of matching reminders for up to 21 days where your Bots run. This setting doesn’t copy messages or send anything to Google.",
      },
      { label: "Dismissed routine suggestions", when: (facts) => facts.suggestions, note: "Clear your dismissal history", words: "reset" },
      { label: "Delete everything", when: local, words: "reset start over erase wipe" },
    ],
  },
  {
    page: "general", find: "backup", path: ["Backup and import", "Save a copy"], words: "export download",
    rows: [
      { label: "Every conversation", words: "backup all json workspace" },
      { label: "One conversation", note: "Only JSON can be imported again", words: "html markdown print" },
    ],
  },
  {
    page: "general", find: "backup", path: ["Backup and import", "Import"],
    rows: [{ label: "A JSON file from Skydocked", words: "restore upload read back" }],
  },
  { page: "general", find: "backup", path: ["Backup and import", "Imported copies"], words: "restored read-only view remove" },
  {
    page: "general", path: ["Updates and help"], words: "upgrade version release troubleshooting support about this build diagnostics",
    rows: [
      { label: "Updates", when: desktop, words: "check for updates upgrade new version" },
      { label: "Recent changes", when: (facts) => facts.staged, words: "what is new news release notes changed since last update" },
      { label: "Installed version", when: desktop, words: "about release number revision" },
      { label: "Channel", when: desktop, note: "Nightly includes early changes. Switching to Stable waits for a newer stable version.", words: "beta release" },
      { label: "Download updates automatically", when: (facts) => facts.staged, note: "Checks every 15 minutes while open. You choose when to restart.", words: "auto update" },
      { label: "Update automatically", when: web, note: "Updates apply only to the desktop app. In the browser, this only saves your choice.", words: "auto update" },
      { label: "Debug mode", when: desktop, note: "Keeps a more detailed log on this computer, up to 25 MB. Your messages, names and files are left out.", words: "logging verbose" },
      { label: "Report a problem", when: desktop, note: "Describe what went wrong and send it to the Skydocked team.", words: "issue feedback problem bug security" },
      { label: "For a bug report", when: desktop, note: "Keys, tokens and messages are left out. Read the text before you share it.", words: "copy redacted diagnostics details" },
      { label: "Send crash and health reports", when: desktop, note: "Off until you turn it on. This version saves your choice but sends nothing yet.", words: "telemetry analytics privacy" },
      { label: "agentd", when: desktop, words: "daemon connection status address" },
    ],
  },

  { page: "providers", path: ["Your providers"], words: "connected accounts models reconnect sign out" },
  { page: "providers", path: ["Add a provider"], words: "connect new install command line program cli plan" },
  {
    page: "providers", path: ["Your own agents"], words: "acp custom",
    rows: [{ label: "Add your own agent", when: local, note: "Any program that speaks the Agent Client Protocol (ACP)", words: "custom command npm registry" }],
  },
  {
    page: "voice", path: ["Microphone"], words: "input device recording",
    rows: [
      { label: "Test microphone", when: desktop, words: "check recording level" },
      { label: "Priority", when: desktop, note: "Skydocked records with the first one that is connected, or with the next one if it does not open", words: "choose default order input device" },
    ],
  },
  { page: "voice", path: ["Speech model"], words: "models speech recognition dictation transcription whisper parakeet language online key download" },
  {
    page: "voice", path: ["Read aloud"], words: "text to speech tts speak spoken replies voice models kokoro piper download",
    rows: [{ label: "Play button on replies", words: "listen speaker" }],
  },
  {
    page: "voice", path: ["Calls"], when: desktop, words: "phone voice chat",
    note: "Changes to the speech model, the microphone order and offline calls apply from your next call.",
    rows: [
      { label: "Offline calls only", note: "Uses speech and voices on this computer and an Ollama model. Your Bots cannot use tools during these calls.", words: "local private" },
      { label: "Keep calls ready", note: "Calls connect at once. Between calls the microphone is open but does not record. Uses up to 900 MB of memory.", words: "fast preload" },
      { label: "Call privacy", words: "private transcript recording" },
    ],
  },
  {
    page: "voice", path: ["Your dictionary"], words: "personal words names spelling vocabulary",
    note: "Dictation writes these words exactly as you spell them here. They stay on this device.",
  },
  {
    page: "voice", path: ["Shared dictionary"], words: "workspace names spelling vocabulary",
    note: "Saved with this workspace, so every Skydocked app that connects to it uses these words. Your own spelling goes first.",
  },
  {
    page: "voice", path: ["Transcript cleanup"], words: "dictation",
    rows: [
      { label: "Clean up transcripts", when: (facts) => facts.cleanup, words: "punctuation fix grammar filler" },
      // Its other rows show only when it is on, so until then their names lead to the switch.
      { label: "Clean up transcripts", when: (facts) => !facts.cleanup, words: "punctuation fix grammar filler instructions model effort correction cue scratch that" },
      { label: "Instructions", when: (facts) => facts.cleanup, words: "prompt built-in custom" },
      { label: "Cleanup model", when: (facts) => facts.cleanup, note: "A smaller model or lower effort can speed up dictation", words: "effort" },
      {
        label: "Correction cue", when: (facts) => facts.cleanup, at: '[name="cleanup-cue"]', words: "scratch that",
        note: "“Monday, scratch that, Tuesday” becomes “Tuesday”. Separate several cues with commas.",
      },
    ],
  },

  {
    page: "meetings", path: ["Privacy"], words: "google meet calls recording",
    rows: [{ label: "Keep every call on this computer", note: "You get a transcript and no report. Nothing that is said in a call goes to your Bot’s provider.", words: "local private offline" }],
  },
  { page: "meetings", path: ["Past meetings"], words: "history transcripts reports notes delete" },

  {
    page: "account", path: ["Skydocked Cloud"], when: local, words: "plan billing subscription payment upgrade sign in sign out password boxes in use quota limit",
  },
  {
    page: "account", path: ["Network"], when: (facts) => facts.cloudNetwork,
    rows: [
      { label: "Route through this computer", note: "Browsers and commands in the cloud use this computer’s network", words: "proxy vpn ip" },
      { label: "Active route", words: "proxy vpn" },
    ],
  },
  {
    page: "account", path: ["Trusted cloud certificates"], when: (facts) => facts.cloudNetwork,
    rows: [{ label: "CA certificates", note: "For a company network with its own certificate authority. A change closes the browser tabs that are open in the cloud.", words: "tls ssl root" }],
  },
  {
    page: "account", path: ["Sync settings"], when: (facts) => facts.desktop && !facts.home, words: "skydocked home synchronize devices theme accent density",
    rows: [{ label: "Same settings on every device", words: "skydocked home" }],
  },
  {
    page: "account", find: "home", path: ["Skydocked Home", "What should Skydocked Home do?"], when: (facts) => facts.desktop && !facts.home && !facts.synced,
    words: "shared remote workspace move sign in queued messages",
  },
  {
    page: "account", find: "home", path: ["Skydocked Home", "Sync"], when: synced, words: "synchronize sync now conflict version",
  },
  {
    page: "account", find: "home", path: ["Skydocked Home", "Connected account"], when: synced, words: "disconnect sync sign out",
    rows: [{ label: "Sync device ID" }],
  },
  {
    page: "account", find: "home", path: ["Skydocked Home", "Transfer chat history"], when: synced, words: "send copy chats conversations devices",
    rows: [{ label: "One encrypted copy", note: "Sends a read-only copy of the open chat through Home. The original stays here. The other device runs no commands from it.", words: "passphrase" }],
  },
  { page: "account", path: ["Skydocked Home"], when: (facts) => facts.home, words: "sign out log out plan billing shared workspace" },
  { page: "account", path: ["On this device"], when: (facts) => facts.home, words: "sync status unsaved drafts" },
  {
    page: "account", path: ["Start over"], when: local, words: "reset erase clear sample data",
    rows: [{ label: "Delete everything", words: "reset erase clear start over sample data" }],
  },

  { page: "usage", path: ["This week"], words: "tokens used chart provider model share" },
  {
    page: "usage", path: ["Weekly limits"], words: "cap budget quota tokens maximum",
    rows: [
      { label: "Add a limit", note: "For a Bot or a routine. A reply that already runs can go a little over.", words: "cap budget" },
      { label: "At the limit", when: local, words: "stop continue local model" },
      { label: "At the limit", when: (facts) => facts.home, note: "Skydocked Home decides this", words: "stop continue local model" },
    ],
  },

  {
    page: "memory", path: ["Saved facts"], words: "list search forget delete",
    rows: [
      { label: "Add a fact", at: '[data-memory-tool="add"]', words: "remember save new category" },
      { label: "Find duplicates", at: '[data-memory-tool="duplicates"]', words: "clean up repeated" },
    ],
  },
  { page: "memory", path: ["What your Bots share"], words: "sharing rules privacy private each other" },
  {
    page: "memory", path: ["Move your facts"],
    rows: [
      { label: "Export", words: "download backup save" },
      { label: "Import", note: "From a file that Skydocked exported", words: "upload restore" },
    ],
  },
  { page: "memory", path: ["Earlier facts"], words: "history old replaced" },

  // An empty `find` opens the page anew, so that this also leaves a form such as Add host.
  { page: "boxes", find: "", path: ["Computers"], words: "box boxes desktop vm virtual machine container create" },
  {
    page: "boxes", find: "", path: ["Bot assignments"], words: "which bot computer move default private shared",
    rows: [{ label: "Default computer", note: "For every Bot without a computer of its own", words: "change stop using" }],
  },
  { page: "boxes", find: "", path: ["Hosts"], words: "add host server docker proxmox ssh computers attach" },
  { page: "boxes", find: "", path: ["BYO Cloud"], when: (facts) => !facts.home || facts.homeClouds, words: "bring your own fly.io hetzner api token" },

  {
    page: "permissions", path: ["Approvals"], words: "ask confirm",
    rows: [
      { label: "Review mode", at: '[data-pick="review-mode"]', words: "auto-review run everything yolo automatic" },
      { label: "Reviewer model", when: (facts) => facts.reviewer, words: "auto-review" },
    ],
  },
  { page: "permissions", path: ["What happens now"], words: "spend money delete files send email computer use" },
  {
    page: "permissions", path: ["Rules"], words: "exceptions add",
    rows: [
      { label: "Never allow", at: '[data-rules="neverAllow"]', words: "deny forbid blocked" },
      { label: "Ask first", at: '[data-rules="askFirst"]', words: "confirm" },
      { label: "Never ask", at: '[data-rules="neverAsk"]', words: "always allow" },
    ],
  },
  {
    page: "permissions", path: ["Approval history"], words: "export csv json log audit",
    rows: [{ label: "Save a copy", note: "Every action that was approved, blocked or sent to you", words: "csv json download" }],
  },

  { page: "vault", path: ["Lock"], when: openVault, rows: [{ label: "Lock Vault", at: '[data-action="toggle-vault-lock"]', words: "secure passwords" }] },
  {
    page: "vault", path: [], when: local,
    rows: [
      { label: "Unlock Vault", when: (facts) => facts.vaultLocked === true, at: '[data-action="toggle-vault-lock"]', words: "open passwords service keys website logins tools back up" },
    ],
  },
  { page: "vault", path: ["Website logins"], when: openVault, words: "browser sign in password" },
  { page: "vault", path: ["Saved items"], when: openVault, words: "passwords logins cards payments contact info keys add find" },
  {
    page: "vault", path: ["Vault tools"], when: openVault,
    rows: [
      { label: "Import", note: "From a .env file, 1Password, Bitwarden or Chrome", words: "csv passwords" },
      { label: "Back up", words: "backup export save encrypted file" },
      { label: "Restore", note: "Adds what is missing and keeps the newer version of each item. Deletes nothing.", words: "backup" },
    ],
  },
  { page: "vault", path: ["Service keys"], when: openVault, words: "tools tokens environment" },
];

export interface Target {
  /** Skills are in Apps, and Settings links to them. */
  readonly page: SettingsPage | "skills";
  readonly find?: string | undefined;
  /** Texts or selectors to look for, the best first. Empty means the start of the page. */
  readonly seek: readonly { readonly text: string; readonly at?: string | undefined; readonly under?: string | undefined }[];
}
export interface Place {
  readonly key: string;
  readonly kind: "page" | "section" | "setting";
  readonly label: string;
  readonly path: readonly string[];
  readonly note: string;
  readonly target: Target;
}
interface Indexed extends Place {
  readonly fields: readonly (readonly string[])[];
}

const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const wordsIn = (text: string) => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** The first three fields are about the place itself. A query has to match one of them, or a page name would find each of its settings. */
const OWN = 3;
const WEIGHTS = [0, 1, 4, 2];

const place = (kind: Place["kind"], page: Target["page"], path: readonly string[], { label, note = "", words = "" }: Entry, target: Omit<Target, "page">): Indexed => ({
  key: [...path, label].join(" › "), kind, label, path, note, target: { page, ...target },
  fields: [label, words, note, path.join(" ")].map(wordsIn),
});

export function placesIn(pages: readonly { readonly id: SettingsPage; readonly label: string }[], facts: Facts): readonly Indexed[] {
  const shown = (entry: Pick<Entry, "when">) => entry.when?.(facts) ?? true;
  const places = pages.flatMap(({ id, label: name }) => [
    place("page", id, [], { label: name, words: PAGE_WORDS[id] }, { seek: [] }),
    ...GROUPS.filter((group) => group.page === id && shown(group)).flatMap(({ path, find, rows = [], ...group }) => {
      const title = path.at(-1);
      const section = title === undefined ? [] : [{ text: title, at: group.at }];
      return [
        ...(title === undefined ? [] : [place("section", id, [name, ...path.slice(0, -1)], { ...group, label: title }, { find, seek: section })]),
        ...rows.filter(shown).map((row) =>
          place("setting", id, [name, ...path], row, { find, seek: [{ text: row.label, at: row.at, under: title }, ...section] })),
      ];
    }),
  ]);
  return [...places, place("page", "skills", ["Apps"], SKILLS, { seek: [] })];
}

/** Every word of the query has to start a word of the place. */
function scoreOf({ fields, label }: Indexed, tokens: readonly string[]): number | null {
  let score = 0;
  let isOwn = false;
  for (const token of tokens) {
    const field = WEIGHTS.map((weight, index) => ({ weight, index }))
      .filter(({ index }) => fields[index]!.some((word) => word.startsWith(token)))
      .toSorted((a, b) => a.weight - b.weight)[0];
    if (!field) return null;
    isOwn ||= field.index < OWN;
    score += field.weight;
  }
  if (!isOwn) return null;
  const own = wordsIn(label).join(" ");
  const typed = tokens.join(" ");
  return score + (own === typed ? -1 : own.startsWith(typed) ? -0.5 : 0);
}

export function findSettings(query: string, places: readonly Indexed[]): readonly Place[] {
  const tokens = wordsIn(query);
  if (!tokens.length) return [];
  return places
    .flatMap((each) => {
      const score = scoreOf(each, tokens);
      return score === null ? [] : [{ each, score }];
    })
    .toSorted((a, b) => a.score - b.score)
    .map(({ each }) => each);
}

/** Splits a text so that each odd part is a match. */
export function markedParts(text: string, query: string): readonly string[] {
  const tokens = wordsIn(query);
  const parts = [""];
  for (const piece of text.split(/([\p{L}\p{M}\p{N}]+)/u)) {
    const length = Math.max(0, ...tokens.filter((token) => plain(piece).startsWith(token)).map((token) => token.length));
    if (length) parts.push(piece.slice(0, length), piece.slice(length));
    else parts[parts.length - 1] += piece;
  }
  return parts;
}

/** The part of the note that explains a result whose name and path do not. */
export function reasonFor({ label, path, note }: Place, query: string): string {
  const seen = wordsIn(`${label} ${path.join(" ")}`);
  const missing = wordsIn(query).filter((token) => !seen.some((word) => word.startsWith(token)));
  if (!missing.length) return "";
  const sentence = note.split(/(?<=\.)\s/).find((each) => wordsIn(each).some((word) => missing.some((token) => word.startsWith(token))));
  return sentence ?? "";
}
