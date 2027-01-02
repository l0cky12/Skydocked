import { btn, row, section } from "../kit.js";
// Simple pages for the two find-it tests. They list the real settings by their real names, with no design of their own.
const R = (label, note = "", button = "Open") => [label, note, button];
const LIST = {
  account: {
    "Skydocked Cloud": [R("Plan and billing", "Starter, 2 of 3 boxes", "Manage billing"), R("sam@example.com", "Signed in", "Sign out")],
    Network: [R("Route through this computer", "Cloud browsers and commands use this computer’s network"), R("Active route", "Direct cloud internet")],
    "Trusted cloud certificates": [R("CA certificates", "", "Add certificate")],
    "Skydocked Home": [R("Sync settings", "Sync theme, accent, density, spell check and line wrapping. Chats stay here unless you transfer a copy.", "Sign in to Skydocked Home")],
    "Start over": [R("Start over", "Empty every conversation and keep only the Chief of Staff", "Reset")],
  },
  providers: { "AI accounts": [R("Anthropic", "Signed in, 2 models", "Manage"), R("OpenAI", "Signed in, 6 models", "Manage"), R("Gemini", "Sign in or API key", "Connect"), R("xAI", "Sign in or API key", "Connect"), R("OpenRouter", "API key saved, 12 models", "Manage"), R("Ollama", "On this computer, 2 models", "Manage"), R("Add your own agent")], "Models you can pick": [R("Anthropic models", "2 of 2 shown in the model picker", "Choose"), R("OpenAI models", "6 of 6 shown in the model picker", "Choose"), R("OpenRouter models", "12 of 12 shown in the model picker", "Choose")] },
  boxes: { "Your hosts": [R("This PC", "2 computers", "Manage"), R("Add host", "Docker, Proxmox or VirtualBox on another machine", "Add host")], Computers: [R("New computer", "Create one on a host", "New computer"), R("Bot assignments", "Which Bot works where", "Change")], "BYO Cloud": [R("Fly.io", "", "Connect"), R("Hetzner", "", "Connect")] },
  memory: { "Saved facts": [R("Add a fact", "All your Bots use it", "Add a fact"), R("All facts", "12 facts", "Show"), R("Find duplicates"), R("Export all"), R("Import")], "What your Bots share with each other": [R("Sharing rules")] },
  usage: { "This week": [R("1,204,000 tokens", "By source, Bot, routine, provider or model", "Group by")], "Weekly limits": [R("At the limit", "Stop until the new week starts", "Change"), R("Limit a Bot or a routine", "Tokens each week", "Add")] },
  skills: { Work: [R("Who can use the work skills", "3 skills. All Bots", "Choose Bots"), R("Work skills", "On", "Turn off")], Personal: [R("Who can use the personal skills", "2 skills. All Bots", "Choose Bots")], Other: [R("Who can use the other skills", "4 skills. All Bots", "Choose Bots")] },
};
export const stub = (id) => () => Object.entries(LIST[id]).map(([t, rows]) => section(t, rows.map(([r, note, b]) => row(r, note, btn(b, "say", "Not part of this test", { name: b === "Open" || b === "Change" || b === "Choose" || b === "Manage" || b === "Connect" ? `${b} ${r}` : b }))).join(""))).join("");
