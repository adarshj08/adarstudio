import assert from "node:assert/strict";
import test from "node:test";
import { keyPointerHandlers, virtualCharacter } from "./keyboard-input.ts";

function fixture() {
  const calls = [];
  const actions = {
    press: code => calls.push(["press", code]),
    release: code => calls.push(["release", code]),
    activate: (code, now) => calls.push(["activate", code, now]),
    focus: () => calls.push(["focus"]),
    pulse: (code, now) => calls.push(["pulse", code, now]),
  };
  const event = {
    button: 0, pointerId: 7, pointerType: "mouse",
    preventDefault: () => calls.push(["prevent"]),
    currentTarget: { setPointerCapture: id => calls.push(["capture", id]) },
  };
  return { calls, event, handlers: keyPointerHandlers("KeyM", actions, () => 1234) };
}

test("mouse press enters a character immediately and captures release outside the key", () => {
  const { calls, event, handlers } = fixture();
  handlers.onPointerDown(event);
  assert.deepEqual(calls, [["prevent"], ["capture", 7], ["press", "KeyM"], ["focus"], ["activate", "KeyM", 1234]]);
  handlers.onClick({ detail: 1 });
  assert.equal(calls.filter(call => call[0] === "activate").length, 1, "click must not duplicate pointer input");
  handlers.onPointerUp();
  assert.deepEqual(calls.at(-1), ["release", "KeyM"]);
});

test("touch input types without opening the system keyboard", () => {
  const { calls, event, handlers } = fixture();
  handlers.onPointerDown({ ...event, pointerType: "touch" });
  assert.ok(calls.some(call => call[0] === "activate"));
  assert.ok(!calls.some(call => call[0] === "focus"));
});

test("right click does not enter text or capture the pointer", () => {
  const { calls, event, handlers } = fixture();
  handlers.onPointerDown({ ...event, button: 2 });
  assert.deepEqual(calls, []);
});

test("cancelled pointers and lost capture release the depressed key", () => {
  for (const finish of ["onPointerCancel", "onLostPointerCapture"]) {
    const { calls, event, handlers } = fixture();
    handlers.onPointerDown(event);
    handlers[finish]();
    assert.deepEqual(calls.at(-1), ["release", "KeyM"]);
  }
});

test("semantic activation remains available to assistive technology", () => {
  const { calls, handlers } = fixture();
  handlers.onClick({ detail: 0 });
  assert.deepEqual(calls, [["pulse", "KeyM", 1234]]);
});

test("letters, punctuation, space, and modifiers produce the expected input", () => {
  assert.equal(virtualCharacter("KeyM", false, false), "m");
  assert.equal(virtualCharacter("KeyM", true, false), "M");
  assert.equal(virtualCharacter("KeyM", false, true), "M");
  assert.equal(virtualCharacter("KeyM", true, true), "m");
  assert.equal(virtualCharacter("Space", false, false), " ");
  assert.equal(virtualCharacter("Period", false, false), ".");
  assert.equal(virtualCharacter("Period", false, true), ">");
  assert.equal(virtualCharacter("Digit1", false, true), "!");
  assert.equal(virtualCharacter("Quote", false, true), '"');
  assert.equal(virtualCharacter("ControlLeft", false, false), undefined);
});

test("physical typing resolves hardware codes and falls back for code-less input", async () => {
  const { physicalKeyCode } = await import("./keyboard-input.ts");
  assert.equal(physicalKeyCode({ code: "KeyA", key: "a" }), "KeyA");
  assert.equal(physicalKeyCode({ code: "", key: "a" }), "KeyA");
  assert.equal(physicalKeyCode({ code: "Unidentified", key: "A" }), "KeyA");
  assert.equal(physicalKeyCode({ key: " " }), "Space");
  assert.equal(physicalKeyCode({ key: "." }), "Period");
  assert.equal(physicalKeyCode({ key: "Backspace" }), "Backspace");
});
