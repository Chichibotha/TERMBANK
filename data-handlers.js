// Commands that keep the bank's data in a real .json file.
import { print } from "./terminal.js";
import { fail } from "./validation.js";
import { fileApiSupported, pickSaveFile, pickLoadFile, connectFile } from "./data-file.js";
import { parseSavedData } from "./storage.js";
import { replaceBank, getAllAccounts } from "./bank.js";

const NO_FILE_SUPPORT = "Saving to a file needs Chrome or Edge on a computer. Your data is still saved in this browser.";

// The picker must be opened straight from the Enter key press, so it is the first thing these do.
export async function handleSaveFile() {
  if (!fileApiSupported()) fail(NO_FILE_SUPPORT);
  const handle = await pickSaveFile();
  if (!handle) return print("No file chosen, nothing changed.");
  connectFile(handle);
  print(`Saving to "${handle.name}" after every command. (Use "load-file" to read an existing file instead.)`);
  // runCommand saves when this returns, which writes the first copy.
}

export async function handleLoadFile() {
  if (!fileApiSupported()) fail(NO_FILE_SUPPORT);
  const file = await pickLoadFile();
  if (!file) return print("No file chosen, nothing changed.");

  let parsed;
  try {
    parsed = parseSavedData(file.text);
  } catch {
    fail(`"${file.name}" isn't valid TermBank data. Nothing was changed.`);
  }
  replaceBank(parsed.list, parsed.next);
  connectFile(file.handle);
  print(`Loaded ${getAllAccounts().length} account(s) from "${file.name}". It will be updated after every command.`);
}
