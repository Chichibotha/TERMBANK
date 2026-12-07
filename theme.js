// How TermBank looks: a phone-sized banking app. This only changes appearance.
// It is still text in, text out: no buttons, forms or menus are added.

const STYLES = `
  :root { --bg: #0b1320; --panel: #101c2e; --line: #1e2d44; --accent: #19c3a0; --text: #dbe7f3; --muted: #7f93aa; --bubble: #17806c; }

  body.tb { margin: 0; min-height: 100dvh; display: flex; align-items: center; justify-content: center;
    background: radial-gradient(circle at 30% 15%, #18324f, #070b12 70%); color: var(--text);
    font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }

  .tb-phone { width: min(100%, 420px); height: min(calc(100dvh - 32px), 820px); display: flex; flex-direction: column;
    background: var(--bg); border: 8px solid #05080d; border-radius: 38px; overflow: hidden;
    box-shadow: 0 24px 60px rgba(0, 0, 0, .55); }

  .tb-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 18px 14px;
    background: linear-gradient(135deg, #0f7a66, #0d4f5c); color: #fff; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .tb-title { font-size: 19px; font-weight: 700; letter-spacing: .02em; }
  .tb-subtitle { font-size: 12px; font-weight: 400; opacity: .8; margin-top: 2px; }
  .tb-status { display: flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; font-size: 12px;
    background: rgba(0, 0, 0, .28); white-space: nowrap; }
  .tb-dot { width: 8px; height: 8px; border-radius: 50%; background: #8a9bb0; }
  .tb-status.on .tb-dot { background: #4dffb0; box-shadow: 0 0 6px #4dffb0; }

  #output { flex: 1; margin: 0; padding: 14px; overflow-y: auto; white-space: pre-wrap; overflow-wrap: anywhere;
    font-size: 13px; line-height: 1.5; color: var(--text); scrollbar-width: thin; scrollbar-color: #2a3d57 transparent; }
  #output span[data-kind="echo"] { display: block; width: fit-content; max-width: 88%; margin: 12px 0 6px auto; padding: 7px 13px;
    border-radius: 16px 16px 4px 16px; background: var(--bubble); color: #fff !important; }

  .tb-composer { padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px)); background: var(--panel); border-top: 1px solid var(--line); }
  #commandInput { width: 100%; box-sizing: border-box; padding: 12px 18px; border-radius: 26px; border: 1px solid #27405f;
    background: #0b1626; color: #fff; font: inherit; font-size: 16px; outline: none; }
  #commandInput:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(25, 195, 160, .22); }
  #commandInput::placeholder { color: var(--muted); }

  @media (max-width: 480px) {
    .tb-phone { width: 100%; height: 100dvh; border: 0; border-radius: 0; box-shadow: none; }
  }
`;

function makeElement(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// Rebuilds the starter page's two elements inside a phone-shaped frame.
export function applyMobileTheme() {
  const style = document.createElement("style");
  style.textContent = STYLES;
  document.head.appendChild(style);

  const output = document.getElementById("output");
  const input = document.getElementById("commandInput");
  document.body.removeAttribute("style"); // the starter page's own look is replaced by the rules above
  output.removeAttribute("style");
  input.removeAttribute("style");
  document.body.classList.add("tb");
  output.textContent = output.textContent.trim() + "\n"; // so the first typed line starts on its own line

  const title = makeElement("div", "tb-title", "TermBank");
  title.append(makeElement("div", "tb-subtitle", "Branch teller terminal"));
  const status = makeElement("div", "tb-status");
  status.id = "dutyStatus";
  status.append(makeElement("span", "tb-dot"), makeElement("span", "tb-status-text", "Off duty"));
  const header = makeElement("div", "tb-header");
  header.append(title, status);

  const composer = makeElement("div", "tb-composer");
  const phone = makeElement("div", "tb-phone");
  document.body.append(phone);
  composer.append(input);
  phone.append(header, output, composer); // moving the elements keeps the keyboard listener attached
}

// Shows who is on duty in the header. Pass null when nobody is.
export function setDutyStatus(tellerId) {
  const status = document.getElementById("dutyStatus");
  if (!status) return;
  status.classList.toggle("on", tellerId !== null);
  status.querySelector(".tb-status-text").textContent = tellerId ? `On duty: ${tellerId}` : "Off duty";
}
