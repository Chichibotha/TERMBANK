// Saving and loading the bank as JSON: in the browser's storage, and in the optional file.
import { Account } from "./accounts.js";
import { exportBank, replaceBank, getAllAccounts } from "./bank.js";
import { writeToFile } from "./data-file.js";
import { print } from "./terminal.js";

const STORAGE_KEY = "termbank-data";
let warnedAboutSaving = false;

// The whole state of the bank as JSON text (each account's toJSON() decides what is saved).
function buildSnapshot() {
  return JSON.stringify({ version: 1, ...exportBank() }, null, 2);
}

// Turns saved JSON text into accounts WITHOUT touching the live bank, so a bad file changes nothing.
export function parseSavedData(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.accounts)) throw new Error("not TermBank data");
  const list = data.accounts.map((item) => Account.fromData(item));
  if (new Set(list.map((account) => account.id)).size !== list.length) throw new Error("duplicate ids");
  // The id counter must keep going up, even past accounts that were closed in the past.
  const next = Math.max(Number(data.nextAccountId) || 1001, ...list.map((account) => account.id + 1));
  return { list, next };
}

export function saveData() {
  const text = buildSnapshot();
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    if (!warnedAboutSaving) {
      warnedAboutSaving = true;
      print("Warning: this browser wouldn't let TermBank save, so changes will be lost on reload.", "warning");
    }
  }
  writeToFile(text); // does nothing unless a data file is connected
}

// Loads what was saved last time. Returns a message to show the teller, or null if there is nothing to say.
export function loadSavedData() {
  let text;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage blocked: start empty
  }
  if (!text) return null; // first run: nothing saved yet
  try {
    const { list, next } = parseSavedData(text);
    replaceBank(list, next);
    return list.length > 0 ? `Loaded ${getAllAccounts().length} saved account(s).` : null;
  } catch {
    replaceBank([], 1001);
    return "The saved data couldn't be read, so TermBank started fresh.";
  }
}
