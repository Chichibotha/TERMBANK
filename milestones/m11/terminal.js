// What the teller sees and types: the output area and the input box.

export function print(text) {
  const output = document.getElementById("output");
  output.textContent += text + "\n";
  output.scrollTop = output.scrollHeight;
}

// Calls onLine(line) every time the teller presses Enter on a non-empty line.
export function startTerminal(onLine) {
  const commandInput = document.getElementById("commandInput");

  commandInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const line = commandInput.value;
    commandInput.value = "";
    if (line.trim() === "") return;
    print("> " + line);
    onLine(line); // not awaited, so the teller can keep typing while a slow command finishes
  });
}
