"use client";

import { Activity, useEffect, useRef, useState } from "react";
import { LedArrow } from "./led-arrow";
import { ContactPaper } from "./contact-paper";
import { LiveRoom } from "./live-room";
import dynamic from "next/dynamic";
import { MonitorFinish } from "./monitor-finish";
import { ComputerPowerScreen, ComputerShutdownButton, COMPUTER_STARTUP_DELAY, COMPUTER_SHUTDOWN_DELAY } from "./computer-power";
import type { TypingResult } from "./typing-session";

const DesktopSession=dynamic(()=>import("./mac-desktop").then(module=>module.MacDesktop));
function MacDesktop(props:React.ComponentProps<typeof DesktopSession>){
  return <DesktopSession {...props}/>;
}
const GameSession=dynamic(()=>import("./typing-game").then(module=>module.TypingGame));
function TypingGame(props:React.ComponentProps<typeof GameSession>){
  return <GameSession {...props}/>;
}
const TypingResults=dynamic(()=>import("./typing-results").then(module=>module.TypingResults));

type Motion = "cup-moving" | "paper-moving" | "music-moving" | "mirror-moving" | "drawer-moving" | "moving" | "keyboard-moving" | "results-moving" | "retry-moving" | "return-moving" | "shutdown-to-keyboard" | "return-keyboard-moving";
type Destination = "cup" | "paper" | "music" | "mirror" | "drawer" | "desk" | "desktop" | "keyboard" | "results";
type View = Destination | "powered-off" | "starting" | "shutting-down" | Motion;

// The tip of the index finger is centered on column 8. The stepped
// silhouette and cuff use the same LED spacing as the navigation arrows.
const handPixels = [
  ".......###",
  "......#####",
  "......#####",
  "......#####",
  "......#####",
  "......#####",
  "......#####",
  "......#####.##",
  "......#####.###.##",
  "......#####.###.###",
  "......#####.###.###.#",
  ".###..#########.###.##",
  "#####.#############.##",
  ".####.################",
  "..####################",
  "...###################",
  "....##################",
  ".....#################",
  ".....#################",
  "......###############",
  ".......#############",
  "........###########",
  "........###########",
  "",
  ".......#############",
  ".......##########.##",
  ".......##########.##",
  ".......#############",
].map((row,y)=>Array.from(row,(cell,x)=>cell==="#" ?
  `M${x*3} ${y*3}h2.45v2.45h-2.45Z` : "").join("")).join("");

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

export function WorkspaceEntrance({directMail=false,clothURL="/workspace/sage-cloth.png"}:{directMail?:boolean;clothURL?:string}={}) {
  const [musicOrigin,setMusicOrigin] = useState<View>("desk");
  const [stationeryOrigin,setStationeryOrigin]=useState<"desk"|"drawer">("desk");
  const [mirrorOrigin,setMirrorOrigin] = useState<"desk"|"drawer">("desk");
  const [view, setView] = useState<View>("desk");
  const [result, setResult] = useState<TypingResult | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [wallpaper, setWallpaper] = useState("mountain-cycle");
  const [reply,setReply]=useState(false);
  const caret=useRef<{x:number;y:number;layer:HTMLElement}|null>(null);
  const roomMotion = useRef({ x: 0, y: 0 });
  const scene = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const play = useRef<((to:string, done:()=>void)=>void)|null>(null);
  const chain = useRef<HTMLButtonElement>(null);
  const desktop = useRef<HTMLElement>(null);
  const captureDesktop = useRef<(() => void)|null>(null);
  const [computerOn,setComputerOn] = useState(false);
  const [preloadingDesktop,setPreloadingDesktop] = useState(false);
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
      setComputerOn(true);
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
    setPreloadingDesktop(false);
    if (destination.current !== "music") setMusicOrigin("desk");
    generation.current += 1;
    if (expected === "shutdown-to-keyboard") {
      move("return-keyboard-moving", "desk");
      return;
    }
    if (destination.current === "desk") { resetDesk(); return; }
    if (destination.current === "desktop" && !computerOn) {
      powerTransition.current = true;
      setView("starting");
      return;
    }
    if (destination.current === "desktop" || destination.current === "results") setComputerOn(true);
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
    if(target==="paper") setReply(false);
    if(target==="desktop") void import("./mac-desktop");
    if(target==="keyboard") void import("./typing-game");
    if(target==="results") void import("./typing-results");
    destination.current = target;
    activeMotion.current = motion;
    const id = ++generation.current;

    const begin = () => {
      if (generation.current!==id) return;
      setExpanded(false);
      // Resume the existing session behind the CRT preview while travelling.
      // Cold boots and trips to the results screen keep their own timing.
      setPreloadingDesktop(computerOn && target==="desktop");
      setView(motion);
      const pose = motion === "shutdown-to-keyboard" ? "keyboard" : target === "desktop" || target === "results" ? "monitor" : target;
      play.current?.(pose, () => { if (generation.current === id) finish(motion); });
      resetParallax();
    };
    if (view==="desktop") captureDesktop.current?.();
    // Crossfade in place. Hide the desktop before the camera starts so
    // only the WebGL canvas moves, with no second layer chasing the glass.
    if (view==="desktop" && desktop.current && !expanded && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const fade = desktop.current.animate([{opacity:1},{opacity:0}],{duration:160,easing:"ease-in-out",fill:"forwards"});
      if (fade?.finished) {
        void fade.finished.then(() => {
          begin();
          requestAnimationFrame(()=>fade.cancel());
        },begin);
        return;
      }
    }
    begin();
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
    if ((view !== "desk" && view !== "drawer" && view !== "music") || activeMotion.current || powerTransition.current) return;
    if (view==="music" && (musicOrigin==="desktop" || musicOrigin==="results")) {
      move("moving",musicOrigin);
      return;
    }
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
    powerTransition.current = false;
    resetParallax();
    setView("desk"); setExpanded(false);
    if (!computerOn) setResult(null);
    requestAnimationFrame(() => (returnTarget.current === "keyboard" ? keyboardButton : enterButton).current?.focus());
  }
  function shutDown() {
    if ((view !== "desktop" && view !== "results") || activeMotion.current || powerTransition.current) return;
    clearTimeout(timeout.current);
    generation.current += 1;
    setComputerOn(false);
    powerTransition.current = true;
    setView("shutting-down");
    timeout.current = setTimeout(() => {
      returnTarget.current = entryPath.current;
      powerTransition.current = false;
      setExpanded(false);
      setView("powered-off");
    }, COMPUTER_SHUTDOWN_DELAY);
  }
  function togglePower() {
    if (activeMotion.current || powerTransition.current) return;
    if (view==="powered-off") {
      powerTransition.current = true;
      setView("starting");
    } else if (view==="desktop" || view==="results") {
      shutDown();
    } else if (view==="desk" || view==="drawer") {
      if (!computerOn) enter();
      else {
        setComputerOn(false);
        setResult(null);
      }
    }
  }
  function restartComputer() {
    if (view !== "desktop" || powerTransition.current || activeMotion.current) return;
    clearTimeout(timeout.current);
    generation.current += 1;
    setComputerOn(false);
    powerTransition.current = true;
    setExpanded(false);
    setView("starting");
  }
  function focusMusic() {
    if (activeMotion.current || !(monitorView || view==="desk" || view==="keyboard" || view==="drawer")) return;
    // Moving cancels any pending shutdown timer or startup effect.
    powerTransition.current = false;
    setMusicOrigin(view);
    move("music-moving","music");
  }
  function leave() {
    if (activeMotion.current) return;
    if (view==="powered-off" || view==="starting" || view==="shutting-down") {
      powerTransition.current = false;
      move(entryPath.current==="keyboard" ? "shutdown-to-keyboard" : "return-moving","desk");
      return;
    }
    if(view==="cup" || view==="paper") move("return-moving",stationeryOrigin);
    else if ((view==="music" && musicOrigin==="drawer") || (view === "mirror" && mirrorOrigin === "drawer")) move("return-moving","drawer");
    else if (view !== "desk") move("return-moving", "desk");
  }
  const [dark, setDark] = useState(false);
  const monitorInRoom=preloadingDesktop || view==="return-moving" || view==="retry-moving" || view==="music-moving";
  const monitorView = view==="powered-off" || view === "desktop" || view === "results" || view === "starting" || view === "shutting-down";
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
        <LiveRoom clothURL={clothURL} caret={caret} cupFocused={view==="cup"} focusCup={()=>{
          if ((view==="desk" || view==="drawer") && !activeMotion.current) {
            setStationeryOrigin(view);
            move("cup-moving","cup");
          }
        }} focusPaper={()=>{
          if ((view==="desk" || view==="drawer" || view==="cup") && !activeMotion.current) {
            if(view!=="cup") setStationeryOrigin(view);
            move("paper-moving","paper");
          }
        }} captureDesktop={captureDesktop} computerOn={computerOn} togglePower={togglePower} focusMusic={focusMusic} focusMirror={() => {
          if ((view==="desk" || view==="drawer") && !dark && !activeMotion.current) {
            setMirrorOrigin(view);
            move("mirror-moving","mirror");
          }
        }} noteStart={noteStart} focusDrawer={() => { if (view === "desk" && !activeMotion.current) move("drawer-moving", "drawer"); }} pressedKeys={pressedKeys} motion={roomMotion} monitor={enterButton} keyboard={keyboardButton} chain={chain} pullDistance={pullDistance} play={play} dark={dark} />
        {view === "mirror" && <button className="desk-back mirror-back" onClick={leave} aria-label={mirrorOrigin==="drawer" ? "Back to the drawer" : "Back to the desk"}>
          <LedArrow label="Back"/>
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
            {view==="desk" && <svg className="monitor-hand led-arrow" viewBox="0 0 66 84" aria-hidden="true">
              <path d={handPixels}/>
            </svg>}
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
        {computerOn && <Activity mode={view==="desktop" || monitorInRoom ? "visible" : "hidden"}>
          <section className="screen-interface" aria-label="Computer desktop" ref={desktop} inert={view!=="desktop"}>
            <MacDesktop preloading={view!=="desktop"} wallpaper={wallpaper} onWallpaper={setWallpaper} onOpenGame={enterKeyboard} onShutdown={shutDown} onRestart={restartComputer} onLastResult={result ? () => setView("results") : undefined}>
              <ComputerShutdownButton onShutdown={shutDown} />
              <button aria-label={expanded ? "Fit to monitor" : "Expand screen"} aria-pressed={expanded} onClick={() => { resetParallax(); setExpanded(!expanded); }}>⤢</button>
              <DesktopClock />
            </MacDesktop>
          </section>
        </Activity>}
        {view === "keyboard" && <TypingGame noteStart={noteStart} startOnArrival={startOnArrival} monitor={enterButton} pressedKeys={pressedKeys} onComplete={completeRound} onComputer={openComputer} />}
        {view === "results" && result && <TypingResults result={result} onRetry={retryRound} onComputer={openComputer} onShutdown={shutDown} />}
        </div>
      </div>
      <Activity mode={view==="paper" ? "visible" : "hidden"}>
        <ContactPaper reply={reply} setReply={setReply} caret={caret} directMail={directMail}/>
      </Activity>
      {(monitorView || view==="cup" || view==="paper" || view==="music" || view==="drawer" || view==="keyboard") &&
        <nav className={monitorView ? "monitor-actions" : view==="music" || view==="cup" || view==="paper" ? "room-actions" : "entrance-controls"} aria-label="Room navigation">
          {monitorView && <button className="desk-back music-arrow" aria-label="Music" onClick={focusMusic}>
            <LedArrow label="Music"/>
          </button>}
          {view==="music" && <button className="desk-back monitor-arrow" aria-label="Monitor" onClick={enter}>
            <LedArrow label="Monitor"/>
          </button>}
          <button className="desk-back" aria-label={view==="drawer" || view==="keyboard" ? "Back to the desk" : "Back"} onClick={leave}>
            <LedArrow label="Back"/>
          </button>
        </nav>}
    </main>
  );
}
