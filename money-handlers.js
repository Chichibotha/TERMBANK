// Commands that move or quote money: deposit, withdraw, transfer, exchange.
import { print } from "./terminal.js";
import { UserError, fail, parseAmount } from "./validation.js";
import { formatMoney } from "./money.js";
import { requireAccount, isOpen } from "./bank.js";
import { getRates, HOME_CURRENCY } from "./exchange.js";
import { getCurrentShift, recordTransaction } from "./shift.js";
import { printReceipt } from "./receipt.js";

const TRANSFER_APPROVAL_LIMIT = 10000; // anything above this needs a manager
const APPROVAL_DELAY_MS = 3000;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // a Promise that finishes after ms

export function handleDeposit(args) {
  const shift = getCurrentShift();
  const account = requireAccount(args[0]);
  const amount = parseAmount(args[1]);
  account.deposit(amount); // ask the account to do the work
  recordTransaction(shift, "deposit", amount);
  printReceipt("DEPOSIT RECEIPT", shift.tellerId, [
    ["Account", `#${account.id} (${account.name})`],
    ["Amount", formatMoney(amount)],
    ["New balance", formatMoney(account.balance)],
  ]);
}

export function handleWithdraw(args) {
  const shift = getCurrentShift();
  const account = requireAccount(args[0]);
  const amount = parseAmount(args[1]);
  account.withdraw(amount); // the account applies its own fee and refuses if the money isn't there
  recordTransaction(shift, "withdrawal", amount);
  const rows = [["Account", `#${account.id} (${account.name})`], ["Amount", formatMoney(amount)]];
  if (account.withdrawalFee > 0) rows.push(["Fee", formatMoney(account.withdrawalFee)]);
  rows.push(["New balance", formatMoney(account.balance)]);
  printReceipt("WITHDRAWAL RECEIPT", shift.tellerId, rows);
}

// Moves the money. It runs the account's own checks AT THIS MOMENT, so a balance that changed
// while a transfer was waiting for approval can never be overdrawn.
function executeTransfer(from, to, amount, shift) {
  if (!isOpen(from) || !isOpen(to)) fail("one of the accounts is no longer open.");
  from.withdraw(amount, "transfer-out", `to #${to.id}`);
  to.deposit(amount, "transfer-in", `from #${from.id}`);
  recordTransaction(shift, "transfer", amount);
  printReceipt("TRANSFER RECEIPT", shift.tellerId, [
    ["From", `#${from.id} (${from.name})`],
    ["To", `#${to.id} (${to.name})`],
    ["Amount", formatMoney(amount)],
    ["From balance", formatMoney(from.balance)],
    ["To balance", formatMoney(to.balance)],
  ]);
}

export async function handleTransfer(args) {
  const shift = getCurrentShift(); // the shift that started it, even if this finishes after a logout
  const from = requireAccount(args[0]);
  const to = requireAccount(args[1]);
  const amount = parseAmount(args[2]);
  if (from === to) fail("You can't transfer money to the same account.");
  from.checkWithdrawal(amount, "transfer-out"); // refuse at once if the money isn't there

  if (amount <= TRANSFER_APPROVAL_LIMIT) return executeTransfer(from, to, amount, shift);

  print("Transfer pending manager approval...", "warning");
  await delay(APPROVAL_DELAY_MS); // the terminal is NOT frozen: other commands still run during this wait
  try {
    executeTransfer(from, to, amount, shift);
  } catch (error) {
    if (error instanceof UserError) fail(`Transfer cancelled: ${error.message}`);
    throw error;
  }
}

export async function handleExchange(args) {
  const amount = parseAmount(args[0]);
  if (!/^[a-zA-Z]{3}$/.test(args[1])) fail(`"${args[1]}" is not a currency code. Use 3 letters, for example USD.`);
  const code = args[1].toUpperCase(); // usd and USD mean the same thing

  const { rates, updated } = await getRates(HOME_CURRENCY);
  if (!Object.hasOwn(rates, code)) fail(`The currency code "${code}" was not found.`);

  print(`${HOME_CURRENCY} ${args[0]} = ${code} ${formatMoney(amount * rates[code])}`);
  print(`(Rates updated ${updated}. Rates by Exchange Rate API, exchangerate-api.com)`);
}
