import { V, facts } from "./state.js";

// What the page says when a change does not go through. The bar outside the app chooses the state "Saving".
const SERVICE = "The service that keeps your settings did not answer. Nothing changed. Try again.", CLOUD = "Skydocked Cloud did not answer. Check the connection, then try again.";
const FAILS = {
  signIn: "The install took too long. Nothing was installed. Check your connection, then start again.", unlock: "The Vault did not open. The passphrase is wrong, or you tried too often. Wait a minute, then try again.", preview: "Nothing to import. This file has no logins and no keys that Skydocked can read. Choose a .env file, or a CSV file from 1Password, Bitwarden or Chrome.",
  addRule: `The rule was not saved. ${SERVICE}`, saveRule: `The rule was not saved. The old one still applies. ${SERVICE}`, dropRule: `The rule was not deleted. It still applies. ${SERVICE}`, clearOld: `The block was not cleared. ${SERVICE}`, mode: `The mode was not changed. ${SERVICE}`,
  addFact: `The fact was not saved. ${SERVICE}`, dropFact: `The fact was not deleted. ${SERVICE}`, oneBot: `The fact was not changed. Your other Bots still use it. ${SERVICE}`, dropMany: "Deleted 1 fact. The others were not deleted, because the service did not answer. Try again.", importFacts: "Imported 1 of 2 facts. Not imported: “The team meets on Mondays at ten”. The service did not answer.",
  saveItem: `The Vault did not save this. ${SERVICE}`, dropItem: `The item was not deleted. ${SERVICE}`, dropSite: `The login was not deleted. ${SERVICE}`, restore: "The backup was not restored. The passphrase is wrong, or the file is damaged.", saveImport: `Nothing was imported. ${SERVICE}`,
  attach: "The platform did not answer. Check that it runs, then attach it again.", checkHost: "Skydocked could not reach this server. Check the address and the token, then check the connection again.", saveHost: `The host was not saved. ${SERVICE}`, createBox: "The host could not create this computer: no space left on local-zfs. Nothing was created.", boxGo: "The computer did not answer. Check its host, then try again.", dropBox: "The computer was not deleted, because its host did not answer.", detach: `The host was not detached. ${SERVICE}`, assign: `The assignment was not saved. The Bot stays where it was. ${SERVICE}`, setMain: `The default was not changed. ${SERVICE}`, saveToken: "The cloud did not accept this token. Check that it has read and write access, then paste it again.", rent: "The cloud could not create this box. Nothing was created, and nothing is billed. Try another region.",
  addKey: "Could not list models. Check the key and server address, then try again.", replaceKey: "Could not list models with the new key. The old key is still in use.", submitCode: "The sign-in failed. Start again.", testAccount: "Could not list models. Check the key and server address, then try again.", testAgent: "The agent did not answer. Check its command and its key.", renameAccount: "Choose a different name for this account.", mainAccount: "Sign in to this account before you make it the default.", dropAccount: "Cancel the sign-in before you remove this account.", saveAgent: "The agent was not saved, because it did not start. Check its command.", dropAgent: "The agent was not removed. Remove its accounts first.", addRegistry: "Could not read this list. Choose a JSON file smaller than 2 MB, with fixed npm versions and at most 5,000 agents.",
  cloudIn: CLOUD, newCloudBox: CLOUD, dropCloudBox: CLOUD, homeIn: "Skydocked could not reach Skydocked Cloud. Check your connection, your email and your password, then try again. Nothing was moved.", addCert: "This certificate has expired. Nothing was saved.", sendCopy: "The copy was not sent. A chat can be up to 2 MB, and Home must support copies.", takeCopy: "Cannot open this copy. Check the passphrase and the account.", syncNow: "Skydocked could not save these settings on this device. Check its storage and try again.", saveBots: "Skydocked Home is offline. Your Bot changes are kept on this device.",
  saveLimit: `The limit was not saved. ${SERVICE}`, saveSkill: `The skill was not saved. ${SERVICE}`, pack: "The pack was not changed, because GitHub did not answer. Try again.", flip: `“{name}” was not saved. ${SERVICE}`,
};
// Somebody else changed the same thing while this page was open.
const MOVED = {
  createBox: "Computer settings changed. The host, the computer name or the Bot is no longer available as selected. Review your choices before you create this computer.", assign: "Skydocked can’t verify this computer. Go back and select it again. If the problem continues, update Skydocked on the server.",
  update: "The release changed after you checked. Check again to see the new one.", saveBots: "Bots changed on another device. Load Home’s version, or keep working and save later.", takeCopy: "The copy on Home changed. Check for a copy again.",
};
/** The message when this press cannot go through, or "" when it can. */
export function refusal(action, v, el) {
  if (facts.save === "works") return "";
  const key = action === "seg" && /^mode=/.test(v) ? "mode" : action === "flip" && el?.getAttribute("role") !== "switch" ? "" : action === "importFacts" && v !== "yes" ? "" : action === "update" && v !== "restart" ? "" : action;
  return ((facts.save === "fails" ? FAILS : MOVED)[key] ?? "").replace("{name}", el?.getAttribute?.("aria-label") ?? el?.querySelector?.("b")?.textContent ?? "This setting");
}
/** Says it at the top of the page, where it stays in view until something else is done. */
export const refuse = (text) => { V.saveErr = text; V.sure = null; };

export const refusals = { fails: Object.keys(FAILS), changed: Object.keys(MOVED) };
