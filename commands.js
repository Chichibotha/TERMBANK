// Turns a typed line into a command, checks it, runs it, and reports problems kindly.
import { print } from "./terminal.js";
import { UserError, fail } from "./validation.js";
import { getCurrentTeller } from "./session.js";
import { saveData } from "./storage.js";
import { handleLogin, handleLogout, handleShiftSummary, handleClear } from "./teller-handlers.js";
import { handleCreateAccount, handleFind, handleDisplayAccount, handleListAccounts, handleCloseAccount, handleHistory, handleReverse, handleCompoundInterest } from "./account-handlers.js";
import { handleDeposit, handleWithdraw, handleTransfer, handleExchange } from "./money-handlers.js";
import { handleSaveFile, handleLoadFile } from "./data-handlers.js";

// One entry per command. minArgs/maxArgs are checked for EVERY command in one place (runCommand),
// and "usage" is both what help prints and what the teller sees when arguments are missing.
const commands = {
  "help": { usage: "help [command]", description: "show all commands, or details of one", example: "help deposit", minArgs: 0, maxArgs: 1, run: handleHelp },
  "login": { usage: "login <tellerId>", description: "start your shift", example: "login T01", minArgs: 1, maxArgs: 1, run: handleLogin },
  "logout": { usage: "logout", description: "end your shift and see its summary", example: "logout", minArgs: 0, maxArgs: 0, run: handleLogout },
  "create-account": { usage: "create-account <name> [accountType]", description: "open an account (types: regular, savings)", example: 'create-account "John Doe" savings', minArgs: 1, maxArgs: Infinity, run: handleCreateAccount },
  "display-account": { usage: "display-account <accountId>", description: "show one account's details", example: "display-account 1001", minArgs: 1, maxArgs: 1, run: handleDisplayAccount },
  "list-accounts": { usage: "list-accounts", description: "list all accounts", example: "list-accounts", minArgs: 0, maxArgs: 0, run: handleListAccounts },
  "find": { usage: "find <partOfName>", description: "search accounts by customer name", example: "find john", minArgs: 1, maxArgs: Infinity, run: handleFind },
  "deposit": { usage: "deposit <accountId> <amount>", description: "process a cash deposit", example: "deposit 1001 250", minArgs: 2, maxArgs: 2, run: handleDeposit },
  "withdraw": { usage: "withdraw <accountId> <amount>", description: "process a cash withdrawal (savings pay a fee of 10)", example: "withdraw 1001 100", minArgs: 2, maxArgs: 2, run: handleWithdraw },
  "transfer": { usage: "transfer <fromId> <toId> <amount>", description: "move money between accounts (over 10,000 needs approval)", example: "transfer 1001 1002 500", minArgs: 3, maxArgs: 3, run: handleTransfer },
  "history": { usage: "history <accountId>", description: "show an account's transactions, newest first", example: "history 1001", minArgs: 1, maxArgs: 1, run: handleHistory },
  "reverse": { usage: "reverse <accountId>", description: "undo the most recent transaction", example: "reverse 1001", minArgs: 1, maxArgs: 1, run: handleReverse },
  "close-account": { usage: "close-account <accountId>", description: "close an account (its balance must be 0)", example: "close-account 1001", minArgs: 1, maxArgs: 1, run: handleCloseAccount },
  "exchange": { usage: "exchange <amount> <currencyCode>", description: "live currency quote from KES", example: "exchange 1000 usd", minArgs: 2, maxArgs: 2, run: handleExchange },
  "compound-interest": { usage: "compound-interest <accountId> <years>", description: "project the balance at 5% a year", example: "compound-interest 1001 10", minArgs: 2, maxArgs: 2, run: handleCompoundInterest },
  "shift-summary": { usage: "shift-summary", description: "totals for your shift so far", example: "shift-summary", minArgs: 0, maxArgs: 0, run: handleShiftSummary },
  "clear": { usage: "clear", description: "wipe the screen", example: "clear", minArgs: 0, maxArgs: 0, run: handleClear },
  "save-file": { usage: "save-file", description: "also keep the data in a .json file", example: "save-file", minArgs: 0, maxArgs: 0, run: handleSaveFile },
  "load-file": { usage: "load-file", description: "load the data from a .json file", example: "load-file", minArgs: 0, maxArgs: 0, run: handleLoadFile },
};

// Only these work with nobody on duty. Every other command, including future ones, is protected automatically.
const COMMANDS_WITHOUT_LOGIN = ["help", "login"];

function handleHelp(args) {
  if (args.length === 1) {
    const name = args[0].toLowerCase();
    if (!Object.hasOwn(commands, name)) fail(`There is no command called "${args[0]}". Type "help" to see all commands.`);
    print(`Usage:    ${commands[name].usage}`);
    print(`Purpose:  ${commands[name].description}`);
    print(`Example:  ${commands[name].example}`);
    return;
  }
  print('Available commands (type "help <command>" for an example):');
  for (const name in commands) {
    print(`  ${commands[name].usage}`);
    print(`      ${commands[name].description}`); // on its own line so it fits a phone-width screen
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
      print(error.message, "error"); // a problem the teller can fix
    } else {
      console.error(error); // a bug: keep the details for the developer, keep the terminal alive
      print("Something unexpected went wrong, but TermBank is still running. Please try again.", "error");
    }
  }
}
