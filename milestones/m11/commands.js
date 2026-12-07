// Turns a typed line into a command, checks it, runs it, and reports problems kindly.
import { print } from "./terminal.js";
import { UserError, fail } from "./validation.js";
import { getCurrentTeller } from "./session.js";
import { saveData } from "./storage.js";
import { handleLogin, handleLogout } from "./teller-handlers.js";
import { handleCreateAccount, handleDisplayAccount, handleListAccounts, handleCloseAccount, handleHistory, handleReverse, handleCompoundInterest } from "./account-handlers.js";
import { handleDeposit, handleWithdraw, handleTransfer, handleExchange } from "./money-handlers.js";
import { handleSaveFile, handleLoadFile } from "./data-handlers.js";

// One entry per command. minArgs/maxArgs are checked for EVERY command in one place (runCommand),
// and "usage" is both what help prints and what the teller sees when arguments are missing.
const commands = {
  "help": { usage: "help", description: "show all commands", minArgs: 0, maxArgs: 0, run: handleHelp },
  "login": { usage: "login <tellerId>", description: "start your shift", minArgs: 1, maxArgs: 1, run: handleLogin },
  "logout": { usage: "logout", description: "end your shift", minArgs: 0, maxArgs: 0, run: handleLogout },
  "create-account": { usage: "create-account <name> [accountType]", description: "open an account (types: regular, savings)", minArgs: 1, maxArgs: Infinity, run: handleCreateAccount },
  "display-account": { usage: "display-account <accountId>", description: "show one account's details", minArgs: 1, maxArgs: 1, run: handleDisplayAccount },
  "list-accounts": { usage: "list-accounts", description: "list all accounts", minArgs: 0, maxArgs: 0, run: handleListAccounts },
  "deposit": { usage: "deposit <accountId> <amount>", description: "process a cash deposit", minArgs: 2, maxArgs: 2, run: handleDeposit },
  "withdraw": { usage: "withdraw <accountId> <amount>", description: "process a cash withdrawal", minArgs: 2, maxArgs: 2, run: handleWithdraw },
  "transfer": { usage: "transfer <fromId> <toId> <amount>", description: "move money between accounts (over 10,000 needs approval)", minArgs: 3, maxArgs: 3, run: handleTransfer },
  "history": { usage: "history <accountId>", description: "show an account's transactions, newest first", minArgs: 1, maxArgs: 1, run: handleHistory },
  "reverse": { usage: "reverse <accountId>", description: "undo the most recent transaction", minArgs: 1, maxArgs: 1, run: handleReverse },
  "close-account": { usage: "close-account <accountId>", description: "close an account (its balance must be 0)", minArgs: 1, maxArgs: 1, run: handleCloseAccount },
  "exchange": { usage: "exchange <amount> <currencyCode>", description: "live currency quote from KES", minArgs: 2, maxArgs: 2, run: handleExchange },
  "compound-interest": { usage: "compound-interest <accountId> <years>", description: "project the balance at 5% a year", minArgs: 2, maxArgs: 2, run: handleCompoundInterest },
  "save-file": { usage: "save-file", description: "also keep the data in a .json file", minArgs: 0, maxArgs: 0, run: handleSaveFile },
  "load-file": { usage: "load-file", description: "load the data from a .json file", minArgs: 0, maxArgs: 0, run: handleLoadFile },
};

// Only these work with nobody on duty. Every other command, including future ones, is protected automatically.
const COMMANDS_WITHOUT_LOGIN = ["help", "login"];

function handleHelp() {
  print("Available commands:");
  for (const name in commands) {
    print(`  ${commands[name].usage.padEnd(42)} ${commands[name].description}`);
  }
}

// Splits a line into words. Extra spaces are ignored, and "double quotes" keep words together.
function parseLine(line) {
  const parts = [];
  for (const match of line.trim().matchAll(/"([^"]*)"|\S+/g)) {
    parts.push(match[1] !== undefined ? match[1] : match[0]);
  }
  const [typed = "", ...args] = parts;
  return { typed, command: typed.toLowerCase(), args }; // "typed" keeps the teller's own spelling for messages
}

export async function runCommand(line) {
  try {
    const { typed, command, args } = parseLine(line);
    const entry = Object.hasOwn(commands, command) ? commands[command] : undefined;

    if (!entry) fail(`Unknown command "${typed}". Type "help" to see all commands`);
    if (!COMMANDS_WITHOUT_LOGIN.includes(command) && !getCurrentTeller()) {
      fail('No teller is on duty. Type "login <tellerId>" to start your shift.');
    }
    if (args.length < entry.minArgs || args.length > entry.maxArgs) fail(`Usage: ${entry.usage}`);

    await entry.run(args); // waits for slow commands (the file picker, transfers)
    saveData(); // one place: whatever the command changed gets saved
  } catch (error) {
    if (error instanceof UserError) {
      print(error.message); // a problem the teller can fix
    } else {
      console.error(error); // a bug: keep the details for the developer, keep the terminal alive
      print("Something unexpected went wrong, but TermBank is still running. Please try again.");
    }
  }
}
