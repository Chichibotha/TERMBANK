// Commands that move or quote money: deposit, withdraw, transfer, exchange.
import { print } from "./terminal.js";
import { UserError, fail, parseAmount } from "./validation.js";
import { formatMoney } from "./money.js";
import { requireAccount, isOpen } from "./bank.js";
import { getRates, HOME_CURRENCY } from "./exchange.js";

const TRANSFER_APPROVAL_LIMIT = 10000; // anything above this needs a manager
const APPROVAL_DELAY_MS = 3000;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // a Promise that finishes after ms

export function handleDeposit(args) {
  const account = requireAccount(args[0]);
  const amount = parseAmount(args[1]);
  account.deposit(amount); // ask the account to do the work
  print(`Deposited ${formatMoney(amount)}. New balance: ${formatMoney(account.balance)}`);
}

export function handleWithdraw(args) {
  const account = requireAccount(args[0]);
  const amount = parseAmount(args[1]);
  account.withdraw(amount); // the account applies its own fee and refuses if the money isn't there
  const feeNote = account.withdrawalFee > 0 ? ` (plus fee ${formatMoney(account.withdrawalFee)})` : "";
  print(`Withdrew ${formatMoney(amount)}${feeNote}. New balance: ${formatMoney(account.balance)}`);
}

// Moves the money. It runs the account's own checks AT THIS MOMENT, so a balance that changed
// while a transfer was waiting for approval can never be overdrawn.
function executeTransfer(from, to, amount) {
  if (!isOpen(from) || !isOpen(to)) fail("one of the accounts is no longer open.");
  from.withdraw(amount, "transfer-out", `to #${to.id}`);
  to.deposit(amount, "transfer-in", `from #${from.id}`);
  print(`Transfer complete: ${formatMoney(amount)} from #${from.id} (${from.name}) to #${to.id} (${to.name}).`);
  print(`New balances: #${from.id} ${formatMoney(from.balance)}, #${to.id} ${formatMoney(to.balance)}`);
}

export async function handleTransfer(args) {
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

export async function handleExchange(args) {
  const amount = parseAmount(args[0]);
  if (!/^[a-zA-Z]{3}$/.test(args[1])) fail(`"${args[1]}" is not a currency code. Use 3 letters, for example USD.`);
  const code = args[1].toUpperCase(); // usd and USD mean the same thing

  const { rates, updated } = await getRates(HOME_CURRENCY);
  if (!Object.hasOwn(rates, code)) fail(`The currency code "${code}" was not found.`);

  print(`${HOME_CURRENCY} ${args[0]} = ${code} ${formatMoney(amount * rates[code])}`);
  print(`(Rates updated ${updated}. Rates by Exchange Rate API, exchangerate-api.com)`);
}
