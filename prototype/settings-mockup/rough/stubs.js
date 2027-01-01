import { btn, row, section } from "../kit.js";
// For the first test the other pages only list their real settings, so that no version looks emptier than the current app.
const LIST = {
  account: { "Skydocked Cloud": ["Plan and billing", "Sign out"], Network: ["Route through this computer", "Active route"], "Trusted cloud certificates": ["CA certificates"], "Skydocked Home": ["Sync settings"], "Start over": ["Start over"] },
  providers: { "AI accounts": ["Anthropic", "OpenAI", "Gemini", "xAI", "OpenRouter", "Ollama", "Add your own agent"] },
  boxes: { "Your hosts": ["This PC", "Add host"], Computers: ["New computer", "Bot assignments"], "BYO Cloud": ["Fly.io", "Hetzner"] },
  memory: { "Saved facts": ["Add a fact", "Find duplicates", "Export all", "Import"], "What your Bots share with each other": ["Sharing rules"] },
  usage: { "This week": ["Tokens by source"], "Weekly limits": ["At the limit", "Limit a Bot or a routine"] },
};
export const stub = (id) => () => Object.entries(LIST[id]).map(([t, rows]) => section(t, rows.map((r) => row(r, "", btn("Open", "say", "Not part of this test", { name: `Open ${r}` }))).join(""))).join("");
