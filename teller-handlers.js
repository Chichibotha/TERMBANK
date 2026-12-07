// Commands for the teller's own desk: the shift and the screen.
import { print, clearScreen } from "./terminal.js";
import { login, logout } from "./session.js";
import { startShift, endShift, getCurrentShift, describeShift } from "./shift.js";
import { setDutyStatus } from "./theme.js";

export function handleLogin(args) {
  const tellerId = login(args[0]);
  startShift(tellerId);
  setDutyStatus(tellerId);
  print(`Teller ${tellerId} is now on duty.`);
}

export function handleLogout() {
  const tellerId = logout();
  describeShift(endShift()).forEach((line) => print(line));
  setDutyStatus(null);
  print(`Teller ${tellerId} is off duty.`);
}

export function handleShiftSummary() {
  describeShift(getCurrentShift()).forEach((line) => print(line));
}

export function handleClear() {
  clearScreen();
}
