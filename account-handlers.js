// Commands about accounts: opening, looking at, closing, history, reversing.
import { print } from "./terminal.js";
import { fail } from "./validation.js";
import { formatMoney } from "./money.js";
import { ACCOUNT_TYPES } from "./accounts.js";
import { openAccount, requireAccount, closeAccount, getAllAccounts } from "./bank.js";

const ANNUAL_INTEREST_RATE = 0.05;

function describeAccount(account) {
  return `[${account.type}] #${account.id}  ${account.name}  balance ${formatMoney(account.balance)}`;
}

function formatHistoryEntry(entry) {
  const sign = entry.delta >= 0 ? "+" : "-";
  let line = `#${entry.id}  ${new Date(entry.time).toLocaleString()}  ${entry.type.padEnd(10)} ${sign}${formatMoney(entry.amount)}  balance after: ${formatMoney(entry.balanceAfter)}`;
  if (entry.reverses) line += `  (corrects ${entry.reverses.map((id) => "#" + id).join(" + ")})`;
  if (entry.note) line += `  (${entry.note})`;
  if (entry.reversed) line += "  [REVERSED]";
  return line;
}

export function handleCreateAccount(args) {
  let type = "regular";
  let nameWords = args;
  if (args.length > 1) {
    type = args[args.length - 1].toLowerCase(); // the last word has to be the account type
    nameWords = args.slice(0, -1);
    if (!ACCOUNT_TYPES.has(type)) {
      fail(`"${args[args.length - 1]}" is not a valid account type. Valid types: ${[...ACCOUNT_TYPES.keys()].join(", ")}.\n` +
        `For a name with spaces, put it in quotes, for example: create-account "John Doe" savings`);
    }
  }
  const name = nameWords.join(" ").trim();
  if (name === "") fail("The customer's name can't be blank.");
  if (name.length > 50) fail("That name is too long. Please use 50 characters or fewer.");

  const account = openAccount(name, type);
  print(`${account.type} account opened for ${account.name}. Account id: ${account.id}`);
}

export function handleFind(args) {
  const part = args.join(" ").trim().toLowerCase();
  if (part === "") fail("Please type part of a customer's name to search for.");
  const matches = getAllAccounts().filter((account) => account.name.toLowerCase().includes(part));
  if (matches.length === 0) return print(`No accounts found with "${args.join(" ")}" in the name.`);
  print(`${matches.length} account(s) found:`);
  for (const account of matches) print(describeAccount(account));
}

export function handleDisplayAccount(args) {
  const account = requireAccount(args[0]);
  print(`Account id: ${account.id}`);
  print(`Customer:   ${account.name}`);
  print(`Type:       ${account.type}`);
  print(`Balance:    ${formatMoney(account.balance)}`);
}

export function handleListAccounts() {
  const accounts = getAllAccounts();
  if (accounts.length === 0) return print("No accounts yet.");
  for (const account of accounts) print(describeAccount(account));
}

export function handleCloseAccount(args) {
  const account = requireAccount(args[0]);
  closeAccount(account);
  print(`Account #${account.id} (${account.name}) is now closed.`);
}

export function handleHistory(args) {
  const account = requireAccount(args[0]);
  const entries = account.history.reverse(); // the copy is oldest-first; flip it so the newest is on top
  if (entries.length === 0) return print(`Account #${account.id} has no transactions yet.`);
  print(`History for account #${account.id} (${account.name}), most recent first:`);
  for (const entry of entries) print(formatHistoryEntry(entry));
}

export function handleReverse(args) {
  const account = requireAccount(args[0]);
  const entry = account.reverse();
  print(`Reversed ${entry.reverses.map((id) => "#" + id).join(" + ")}. New balance: ${formatMoney(account.balance)}`);
}

// Balance after N years at 5%, worked out by recursion.
function growWithInterest(balance, years) {
  if (years === 0) return balance;                                          // base case: no years left
  return growWithInterest(balance * (1 + ANNUAL_INTEREST_RATE), years - 1); // one year, then the rest
}

export function handleCompoundInterest(args) {
  const account = requireAccount(args[0]);
  if (!/^\d+$/.test(args[1]) || Number(args[1]) < 1 || Number(args[1]) > 100) fail("Years must be a whole number from 1 to 100.");
  const years = Number(args[1]);
  const result = growWithInterest(account.balance, years);
  print(`Account #${account.id}: ${formatMoney(account.balance)} would grow to ${formatMoney(result)} after ${years} year(s) at 5% a year.`);
}
