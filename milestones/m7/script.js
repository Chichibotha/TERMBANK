function print(text) {
  const output = document.getElementById("output");
  output.textContent += text + "\n";
  output.scrollTop = output.scrollHeight;
}

// -----------------------------------------
// Your code starts here - Milestone 1 first!
// -----------------------------------------

/* ---------- Milestones 3-5 + 7: Accounts (locked down, with savings and history) ---------- */

const SAVINGS_FEE = 10;

function isValidEntry(entry) {
  return entry && Number.isInteger(entry.id) && typeof entry.type === "string" && Number.isFinite(entry.amount)
    && Number.isFinite(entry.delta) && Number.isFinite(entry.balanceAfter) && Number.isInteger(entry.group)
    && typeof entry.time === "string";
}

class Account {
  #balance = 0; // private: code outside this class can't read or write it directly
  #history = []; // private too: a list of entries, oldest first (a stack: newest is on the end)
  #nextEntryId = 1;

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

  // Get a copy of the history. Changing the copy can't change the real records.
  get history() {
    return this.#history.map((entry) => ({ ...entry }));
  }

  // Every balance change goes through here, so every change is recorded.
  // "group" ties together entries made by one operation (a withdrawal and its fee share a group).
  #record(delta, type, group, extra = {}) {
    this.#balance += delta;
    const entry = {
      id: this.#nextEntryId++,
      type,
      amount: Math.abs(delta),
      delta,
      balanceAfter: this.#balance,
      group,
      time: new Date().toISOString(),
      ...extra,
    };
    this.#history.push(entry);
    return entry;
  }

  deposit(amount, kind = "deposit", note = "") {
    this.#record(amount, kind, this.#nextEntryId, { note });
  }

  // JSON.stringify skips private fields, so this tells it exactly what to save.
  toJSON() {
    return { id: this.id, name: this.name, type: this.type, balance: this.#balance, history: this.#history };
  }

  // Rebuilds an account from saved data. It lives inside the class so it can restore #balance.
  static fromData(data) {
    const valid = data && Number.isInteger(data.id) && typeof data.name === "string"
      && (data.type === "regular" || data.type === "savings") && Number.isFinite(data.balance);
    if (!valid) throw new Error("bad account data");
    const history = data.history ?? []; // files saved before Milestone 7 have no history
    if (!Array.isArray(history) || !history.every(isValidEntry)) throw new Error("bad history data");
    const AccountClass = data.type === "savings" ? SavingsAccount : Account;
    const account = new AccountClass(data.id, data.name);
    account.#balance = data.balance;
    account.#history = history.map((entry) => ({ ...entry }));
    account.#nextEntryId = Math.max(0, ...history.map((entry) => entry.id)) + 1;
    return account;
  }

  // Written once for every account type: the amount plus whatever fee this type charges.
  withdraw(amount, kind = "withdrawal", note = "") {
    const fee = kind === "withdrawal" ? this.withdrawalFee : 0; // only real withdrawals pay the fee
    const group = this.#nextEntryId;
    this.#record(-amount, kind, group, { note });
    if (fee > 0) this.#record(-fee, "fee", group, { note: "withdrawal fee" });
  }

  // Undo the most recent operation. A withdrawal and its fee count as ONE operation, so both are undone.
  // Nothing is deleted: the originals stay, and a new "reversal" entry points back at them.
  reverse() {
    const last = this.#history.at(-1);
    if (!last) return { ok: false, message: `Account #${this.id} has no transactions to reverse.` };
    if (last.type === "reversal") {
      return { ok: false, message: "The most recent entry is already a reversal, and a reversal can't be reversed." };
    }
    const group = this.#history.filter((entry) => entry.group === last.group);
    const net = group.reduce((sum, entry) => sum + entry.delta, 0);
    group.forEach((entry) => { entry.reversed = true; }); // so each original can only be reversed once
    const entry = this.#record(-net, "reversal", this.#nextEntryId, { reverses: group.map((e) => e.id) });
    return { ok: true, entry };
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

function formatHistoryEntry(entry) {
  const sign = entry.delta >= 0 ? "+" : "-";
  let line = `#${entry.id}  ${new Date(entry.time).toLocaleString()}  ${entry.type.padEnd(10)} ${sign}${entry.amount}  balance after: ${entry.balanceAfter}`;
  if (entry.reverses) line += `  (corrects ${entry.reverses.map((id) => "#" + id).join(" + ")})`;
  if (entry.note) line += `  (${entry.note})`;
  if (entry.reversed) line += "  [REVERSED]";
  return line;
}

function handleHistory(args) {
  const account = findAccount(args[0]);
  if (!account) return print(`No account found with id ${args[0]}.`);
  const entries = account.history.reverse(); // the copy is oldest-first; flip it so the newest is on top
  if (entries.length === 0) return print(`Account #${account.id} has no transactions yet.`);
  print(`History for account #${account.id} (${account.name}), most recent first:`);
  for (const entry of entries) print(formatHistoryEntry(entry));
}

function handleReverse(args) {
  const account = findAccount(args[0]);
  if (!account) return print(`No account found with id ${args[0]}.`);
  const result = account.reverse();
  if (!result.ok) return print(result.message);
  print(`Reversed ${result.entry.reverses.map((id) => "#" + id).join(" + ")}. New balance: ${account.balance}`);
}

// Deep dive (optional): balance after N years at 5%, worked out by recursion.
const ANNUAL_INTEREST_RATE = 0.05;

function growWithInterest(balance, years) {
  if (years === 0) return balance;                                  // base case: no years left
  return growWithInterest(balance * (1 + ANNUAL_INTEREST_RATE), years - 1); // one year, then the rest
}

function handleCompoundInterest(args) {
  const account = findAccount(args[0]);
  if (!account) return print(`No account found with id ${args[0]}.`);
  const years = Number(args[1]);
  if (!Number.isInteger(years) || years < 1 || years > 100) return print("Years must be a whole number from 1 to 100.");
  const result = growWithInterest(account.balance, years);
  print(`Account #${account.id}: ${account.balance} would grow to ${result.toFixed(2)} after ${years} year(s) at 5% a year.`);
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
  "history": { usage: "history <accountId>", run: handleHistory },
  "reverse": { usage: "reverse <accountId>", run: handleReverse },
  "compound-interest": { usage: "compound-interest <accountId> <years>", run: handleCompoundInterest },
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
