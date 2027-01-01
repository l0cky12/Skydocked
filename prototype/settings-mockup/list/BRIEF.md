# List every setting

Goal: Liam gets a clickable mock-up of a new Settings for Skydocked in which no setting got lost. You write the list of what exists now, for the pages you are given. You do not design anything.

Read /home/liam/.fleet/packs/pstack-claude/plugins/pstack/skills/poteto-mode/worker.md first. Start no other agents. Change no file except your own output file.

Source: app/src/components/dialogs/settings.tsx and every component that its pages render, in this checkout. Follow every import down to the last button, including dialogs that a Settings page opens and forms inside them. Read the code, not screenshots. settings-search.ts beside it lists many labels, but the components are the truth.

One entry for each thing a person can read a value from, change, press or fill in, and one for each message that a state shows (empty, loading, error, locked, signed out). Rows that repeat for each item in a list (a provider, a model, a saved login) are one entry with the repeated parts named, plus one entry for each action inside the row.

Write a JSON array. Each entry:
{
 "id": "voice.microphone.test",          // short, unique, page first
 "page": "voice", "section": "Microphones",
 "label": "Test microphone",             // exact text on screen
 "control": "button|switch|segmented|menu|text field|value|message|link|list|dialog|...",
 "options": ["..."],                     // when it has fixed choices
 "note": "exact help text on screen, if any",
 "states": ["what it can look like and say in each state, with exact text"],
 "when": "when it appears: desktop build, web build, Skydocked Home, hosted by someone else, Hyprland, after X ...",
 "safety": "only if it protects the user: what it guarantees",
 "source": "app/src/...tsx:LINE"
}

Exact words matter: the mock-up's texts must not promise something the code does not do. At the end reply with the number of entries and anything odd in the code that the designer must know, in at most 25 lines.
