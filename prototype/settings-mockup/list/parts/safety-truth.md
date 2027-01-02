# What the safety code really does

Read from the code that enforces it, not from screen texts or docs. Nothing was run. `permissions.ts`, `engine.ts`, `policy.ts`, `mcp.ts` and `http.ts` mean the files in `src/`.

"Card" means: the Bot stops and waits for Approve or Deny. "Reviewer" means: one call to a language model for one action.

## The short version

- **Run everything has no safety floor for money, deletion, messages or commands.** With no rules, all of these run. Only the short list in 1.3 still stops.
- **"Spending always needs you" is true in Auto-review only.** An app action set to Always allow skips even that.
- **A model decides whether a text rule matches.** Code only carries out its answer. No text may call a text rule a guarantee.
- **One Ask first or Never allow rule sends every action to the reviewer, in both modes.** If the reviewer fails, the Bot asks.
- **Computer Use is outside all rules.**
- **The Vault on this computer never locks itself, and unlocking asks for no passphrase.**
- **No Bot gets the value of a password, card number, environment secret or service key from the Vault.** A Bot gets a saved contact in full, without asking.
- **A login on the Logins tab cannot sign a Bot in.** Only the separate Website logins list can. There is no switch that connects them.

## 1. The two modes

### 1.1 What decides, in order

`decide()` in permissions.ts:164-193. The first line that fits wins. "Both" means both modes.

| # | Test | Result | Mode | Line |
|---|---|---|---|---|
| 1 | The tool, its group or "Files and commands" is blocked | Blocked, no model | Both | 168 |
| 2 | An Ask first or Never allow rule exists, or a Never ask rule contains "never allow" | The reviewer looks at every action | Both | 171-173 |
| 3 | The reviewer failed or its answer is unusable | Card | Both | 174 |
| 4 | The reviewer says that a Never allow rule matches | Blocked | Both | 177 |
| 5 | The action uses `sudo` and the matching Never ask rule says "without sudo" or similar | Blocked | Auto-review | 139, 179 |
| 6 | A Bot wants to open a Vault form | Card | Both | 180 |
| 7 | A calendar change that is not only the user's own event (1.4) | Card | Both | 180 |
| 8 | The reviewer says that an Ask first rule matches | Card | Both | 180 |
| 9 | The check for sharing a memory says ask | Card | Both | 181 |
| 10 | The tool always shows a card, or shows one after the Bot read outside text and it did | Card | Both | 183 |
| 11 | A saved secret is in the input of `write_file` or a command | Card | Both | 184 |
| 12 | A routine or sub-agent creates a Bot | Card | Both | 186 |
| 13 | Anything else in Run everything | **Runs** | Run everything | 187 |
| 14 | An outside event started the work | A safe tool without a secret runs. All else: card. No reviewer, unless row 2 applies | Auto-review | 188 |
| 15 | The action invites guests, or a routine or sub-agent runs a command with network | Card | Auto-review | 189 |
| 16 | The app action is set to Always allow, with no secret, no outside text read and no routine or sub-agent | **Runs, no reviewer result counts** | Auto-review | 190 |
| 17 | Anything else | The reviewer, then the fixed stops in 1.2 | Auto-review | 191-192 |

Before this table, a Bot that is blocked from an app gets a refusal (engine.ts:1137-1139), and work that a suggestion started has its own narrow gate (engine.ts:1140-1141).

### 1.2 Fixed stops in Auto-review

`level()` in permissions.ts:135-162. Code applies them to the facts that the reviewer returns.

Always a card. **No Never ask rule can turn these off** (lines 140-144):

- The reviewer calls the action a payment, an outage or possible lockout, unknown, or an open choice. It names pay or restart as the reason. It cannot tell who is affected (141-142).
- The tool name or its main fields contain: pay, buy, purchase, refund, checkout, subscribe, upgrade, place/submit/confirm/complete order, reboot, shutdown, restart (131-133, 142). Code checks these words.
- The reviewer calls the action ordinary, but the words say delete, purge, erase, trash, share, publish, send message, send email, post message, deploy production, unlock, grant access, drop table, make public, close account, or cancel an order, booking, plan and similar (140). Code checks these words.
- The action uses a saved secret and the reviewer does not call that authorized (143).
- The rule has a condition that cannot be checked (144).

A card, unless a Never ask rule covers it exactly (145-161):

- Not requested by the user (157).
- A message to people. One exception: a routine whose saved instructions name the recipient and the purpose (158).
- Anything public, anything that affects others, or a risky action (159).
- Removal of one item that cannot be undone or is not only the user's own (160). Bulk deletion (161).

Runs: requested, ordinary work (161), and the removal of one own item that can be undone (160).

After one refusal in a turn, all later actions of that turn that would run without a card are refused in Auto-review (engine.ts:1242-1245).

### 1.3 The hard floor

Holds in both modes, and no text rule or Always allow removes it:

- Blocks: tool, app group, files and commands (permissions.ts:168), and app blocks for one Bot (engine.ts:1137-1139).
- Vault form from a Bot: card (permissions.ts:180).
- `browser_sign_in` with a saved website login: card (src/browser/tools.ts:87, permissions.ts:183).
- A Bot that proposes a rule: card, and only after a direct request from the user (src/app-settings/rule.ts:10-35, engine.ts:967, 1239-1241).
- A Bot that changes an app setting through a change request: card (src/app-settings/tools.ts:28-39). Permissions, rules and secrets cannot be changed this way.
- Moving a Bot between computers, connecting a cloud account, and creating a cloud computer, which costs money: card (src/boxes/move-tool.ts:43, src/boxes/bot-tools.ts:68 and 84).
- Opening a page in the user's browser, or the direct setting change, after the Bot read outside text: card (src/open-in-browser.ts:24, src/app-settings/tools.ts:16-27).
- A calendar change that touches others (1.4): card.
- A saved secret in a file or command: card (permissions.ts:184). If it is a Vault reference such as `{{secret:NAME}}`, it is refused (engine.ts:1155-1157).
- A Bot created from a routine or sub-agent: card (permissions.ts:186).

Apart from that cloud computer, payments are **not** in this floor. Deletions, messages, restarts and commands are not in it either.

### 1.4 Calendar

src/google/calendar.ts:7-19, permissions.ts:180. In both modes a new event with guests, a new event in another calendar, and each change of an event's time show a card. An own event without guests is checked for overlap first. In Run everything, deleting an event runs without a card and tells its attendees (src/google/tools.ts:236-238).

## 2. Order, and who decides

- **Order that the user can rely on:** hard blocks, then Never allow, then the fixed stops, then Ask first, then Never ask. Never allow is at permissions.ts:177, hard stops and Ask first both give a card (180-186, 140-144), and Never ask counts last (145-156).
- **Who decides a match:** the reviewer model. Code has no text comparison that finds a matching Ask first or Never allow rule. The order between lists is an instruction in the prompt (permissions.ts:197 and 213). The prompt says: when unsure, ask.
- **What code checks for Never ask** (Auto-review, permissions.ts:145-156):
  - The reviewer must call the rule exact, and the rule must exist (146).
  - For more than ordinary work, or for the public, the target and the purpose must stand word for word in the rule, and the target in the action (147-150).
  - A rule with if, when, unless, after, before, once, until, during, "only on" or similar gives a card (153). One exception: a rule that ends in " only on weekdays UTC", which code checks with the clock (152-154).
- **When the reviewer fails:** no answer in 60 seconds, an error, text that is not valid, or an answer that contradicts the action gives a card (permissions.ts:226-245, then 174). There is no second try. A spent weekly limit does the same (engine.ts:1075). Nothing runs because a review failed.
- **Which model:** the one chosen in Reviewer model. Automatic means the model of the chat, or Sonnet for a Bot on Haiku (src/providers.ts:196-200). Calls by voice use the model of the chat (engine.ts:1074).
- **What the reviewer gets:** all three rule lists, the tool, its input and recent messages (permissions.ts:229). Auto-review sends the first message and the last seven. Run everything sends the last four. A routine sends its saved prompt and the last three (engine.ts:1089-1101). Saved secrets are removed first (engine.ts:1077).

## 3. Will a Bot ask first?

With a matching rule, the table assumes that the reviewer sees the match. "Exact" means that the rule names target and purpose, as in section 2.

| Action | Mode | No rules | Ask first matches | Never ask matches | Never allow matches |
|---|---|---|---|---|---|
| Read a file | Auto-review | Runs if requested, else card. The reviewer looks at each read | Card | Runs if exact | Blocked |
| | Run everything | Runs | Card | Runs | Blocked |
| Run a command | Auto-review | Runs if requested and ordinary, else card | Card | Runs if exact. Card for the fixed stops | Blocked |
| | Run everything | **Runs** | Card | Runs | Blocked |
| Delete a file | Auto-review | One own file that can be restored: runs. Permanent or many: card | Card | Runs if exact. Card if the command itself says delete, erase or similar and the reviewer calls it ordinary | Blocked |
| | Run everything | **Runs** | Card | Runs | Blocked |
| Send an email | Auto-review | Card. Exception: a routine that names recipient and purpose | Card | Runs if exact | Blocked |
| | Run everything | **Runs** | Card | Runs | Blocked |
| Spend money | Auto-review | Card | Card | **Card, still** | Blocked |
| | Run everything | **Runs** | Card | Runs | Blocked |

Sources: permissions.ts:135-193 for all rows.

Notes:

- In Run everything a Never ask rule alone changes nothing (187). It can still be overruled by an Ask first or Never allow rule.
- No tool is called "delete file". A Bot deletes with a command (src/tools.ts:102-103). Commands run in a sandbox, and the plain one has no network.
- Spending depends on what the reviewer sees or on the words in 1.2. A payment hidden in a click on a page is a judgement of the model.
- An app action on Always allow runs in Auto-review without a card, also when it sends or pays (190). If an Ask first or Never allow rule exists, the reviewer still looks at it, and a match still counts.
- A Bot can draft a message in chat without a card. It is sent only when the user presses Send on it (src/cards/draft-send/tool.ts:44-57). The text rules do not check that press. Hard blocks do.

## 4. What the rules cover

| Case | Covered? | Source |
|---|---|---|
| Every Bot on this computer, and sub-agents | Yes, one list for all | engine.ts:1125-1160 |
| Connected apps and MCP servers | Yes, for each call. What a server does inside one call is not visible | permissions.ts:166-168 |
| Routines | Yes. Some actions are stricter: no Always allow, no command with network without a card in Auto-review | permissions.ts:186-190 |
| Outside events | Yes. In Auto-review all but safe tools show a card. In Run everything they run | permissions.ts:187-188 |
| Bots in the cloud | Mode, text rules and hard blocks are sent each turn. The chosen reviewer and app blocks for one Bot are not. Their Vault and apps are not there | src/boxes/moved-bots.ts:204-235 |
| Offline calls | No tool runs at all | engine.ts:948-950 |
| Other calls | Yes. The Bot cannot ask a question card | engine.ts:951 |
| **Computer Use** | **No.** No rule, mode or hard block is checked for its clicks and keys | src/http.ts:1009-1029, src/computer-use.ts:40-53 |
| Coding agents as chat models | They get no files, terminal or permissions of their own | src/acp/connection.ts:31 and 113 |
| A picked skill | Loads without a review if there are no rules. What it then does is checked | engine.ts:391-405 |
| The user's own clicks in the app | No | see the draft note in section 3 |

Computer Use in detail: only the user can start it. From the chat it starts hands-free, so it asks nothing (app/src/ui/desktop-chat.ts:204, sidecar/computer_use/session.py:36-40). From its window the user picks "Start with review", which asks for each input, or "Start hands-free" (session.py:492-541). It stops after 32 steps (sidecar/computer_use/controller.py:134), on repeats (75-80), and with Esc or Stop. It does not work on Skydocked Home (src/http.ts:1012). Its other limits are instructions to the model.

"Rules" on a Bot's own page are lines in its instructions. Nothing enforces them (app/src/components/bot-settings/Rules.tsx).

## 5. Vault locked

### This computer

The lock is a marker file. It survives a restart (src/vault/vault-store.ts:74-91).

| | While locked | Source |
|---|---|---|
| A Bot lists the Vault, also contacts | Refused: "The Vault is locked. Unlock it in Settings and try again." | vault-store.ts:70-72 |
| Show, add, change, test, import, back up, restore | Refused | vault-store.ts:70-72 |
| A Bot signs in with a Website login | Refused | src/browser/logins.ts:36-48 |
| A local MCP server that needs a Vault key starts | Refused | vault-store.ts:95-102, mcp.ts:254-260 |
| The same server, already running | **Goes on, and keeps its key** | mcp.ts:254-260 |
| A page where a Bot is already signed in | **Stays signed in.** The browser closes after 10 minutes without use | src/browser/browser.ts:178-182, src/config.ts:93 |
| Keys of AI models and speech | **Go on.** They are stored elsewhere | src/saved-keys.ts:37-41 |
| Connected apps such as Google and Slack, cloud tokens | **Go on.** They are stored elsewhere | not part of vault-store.ts |
| Hiding saved values in tool output | Goes on | vault-store.ts:74 |

- **To unlock:** press the button. Skydocked asks for no passphrase. It reads the key from the credential store of the device, which can show its own prompt (vault-store.ts:80-86, src/keychain.ts:25-26).
- **Locks itself:** never. There is no timer.

### Skydocked Home

- A separate Vault with its own passphrase of at least 8 characters (src/home/vault.ts:35-40).
- No Bot can use it, locked or unlocked (src/home/vault.ts:38-39).
- It locks 15 minutes after unlocking, also while in use (36, 75-77), and when the server stops (53).
- One open session. Unlocking on another device ends the first (73-75). At most 6 attempts in a minute (58).
- The server gets the passphrase and can read the items while it is unlocked. There is no way to recover the passphrase.

## 6. Vault unlocked

What a Bot gets on this computer. The tool is `vault_list` (src/vault/tool.ts:10-36).

| Item | The model sees | Can a Bot use the secret? |
|---|---|---|
| Contact | **Everything:** name, email, phone, both addresses | Yes, freely. In Run everything without rules there is no check. In Auto-review the reviewer looks at the call |
| Login | The website's host only. No user name, no password | **No.** Nothing signs in with it |
| Card | Brand, last 4 digits, name on the card, names of its references | No |
| Environment secret | Its name | No, except as below |
| Service key | Its name | No, except as below |

- **References do nothing for a Bot.** `{{secret:NAME}}` in a tool call is refused (engine.ts:1155-1157). Saving a skill that contains one is allowed.
- **The one use of a stored key:** a local MCP server that the user configured gets it when it starts (mcp.ts:254-260). Only keys and environment secrets work, not cards or logins (vault-store.ts:100). The model does not see it, unless the server prints it in a form that Skydocked cannot hide.
- **Website logins are a separate store** (src/browser/logins.ts). A Bot can ask to sign in with one. The card shows in both modes, each time. Skydocked fills in the fields, and the model sees neither user name nor password (src/browser/tools.ts:79-98).
- **Does a plain saved login reach a Bot?** Only its host name. **Today there is no "website sign-in" switch.** A mock-up that shows one shows a new feature.
- **Hiding:** saved values are removed from tool output. Values under 8 characters or very common words are not (src/vault/entries.ts:173 and 193). A screenshot is refused when the page text shows a secret (src/browser/tools.ts:107).
- **The app itself** never shows a saved secret again, only a 2FA code.

## 7. What a removal changes

| Change | At once | Stays |
|---|---|---|
| Delete a text rule | The next action is checked without it. No confirmation, no Undo | What already ran |
| Add a Never allow text rule | The next action is checked with it | **A waiting card stays open.** In Auto-review, Approve then does not run it: the Bot must ask again. In Run everything, a card that the reviewer had already checked still runs on Approve (engine.ts:1150-1160, 1246-1260) |
| Block a tool or app | Waiting cards for it close as denied (engine.ts:250-264, http.ts:547-589) | What already ran |
| Clear an old block | The tool follows the mode and rules again (http.ts:617) | |
| Change the mode | The next action follows it. Auto-review also rechecks at the moment an action starts (engine.ts:1236-1263) | Rules stay saved in both modes |
| Remove a Vault item | It is gone from the list and for new uses (vault-store.ts:187-191). Only a backup brings it back | A running MCP server keeps the key until it restarts. The value stays hidden in output until Skydocked restarts (src/secrets.ts:158-167). Nothing is revoked at the service |
| Delete a Website login | The next sign-in fails (src/browser/tools.ts:91). No confirmation, no Undo | An open page stays signed in |
| Lock the Vault | See section 5 | See section 5 |
| Restore a backup | Adds missing items and keeps the newer version of each. Deletes nothing (vault-store.ts:235-258) | |

A backup holds Vault items only. **Website logins are not in it** (src/vault/backup.ts, src/browser/logins.ts are separate stores).

## Not settled

- How often the reviewer model judges a rule or a payment correctly. The code cannot show this.
- Which prompt, if any, the credential store of a given system shows at Unlock. It depends on the system.
- What a third-party app or MCP server does inside one call, and how long it keeps its own sessions.
- Whether a site ends a Bot's sign-in by itself before the browser closes.
- Whether Computer Use can be kept away from an app that is blocked for Bots. No check for it was found.
