"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { TerminalTextEditor } from "./terminal-text-editor";
import { saveTextDocument, type TextDocument } from "./text-documents";
import { MacWindow } from "./mac-window";
import { PhotoFolder } from "./photo-folder";
import { LakeWallpaper } from "./lake-wallpaper";
import { BlueWhiteWallpaper } from "./blue-white-wallpaper";
import { WinterWallpaper } from "./winter-wallpaper";
import { RainWallpaper } from "./rain-wallpaper";
import { MountainWallpaper } from "./mountain-wallpaper";
import { calculatorKey, initialCalculator, updateMacFolders, type MacFolder } from "./mac-desktop-model";

type Kind = "applications" | "games" | "photo" | "disk" | "folder" | "trash" | "editor" | "calculator" | "settings" | "wallpapers" | "about";
type WindowState = { id: string; kind: Kind; title: string; folderId?: string; minimized?: boolean };
type MenuItem = { label: string; command?: string; disabled?: boolean; shortcut?: string };
const titles: Record<Kind, string> = { applications: "Applications", games: "Games", photo: "Photo", disk: "Disk", folder: "Folder", trash: "Trash", editor: "Text Editor", calculator: "Calculator", settings: "Control Panels", wallpapers: "Wallpapers", about: "About This Computer" };
const backgrounds = [{ id: "psychedelic-rain", name: "Psychedelic rain" }, { id: "dusk-lake", name: "Dusk lake" }, { id: "blue-white", name: "Blue & white" }, { id: "winter-forest", name: "Winter forest lake" }, { id: "mountain-cycle", name: "Mountain day & night" }];
function stored(key: string, fallback: string) { try { return typeof window === "undefined" ? fallback : window.localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function storedFolders(): MacFolder[] {
  try { const value = JSON.parse(stored("mac.folders", "[]")); return Array.isArray(value) ? value.filter(item => typeof item?.id === "string" && typeof item?.name === "string" && typeof item?.trashed === "boolean") : []; } catch { return []; }
}
function storedNumber(key: string, fallback: number, min: number, max: number) { const value = Number(stored(key, String(fallback))); return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback; }

export function MacIcon({ kind }: { kind: "folder" | "disk" | "trash" | "editor" | "calculator" | "game" | "wallpaper" | "system" }) {
  if (kind === "system") return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z" /></svg>;
  return <svg viewBox="0 0 32 32" fill="#fafafa" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="miter" aria-hidden="true">
    {kind === "folder" && <><path d="M2 9V6h11l3 3h14v20H2Z" /><path d="M2 11h28M4 13v13h24" fill="none" /></>}
    {kind === "disk" && <><path d="M5 3h22v26H5Z" /><path d="M5 20h22M8 23h10M22 23h2M8 6h16v11H8Z" /><path d="M9 26h14" /></>}
    {kind === "trash" && <><path d="m7 10 2 19h14l2-19M5 7h22v3H5ZM12 4h8v3h-8Z" /><path d="m11 13 1 13m4-13v13m5-13-1 13M9 17h14M10 22h12" fill="none" /></>}
    {kind === "editor" && <><path d="M7 2h14l6 6v22H7Z" /><path d="M21 2v7h6M11 13h12M11 17h12M11 21h10M11 25h8" /></>}
    {kind === "calculator" && <><path d="M6 2h20v28H6Z" /><path d="M9 5h14v6H9ZM10 15h2v2h-2Zm5 0h2v2h-2Zm5 0h2v2h-2ZM10 21h2v2h-2Zm5 0h2v2h-2Zm5 0h2v5h-2Z" /></>}
    {kind === "game" && <><path d="M2 9h28v17H2Z" /><path d="M5 13h3m2 0h3m2 0h3m2 0h3m2 0h2M5 17h3m2 0h3m2 0h3m2 0h3m2 0h2M8 22h16" /></>}
    {kind === "wallpaper" && <><path d="M3 4h26v24H3Z" /><path d="m4 23 8-11 7 9 5-6 5 8" /><circle cx="22" cy="10" r="3" /></>}
  </svg>;
}

export function MacDesktop({ children, preloading = false, wallpaper, onWallpaper, onOpenGame, onShutdown, onRestart, onLastResult }: {
  children: ReactNode; preloading?: boolean; wallpaper: string; onWallpaper: (id: string) => void; onOpenGame: () => void; onShutdown: () => void; onRestart: () => void; onLastResult?: () => void;
}) {
  const [power, expand, clock] = Children.toArray(children);
  const [windows, setWindows] = useState<WindowState[]>([]);
  const [menu, setMenu] = useState<string | null>(null);
  const [folders, setFolders] = useState<MacFolder[]>(storedFolders);
  const [selected, setSelected] = useState<string | null>(null);
  const [rename, setRename] = useState<{ id: string; value: string } | null>(null);
  const [notes, setNotes] = useState(() => stored("mac.notes", ""));
  const [textDocuments, setTextDocuments] = useState<TextDocument[]>(() => {
    try { const value = JSON.parse(stored("desktop.textDocuments", "[]")); return Array.isArray(value) ? value.filter(item => typeof item?.id === "string" && typeof item?.name === "string" && typeof item?.content === "string" && typeof item?.trashed === "boolean") : []; } catch { return []; }
  });
  const [editorDocumentId, setEditorDocumentId] = useState<string | null>(null);
  const [editorFilename, setEditorFilename] = useState(() => stored("desktop.editorFilename", "untitled.txt"));
  const [editorStatus, setEditorStatus] = useState("");
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [calculator, setCalculator] = useState(initialCalculator);
  const [brightness, setBrightness] = useState(() => storedNumber("mac.brightness", 100, 65, 115));
  const [volume, setVolume] = useState(() => storedNumber("mac.volume", 50, 0, 100));
  const [viewMode, setViewMode] = useState<"icons" | "list">("icons");
  const [sleeping, setSleeping] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const [clipboard, setClipboard] = useState("");
  const [noteHistory, setNoteHistory] = useState<string[]>([]);
  const menuButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const active = windows.filter(item => !item.minimized).at(-1);
  const selectedFolder = folders.find(folder => `folder:${folder.id}` === selected);
  const selectedDocument = textDocuments.find(document => `text:${document.id}` === selected);
  const trashed = folders.filter(folder => folder.trashed);
  const trashedDocuments = textDocuments.filter(document => document.trashed);
  const trashCount = trashed.length + trashedDocuments.length;
  useEffect(() => {
    if (!preloading) menuButtons.current.system?.focus({ preventScroll: true });
  }, [preloading]);

  useEffect(() => { try { window.localStorage.setItem("mac.folders", JSON.stringify(folders)); } catch {} }, [folders]);
  useEffect(() => { try { window.localStorage.setItem("mac.notes", notes); } catch {} }, [notes]);
  useEffect(() => { try { window.localStorage.setItem("desktop.textDocuments", JSON.stringify(textDocuments)); } catch {} }, [textDocuments]);
  useEffect(() => { try { window.localStorage.setItem("desktop.editorFilename", editorFilename); } catch {} }, [editorFilename]);
  useEffect(() => { try { window.localStorage.setItem("mac.brightness", String(brightness)); } catch {} }, [brightness]);
  useEffect(() => {
    try { window.localStorage.setItem("mac.volume", String(volume)); } catch {}
    window.dispatchEvent(new CustomEvent("workspace-volume", { detail: volume / 100 }));
  }, [volume]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => { if (event.target instanceof Element && !event.target.closest(".mac-menu-control")) setMenu(null); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  const focusWindow = (id: string) => setWindows(previous => {
    if (previous.at(-1)?.id === id && !previous.at(-1)?.minimized) return previous;
    return [...previous.filter(item => item.id !== id), ...previous.filter(item => item.id === id).map(item => ({ ...item, minimized: false }))];
  });
  const openWindow = (kind: Kind, folder?: MacFolder) => {
    const id = folder ? `folder:${folder.id}` : kind;
    const title = folder?.name ?? titles[kind];
    setWindows(previous => [...previous.filter(item => item.id !== id), { id, kind, title, folderId: folder?.id }]);
    setMenu(null);
  };
  const closeWindow = (id: string) => {
    setWindows(previous => previous.filter(item => item.id !== id));
    requestAnimationFrame(() => menuButtons.current.system?.focus({ preventScroll: true }));
  };
  const selectAndOpen = (id: string, kind: Kind, folder?: MacFolder) => { setSelected(id); openWindow(kind, folder); };
  const openTextDocument = (document: TextDocument) => {
    setNotes(document.content); setEditorFilename(document.name); setEditorDocumentId(document.id); setEditorStatus(`Opened ${document.name}`); setNoteHistory([]); openWindow("editor");
  };
  const saveEditor = (name?: string) => {
    const saved = saveTextDocument(textDocuments, editorDocumentId, name ?? editorFilename, notes);
    setTextDocuments(saved.documents); setEditorDocumentId(saved.document.id); setEditorFilename(saved.document.name); setEditorStatus(`Saved ${saved.document.name}`);
    setSelected(`text:${saved.document.id}`);
  };
  const minimizeWindow = (id: string) => {
    setWindows(previous => previous.map(item => item.id === id ? { ...item, minimized: true } : item));
    requestAnimationFrame(() => menuButtons.current.system?.focus());
  };
  const emptyTrash = () => {
    setFolders(previous => updateMacFolders(previous, { type: "empty" }));
    setTextDocuments(previous => previous.filter(document => !document.trashed));
  };
  const openSelected = () => {
    if (selectedDocument && !selectedDocument.trashed) openTextDocument(selectedDocument);
    else if (selectedFolder && !selectedFolder.trashed) openWindow("folder", selectedFolder);
    else if (selected === "typetypetype") onOpenGame();
    else openWindow(({ trash: "trash", photo: "photo", games: "games", applications: "applications" } as Record<string, Kind>)[selected ?? ""] ?? "disk");
  };
  const updateNotes = (value: string) => { setNoteHistory(previous => [...previous.slice(-49), notes]); setNotes(value); setEditorStatus(""); };
  const copyNotes = (cut: boolean) => {
    const input = noteInput.current;
    if (!input) return;
    setClipboard(notes.slice(input.selectionStart, input.selectionEnd));
    if (cut) updateNotes(notes.slice(0, input.selectionStart)+notes.slice(input.selectionEnd));
  };
  const pasteNotes = () => {
    const input = noteInput.current;
    if (!input) return;
    const position = input.selectionStart + clipboard.length;
    updateNotes(notes.slice(0, input.selectionStart)+clipboard+notes.slice(input.selectionEnd));
    requestAnimationFrame(() => { input.focus(); input.setSelectionRange(position, position); });
  };
  const trashText = (id: string) => {
    setTextDocuments(previous => previous.map(document => document.id === id ? { ...document, trashed: true } : document));
    if (editorDocumentId === id) closeWindow("editor");
    setSelected(null);
  };
  const dragText = (id: string) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent<HTMLButtonElement>) => {
      event.dataTransfer.setData("application/x-monitor-text", id);
      event.dataTransfer.effectAllowed = "move";
    },
  });
  const moveToTrash = () => {
    if (selectedFolder) {
      setFolders(previous => updateMacFolders(previous, { type: "trash", id: selectedFolder.id }));
      closeWindow(`folder:${selectedFolder.id}`);
    } else if (selectedDocument) {
      setTextDocuments(previous => previous.map(document => document.id === selectedDocument.id ? { ...document, trashed: true } : document));
      if (editorDocumentId === selectedDocument.id) closeWindow("editor");
    }
    setSelected(null);
  };
  const runCommand = (command?: string) => {
    if (["about", "editor", "calculator", "settings", "wallpapers"].includes(command ?? "")) { openWindow(command as Kind); return; }
    switch (command) {
      case "save": saveEditor(); break;
      case "minimize": if (active) minimizeWindow(active.id); break;
      case "open": openSelected(); break;
      case "close": if (active) closeWindow(active.id); break;
      case "rename": if (selectedFolder) setRename({ id: selectedFolder.id, value: selectedFolder.name }); break;
      case "trash": moveToTrash(); break;
      case "undo": { const previous = noteHistory.at(-1); if (previous !== undefined) { setNotes(previous); setNoteHistory(history => history.slice(0,-1)); } break; }
      case "cut": copyNotes(true); break;
      case "copy": copyNotes(false); break;
      case "paste": pasteNotes(); break;
      case "selectAll": noteInput.current?.focus(); noteInput.current?.select(); break;
      case "icons": setViewMode("icons"); break;
      case "list": setViewMode("list"); break;
      case "cleanUp": setTextDocuments(previous => previous.map(document => ({ ...document, trashed: true }))); if (editorDocumentId) closeWindow("editor"); setSelected(null); break;
      case "emptyTrash": emptyTrash(); break;
      case "lastResult": onLastResult?.(); break;
      case "sleep": setSleeping(true); break;
      case "restart": onRestart(); break;
      case "shutdown": onShutdown(); break;
    }
  };
  const menus: Record<string, MenuItem[]> = {
    system: [
      { label: "About This Computer…", command: "about" }, { label: "-" },
      { label: "Text Editor", command: "editor" }, { label: "Calculator", command: "calculator" }, { label: "Control Panels…", command: "settings" },
    ],
    File: [
      { label: "Open", command: "open", disabled: !selected, shortcut: "⌘O" },
      { label: "Save Text File", command: "save", disabled: active?.kind !== "editor", shortcut: "⌘S" },
      { label: "Minimize Window", command: "minimize", disabled: !active },
      { label: "Close Window", command: "close", disabled: !active, shortcut: "⌘W" }, { label: "-" },
      { label: "Rename…", command: "rename", disabled: !selectedFolder || selectedFolder.trashed },
      { label: "Move to Trash", command: "trash", disabled: !(selectedFolder && !selectedFolder.trashed) && !(selectedDocument && !selectedDocument.trashed) },
    ],
    Edit: [
      { label: "Undo", command: "undo", disabled: active?.kind !== "editor" || !noteHistory.length, shortcut: "⌘Z" },
      { label: "-" }, { label: "Cut", command: "cut", disabled: active?.kind !== "editor" || selection.start === selection.end, shortcut: "⌘X" },
      { label: "Copy", command: "copy", disabled: active?.kind !== "editor" || selection.start === selection.end, shortcut: "⌘C" },
      { label: "Paste", command: "paste", disabled: active?.kind !== "editor" || !clipboard, shortcut: "⌘V" },
      { label: "Select All", command: "selectAll", disabled: active?.kind !== "editor", shortcut: "⌘A" },
    ],
    View: [
      { label: `${viewMode === "icons" ? "✓ " : ""}as Icons`, command: "icons" }, { label: `${viewMode === "list" ? "✓ " : ""}as List`, command: "list" },
      { label: "-" }, { label: "Clean Up", command: "cleanUp" }, { label: "Desktop Pictures…", command: "wallpapers" },
    ],
    Special: [
      { label: "Empty Trash", command: "emptyTrash", disabled: !trashCount },
      ...(onLastResult ? [{ label: "Last Typing Result", command: "lastResult" }] : []), { label: "-" },
      { label: "Sleep", command: "sleep" }, { label: "Restart", command: "restart" }, { label: "Shut Down", command: "shutdown" },
    ],
  };
  const fileButton = (id: string, title: string, icon: Parameters<typeof MacIcon>[0]["kind"], action: () => void) => <button key={id} {...(id.startsWith("text:") ? dragText(id.slice(5)) : {})} className={`mac-file${selected === id ? " is-selected" : ""}`} onClick={() => { setSelected(id); action(); }}><MacIcon kind={icon} /><span>{title}</span></button>;
  const folderItems = (items: ReactNode[]) => <div className={`mac-folder-items is-${viewMode}`}>{items}</div>;
  const content = (item: WindowState) => {
    switch (item.kind) {
      case "applications": return <><div className="mac-info-strip">2 folders</div>{folderItems([fileButton("photo", "Photo", "folder", () => openWindow("photo")), fileButton("games", "Games", "folder", () => openWindow("games"))])}</>;
      case "games": return <><div className="mac-info-strip"><button onClick={() => openWindow("applications")}>← Applications</button><span>1 item</span></div>{folderItems([fileButton("typetypetype", "typetypetype", "game", onOpenGame)])}</>;
      case "photo": return <PhotoFolder />;
      case "disk": return <><div className="mac-info-strip">Disk</div>{folderItems([fileButton("applications", "Applications", "folder", () => openWindow("applications")), ...folders.filter(folder => !folder.trashed).map(folder => fileButton(`folder:${folder.id}`, folder.name, "folder", () => openWindow("folder", folder))), ...textDocuments.filter(document => !document.trashed).map(document => fileButton(`text:${document.id}`, document.name, "editor", () => openTextDocument(document)))])}</>;
      case "folder": return <div className="mac-empty-folder"><MacIcon kind="folder" /><p>This folder is empty.</p><small>0 items</small></div>;
      case "trash": return <><div className="mac-info-strip"><span>{trashCount} items</span><button disabled={!trashCount} onClick={emptyTrash}>Empty Trash</button></div>{trashCount ? <div className="mac-trash-list">{trashed.map(folder => <div key={folder.id}><MacIcon kind="folder" /><span>{folder.name}</span><button onClick={() => setFolders(previous => updateMacFolders(previous, { type: "restore", id: folder.id }))}>Put Away</button></div>)}{trashedDocuments.map(document => <div key={document.id}><MacIcon kind="editor" /><span>{document.name}</span><button onClick={() => setTextDocuments(previous => previous.map(item => item.id === document.id ? { ...item, trashed: false } : item))}>Put Away</button></div>)}</div> : <div className="mac-empty-folder"><MacIcon kind="trash" /><p>The Trash is empty.</p></div>}</>;
      case "editor": return <TerminalTextEditor value={notes} filename={editorFilename} status={editorStatus} textareaRef={noteInput} onChange={updateNotes} onFilename={setEditorFilename} onSave={saveEditor} onClose={() => closeWindow("editor")} onCopy={setClipboard} onSelection={(start,end) => setSelection({start,end})} />;
      case "calculator": return <div className="mac-calculator"><output aria-live="polite" aria-label="Calculator display">{calculator.display}</output><div className="mac-calculator-grid">{["C","±","÷","×","7","8","9","−","4","5","6","+","1","2","3","=","0","."].map(key => <button key={key} className={key === "=" ? "mac-calc-equals" : key === "0" ? "mac-calc-zero" : undefined} onClick={() => setCalculator(previous => calculatorKey(previous, key))}>{key}</button>)}</div></div>;
      case "settings": return <div className="mac-control-panels"><label>Screen brightness <output>{brightness}%</output><input type="range" min="65" max="115" value={brightness} onChange={event => setBrightness(Number(event.target.value))} /></label><label>Sound volume <output>{volume}%</output><input type="range" min="0" max="100" value={volume} onChange={event => setVolume(Number(event.target.value))} /></label><label className="mac-checkbox"><input type="checkbox" checked={volume === 0} onChange={event => setVolume(event.target.checked ? 0 : 50)} />Mute sound</label><button onClick={() => openWindow("wallpapers")}>Desktop Pictures…</button></div>;
      case "wallpapers": return <div className="mac-wallpaper-grid">{backgrounds.map(background => <button key={background.id} className="wallpaper-choice" aria-pressed={wallpaper === background.id} onClick={() => onWallpaper(background.id)}><span className={`wallpaper-preview ${background.id === "psychedelic-rain" ? "rain-preview" : background.id === "blue-white" ? "blue-white-preview" : background.id === "winter-forest" ? "winter-preview" : background.id === "mountain-cycle" ? "mountain-preview" : ""}`} aria-hidden="true">{background.id === "dusk-lake" && <LakeWallpaper animated={false} />}</span><span>{background.name}</span><small>{wallpaper === background.id ? "✓ Selected" : "Use picture"}</small></button>)}</div>;
      case "about": return <div className="mac-about"><div className="desktop-system-symbol" aria-hidden="true"><MacIcon kind="system" /></div><h1>Computer</h1><p>A classic desktop.</p><div className="mac-about-items"><button onClick={() => openWindow("applications")}>Applications</button><button onClick={() => openWindow("settings")}>Control Panels</button></div></div>;
    }
  };

  return <div ref={root} className="mac-desktop" style={{
    "--water":process.env.WATER && `url("${process.env.WATER}")`,
    "--winter":process.env.WINTER && `url("${process.env.WINTER}")`,
    "--dawn":process.env.DAWN && `url("${process.env.DAWN}")`,
    "--rain":process.env.RAIN && `url("${process.env.RAIN}")`,
    filter: `brightness(${brightness / 100})` } as React.CSSProperties} onKeyDown={event => {
    if (sleeping) { setSleeping(false); requestAnimationFrame(() => menuButtons.current.system?.focus()); event.preventDefault(); event.stopPropagation(); return; }
    if (rename && event.key === "Tab") {
      const controls = Array.from(root.current?.querySelectorAll<HTMLInputElement | HTMLButtonElement>(".mac-rename-dialog input, .mac-rename-dialog button") ?? []);
      const index = controls.indexOf(document.activeElement as HTMLInputElement);
      event.preventDefault(); controls[(index+(event.shiftKey ? -1 : 1)+controls.length)%controls.length]?.focus();
      return;
    }
    if (event.key === "Escape" && (menu || rename || active)) {
      event.preventDefault(); event.stopPropagation();
      if (menu) { menuButtons.current[menu]?.focus(); setMenu(null); } else if (rename) setRename(null); else if (active) closeWindow(active.id);
      return;
    }
    if (rename && (event.metaKey || event.ctrlKey) && ["w","o","s"].includes(event.key.toLowerCase())) {
      event.preventDefault(); event.stopPropagation(); if (event.key.toLowerCase() === "w") setRename(null); return;
    }
    if ((event.metaKey || event.ctrlKey) && ["w","o","s"].includes(event.key.toLowerCase())) {
      event.preventDefault(); event.stopPropagation();
      if (event.key.toLowerCase() === "s" && active?.kind === "editor") saveEditor(); else if (event.key.toLowerCase() === "w" && active) closeWindow(active.id); else if (event.key.toLowerCase() === "o") openSelected();
    } else if (active?.kind === "calculator" && !(event.target as Element).matches("input, textarea") && !(event.target as HTMLElement).isContentEditable) {
      const key = ({ Enter: "=", "*": "×", "/": "÷", "-": "−" } as Record<string,string>)[event.key] ?? event.key;
      if (/^[0-9.+]$/.test(key) || ["=","×","÷","−"].includes(key)) { event.preventDefault(); event.stopPropagation(); setCalculator(previous => calculatorKey(previous, key)); }
    }
  }}>
    <div className="mac-os-content" inert={sleeping}>
      <div className="os-menubar mac-menubar">
        {power}
        {Object.entries(menus).map(([name, items]) => <div className="mac-menu-control" key={name}>
          <button ref={element => { menuButtons.current[name] = element; }} className={menu === name ? "is-open" : undefined} aria-label={name === "system" ? "System menu" : `${name} menu`} aria-haspopup="menu" aria-expanded={menu === name} onClick={() => setMenu(menu === name ? null : name)} onPointerEnter={() => { if (menu) setMenu(name); }} onKeyDown={event => {
            if (event.key !== "ArrowDown") return;
            event.preventDefault(); setMenu(name);
            requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(".mac-pull-down [role=menuitem]:not(:disabled)")?.focus());
          }}>{name === "system" ? <MacIcon kind="system" /> : name}</button>
          {menu === name && <div role="menu" className="mac-pull-down" aria-label={`${name} menu`} onKeyDown={event => {
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)"));
            const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const index = event.key === "Home" ? 0 : event.key === "End" ? buttons.length-1 : (current+(event.key === "ArrowDown" ? 1 : -1)+buttons.length)%buttons.length;
            buttons[index]?.focus();
          }}>{items.map((item, index) => item.label === "-" ? <hr role="separator" key={index} /> : <button role="menuitem" key={item.label} disabled={item.disabled} onClick={() => { setMenu(null); runCommand(item.command); }}><span>{item.label}</span>{item.shortcut && <small>{item.shortcut}</small>}</button>)}</div>}
        </div>)}
        <strong className="mac-finder-name">Desktop</strong>{expand}{clock}
      </div>
      <div className="desktop-content mac-desktop-area" onPointerDown={event => { if (event.target === event.currentTarget) setSelected(null); }}>
        {wallpaper === "psychedelic-rain" ? <RainWallpaper /> : wallpaper === "mountain-cycle" ? <MountainWallpaper /> : wallpaper === "dusk-lake" ? <LakeWallpaper /> : wallpaper === "winter-forest" ? <WinterWallpaper /> : <BlueWhiteWallpaper />}
        <nav className="desktop-sidebar" aria-label="Computer sidebar">
          <button aria-label="Applications" title="Applications" aria-pressed={active?.kind === "applications"} onClick={() => openWindow("applications")}><MacIcon kind="folder" /></button>
          <button aria-label="Wallpapers" title="Wallpapers" aria-pressed={active?.kind === "wallpapers"} onClick={() => openWindow("wallpapers")}><MacIcon kind="wallpaper" /></button>
          {windows.filter(item => item.minimized).map(item => <button key={item.id} className="sidebar-minimized-app" aria-label={`Restore ${item.title}`} title={`Restore ${item.title}`} onClick={() => focusWindow(item.id)}><MacIcon kind={item.kind === "editor" ? "editor" : item.kind === "calculator" ? "calculator" : item.kind === "wallpapers" ? "wallpaper" : "folder"} /><small>{item.title}</small></button>)}
        </nav>
        <div className="mac-desktop-files">
          <button className={`mac-file${selected === "disk" ? " is-selected" : ""}`} onClick={() => setSelected("disk")} onDoubleClick={() => openWindow("disk")} onKeyDown={event => { if (event.key === "Enter") openWindow("disk"); }} aria-label="Open Disk"><MacIcon kind="disk" /><span>Disk</span></button>
          {folders.filter(folder => !folder.trashed).map(folder => <button key={folder.id} className={`mac-file${selected === `folder:${folder.id}` ? " is-selected" : ""}`} onClick={() => setSelected(`folder:${folder.id}`)} onDoubleClick={() => openWindow("folder", folder)} onKeyDown={event => { if (event.key === "Enter") openWindow("folder", folder); }}><MacIcon kind="folder" /><span>{folder.name}</span></button>)}
          {textDocuments.filter(document => !document.trashed).map(document => <button key={document.id} {...dragText(document.id)} className={`mac-file${selected === `text:${document.id}` ? " is-selected" : ""}`} onClick={() => setSelected(`text:${document.id}`)} onDoubleClick={() => openTextDocument(document)} onKeyDown={event => { if (event.key === "Enter") openTextDocument(document); }} aria-label={`Open ${document.name}`}><MacIcon kind="editor" /><span>{document.name}</span></button>)}
        </div>
        <button className={`mac-file mac-desktop-trash${selected === "trash" ? " is-selected" : ""}`} aria-label="Open Trash" onDragOver={event => { if (Array.from(event.dataTransfer.types).includes("application/x-monitor-text")) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }} onDrop={event => { event.preventDefault(); const id = event.dataTransfer.getData("application/x-monitor-text"); if (textDocuments.some(document => document.id === id && !document.trashed)) trashText(id); }} onClick={() => selectAndOpen("trash", "trash")}><MacIcon kind="trash" /><span>Trash{trashCount ? ` (${trashCount})` : ""}</span></button>
        {windows.map((item, index) => <MacWindow key={item.id} title={item.folderId ? folders.find(folder => folder.id === item.folderId)?.name ?? item.title : item.title} active={active?.id === item.id} minimized={item.minimized} index={index} shape={item.kind === "calculator" ? "calculator" : item.kind === "applications" || item.kind === "games" ? "square" : item.kind === "about" || item.kind === "settings" ? "small" : "normal"} onClose={() => closeWindow(item.id)} onMinimize={() => minimizeWindow(item.id)} onFocus={() => focusWindow(item.id)}>{content(item)}</MacWindow>)}
        {rename && <div className="mac-modal-shield" aria-hidden="true" />}
        {rename && <form className="mac-rename-dialog" role="dialog" aria-modal="true" aria-label="Name folder" onSubmit={event => { event.preventDefault(); setFolders(previous => updateMacFolders(previous, { type: "rename", id: rename.id, name: rename.value })); setRename(null); }}><label>Folder name<input autoFocus value={rename.value} onChange={event => setRename({ ...rename, value: event.target.value })} onFocus={event => event.currentTarget.select()} /></label><div><button type="button" onClick={() => setRename(null)}>Cancel</button><button type="submit">OK</button></div></form>}
      </div>
    </div>
    {sleeping && <button autoFocus className="mac-sleep-screen" aria-label="Wake computer" onClick={() => { setSleeping(false); requestAnimationFrame(() => menuButtons.current.system?.focus()); }}><span className="typing-sr-only">Click or press a key to wake the computer.</span></button>}
  </div>;
}
