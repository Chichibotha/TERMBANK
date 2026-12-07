function print(text) {
  const output = document.getElementById("output");
  output.textContent += text + "\n";
  output.scrollTop = output.scrollHeight;
}

// -----------------------------------------
// Your code starts here - Milestone 1 first!
// -----------------------------------------

/* ---------- Milestone 8: Errors and small helpers ---------- */

// A UserError is a "friendly" error: its message is meant to be shown to the teller as written.
// Anything else that gets thrown is a bug, and is reported more generally (see runCommand).
class UserError extends Error {}

function fail(message) {
  throw new UserError(message);
}

const MAX_AMOUNT = 1000000000;
const round2 = (n) => Math.round(n * 100) / 100; // money has 2 decimals; this stops 0.1 + 0.2 surprises
const fmt = (n) => n.toFixed(2);

// Turns the text the teller typed into a safe, positive amount, or explains what is wrong.
function parseAmount(text) {
  const n = Number(text);
  if (text === undefined || String(text).trim() === "" || !Number.isFinite(n)) {
    fail(`"${text}" is not a valid amount. Please enter a number, for example 250 or 99.50.`);
  }
  if (n < 0) fail("The amount can't be negative. Please enter a positive number.");
  if (n === 0) fail("The amount must be greater than zero.");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) fail("Please write the amount as a plain number with at most 2 decimal places, for example 100 or 99.50.");
  if (n > MAX_AMOUNT) fail(`That amount is too large. The most TermBank accepts at once is ${MAX_AMOUNT}.`);
  return n;
}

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

  // A copy of the history. Changing the copy can't change the real records.
  get history() {
    return this.#history.map((entry) => ({ ...entry }));
  }

  // Every balance change goes through here, so every change is recorded.
  // "group" ties together entries made by one operation (a withdrawal and its fee share a group).
  #record(delta, type, group, extra = {}) {
    this.#balance = round2(this.#balance + delta);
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
    if (!Number.isFinite(amount) || amount <= 0) fail("A deposit must be greater than zero.");
    this.#record(amount, kind, this.#nextEntryId, { note });
  }

  // Checks a withdrawal WITHOUT doing it. Throws if it would take the balance below 0 (fee included).
  checkWithdrawal(amount, kind = "withdrawal") {
    if (!Number.isFinite(amount) || amount <= 0) fail("A withdrawal must be greater than zero.");
    const fee = kind === "withdrawal" ? this.withdrawalFee : 0; // only real withdrawals pay the fee
    const total = round2(amount + fee);
    if (total > this.#balance) {
      const feeNote = fee > 0 ? ` (${fmt(amount)} plus a ${fmt(fee)} fee)` : "";
      fail(`Not enough money: this needs ${fmt(total)}${feeNote} but account #${this.id} only has ${fmt(this.#balance)}.`);
    }
    return fee;
  }

  // Written once for every account type: the amount plus whatever fee this type charges.
  withdraw(amount, kind = "withdrawal", note = "") {
    const fee = this.checkWithdrawal(amount, kind);
    const group = this.#nextEntryId;
    this.#record(-amount, kind, group, { note });
    if (fee > 0) this.#record(-fee, "fee", group, { note: "withdrawal fee" });
  }

  // Undo the most recent operation. A withdrawal and its fee count as ONE operation, so both are undone.
  // Nothing is deleted: the originals stay, and a new "reversal" entry points back at them.
  reverse() {
    const last = this.#history.at(-1);
    if (!last) fail(`Account #${this.id} has no transactions to reverse.`);
    if (last.type === "reversal") fail("The most recent entry is already a reversal, and a reversal can't be reversed.");

    const group = this.#history.filter((entry) => entry.group === last.group);
    if (group.some((entry) => entry.type === "transfer-out" || entry.type === "transfer-in")) {
      // Undoing one side would leave the other account out of step, so a transfer is corrected with a new transfer.
      fail("A transfer can't be reversed from one account. To correct it, make a new transfer the other way.");
    }
    const net = round2(group.reduce((sum, entry) => sum + entry.delta, 0));
    if (round2(this.#balance - net) < 0) fail("This can't be reversed: the account no longer has enough money to take it back.");

    group.forEach((entry) => { entry.reversed = true; }); // so each original can only be reversed once
    return this.#record(-net, "reversal", this.#nextEntryId, { reverses: group.map((entry) => entry.id) });
  }

  // JSON.stringify skips private fields, so this tells it exactly what to save.
  toJSON() {
    return { id: this.id, name: this.name, type: this.type, balance: this.#balance, history: this.#history };
  }

  // Rebuilds an account from saved data. It lives inside the class so it can restore the private fields.
  static fromData(data) {
    const valid = data && Number.isInteger(data.id) && typeof data.name === "string"
      && ACCOUNT_CLASSES.has(data.type) && Number.isFinite(data.balance);
    if (!valid) throw new Error("bad account data");
    const history = data.history ?? []; // files saved before Milestone 7 have no history
    if (!Array.isArray(history) || !history.every(isValidEntry)) throw new Error("bad history data");
    const account = new (ACCOUNT_CLASSES.get(data.type))(data.id, data.name);
    account.#balance = data.balance;
    account.#history = history.map((entry) => ({ ...entry }));
    account.#nextEntryId = Math.max(0, ...history.map((entry) => entry.id)) + 1;
    return account;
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

const ACCOUNT_CLASSES = new Map([
  ["regular", Account],
  ["savings", SavingsAccount],
]);

/* ---------- The bank: all accounts, found by id ---------- */

const accounts = new Map(); // id -> account. map.get(id) jumps straight to it, even with 10,000 accounts
let nextAccountId = 1001; // only ever goes up, so an id is never given out twice (not even after closing)

// Finds an account from the id text the teller typed, or explains what is wrong.
function requireAccount(idText) {
  if (!/^\d+$/.test(idText)) fail(`"${idText}" is not a valid account id. Account ids are numbers, like 1001.`);
  const account = accounts.get(Number(idText));
  if (!account) fail(`No account found with id ${idText}.`);
  return account;
}

function describeAccount(account) {
  return `[${account.type}] #${account.id}  ${account.name}  balance ${fmt(account.balance)}`;
}

function handleCreateAccount(args) {
  let type = "regular";
  let nameWords = args;
  if (args.length > 1) {
    type = args[args.length - 1].toLowerCase(); // the last word has to be the account type
    nameWords = args.slice(0, -1);
    if (!ACCOUNT_CLASSES.has(type)) {
      fail(`"${args[args.length - 1]}" is not a valid account type. Valid types: ${[...ACCOUNT_CLASSES.keys()].join(", ")}.\n` +
        `For a name with spaces, put it in quotes, for example: create-account "John Doe" savings`);
    }
  }
  const name = nameWords.join(" ").trim();
  if (name === "") fail("The customer's name can't be blank.");
  if (name.length > 50) fail("That name is too long. Please use 50 characters or fewer.");

  const account = new (ACCOUNT_CLASSES.get(type))(nextAccountId++, name);
  accounts.set(account.id, account);
  print(`${account.type} account opened for ${account.name}. Account id: ${account.id}`);
}

function handleDisplayAccount(args) {
  const account = requireAccount(args[0]);
  print(`Account id: ${account.id}`);
  print(`Customer:   ${account.name}`);
  print(`Type:       ${account.type}`);
  print(`Balance:    ${fmt(account.balance)}`);
}

function handleListAccounts() {
  if (accounts.size === 0) return print("No accounts yet.");
  for (const account of accounts.values()) {
    print(describeAccount(account));
  }
}

function handleDeposit(args) {
  const account = requireAccount(args[0]);
  const amount = parseAmount(args[1]);
  account.deposit(amount); // ask the account to do the work
  print(`Deposited ${fmt(amount)}. New balance: ${fmt(account.balance)}`);
}

function handleWithdraw(args) {
  const account = requireAccount(args[0]);
  const amount = parseAmount(args[1]);
  account.withdraw(amount); // the account applies its own fee and refuses if the money isn't there
  const feeNote = account.withdrawalFee > 0 ? ` (plus fee ${fmt(account.withdrawalFee)})` : "";
  print(`Withdrew ${fmt(amount)}${feeNote}. New balance: ${fmt(account.balance)}`);
}

/* ---------- Milestone 9: Transfers and manager approval ---------- */

const TRANSFER_APPROVAL_LIMIT = 10000; // anything above this needs a manager
const APPROVAL_DELAY_MS = 3000;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // a Promise that finishes after ms

// Moves the money. It runs the account's own checks AT THIS MOMENT, so a balance that changed
// while a transfer was waiting for approval can never be overdrawn.
function executeTransfer(from, to, amount) {
  if (accounts.get(from.id) !== from || accounts.get(to.id) !== to) fail("one of the accounts is no longer open.");
  from.withdraw(amount, "transfer-out", `to #${to.id}`);
  to.deposit(amount, "transfer-in", `from #${from.id}`);
  print(`Transfer complete: ${fmt(amount)} from #${from.id} (${from.name}) to #${to.id} (${to.name}).`);
  print(`New balances: #${from.id} ${fmt(from.balance)}, #${to.id} ${fmt(to.balance)}`);
}

async function handleTransfer(args) {
  const from = requireAccount(args[0]);
  const to = requireAccount(args[1]);
  const amount = parseAmount(args[2]);
  if (from === to) fail("You can't transfer money to the same account.");
  from.checkWithdrawal(amount, "transfer-out"); // refuse at once if the money isn't there

  if (amount <= TRANSFER_APPROVAL_LIMIT) return executeTransfer(from, to, amount);

  print("Transfer pending manager approval...");
  await delay(APPROVAL_DELAY_MS); // the terminal is NOT frozen: other commands still run during this wait
  try {
    executeTransfer(from, to, amount);
  } catch (error) {
    if (error instanceof UserError) fail(`Transfer cancelled: ${error.message}`);
    throw error;
  }
}

function handleCloseAccount(args) {
  const account = requireAccount(args[0]);
  if (account.balance !== 0) {
    fail(`Account #${account.id} still holds ${fmt(account.balance)}, so it stays open. Withdraw or transfer the money out first; only an account with a balance of exactly 0 can be closed.`);
  }
  accounts.delete(account.id); // its id is NOT handed out again: nextAccountId never goes down
  print(`Account #${account.id} (${account.name}) is now closed.`);
}

function formatHistoryEntry(entry) {
  const sign = entry.delta >= 0 ? "+" : "-";
  let line = `#${entry.id}  ${new Date(entry.time).toLocaleString()}  ${entry.type.padEnd(10)} ${sign}${fmt(entry.amount)}  balance after: ${fmt(entry.balanceAfter)}`;
  if (entry.reverses) line += `  (corrects ${entry.reverses.map((id) => "#" + id).join(" + ")})`;
  if (entry.note) line += `  (${entry.note})`;
  if (entry.reversed) line += "  [REVERSED]";
  return line;
}

function handleHistory(args) {
  const account = requireAccount(args[0]);
  const entries = account.history.reverse(); // the copy is oldest-first; flip it so the newest is on top
  if (entries.length === 0) return print(`Account #${account.id} has no transactions yet.`);
  print(`History for account #${account.id} (${account.name}), most recent first:`);
  for (const entry of entries) print(formatHistoryEntry(entry));
}

function handleReverse(args) {
  const account = requireAccount(args[0]);
  const entry = account.reverse();
  print(`Reversed ${entry.reverses.map((id) => "#" + id).join(" + ")}. New balance: ${fmt(account.balance)}`);
}

// Deep dive (optional): balance after N years at 5%, worked out by recursion.
const ANNUAL_INTEREST_RATE = 0.05;

function growWithInterest(balance, years) {
  if (years === 0) return balance;                                          // base case: no years left
  return growWithInterest(balance * (1 + ANNUAL_INTEREST_RATE), years - 1); // one year, then the rest
}

function handleCompoundInterest(args) {
  const account = requireAccount(args[0]);
  if (!/^\d+$/.test(args[1]) || Number(args[1]) < 1 || Number(args[1]) > 100) fail("Years must be a whole number from 1 to 100.");
  const years = Number(args[1]);
  const result = growWithInterest(account.balance, years);
  print(`Account #${account.id}: ${fmt(account.balance)} would grow to ${fmt(result)} after ${years} year(s) at 5% a year.`);
}

/* ---------- Milestone 10: The forex desk ---------- */

const HOME_CURRENCY = "KES";
// The service updates its rates once a day and asks callers to ask at most about once an hour.
// So a fetched rate is reused for an hour: quick for the teller and kind to the shared service.
const RATE_CACHE_MS = 60 * 60 * 1000;

const rateCache = new Map();     // base currency -> { rates, updated, fetchedAt }
const pendingFetches = new Map(); // base currency -> a download already under way (shared, not repeated)

// Downloads the rates, or throws a friendly error. Never lets a raw network error reach the teller.
async function downloadRates(base) {
  let response;
  try {
    response = await fetch(`https://open.er-api.com/v6/latest/${base}`);
  } catch {
    fail("Couldn't reach the exchange-rate service. Please check the internet connection and try again.");
  }
  if (response.status === 429) fail("The exchange-rate service says there have been too many requests. Please wait a few minutes and try again.");
  if (!response.ok) fail("The exchange-rate service isn't responding right now. Please try again later.");

  let data;
  try {
    data = await response.json();
  } catch {
    fail("The exchange-rate service sent back something unreadable. Please try again later.");
  }
  if (data.result !== "success" || !data.rates) fail("The exchange-rate service couldn't give a rate right now. Please try again later.");

  const entry = { rates: data.rates, updated: data.time_last_update_utc, fetchedAt: Date.now() };
  rateCache.set(base, entry);
  return entry;
}

function getRates(base) {
  const cached = rateCache.get(base);
  if (cached && Date.now() - cached.fetchedAt < RATE_CACHE_MS) return Promise.resolve(cached); // still fresh
  if (!pendingFetches.has(base)) { // if a download is already under way, share it instead of starting another
    pendingFetches.set(base, downloadRates(base).finally(() => pendingFetches.delete(base)));
  }
  return pendingFetches.get(base);
}

async function handleExchange(args) {
  const amount = parseAmount(args[0]);
  if (!/^[a-zA-Z]{3}$/.test(args[1])) fail(`"${args[1]}" is not a currency code. Use 3 letters, for example USD.`);
  const code = args[1].toUpperCase(); // usd and USD mean the same thing

  const { rates, updated } = await getRates(HOME_CURRENCY);
  if (!Object.hasOwn(rates, code)) fail(`The currency code "${code}" was not found.`);

  print(`${HOME_CURRENCY} ${args[0]} = ${code} ${fmt(amount * rates[code])}`);
  print(`(Rates updated ${updated}. Rates by Exchange Rate API, exchangerate-api.com)`);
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
  if (!fileApiSupported()) fail(NO_FILE_SUPPORT);
  let handle;
  try {
    handle = await showSaveFilePicker({ suggestedName: "termbank-data.json", types: FILE_TYPES });
  } catch (error) {
    if (error.name === "AbortError") return print("No file chosen, nothing changed.");
    fail("Couldn't open the file picker.");
  }
  dataFileHandle = handle;
  print(`Saving to "${handle.name}" after every command. (Use "load-file" to read an existing file instead.)`);
  // runCommand calls saveData() when this returns, which writes the first copy.
}

async function handleLoadFile() {
  if (!fileApiSupported()) fail(NO_FILE_SUPPORT);
  let handle;
  try {
    [handle] = await showOpenFilePicker({ types: FILE_TYPES, multiple: false, mode: "readwrite" });
  } catch (error) {
    if (error.name === "AbortError") return print("No file chosen, nothing changed.");
    fail("Couldn't open the file picker.");
  }
  let parsed;
  try {
    parsed = parseSavedData(await (await handle.getFile()).text());
  } catch {
    fail(`"${handle.name}" isn't valid TermBank data. Nothing was changed.`);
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
      if (currentTeller) fail(`Teller ${currentTeller} is already on duty. They need to "logout" first.`);
      if (!TELLER_IDS.has(id)) fail(`"${tellerId}" is not a teller id at this branch.`);
      currentTeller = id;
      return id;
    },
    logout() {
      if (!currentTeller) fail("Nobody is logged in.");
      const id = currentTeller;
      currentTeller = null;
      return id;
    },
  };
})();

function handleLogin(args) {
  print(`Teller ${session.login(args[0])} is now on duty.`);
}

function handleLogout() {
  print(`Teller ${session.logout()} is off duty.`);
}

/* ---------- Milestone 2 + 8: The command table, the parser and the dispatcher ---------- */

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

async function runCommand(line) {
  try {
    const { typed, command, args } = parseLine(line);
    const entry = Object.hasOwn(commands, command) ? commands[command] : undefined;

    if (!entry) fail(`Unknown command "${typed}". Type "help" to see all commands`);
    if (!COMMANDS_WITHOUT_LOGIN.includes(command) && !session.getCurrentTeller()) {
      fail('No teller is on duty. Type "login <tellerId>" to start your shift.');
    }
    if (args.length < entry.minArgs || args.length > entry.maxArgs) fail(`Usage: ${entry.usage}`);
    if (!entry.run) fail(`"${command}" isn't built yet.`);

    await entry.run(args); // waits for slow commands (the file picker now, transfers later)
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
