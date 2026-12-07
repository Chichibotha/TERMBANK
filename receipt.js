// The printed slip a customer would get at the counter.
import { print } from "./terminal.js";

// rows: [["Account", "#1001 (SpongeBob)"], ["Amount", "500.00"], ...]
export function printReceipt(title, tellerId, rows) {
  print(`---- ${title} ----`);
  for (const [label, value] of rows) print(`${label.padEnd(14)}${value}`);
  print(`${"Time".padEnd(14)}${new Date().toLocaleString()}`);
  print(`${"Teller".padEnd(14)}${tellerId}`);
  print("-".repeat(title.length + 10));
}
