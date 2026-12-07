// Friendly errors and checking what the teller typed.

// A UserError is a "friendly" error: its message is meant to be shown to the teller as written.
// Anything else that gets thrown is a bug.
export class UserError extends Error {}

export function fail(message) {
  throw new UserError(message);
}

const MAX_AMOUNT = 1000000000;

// Turns the text the teller typed into a safe, positive amount, or explains what is wrong.
export function parseAmount(text) {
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
