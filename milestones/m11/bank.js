// The bank: every open account, found fast by id.
import { ACCOUNT_TYPES } from "./accounts.js";
import { fail } from "./validation.js";
import { formatMoney } from "./money.js";

const accounts = new Map(); // id -> account. map.get(id) jumps straight to it, even with 10,000 accounts
let nextAccountId = 1001;   // only ever goes up, so an id is never given out twice (not even after closing)

export function openAccount(name, type) {
  const account = new (ACCOUNT_TYPES.get(type))(nextAccountId++, name);
  accounts.set(account.id, account);
  return account;
}

// Finds an account from the id text the teller typed, or explains what is wrong.
export function requireAccount(idText) {
  if (!/^\d+$/.test(idText)) fail(`"${idText}" is not a valid account id. Account ids are numbers, like 1001.`);
  const account = accounts.get(Number(idText));
  if (!account) fail(`No account found with id ${idText}.`);
  return account;
}

// True if this exact account is still open (it could have been closed while a transfer waited).
export function isOpen(account) {
  return accounts.get(account.id) === account;
}

export function closeAccount(account) {
  if (account.balance !== 0) {
    fail(`Account #${account.id} still holds ${formatMoney(account.balance)}, so it stays open. Withdraw or transfer the money out first; only an account with a balance of exactly 0 can be closed.`);
  }
  accounts.delete(account.id); // its id is NOT handed out again: nextAccountId never goes down
}

export function getAllAccounts() {
  return [...accounts.values()];
}

// For saving: everything needed to rebuild the bank.
export function exportBank() {
  return { nextAccountId, accounts: getAllAccounts() };
}

// For loading: replace the whole bank with accounts that were already checked.
export function replaceBank(list, next) {
  accounts.clear();
  for (const account of list) accounts.set(account.id, account);
  nextAccountId = next;
}
