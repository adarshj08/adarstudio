import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const loadPackage = createRequire(import.meta.url);
const folder = path.dirname(fileURLToPath(import.meta.url));

// Run the actual entrance component's event handlers/effects with a controlled
// clock and inert video elements. Child UI/GPU components are not mounted.
export function createWorkspaceHarness({ reducedMotion = false, desktop = false, windowOnly = false, editorOnly = false, initialStorage = {} } = {}) {
  const saved = new Map();
  const install = (name, value) => {
    saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  let now = 0, timerId = 0, cursor = 0;
  const timers = new Map(), slots = [], effects = [], nodesByRef = new Map();
  const plays = [], actions = [], events = [];
  const storage = new Map(Object.entries(initialStorage));
  let wallpaper = "mountain-cycle", editorValue = "", editorFilename = "untitled.txt";
  const editorTextareaRef = {current:null};
  const schedule = (callback, delay = 0) => { const id = ++timerId; timers.set(id, { callback, at: now + delay }); return id; };
  const clear = id => timers.delete(id);
  install("setTimeout", schedule);
  install("clearTimeout", clear);
  install("window", { setTimeout: schedule, clearTimeout: clear, matchMedia: () => ({ matches: reducedMotion }), localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, dispatchEvent: event => { events.push(event); return true; }, Image: class { src = ""; } });
  install("document", { addEventListener() {}, removeEventListener() {} });
  install("requestAnimationFrame", callback => { callback(now); return 1; });
  install("getComputedStyle", () => ({ transform: "none" }));
  const hooks = {
    ...loadPackage("react"),
    useState(initial) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === "function" ? initial() : initial };
      return [slots[index].value, next => { slots[index].value = typeof next === "function" ? next(slots[index].value) : next; }];
    },
    useRef(initial) { const index = cursor++; slots[index] ??= { current: initial }; return slots[index]; },
    useEffect(callback, deps) {
      const index = cursor++;
      const old = slots[index];
      if (!old || !deps || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
        effects.push(() => { old?.cleanup?.(); slots[index].cleanup = callback(); });
      }
      slots[index] = { deps, cleanup: old?.cleanup };
    },
  };
  const modules = new Map();
  function loadSource(file) {
    if (file.endsWith(".json")) return JSON.parse(readFileSync(file, "utf8"));
    if (modules.has(file)) return modules.get(file).exports;
    const sourceModule = { exports: {} };
    modules.set(file, sourceModule);
    const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const dependency = name => {
      if (name === "react") return hooks;
      if (name === "./keyboard-key-surface") return { preloadKeyboardDeltas: async () => new Map(), KeyboardKeySurface() { return null; } };
      if (!name.startsWith(".")) return loadPackage(name);
      const base = path.resolve(path.dirname(file), name);
      const resolved = [base, base + ".ts", base + ".tsx"].find(existsSync);
      if (!resolved) throw new Error("Missing dependency: " + name);
      return loadSource(resolved);
    };
    new Function("module", "exports", "require", code)(sourceModule, sourceModule.exports, dependency);
    return sourceModule.exports;
  }
  const { WorkspaceEntrance } = loadSource(path.join(folder, "workspace-entrance.tsx"));
  const { TerminalTextEditor } = loadSource(path.join(folder, "terminal-text-editor.tsx"));
  const { MacWindow } = loadSource(path.join(folder, "mac-window.tsx"));
  const { MacDesktop } = loadSource(path.join(folder, "mac-desktop.tsx"));
  const react = loadPackage("react");
  const desktopProps = () => ({ wallpaper, onWallpaper: value => { wallpaper = value; }, onOpenGame: () => actions.push("game"), onShutdown: () => actions.push("shutdown"), onRestart: () => actions.push("restart"),
    children: [react.createElement("button", {key:"power", "aria-label":"Shut down computer"}), react.createElement("button", {key:"expand", "aria-label":"Expand screen"}), react.createElement("time", {key:"clock"}, "12:00 p.m.")],
  });
  let tree, arrival;
  const flatten = element => {
    if (Array.isArray(element)) return element.flatMap(flatten);
    if (!element || typeof element !== "object" || !element.props) return [];
    return [element, ...flatten(element.props.children)];
  };
  const render = () => {
    cursor = 0;
    tree = editorOnly ? TerminalTextEditor({value:editorValue,filename:editorFilename,status:"",textareaRef:editorTextareaRef,onChange:value=>{editorValue=value;},onFilename:value=>{editorFilename=value;},onSave:name=>actions.push({type:"save",name:name??editorFilename,content:editorValue}),onClose:()=>actions.push("close"),onCopy(){},onSelection(){}}) : windowOnly ? MacWindow({title:"Test Window",active:true,index:0,onClose:()=>actions.push("close"),onFocus:()=>actions.push("focus"),onMinimize:()=>actions.push("minimize"),children:"Window content"}) : desktop ? MacDesktop(desktopProps()) : WorkspaceEntrance();
    for (const node of flatten(tree)) {
      if (node.type.name === "LiveRoom") {
        node.props.play.current = (pose, done) => {
          if (reducedMotion) return done();
          plays.push(pose);
          arrival = done;
        };
      }
      const ref = node.props.ref;
      if (typeof node.type !== "string" || !ref || typeof ref !== "object") continue;
      if (!nodesByRef.has(ref)) nodesByRef.set(ref, {
        parentElement: { getBoundingClientRect: () => ({width:1000,height:700}) },
        style: { setProperty() {} }, focus() { document.activeElement = this; }, select() { this.selectionStart = 0; this.selectionEnd = String(node.props.value ?? "").length; }, setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }, querySelector() { return null; }, contains() { return false; }, pause() {},
        play() { plays.push(node.props.src); return Promise.resolve(); },
        getAnimations() { return []; }, animate() {}, currentTime: 0, duration: 1.5,
      });
      ref.current = nodesByRef.get(ref);
    }
    while (effects.length) effects.shift()();
    return tree;
  };
  const find = predicate => {
    const node = flatten(tree).find(predicate);
    assert.ok(node, "Expected workspace control is missing");
    return node;
  };
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); render(); };
  const advance = async milliseconds => {
    const until = now + milliseconds;
    while (true) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= until).sort((a,b) => a[1].at-b[1].at)[0];
      if (!next) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].callback();
      render();
    }
    now = until;
    await flush();
  };
  const click = label => { find(node => node.type === "button" && node.props["aria-label"] === label).props.onClick(); render(); };
  const end = async pose => {
    assert.equal(plays.at(-1), pose);
    const done = arrival;
    arrival = undefined;
    done();
    render();
    await flush();
  };
  const shutDown = () => { find(node => node.type.name === "ComputerShutdownButton").props.onShutdown(); render(); };
  render();
  return {
    plays, actions, events, storage, advance, flush, click, end, shutDown, find, render,
    all: predicate => flatten(tree).filter(predicate),
    text: element => {
      const read = value => typeof value === "string" || typeof value === "number" ? String(value) : Array.isArray(value) ? value.map(read).join("") : value?.props ? read(value.props.children) : "";
      return read(element);
    },
    view: () => tree.props.className.split(" ")[1],
    dispose() {
      slots.forEach(slot => slot.cleanup?.());
      saved.forEach((descriptor, name) => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
    },
  };
}
