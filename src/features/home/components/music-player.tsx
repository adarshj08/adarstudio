"use client";
import { useRef, type PointerEvent, type RefObject } from "react";
import { wheelSeconds, type MusicTransport } from "./music-transport";

const parts = {
  Play_Pause:"Play or pause", Rewind:"Rewind 10 seconds", Forward:"Next song",
  Volume_Up:"Increase volume", Volume_Down:"Decrease volume",
  Jog_Wheel:"Turn to seek", Volume_Knob:"Drag to adjust volume", Display:"Next song on display",
};
type Drag = {id:number;part:string;x:number;y:number;angle:number;volume:number};

export function MusicPlayer({button,controls,transport,focusMusic}:{
  button:RefObject<HTMLButtonElement|null>;
  controls:RefObject<HTMLDivElement|null>;
  transport:RefObject<MusicTransport|null>;
  focusMusic:()=>void;
}) {
  const drag = useRef<Drag|null>(null);
  function angle(e:PointerEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX-rect.left-rect.width/2, y = e.clientY-rect.top-rect.height/2;
    return Math.hypot(x,y)<5 ? NaN : Math.atan2(y,x);
  }
  function down(e:PointerEvent<HTMLButtonElement>,part:string) {
    const deck = transport.current;
    if (!deck || e.button!==0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {id:e.pointerId,part,x:e.clientX,y:e.clientY,angle:angle(e),volume:deck.volume};
    deck.press(part);
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const d = drag.current, deck = transport.current;
    if (!d || e.pointerId!==d.id || !deck) return;
    if (d.part==="Jog_Wheel") {
      const next = angle(e);
      if (Number.isFinite(next+d.angle)) deck.seek(wheelSeconds(d.angle,next));
      d.angle = next;
    }
    if (d.part==="Volume_Knob") deck.setVolume(d.volume+(e.clientX-d.x+d.y-e.clientY)*.5);
  }
  function up(e:PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id!==e.pointerId) return;
    drag.current = null;
    transport.current?.release();
  }
  return <>
    <button ref={button} className="music-hotspot monitor-hotspot" aria-label="music" onClick={focusMusic}>
      <span>music</span>
    </button>
    <div ref={controls} className="deck-controls" role="group" aria-label="Music player">
      {Object.entries(parts).map(([part,label])=><button key={part} data-part={part} aria-label={label}
        onPointerDown={e=>down(e,part)} onPointerMove={move} onPointerUp={up}
        onLostPointerCapture={up} onPointerCancel={up}
        onClick={e=>{
          const deck = transport.current;
          if (!deck) return;
          if (!e.detail) deck.press(part,performance.now()+120);
          deck.command(part);
        }}
        onKeyDown={e=>{
          const deck = transport.current;
          if (!deck || !e.key.startsWith("Arrow")) return;
          const step = e.key==="ArrowRight" || e.key==="ArrowUp" ? 1 : -1;
          if (part==="Jog_Wheel") deck.seek(step);
          else if (part==="Volume_Knob") deck.setVolume(deck.volume+step);
          else if (part==="Display") deck.track(step);
          else return;
          e.preventDefault();
        }} />)}
    </div>
  </>;
}
