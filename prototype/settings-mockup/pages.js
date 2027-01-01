import { shell } from "./core.js";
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
shell.extra = [{ id: "skills", label: "Skills", note: "Moved to Apps", words: "skill skills packs commands teach marketplace claude code codex" }];
