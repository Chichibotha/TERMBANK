// What the teller sees and types: the output area and the input box.

// Normal text keeps the page's own green. These kinds change the colour.
const COLORS = { error: "#ff5555", warning: "#ffb000", echo: "#d0d0d0" };

// kind: "normal" (green), "error" (red), "warning" (amber) or "echo" (grey, for what the teller typed)
export function print(text, kind = "normal") {
  const output = document.getElementById("output");
  const line = document.createElement("span"); // a span per line, so each line can have its own colour
  line.textContent = text + "\n";
  line.dataset.kind = kind; // lets the look of the page style each kind of line
  if (COLORS[kind]) line.style.color = COLORS[kind];
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

export function clearScreen() {
  document.getElementById("output").textContent = "";
}

// Calls onLine(line) every time the teller presses Enter on a non-empty line.
// The up and down arrows bring back earlier lines, like a real terminal.
export function startTerminal(onLine) {
  const commandInput = document.getElementById("commandInput");
  const typedLines = [];
  let recallPosition = 0; // where the arrows are in typedLines; typedLines.length means "nothing recalled"

  commandInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      const line = commandInput.value;
      commandInput.value = "";
      if (line.trim() === "") return;
      print("> " + line, "echo");
      typedLines.push(line);
      recallPosition = typedLines.length;
      onLine(line); // not awaited, so the teller can keep typing while a slow command finishes
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault(); // keep the cursor from jumping to the start of the box
      const step = event.key === "ArrowUp" ? -1 : 1;
      recallPosition = Math.min(Math.max(recallPosition + step, 0), typedLines.length);
      commandInput.value = typedLines[recallPosition] ?? "";
    }
  });
}
