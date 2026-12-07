// What one teller has done during one shift (for the end-of-shift summary).
import { formatMoney } from "./money.js";

let currentShift = null;

export function startShift(tellerId) {
  currentShift = { tellerId, started: new Date(), deposits: [], withdrawals: [], transfers: [] };
}

// Returns the finished shift so it can be summarised.
export function endShift() {
  const shift = currentShift;
  currentShift = null;
  return shift;
}

export function getCurrentShift() {
  return currentShift;
}

// kind: "deposit", "withdrawal" or "transfer". A slow transfer records on the shift it was started in.
export function recordTransaction(shift, kind, amount) {
  shift[kind + "s"].push(amount);
}

const total = (amounts) => amounts.reduce((sum, amount) => sum + amount, 0);

export function describeShift(shift) {
  const { deposits, withdrawals, transfers } = shift;
  return [
    `Shift summary for teller ${shift.tellerId} (since ${shift.started.toLocaleTimeString()}):`,
    `  Deposits:    ${deposits.length} totalling ${formatMoney(total(deposits))}`,
    `  Withdrawals: ${withdrawals.length} totalling ${formatMoney(total(withdrawals))}`,
    `  Transfers:   ${transfers.length} totalling ${formatMoney(total(transfers))}`,
    `  Transactions handled: ${deposits.length + withdrawals.length + transfers.length}`,
  ];
}
