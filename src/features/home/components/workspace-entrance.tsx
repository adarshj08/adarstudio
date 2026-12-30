"use client";

import { useEffect, useRef, useState } from "react";

import { LiveRoom } from "./live-room";
import { MacDesktop } from "./mac-desktop";
import { MonitorFinish } from "./monitor-finish";
import { ComputerPowerScreen, ComputerShutdownButton, COMPUTER_STARTUP_DELAY, COMPUTER_SHUTDOWN_DELAY } from "./computer-power";
import { TypingGame } from "./typing-game";
import { TypingResults } from "./typing-results";
import type { TypingResult } from "./typing-session";


type Motion = "mirror-moving" | "drawer-moving" | "moving" | "keyboard-moving" | "results-moving" | "retry-moving" | "return-moving" | "shutdown-to-keyboard" | "return-keyboard-moving";
type Destination = "mirror" | "drawer" | "desk" | "desktop" | "keyboard" | "results";
type View = Destination | "starting" | "shutting-down" | Motion;

function DesktopClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const date = now?.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const time = now ? new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
    .formatToParts(now).map(part => part.type === "dayPeriod" ? (part.value === "AM" ? "a.m." : "p.m.") : part.value).join("") : "";

  return <time className="desktop-clock" dateTime={now?.toISOString()}>
    <span>{date ?? "\u00a0"}</span><span>{time}</span>
  </time>;
}

export function WorkspaceEntrance() {
  const [mirrorOrigin,setMirrorOrigin] = useState<"desk"|"drawer">("desk");
  const [view, setView] = useState<View>("desk");
  const [result, setResult] = useState<TypingResult | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [wallpaper, setWallpaper] = useState("mountain-cycle");
  const roomMotion = useRef({ x: 0, y: 0 });
  const scene = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const play = useRef<((to:string, done:()=>void)=>void)|null>(null);
  const chain = useRef<HTMLButtonElement>(null);
  const computerOn = useRef(false);
  const powerTransition = useRef(false);
  const entryPath = useRef<"monitor" | "keyboard">("monitor");
  const destination = useRef<Destination>("desktop");
  const activeMotion = useRef<Motion | null>(null);
  const pressedKeys = useRef<ReadonlySet<string>>(new Set());
  const generation = useRef(0);
  const enterButton = useRef<HTMLButtonElement>(null);
  const noteStart = useRef<HTMLButtonElement>(null);
  const [startOnArrival,setStartOnArrival] = useState(false);
  const keyboardButton = useRef<HTMLButtonElement>(null);
  const returnTarget = useRef<"monitor" | "keyboard">("monitor");
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    // Backgrounds cannot be picked up as native image drags.
    const images = ["/workspace/crt-barrel-map.png", "/workspace/crt-glass-grain.png"].map(src => {
      const image = new window.Image(); image.src = src; return image;
    });
    const stopDrag = (event: DragEvent) => {
      if (event.target instanceof Element && event.target.closest(".entrance")) event.preventDefault();
    };
    document.addEventListener("dragstart", stopDrag, true);
    document.defaultView?.addEventListener("blur",resetParallax);
    document.addEventListener("visibilitychange",resetParallax);
    return () => {
      clearTimeout(timeout.current);
      document.removeEventListener("dragstart", stopDrag, true);
      document.defaultView?.removeEventListener("blur",resetParallax);
      document.removeEventListener("visibilitychange",resetParallax);
      images.length = 0;
    };
  }, []);
  useEffect(() => {
    if (view !== "starting") return;
    const id = generation.current;
    const timer = window.setTimeout(() => {
      if (generation.current !== id) return;
      computerOn.current = true;
      powerTransition.current = false;
      setView("desktop");
    }, COMPUTER_STARTUP_DELAY);
    return () => window.clearTimeout(timer);
  }, [view]);

  function resetParallax() {
    roomMotion.current = { x: 0, y: 0 };
    scene.current?.style.setProperty("--look-x", "0%");
    scene.current?.style.setProperty("--look-y", "0%");
    scene.current?.style.setProperty("--look-tilt-x", "0deg");
    scene.current?.style.setProperty("--look-tilt-y", "0deg");
  }

  function finish(expected?: Motion) {
    if (expected && activeMotion.current !== expected) return;
    clearTimeout(timeout.current);
    activeMotion.current = null;
    generation.current += 1;
    if (expected === "shutdown-to-keyboard") {
      move("return-keyboard-moving", "desk");
      return;
    }
    if (destination.current === "desk") { resetDesk(); return; }
    if (destination.current === "desktop" && !computerOn.current) {
      powerTransition.current = true;
      setView("starting");
      return;
    }
    if (destination.current === "desktop" || destination.current === "results") computerOn.current = true;
    powerTransition.current = false;
    setView(destination.current);
  }
  const pullGesture = useRef<{id:number;x:number;y:number;switched:boolean;moved:boolean}|null>(null);
  const pullDistance = useRef<number|null>(null);
  function releaseChain(id:number) {
    if (pullGesture.current?.id !== id) return;
    pullGesture.current = null;
    pullDistance.current = null;
  }
  function move(motion: Motion, target: Destination) {
    if (pullGesture.current) releaseChain(pullGesture.current.id);
    clearTimeout(timeout.current);
    destination.current = target;
    activeMotion.current = motion;
    const id = ++generation.current;

    setExpanded(false);
    setView(motion);
    const pose = motion === "shutdown-to-keyboard" ? "keyboard" : target === "mirror" || target === "drawer" || target === "desk" || target === "keyboard" ? target : "monitor";
    play.current?.(pose, () => { if (generation.current === id) finish(motion); });
    resetParallax();
  }
  function enterKeyboard() {
    setStartOnArrival(false);
    goToKeyboard();
  }
  function goToKeyboard() {
    if (activeMotion.current || powerTransition.current) return;
    if (view === "desk" || view === "drawer") entryPath.current = "keyboard";
    returnTarget.current = "keyboard";
    move(view === "desktop" || view === "results" ? "retry-moving" : "keyboard-moving", "keyboard");
  }
  function enter() {
    if ((view !== "desk" && view !== "drawer") || activeMotion.current || powerTransition.current) return;
    entryPath.current = "monitor";
    returnTarget.current = "monitor";
    move("moving", "desktop");
  }
  function completeRound(next: TypingResult) { setResult(next); move("results-moving", "results"); }
  function retryRound() { setStartOnArrival(false); move("retry-moving", "keyboard"); }
  function openComputer() {
    setExpanded(false);
    if (view === "keyboard") move("results-moving", "desktop");
    else setView("desktop");
  }
  function resetDesk() {
    computerOn.current = false;
    powerTransition.current = false;
    resetParallax();
    setView("desk"); setExpanded(false); setResult(null);
    requestAnimationFrame(() => (returnTarget.current === "keyboard" ? keyboardButton : enterButton).current?.focus());
  }
  function shutDown() {
    if ((view !== "desktop" && view !== "results") || activeMotion.current || powerTransition.current) return;
    clearTimeout(timeout.current);
    generation.current += 1;
    computerOn.current = false;
    powerTransition.current = true;
    setView("shutting-down");
    timeout.current = setTimeout(() => {
      returnTarget.current = entryPath.current;
      move(entryPath.current === "keyboard" ? "shutdown-to-keyboard" : "return-moving", "desk");
    }, COMPUTER_SHUTDOWN_DELAY);
  }
  function restartComputer() {
    if (view !== "desktop" || powerTransition.current || activeMotion.current) return;
    clearTimeout(timeout.current);
    generation.current += 1;
    computerOn.current = false;
    powerTransition.current = true;
    setExpanded(false);
    setView("starting");
  }
  function leave() {
    if (view === "mirror" && mirrorOrigin === "drawer") move("return-moving","drawer");
    else if (view !== "desk") move("return-moving", "desk");
  }
  const [dark, setDark] = useState(false);
  const monitorView = view === "desktop" || view === "results" || view === "starting" || view === "shutting-down";
  const powerView = view === "starting" || view === "shutting-down" || view === "return-moving" || view === "shutdown-to-keyboard" || view === "return-keyboard-moving";

  return (
    <main className={`entrance ${view}${monitorView ? " monitor-closeup" : ""}${expanded ? " screen-expanded" : ""}`} onDragStart={event => event.preventDefault()} onKeyDown={event => {
      if (event.key === "Escape") { if (powerView) { event.preventDefault(); return; } leave(); }
    }}>
      <div ref={frame} className="room-frame" onPointerMove={event => {
        if (event.buttons !== 0) return;
        if (event.pointerType !== "mouse" || activeMotion.current || (view !== "desk" && view !== "keyboard" && view !== "desktop" && view !== "results") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const bounds = frame.current?.getBoundingClientRect();
        if (!bounds) return;
        const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
        const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
        if (view === "desk") {
          roomMotion.current = { x, y };
        } else if (monitorView) {
          if (expanded || event.buttons || event.target instanceof Element && event.target.closest(".mac-window")) return;
          scene.current?.style.setProperty("--look-tilt-x", `${-y * 0.65}deg`);
          scene.current?.style.setProperty("--look-tilt-y", `${x * 0.85}deg`);
          scene.current?.style.setProperty("--look-x", `${x * 0.4}%`);
          scene.current?.style.setProperty("--look-y", `${y * 0.4}%`);
        } else {
          scene.current?.style.setProperty("--look-x", `${x * 0.6}%`);
          scene.current?.style.setProperty("--look-y", `${y * 0.6}%`);
        }
      }} onPointerLeave={resetParallax} onPointerCancel={resetParallax}>
        <div ref={scene} className={dark ? "scene-depth lights-out" : "scene-depth"}>
        <LiveRoom focusMirror={() => {
          if ((view==="desk" || view==="drawer") && !dark && !activeMotion.current) {
            setMirrorOrigin(view);
            move("mirror-moving","mirror");
          }
        }} noteStart={noteStart} focusDrawer={() => { if (view === "desk" && !activeMotion.current) move("drawer-moving", "drawer"); }} pressedKeys={pressedKeys} motion={roomMotion} monitor={enterButton} keyboard={keyboardButton} chain={chain} pullDistance={pullDistance} play={play} dark={dark} />
        {view === "mirror" && <button className="desk-back mirror-back" onClick={leave} aria-label={mirrorOrigin==="drawer" ? "Back to the drawer" : "Back to the desk"}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Back
        </button>}
        {view === "desk" && <div className="live-pendant">
          <span id="chain-help" hidden>Tap or pull down to switch the room light.</span>
          <button ref={chain} className="pull-chain monitor-hotspot" aria-label="Room light" aria-pressed={!dark}
            aria-describedby="chain-help"
            onPointerDown={event => {
              if (event.button !== 0 || pullGesture.current) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              pullGesture.current = {id:event.pointerId,x:event.clientX,y:event.clientY,switched:false,moved:false};
              pullDistance.current = 0;
            }}
            onPointerMove={event => {
              const gesture = pullGesture.current;
              if (!gesture || gesture.id !== event.pointerId) return;
              const dy = event.clientY-gesture.y;
              pullDistance.current = Math.max(0,dy);
              if (Math.hypot(event.clientX-gesture.x,dy) >= 12) gesture.moved = true;
              if (!gesture.switched && dy >= 12) {
                gesture.switched = true;
                setDark(value => !value);
              }
            }}
            onPointerUp={event => {
              const gesture = pullGesture.current;
              if (!gesture || gesture.id !== event.pointerId) return;
              const dy = event.clientY-gesture.y;
              const tap = !gesture.moved && Math.hypot(event.clientX-gesture.x,dy)<12;
              if (!gesture.switched && (tap || dy>=12)) setDark(value => !value);
              releaseChain(event.pointerId);
            }}
            onPointerCancel={event => releaseChain(event.pointerId)}
            onLostPointerCapture={event => releaseChain(event.pointerId)}
            onClick={event => {
              // Pointer gestures already switched the light. Keep keyboard and assistive clicks.
              if (!event?.detail) setDark(value => !value);
            }}>
            <span>lights</span>
          </button>
        </div>}
        {(view === "desk" || view === "drawer") &&
          <button ref={enterButton} className="monitor-hotspot" onClick={enter} aria-label="Enter the computer">
            <svg aria-hidden="true"><polygon /></svg><span>monitor</span>
          </button>}
        {(view === "desk" || view === "drawer") &&
          <button ref={keyboardButton} className="monitor-hotspot keyboard-hotspot" onClick={enterKeyboard} aria-label="Open keyboard typing game">
            <svg aria-hidden="true"><polygon /></svg><span>typetypetype</span>
          </button>}
        {(view === "desk" || view === "drawer") &&
          <button ref={noteStart} className="note-start" aria-label="Start typing test" onClick={() => {
            setStartOnArrival(true);
            goToKeyboard();
          }} />}
        {(view === "starting" || view === "shutting-down") && <ComputerPowerScreen phase={view} />}
        {monitorView && <MonitorFinish />}
        {view === "desktop" && <section className="screen-interface" aria-label="Computer desktop">
          <MacDesktop wallpaper={wallpaper} onWallpaper={setWallpaper} onOpenGame={enterKeyboard} onShutdown={shutDown} onRestart={restartComputer} onLastResult={result ? () => setView("results") : undefined}>
            <ComputerShutdownButton onShutdown={shutDown} />
            <button aria-label={expanded ? "Fit to monitor" : "Expand screen"} aria-pressed={expanded} onClick={() => { resetParallax(); setExpanded(!expanded); }}>⤢</button>
            <DesktopClock />
          </MacDesktop>
        </section>}
        {view === "keyboard" && <TypingGame noteStart={noteStart} startOnArrival={startOnArrival} monitor={enterButton} pressedKeys={pressedKeys} onComplete={completeRound} onComputer={openComputer} />}
        {view === "results" && result && <TypingResults result={result} onRetry={retryRound} onComputer={openComputer} onShutdown={shutDown} />}
        </div>
      </div>
      {view !== "desk" && view !== "mirror" && view !== "mirror-moving" && !monitorView && !powerView && <div className="entrance-controls">
        <button className="desk-back" onClick={leave} aria-label="Back to the desk">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>}
    </main>
  );
}
