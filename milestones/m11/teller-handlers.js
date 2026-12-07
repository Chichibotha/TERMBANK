// Commands about the teller's shift.
import { print } from "./terminal.js";
import { login, logout } from "./session.js";

export function handleLogin(args) {
  print(`Teller ${login(args[0])} is now on duty.`);
}

export function handleLogout() {
  print(`Teller ${logout()} is off duty.`);
}
