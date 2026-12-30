"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Bounds = { x: number; y: number; width: number; height: number };
type Drag = { pointer: number; mode: "move" | "resize"; clientX: number; clientY: number; bounds: Bounds; parent: DOMRect };

export function MacWindow({ title, active, index, shape = "normal", minimized = false, onClose, onFocus, onMinimize, children }: {
  title: string; active: boolean; index: number; shape?: "normal" | "square" | "small" | "calculator"; minimized?: boolean; onClose: () => void; onFocus: () => void; onMinimize: () => void; children: ReactNode;
}) {
  const [bounds, setBounds] = useState<Bounds>(() => shape === "calculator" ? { x: .36, y: .08, width: .36, height: .77 } : shape === "small" ? { x: .26, y: .15, width: .57, height: .60 } : shape === "square" ? { x: .23, y: .07, width: .58, height: .83 } : { x: .15, y: .10, width: .77, height: .82 });
  const [zoomed, setZoomed] = useState(false);
  const root = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);
  useEffect(() => {
    if (!active || minimized || root.current?.contains(document.activeElement)) return;
    const input = root.current?.querySelector<HTMLTextAreaElement>("textarea");
    (input ?? root.current)?.focus({ preventScroll: true });
  }, [active, minimized]);
  const frame = zoomed ? { x: .075, y: .02, width: .91, height: .96 } : bounds;
  const begin = (event: React.PointerEvent<HTMLElement>, mode: "move" | "resize") => {
    if (event.button !== 0 || zoomed || (mode === "move" && (event.target as Element).closest("button"))) return;
    const parent = root.current?.parentElement?.getBoundingClientRect();
    if (!parent) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, mode, clientX: event.clientX, clientY: event.clientY, bounds, parent };
  };
  const move = (event: React.PointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (!start || start.pointer !== event.pointerId) return;
    const dx = (event.clientX-start.clientX)/start.parent.width;
    const dy = (event.clientY-start.clientY)/start.parent.height;
    if (start.mode === "move") setBounds({ ...start.bounds, x: Math.max(.07, Math.min(1-start.bounds.width, start.bounds.x+dx)), y: Math.max(0, Math.min(1-start.bounds.height, start.bounds.y+dy)) });
    else setBounds({ ...start.bounds, width: Math.max(.30, Math.min(1-start.bounds.x, start.bounds.width+dx)), height: Math.max(.30, Math.min(1-start.bounds.y, start.bounds.height+dy)) });
  };
  const end = () => { drag.current = null; };
  return <section ref={root} role="dialog" aria-label={title} tabIndex={-1} className={`mac-window${active ? " is-active" : ""}`} hidden={minimized} onPointerDownCapture={onFocus} style={{ left: `${frame.x*100}%`, top: `${frame.y*100}%`, width: `${frame.width*100}%`, height: `${frame.height*100}%`, zIndex: 10+index }}>
    <header className="mac-titlebar" onPointerDown={event => begin(event, "move")} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onDoubleClick={event => { if (!(event.target as Element).closest("button")) setZoomed(value => !value); }}>
      <button className="mac-close-box" onClick={onClose} aria-label={`Close ${title}`}>×</button>
      <span>{title}</span>
      <button className="mac-collapse-box" onClick={onMinimize} aria-label={`Minimize ${title}`}>−</button>
      <button className="mac-zoom-box" onClick={() => { setZoomed(value => !value); }} aria-label={`${zoomed ? "Restore size of" : "Zoom"} ${title}`} />
    </header>
    <div className="mac-window-body">{children}</div><footer className="mac-window-footer"><span>{title}</span><button className="mac-resize-grip" aria-label={`Resize ${title}`} onPointerDown={event => begin(event, "resize")} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onKeyDown={event => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      setZoomed(false);
      setBounds(previous => ({ ...previous, width: Math.max(.30, Math.min(1-previous.x, previous.width+(event.key === "ArrowRight" ? .025 : event.key === "ArrowLeft" ? -.025 : 0))), height: Math.max(.30, Math.min(1-previous.y, previous.height+(event.key === "ArrowDown" ? .025 : event.key === "ArrowUp" ? -.025 : 0))) }));
    }} /></footer>
  </section>;
}
