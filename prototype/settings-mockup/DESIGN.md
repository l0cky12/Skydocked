# Design rules for Skydocked Settings

These rules come from what the owner asked for. Each one shows the owner's words. A reason marked *inferred* is a guess. Ask the owner before you build on it.

The look of the new sidebar (PR #485) and chat (PR #486) is the base. `style.css` in `prototype/chat-mockup/` holds its colors, font and shapes.

## Surfaces

- **Settings use the surfaces, colors, font and shapes of the sidebar and chat.** Do not add a second style. When two design rules disagree, the look of #485 and #486 wins.
  Why: "Settings must look like part of that same app."
  <!-- 2026-12-31: "If two skills disagree, the look of #485 and #486 wins." -->

## Spacing & layout

- **Keep the general layout of General, Providers, Voice and Account.** Permissions and Vault have new designs. Boxes keeps its idea and gets a better look.
  Why: *inferred:* people already know those pages.
  <!-- 2026-12-31: "General and Providers: keep." "Account: keep what it does and its general layout, in the new style." -->
- **Skills have no page in Settings.** Show where their functions and links went instead.
  Why: *inferred:* skills are something you add to a Bot, like an app.
  <!-- 2026-12-31: "Skills: remove from Settings. Show where its functions and links go instead." -->

## Interaction

- **Every control responds when you press it.** Theme, accent and density change the whole app at once, without a Save button.
  Why: *inferred:* you can judge a look only when you see it.
  <!-- 2026-12-31: "Every control responds. Theme, accent and density change the mock-up at once." -->
- **Settings opens from the account menu and with Ctrl+comma. Escape closes it, and the focus goes back to where it was.**
  <!-- 2026-12-31: "Settings opens from the account menu and with Ctrl+comma." "Escape closes Settings and focus returns." -->
- **Search finds every setting and jumps to it.** A setting that moved stays findable by its old words.
  Why: *inferred:* a move must not look like a removal.
  <!-- 2026-12-31: "Search finds settings and jumps to them." -->
- **A new design of Permissions or Vault keeps every safety function.** No setting disappears without a line in `list/SETTINGS.md` that gives the reason.
  <!-- 2026-12-31: "new designs that keep every safety function" "Nothing disappears without a line here." -->
- **Design the hard states too:** locked, blocked, missing, failing, disconnected, empty, starting, loading and error.
  <!-- 2026-12-31: "Include the states that matter" -->

## Copy

- **Use plain words and the name Skydocked.** A person who reads a page must be able to say what a Bot may do now.
  Why: "Fix every page that causes a wrong answer."
  <!-- 2026-12-31: "Use the name Skydocked and plain words." -->

## Checks

`tests/check.mjs` finds breaks of these rules: a missing setting, a search that fails, a dead control, a lost focus, cut-off text, sideways scrolling, and a fault that axe finds. Run it after each change.

## Not decided by the owner

The stone and paper split, the amber "Asks you", the structure and the order of the pages are choices of the mock-up. They become rules here only when the owner approves them.
