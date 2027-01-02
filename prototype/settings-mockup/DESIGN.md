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

## Approved by the owner

The owner approved these choices on 2027-01-01: "Yes, I like the look" and "build this to look exactly like the mock-up".

- **Stone is where you act, paper is where you read.** The list of pages stands on stone, the page stands on paper.
- **Amber means "Asks you".** Use it for nothing else.
- **The list of Settings pages takes the place of the sidebar.** The pages keep the order of the mock-up.
- **Usage opens by Bot.** The limits stand below the chart.
- **Memory is one list of facts.** How facts are shared stands below the list.
- **Skills live in Apps.** Settings keeps a link to them in the list of pages.
- **"Run everything" asks before it turns on.** To choose a lower level needs no question.

The real app in `app/` is the source of truth from now on. `app/src/styles/settings.css` has the values, and `setting-parts.tsx` and `setting-rows.tsx` have the parts.
