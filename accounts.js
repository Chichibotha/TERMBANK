// The account types. Each account protects its own balance and keeps its own history.
import { fail } from "./validation.js";
import { roundToCents, formatMoney } from "./money.js";

const SAVINGS_FEE = 10;

function isValidHistoryEntry(entry) {
  return entry && Number.isInteger(entry.id) && typeof entry.type === "string" && Number.isFinite(entry.amount)
    && Number.isFinite(entry.delta) && Number.isFinite(entry.balanceAfter) && Number.isInteger(entry.group)
    && typeof entry.time === "string";
}

export class Account {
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
    this.#balance = roundToCents(this.#balance + delta);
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
    const total = roundToCents(amount + fee);
    if (total > this.#balance) {
      const feeNote = fee > 0 ? ` (${formatMoney(amount)} plus a ${formatMoney(fee)} fee)` : "";
      fail(`Not enough money: this needs ${formatMoney(total)}${feeNote} but account #${this.id} only has ${formatMoney(this.#balance)}.`);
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
    const net = roundToCents(group.reduce((sum, entry) => sum + entry.delta, 0));
    if (roundToCents(this.#balance - net) < 0) fail("This can't be reversed: the account no longer has enough money to take it back.");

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
      && ACCOUNT_TYPES.has(data.type) && Number.isFinite(data.balance);
    if (!valid) throw new Error("bad account data");
    const history = data.history ?? []; // files saved before Milestone 7 have no history
    if (!Array.isArray(history) || !history.every(isValidHistoryEntry)) throw new Error("bad history data");
    const account = new (ACCOUNT_TYPES.get(data.type))(data.id, data.name);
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

// Account type name -> class. Adding a new type is one line here.
export const ACCOUNT_TYPES = new Map([
  ["regular", Account],
  ["savings", SavingsAccount],
]);
