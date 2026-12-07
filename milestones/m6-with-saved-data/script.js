function print(text) {
  const output = document.getElementById("output");
  output.textContent += text + "\n";
  output.scrollTop = output.scrollHeight;
}

// -----------------------------------------
// Your code starts here - Milestone 1 first!
// -----------------------------------------

/* ---------- Milestones 3-5: Accounts (locked down, with savings; stored in a Map) ---------- */

const SAVINGS_FEE = 10;

class Account {
  #balance = 0; // private: code outside this class can't read or write it directly

  constructor(id, name) {
    this.id = id;
    this.name = name;
  }

  get type() {
    return "regular";
  }

  // Small overridable piece: regular accounts charge no fee, savings accounts override this.
  get withdrawalFee() {
    return 0;
  }

  get balance() {
    return this.#balance;
  }

  deposit(amount) {
    this.#balance += amount;
  }

  // JSON.stringify skips private fields, so this tells it exactly what to save.
  toJSON() {
    return { id: this.id, name: this.name, type: this.type, balance: this.#balance };
  }

  // Rebuilds an account from saved data. It lives inside the class so it can restore #balance.
  static fromData(data) {
    const valid = data && Number.isInteger(data.id) && typeof data.name === "string"
      && (data.type === "regular" || data.type === "savings") && Number.isFinite(data.balance);
    if (!valid) throw new Error("bad account data");
    const AccountClass = data.type === "savings" ? SavingsAccount : Account;
    const account = new AccountClass(data.id, data.name);
    account.#balance = data.balance;
    return account;
  }

  // Written once for every account type: the amount plus whatever fee this type charges.
  withdraw(amount) {
    this.#balance -= amount + this.withdrawalFee;
  }
}

// Inherits everything from Account (deposit, withdraw, balance) and changes only two things.
class SavingsAccount extends Account {
  get type() {
    return "savings";
  }

  get withdrawalFee() {
    return SAVINGS_FEE;
  }
}

const accounts = new Map(); // id -> account. map.get(id) jumps straight to it, even with 10,000 accounts
let nextAccountId = 1001; // only ever goes up, so an id is never given out twice

function findAccount(idText) {
  return accounts.get(Number(idText)); // no scanning through a list
}

function describeAccount(account) {
  return `[${account.type}] #${account.id}  ${account.name}  balance ${account.balance}`;
}

function handleCreateAccount(args) {
  // If the last word is "savings" (and there is a name before it), it's the type, not part of the name.
  const isSavings = args.length > 1 && args[args.length - 1].toLowerCase() === "savings";
  const nameWords = isSavings ? args.slice(0, -1) : args;
  const AccountClass = isSavings ? SavingsAccount : Account;

  const account = new AccountClass(nextAccountId++, nameWords.join(" "));
  accounts.set(account.id, account);
  print(`${account.type} account opened for ${account.name}. Account id: ${account.id}`);
}

function handleDisplayAccount(args) {
  const account = findAccount(args[0]);
  if (!account) return print(`No account found with id ${args[0]}.`);
  print(`Account id: ${account.id}`);
  print(`Customer:   ${account.name}`);
  print(`Type:       ${account.type}`);
  print(`Balance:    ${account.balance}`);
}

function handleListAccounts() {
  if (accounts.size === 0) return print("No accounts yet.");
  for (const account of accounts.values()) {
    print(describeAccount(account));
  }
}

function handleDeposit(args) {
  const account = findAccount(args[0]);
  if (!account) return print(`No account found with id ${args[0]}.`);
  account.deposit(Number(args[1])); // ask the account to do the work
  print(`Deposited ${args[1]}. New balance: ${account.balance}`);
}

function handleWithdraw(args) {
  const account = findAccount(args[0]);
  if (!account) return print(`No account found with id ${args[0]}.`);
  account.withdraw(Number(args[1])); // the account applies its own fee
  const feeNote = account.withdrawalFee > 0 ? ` (plus fee ${account.withdrawalFee})` : "";
  print(`Withdrew ${args[1]}${feeNote}. New balance: ${account.balance}`);
}

/* ---------- Saving data as JSON: browser storage + an optional .json file ---------- */

const STORAGE_KEY = "termbank-data";
let warnedAboutSaving = false;

// The whole state of the bank as JSON text (each account's toJSON() decides what is saved).
function buildSnapshot() {
  return JSON.stringify({ version: 1, nextAccountId, accounts: [...accounts.values()] }, null, 2);
}

// Turns saved JSON text into accounts WITHOUT touching the live data, so a bad file changes nothing.
function parseSavedData(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.accounts)) throw new Error("not TermBank data");
  const list = data.accounts.map((item) => Account.fromData(item));
  if (new Set(list.map((account) => account.id)).size !== list.length) throw new Error("duplicate ids");
  // The id counter must keep going up, even past accounts that were closed in the past.
  const next = Math.max(Number(data.nextAccountId) || 1001, ...list.map((account) => account.id + 1));
  return { list, next };
}

function applyData({ list, next }) {
  accounts.clear();
  for (const account of list) accounts.set(account.id, account);
  nextAccountId = next;
}

function saveData() {
  const text = buildSnapshot();
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    if (!warnedAboutSaving) {
      warnedAboutSaving = true;
      print("Warning: this browser wouldn't let TermBank save, so changes will be lost on reload.");
    }
  }
  writeToFile(text); // does nothing unless a data file is connected
}

function loadData() {
  let text;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return; // storage blocked: start empty
  }
  if (!text) return; // first run: nothing saved yet
  try {
    applyData(parseSavedData(text));
    if (accounts.size > 0) print(`Loaded ${accounts.size} saved account(s).`);
  } catch {
    applyData({ list: [], next: 1001 });
    print("The saved data couldn't be read, so TermBank started fresh.");
  }
}

loadData();

/* ---------- A real .json file on the teller's computer (Chrome / Edge) ---------- */

const FILE_TYPES = [{ description: "TermBank data (JSON)", accept: { "application/json": [".json"] } }];
const NO_FILE_SUPPORT = "Saving to a file needs Chrome or Edge on a computer. Your data is still saved in this browser.";

let dataFileHandle = null;          // the file the teller picked; null = no file connected
let writeQueue = Promise.resolve(); // writes happen one after another, never overlapping

function fileApiSupported() {
  return typeof showSaveFilePicker === "function" && typeof showOpenFilePicker === "function";
}

function writeToFile(text) {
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
        print('Lost access to the data file, so file saving is off. Use "save-file" to pick it again.');
      }
    });
}

// The picker must be opened straight from the Enter key press, so it is the first thing these do.
async function handleSaveFile() {
  if (!fileApiSupported()) return print(NO_FILE_SUPPORT);
  let handle;
  try {
    handle = await showSaveFilePicker({ suggestedName: "termbank-data.json", types: FILE_TYPES });
  } catch (error) {
    return print(error.name === "AbortError" ? "No file chosen, nothing changed." : "Couldn't open the file picker.");
  }
  dataFileHandle = handle;
  print(`Saving to "${handle.name}" after every command. (Use "load-file" to read an existing file instead.)`);
  // runCommand calls saveData() when this returns, which writes the first copy.
}

async function handleLoadFile() {
  if (!fileApiSupported()) return print(NO_FILE_SUPPORT);
  let handle;
  try {
    [handle] = await showOpenFilePicker({ types: FILE_TYPES, multiple: false, mode: "readwrite" });
  } catch (error) {
    return print(error.name === "AbortError" ? "No file chosen, nothing changed." : "Couldn't open the file picker.");
  }
  let parsed;
  try {
    parsed = parseSavedData(await (await handle.getFile()).text());
  } catch {
    return print(`"${handle.name}" isn't valid TermBank data. Nothing was changed.`);
  }
  applyData(parsed);
  dataFileHandle = handle;
  print(`Loaded ${accounts.size} account(s) from "${handle.name}". It will be updated after every command.`);
}

/* ---------- Milestone 6: Teller sessions ---------- */

const TELLER_IDS = new Set(["T01", "T02", "T03", "T04"]); // staff codes for this branch

// Closure: currentTeller is hidden inside this function. Nothing outside can read or
// overwrite it directly, only through the three functions returned below.
const session = (function () {
  let currentTeller = null;

  return {
    getCurrentTeller() {
      return currentTeller;
    },
    login(tellerId) {
      const id = tellerId.toUpperCase();
      if (currentTeller) return { ok: false, message: `Teller ${currentTeller} is already on duty. They need to "logout" first.` };
      if (!TELLER_IDS.has(id)) return { ok: false, message: `"${tellerId}" is not a teller id at this branch.` };
      currentTeller = id;
      return { ok: true, message: `Teller ${id} is now on duty.` };
    },
    logout() {
      if (!currentTeller) return { ok: false, message: "Nobody is logged in." };
      const message = `Teller ${currentTeller} is off duty.`;
      currentTeller = null;
      return { ok: true, message };
    },
  };
})();

function handleLogin(args) {
  print(session.login(args[0] ?? "").message);
}

function handleLogout() {
  print(session.logout().message);
}

/* ---------- Milestone 2: The command parser ---------- */

const commands = {
  "help": { usage: "help", run: handleHelp },
  "login": { usage: "login <tellerId>", run: handleLogin },
  "logout": { usage: "logout", run: handleLogout },
  "create-account": { usage: "create-account <name> [accountType]", run: handleCreateAccount },
  "display-account": { usage: "display-account <accountId>", run: handleDisplayAccount },
  "list-accounts": { usage: "list-accounts", run: handleListAccounts },
  "deposit": { usage: "deposit <accountId> <amount>", run: handleDeposit },
  "withdraw": { usage: "withdraw <accountId> <amount>", run: handleWithdraw },
  "transfer": { usage: "transfer <fromId> <toId> <amount>" },
  "history": { usage: "history <accountId>" },
  "reverse": { usage: "reverse <accountId>" },
  "close-account": { usage: "close-account <accountId>" },
  "exchange": { usage: "exchange <amount> <currencyCode>" },
  "save-file": { usage: "save-file", run: handleSaveFile },
  "load-file": { usage: "load-file", run: handleLoadFile },
};

// Only these work with nobody on duty. Every other command, including future ones, is protected automatically.
const COMMANDS_WITHOUT_LOGIN = ["help", "login"];

function handleHelp() {
  print("Available commands:");
  for (const name in commands) {
    print("  " + commands[name].usage);
  }
}

function parseLine(line) {
  const parts = line.trim().split(/\s+/);
  const [command, ...args] = parts;
  return { command: command.toLowerCase(), args };
}

async function runCommand(line) {
  const { command, args } = parseLine(line);
  const entry = Object.hasOwn(commands, command) ? commands[command] : undefined;

  if (!entry) {
    print(`Unknown command "${command}". Type "help" to see all commands`);
    return;
  }
  if (!COMMANDS_WITHOUT_LOGIN.includes(command) && !session.getCurrentTeller()) {
    print('No teller is on duty. Type "login <tellerId>" to start your shift.');
    return;
  }
  if (!entry.run) {
    print(`"${command}" isn't built yet.`);
    return;
  }
  await entry.run(args); // waits for slow commands (file picker now, transfers later)
  saveData(); // one place: whatever the command changed gets saved
}

/* ---------- Milestone 1: the terminal input ---------- */
const commandInput = document.getElementById("commandInput");

commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    const line = commandInput.value;
    commandInput.value = "";
    if (line.trim() === "") return;
    print("> " + line);
    runCommand(line);
  }
});
