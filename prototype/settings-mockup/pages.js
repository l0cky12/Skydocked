import { shell } from "./core.js";
import { general } from "./pages/general.js";
import { voice } from "./pages/voice.js";
import { permissions } from "./pages/permissions.js";
import { vault } from "./pages/vault.js";
import { stub } from "./rough/stubs.js";

shell.pages = [
  { id: "general", label: "General", icon: "gear", render: general }, { id: "account", label: "Account", icon: "person", render: stub("account") }, { id: "providers", label: "Providers", icon: "plugin", render: stub("providers") }, { id: "voice", label: "Voice", icon: "mic", render: voice }, { id: "boxes", label: "Boxes", icon: "box", render: stub("boxes") },
  { id: "permissions", label: "Permissions", icon: "shield", render: permissions }, { id: "vault", label: "Vault", icon: "lock", render: vault }, { id: "memory", label: "Memory", icon: "memory", render: stub("memory") }, { id: "usage", label: "Usage", icon: "bars", render: stub("usage") },
];
