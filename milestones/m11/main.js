// Starts TermBank. Nothing else lives here.
import { loadSavedData } from "./storage.js";
import { startTerminal, print } from "./terminal.js";
import { runCommand } from "./commands.js";

const message = loadSavedData();
if (message) print(message);

startTerminal(runCommand);
