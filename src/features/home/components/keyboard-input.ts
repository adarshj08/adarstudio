const characters: Record<string, string> = {
  Space: " ", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
  Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/",
};
const shifted: Record<string, string> = {
  "1": "!", "2": "@", "3": "#", "4": "$", "5": "%", "6": "^", "7": "&", "8": "*", "9": "(", "0": ")",
  "`": "~", "-": "_", "=": "+", "[": "{", "]": "}", "\\": "|", ";": ":", "'": '"', ",": "<", ".": ">", "/": "?",
};

export function virtualCharacter(code: string, capsLock: boolean, shift: boolean): string | undefined {
  if (/^Key[A-Z]$/.test(code)) return capsLock !== shift ? code.slice(3) : code.slice(3).toLowerCase();
  const character = /^Digit\d$/.test(code) ? code.slice(5) : characters[code];
  return shift && character ? shifted[character] ?? character : character;
}

type KeyActions = {
  press: (code: string, now: number) => void;
  release: (code: string, now: number) => void;
  activate: (code: string, now: number) => void;
  pulse: (code: string, now: number) => void;
  focus: () => void;
};
type KeyPointerEvent = {
  button: number;
  pointerId: number;
  pointerType: string;
  preventDefault: () => void;
  currentTarget: { setPointerCapture: (pointerId: number) => void };
};

export function keyPointerHandlers(code: string, actions: KeyActions, clock: () => number = Date.now) {
  const release = () => actions.release(code, clock());
  return {
    onPointerDown(event: KeyPointerEvent) {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const now = clock();
      actions.press(code, now);
      if (event.pointerType === "mouse") actions.focus();
      actions.activate(code, now);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
    onClick(event: { detail: number }) {
      // A pointer press already entered the character. AT activation has detail 0.
      if (event.detail === 0) actions.pulse(code, clock());
    },
  };
}

export function physicalKeyCode(event: { code?: string; key: string }): string | undefined {
  if (event.code && event.code !== "Unidentified") return event.code;
  if (/^[a-z]$/i.test(event.key)) return "Key" + event.key.toUpperCase();
  if (/^\d$/.test(event.key)) return "Digit" + event.key;
  const named: Record<string, string> = { " ": "Space", Backspace: "Backspace", Enter: "Enter", Tab: "Tab", Shift: "ShiftLeft", Control: "ControlLeft", Alt: "AltLeft", Meta: "MetaLeft", CapsLock: "CapsLock" };
  return named[event.key] ?? Object.keys(characters).find(code => characters[code] === event.key || shifted[characters[code]] === event.key);
}
