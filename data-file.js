// An optional real .json file on the teller's computer (Chrome / Edge only).
import { print } from "./terminal.js";
import { fail } from "./validation.js";

const FILE_TYPES = [{ description: "TermBank data (JSON)", accept: { "application/json": [".json"] } }];

let dataFileHandle = null;          // the file the teller picked; null = no file connected
let writeQueue = Promise.resolve(); // writes happen one after another, never overlapping

export function fileApiSupported() {
  return typeof showSaveFilePicker === "function" && typeof showOpenFilePicker === "function";
}

// Returns the chosen file, or null if the teller cancelled.
export async function pickSaveFile() {
  try {
    return await showSaveFilePicker({ suggestedName: "termbank-data.json", types: FILE_TYPES });
  } catch (error) {
    if (error.name === "AbortError") return null;
    fail("Couldn't open the file picker.");
  }
}

// Returns { handle, name, text } for the chosen file, or null if the teller cancelled.
export async function pickLoadFile() {
  let handle;
  try {
    [handle] = await showOpenFilePicker({ types: FILE_TYPES, multiple: false, mode: "readwrite" });
  } catch (error) {
    if (error.name === "AbortError") return null;
    fail("Couldn't open the file picker.");
  }
  try {
    return { handle, name: handle.name, text: await (await handle.getFile()).text() };
  } catch {
    fail(`Couldn't read "${handle.name}".`);
  }
}

// From now on, every save is also written to this file.
export function connectFile(handle) {
  dataFileHandle = handle;
}

// Does nothing unless a file is connected.
export function writeToFile(text) {
  if (!dataFileHandle) return;
  const handle = dataFileHandle;
  writeQueue = writeQueue
    .then(async () => {
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
    })
    .catch(() => {
      if (dataFileHandle === handle) {
        dataFileHandle = null;
        print('Lost access to the data file, so file saving is off. Use "save-file" to pick it again.', "warning");
      }
    });
}
