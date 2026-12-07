// Starts TermBank. Nothing else lives here.
import { loadSavedData } from "./storage.js";
import { startTerminal, print } from "./terminal.js";
import { runCommand } from "./commands.js";
import { applyMobileTheme } from "./theme.js";


applyMobileTheme(); // delete this line to go back to the plain green terminal look
const message = loadSavedData();
if (message) print(message);

startTerminal(runCommand);
