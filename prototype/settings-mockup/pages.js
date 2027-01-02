import { shell } from "./core.js";
import { facts } from "./state.js";
import { WORDS } from "./words.js";
import { general } from "./pages/general.js";
import { account } from "./pages/account.js";
import { voice } from "./pages/voice.js";
import { permissions } from "./pages/permissions.js";
import { vault } from "./pages/vault.js";
import { providers } from "./pages/providers.js";
import { boxes_ } from "./pages/boxes.js";
import { memory } from "./pages/memory.js";
import { usage } from "./pages/usage.js";
import { skills } from "./pages/skills.js";

shell.pages = [
  { id: "general", label: "General", icon: "gear", render: general }, { id: "account", label: "Account", icon: "person", render: account }, { id: "providers", label: "Providers", icon: "plugin", render: providers }, { id: "voice", label: "Voice", icon: "mic", render: voice }, { id: "boxes", label: "Boxes", icon: "box", render: boxes_ },
  { id: "permissions", label: "Permissions", icon: "shield", render: permissions }, { id: "vault", label: "Vault", icon: "lock", render: vault }, { id: "memory", label: "Memory", icon: "memory", render: memory }, { id: "usage", label: "Usage", icon: "bars", render: usage },
  // Not a page of Settings. It stands in Apps.
  { id: "skills", label: "Skills", icon: "star", render: skills, apart: true },
];
// Places that search finds although they are not a setting on a page that you can read now.
const SKILLS = { id: "skills", label: "Skills", note: "Moved to Apps", words: "skill skills abilities categories packs commands teach marketplace claude code codex" };
const INVITE = { act: "invite", icon: "people", label: "Invite teammates", note: "Share Skydocked with other people", words: "invite people team members friends share workspace" };
const shut = (label) => ({ id: "vault", path: ["Vault", "locked"], label, note: "Unlock the Vault to see this", words: WORDS[label] ?? "" });
shell.extra = () => [SKILLS, INVITE, ...(facts.data !== "ready" || !/locked|fresh/.test(facts.vault) || (facts.vault === "fresh" && facts.where !== "home") ? [] : ["Website logins", "Saved items", "Vault tools", "Service keys"].filter((x) => facts.where !== "home" || /Saved|tools/.test(x)).map(shut))];
