// Which teller is on duty. Only login() and logout() can change it.
import { fail } from "./validation.js";

const TELLER_IDS = new Set(["T01", "T02", "T03", "T04"]); // staff codes for this branch

let currentTeller = null; // module-private: other files can't even see this variable, let alone overwrite it

export function getCurrentTeller() {
  return currentTeller;
}

export function login(tellerId) {
  const id = tellerId.toUpperCase();
  if (currentTeller) fail(`Teller ${currentTeller} is already on duty. They need to "logout" first.`);
  if (!TELLER_IDS.has(id)) fail(`"${tellerId}" is not a teller id at this branch.`);
  currentTeller = id;
  return id;
}

export function logout() {
  if (!currentTeller) fail("Nobody is logged in.");
  const id = currentTeller;
  currentTeller = null;
  return id;
}
