// Live exchange rates from a public API, reused for a while so we don't pester it.
import { fail } from "./validation.js";

export const HOME_CURRENCY = "KES";

// The service updates its rates once a day and asks callers to ask at most about once an hour.
// So a fetched rate is reused for an hour: quick for the teller and kind to the shared service.
const RATE_CACHE_MS = 60 * 60 * 1000;

const rateCache = new Map();      // base currency -> { rates, updated, fetchedAt }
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

// Returns { rates, updated } for the base currency.
export function getRates(base) {
  const cached = rateCache.get(base);
  if (cached && Date.now() - cached.fetchedAt < RATE_CACHE_MS) return Promise.resolve(cached); // still fresh
  if (!pendingFetches.has(base)) { // if a download is already under way, share it instead of starting another
    pendingFetches.set(base, downloadRates(base).finally(() => pendingFetches.delete(base)));
  }
  return pendingFetches.get(base);
}
