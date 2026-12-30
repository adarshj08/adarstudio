"use client";

import { useEffect, useRef, useState } from "react";
import layout from "../../../../public/workspace/keyboard-note/layout.json";
import type { RefObject } from "react";
import { keyPointerHandlers, virtualCharacter, physicalKeyCode } from "./keyboard-input";
import { getTypingResult, TYPING_DURATION, typingPassage as passage, type TypingResult } from "./typing-session";

const [topLeft, topRight, , bottomLeft] = layout.screen;
// The supplied glass is tilted. Project the display onto its actual plane.
const displayMatrix = [
  (topRight[0] - topLeft[0]) * layout.width / 1000,
  (topRight[1] - topLeft[1]) * layout.height / 1000,
  (bottomLeft[0] - topLeft[0]) * layout.width / 60,
  (bottomLeft[1] - topLeft[1]) * layout.height / 60,
  topLeft[0] * layout.width,
  topLeft[1] * layout.height,
].join(" ");

export function TypingGame({ onComplete, onComputer, noteStart, startOnArrival, monitor, pressedKeys: pressedKeysRef }: { noteStart: RefObject<HTMLButtonElement|null>; startOnArrival:boolean; monitor: RefObject<HTMLButtonElement | null>; pressedKeys: RefObject<ReadonlySet<string>>; onComplete: (result: TypingResult) => void; onComputer: () => void }) {
  const [typed, setTyped] = useState("");
  const [started, setStarted] = useState<number | null>(()=>startOnArrival ? Date.now() : null);
  const [elapsed, setElapsed] = useState(0);
  const [capsLock, setCapsLock] = useState(false);
  const [shift, setShift] = useState(false);
  const [pressed, setPressed] = useState<Set<string>>(new Set());
  useEffect(() => {
    pressedKeysRef.current = pressed;
    return () => { pressedKeysRef.current = new Set(); };
  }, [pressed, pressedKeysRef]);
  const [attempts, setAttempts] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const completed = useRef(false);
  const latestRound = useRef({ typed, attempts, mistakes, onComplete });
  const pointerPressedAt = useRef(new Map<string, number>());
  const releases = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    const timers = releases.current;
    const down = (event: KeyboardEvent) => {
      const code = physicalKeyCode(event);
      if (!code) return;
      clearTimeout(timers.get(code));
      if (!event.repeat) pointerPressedAt.current.set(code, Date.now());
      setPressed(previous => new Set(previous).add(code));
    };
    const up = (event: KeyboardEvent) => {
      const code = physicalKeyCode(event);
      if (!code) return;
      const remaining = Math.max(0, 120 - (Date.now() - (pointerPressedAt.current.get(code) ?? 0)));
      clearTimeout(timers.get(code));
      timers.set(code, setTimeout(() => {
        pointerPressedAt.current.delete(code);
        timers.delete(code);
        setPressed(previous => { const next = new Set(previous); next.delete(code); return next; });
      }, remaining));
    };
    const clear = () => {
      timers.forEach(clearTimeout);
      timers.clear();
      pointerPressedAt.current.clear();
      setPressed(new Set());
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      timers.forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    latestRound.current = { typed, attempts, mistakes, onComplete };
  }, [typed, attempts, mistakes, onComplete]);

  useEffect(() => {
    if (started === null) return;
    const timer = setInterval(() => {
      const seconds = Math.min(TYPING_DURATION, (Date.now() - started) / 1000);
      setElapsed(seconds);
      if (seconds >= TYPING_DURATION && !completed.current) {
        completed.current = true;
        const round = latestRound.current;
        round.onComplete(getTypingResult(round.typed, round.attempts, round.mistakes, TYPING_DURATION));
      }
    }, 50);
    return () => clearInterval(timer);
  }, [started]);

  function update(value: string, now: number) {
    if (completed.current || (started !== null && now - started >= TYPING_DURATION * 1000)) return;
    value = value.slice(0, passage.length);
    if (value.length > typed.length) {
      const added = value.slice(typed.length);
      setAttempts(count => count + added.length);
      setMistakes(count => count + [...added].filter((char, index) => char !== passage[typed.length + index]).length);
      if (started === null) setStarted(now);
    }
    setTyped(value);
  }

  function releaseKey(code: string, now: number) {
    clearTimeout(releases.current.get(code));
    const remaining = 90 - (now - (pointerPressedAt.current.get(code) ?? 0));
    const release = () => {
      pointerPressedAt.current.delete(code);
      releases.current.delete(code);
      setPressed(previous => { const next = new Set(previous); next.delete(code); return next; });
    };
    // Even a trackpad tap shorter than one paint should visibly move the cap.
    if (remaining > 0) releases.current.set(code, setTimeout(release, remaining));
    else release();
  }

  function activateKey(code: string, now: number) {
    if (code === "CapsLock") { setCapsLock(value => !value); return; }
    if (code === "ShiftLeft" || code === "ShiftRight") { setShift(value => !value); return; }
    if (code === "Backspace") { update(typed.slice(0, -1), now); return; }
    const character = virtualCharacter(code, capsLock, shift);
    if (character === undefined) return;
    update(typed + character, now);
    setShift(false);
  }

  const keyActions: Parameters<typeof keyPointerHandlers>[1] = {
          press: (code, now) => {
            pointerPressedAt.current.set(code, now);
            clearTimeout(releases.current.get(code));
            setPressed(previous => new Set(previous).add(code));
          },
          release: releaseKey,
          activate: activateKey,
          focus: () => input.current?.focus({ preventScroll: true }),
          pulse: (code, now) => {
            setPressed(previous => new Set(previous).add(code));
            activateKey(code, now);
            clearTimeout(releases.current.get(code));
            releases.current.set(code, setTimeout(() => releaseKey(code, Date.now()), 140));
          },
        };

  const offset = Math.max(0, typed.length - 12);
  return <section className={`physical-keyboard${started !== null ? " is-typing" : ""}`} aria-label="Typing game on the supplied keyboard model" aria-describedby="keyboard-model-note" onPointerDown={event => {
    if (!(event.target instanceof Element) || event.target.closest("button, textarea")) return;
    event.preventDefault();
    if (event.pointerType === "mouse") input.current?.focus({ preventScroll: true });
  }}>
    <button ref={monitor} className="monitor-hotspot keyboard-computer-hotspot" aria-label="Exit typing game and open computer desktop" onClick={() => {
      if (completed.current) return;
      // Stop accepting input/results immediately, while the camera moves.
      completed.current = true;
      input.current?.blur();
      onComputer();
    }}>
      <svg aria-hidden="true"><polygon /></svg><span>monitor</span>
    </button>
    {started === null && <button ref={noteStart} className="note-start" aria-label="Start typing test" onClick={()=>{
      input.current?.focus({preventScroll:true});
      setStarted(Date.now());
    }} />}
    <p className="typing-sr-only" id="keyboard-model-note">Click Start on the paper or press any key to start the typing test.</p>
    <div className="physical-keys" aria-label="Physical keyboard keys">
      {layout.keys.map(key => <button key={key.code} className={`physical-key${pressed.has(key.code) ? " is-down" : ""}`} style={{ left: `${key.x * 100}%`, top: `${key.y * 100}%`, width: `${key.width * 100}%`, height: `${key.height * 100}%` }} aria-label={key.label} aria-pressed={pressed.has(key.code)} tabIndex={-1} draggable={false}
        onPointerDown={event => keyPointerHandlers(key.code, keyActions).onPointerDown(event)}
        onPointerUp={() => keyPointerHandlers(key.code, keyActions).onPointerUp()}
        onPointerCancel={() => keyPointerHandlers(key.code, keyActions).onPointerCancel()}
        onLostPointerCapture={() => keyPointerHandlers(key.code, keyActions).onLostPointerCapture()}
        onClick={event => keyPointerHandlers(key.code, keyActions).onClick(event)}>


      </button>)}
    </div>
    <svg preserveAspectRatio="none" className="keyboard-display" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true">
      <g transform={`matrix(${displayMatrix})`}>
        <foreignObject width="1000" height="60">
          <div className="keyboard-display-content">
            <div className="keyboard-display-words">{[...passage.slice(offset, offset + 53)].map((char, index) => {
              const position = offset + index;
              return <span key={position} className={position < typed.length ? (typed[position] === char ? "correct" : "incorrect") : position === typed.length ? "caret" : ""}>{char}</span>;
            })}</div>
            <strong className="keyboard-display-timer">{String(Math.ceil(TYPING_DURATION - elapsed)).padStart(2, "0")}s</strong>
          </div>
        </foreignObject>
      </g>
    </svg>
    <label htmlFor="keyboard-input" className="typing-sr-only">Type to begin the thirty-second session. The timer starts with your first character.</label>
    <textarea id="keyboard-input" ref={input} className="keyboard-input" style={{ left: `${topLeft[0]*100}%`, top: `${topLeft[1]*100}%`, width: `${(topRight[0]-topLeft[0])*100}%`, height: `${(bottomLeft[1]-topLeft[1])*100}%` }} value={typed} aria-label="Type the words on the keyboard display" aria-describedby="keyboard-prompt" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()} onChange={event => {
      const value = event.target.value;
      // Mobile/IME input can insert text without a keyboard code event.
      if (value.length > typed.length) {
        const code = physicalKeyCode({ key: value.at(-1) ?? "" });
        if (code && !pointerPressedAt.current.has(code)) {
          setPressed(previous => new Set(previous).add(code));
          clearTimeout(releases.current.get(code));
          releases.current.set(code, setTimeout(() => releaseKey(code, Date.now()), 140));
        }
      }
      update(value, Date.now());
    }} onKeyDown={event => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "Enter"].includes(event.key)) event.preventDefault();
    }} onSelect={event => { const element = event.currentTarget; element.setSelectionRange(element.value.length, element.value.length); }} />
    <p id="keyboard-prompt" className="typing-sr-only">{passage}</p>
  </section>;
}
