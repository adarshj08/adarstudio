"use client";

import { useRef, useState, type RefObject } from "react";
import { editorCommand } from "./text-documents";

type Props = {
  value: string; filename: string; status: string; textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void; onFilename: (name: string) => void; onSave: (name?: string) => void; onClose: () => void;
  onSelection: (start: number, end: number) => void; onCopy: (value: string) => void;
};
export function TerminalTextEditor({ value, filename, status, textareaRef, onChange, onFilename, onSave, onClose, onSelection, onCopy }: Props) {
  const [command, setCommand] = useState("");
  const [help, setHelp] = useState("");
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const commandInput = useRef<HTMLInputElement>(null);
  const gutter = useRef<HTMLPreElement>(null);
  const select = (input: HTMLTextAreaElement) => {
    onSelection(input.selectionStart, input.selectionEnd);
    const before = input.value.slice(0, input.selectionStart).split("\n");
    setCursor({ line: before.length, column: before.at(-1)!.length + 1 });
  };
  return <div className="terminal-text-editor" onKeyDown={event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault(); event.stopPropagation(); onSave();
    }
    if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation();
      if (event.target === commandInput.current) { commandInput.current?.blur(); textareaRef.current?.focus(); }
      else commandInput.current?.focus();
    }
  }}>
    <div className="terminal-editor-toolbar"><label>file <input aria-label="Text file name" value={filename} spellCheck={false} onChange={event => onFilename(event.target.value)} /></label><button onClick={() => onSave()}>Save .txt</button></div>
    <div className="terminal-editor-buffer">
      <pre ref={gutter} className="terminal-line-numbers" aria-hidden="true">{Array.from({length:value.split("\n").length}, (_, index) => index+1).join("\n")}</pre>
      <textarea ref={textareaRef} className="terminal-editor-input" aria-label="Text editor content" wrap="off" value={value} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Start typing…" onChange={event => { onChange(event.target.value); select(event.currentTarget); }} onSelect={event => select(event.currentTarget)} onScroll={event => { if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop; }} onCopy={event => onCopy(value.slice(event.currentTarget.selectionStart,event.currentTarget.selectionEnd))} onCut={event => onCopy(value.slice(event.currentTarget.selectionStart,event.currentTarget.selectionEnd))} onPaste={event => onCopy(event.clipboardData.getData("text/plain"))} />
    </div>
    <div className="terminal-editor-status"><span>Ln {cursor.line}, Col {cursor.column}</span><span>UTF-8 · .txt</span><span role="status">{help || status || "Ctrl/⌘S save · Esc command"}</span></div>
    <form className="terminal-editor-command" onSubmit={event => {
      event.preventDefault();
      setHelp("");
      const parsed = editorCommand(command);
      if (parsed.type === "save" || parsed.type === "save-close") { onSave(parsed.name); if (parsed.type === "save-close") onClose(); else textareaRef.current?.focus(); }
      else if (parsed.type === "close") onClose();
      else setHelp(parsed.type === "help" ? ":w filename.txt — save · :wq — save & close · :q — close" : "Unknown editor command. Type :help.");
      setCommand("");
    }}><span aria-hidden="true">:</span><input ref={commandInput} aria-label="Editor command" value={command} onChange={event => { setCommand(event.target.value); setHelp(""); }} placeholder="w filename.txt | q | help" autoComplete="off" spellCheck={false} /><button type="submit">Run</button></form>
  </div>;
}
