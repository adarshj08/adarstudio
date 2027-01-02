"use client";

import { useState, useRef, useEffect, type RefObject, type FormEvent } from "react";
import { LedArrow } from "./led-arrow";
import { letterLines, letterpress, visitor } from "./letter-texture";
import { gmailDraft, recipient, noteInk } from "./contact-note";

type PaperProps={
  directMail:boolean;
  reply:boolean;
  setReply:(reply:boolean)=>void;
  caret:RefObject<{x:number;y:number;layer:HTMLElement}|null>;
};

export function ContactPaper({directMail,caret,reply,setReply}:PaperProps) {
  const [state,setState]=useState<"ready"|"sending"|"sent"|"draft"|"error">("ready");
  const [turn,setTurn]=useState<{from:number;to:number}|null>(null);
  const [receipt,setReceipt]=useState(false);
  const page=!reply ? 0 : receipt ? 2 : 1;
  function turnPage(to:number){
    if(turn || state==="sending" && to!==2) return;
    if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setTurn({from:page,to});
    setReply(to!==0);
    setReceipt(to===2);
  }
  // Only the upper sheet travels. On return it follows the same arc in reverse.
  function sheetProps(index:number){
    const moving=turn && Math.min(turn.from,turn.to)===index;
    return {
      hidden:index!==page && index!==turn?.from,
      inert:!!turn || page!==index,
      "data-slide":moving ? turn.to>turn.from ? "out" : "in" : undefined,
    };
  }
  useEffect(()=>{
    if(!turn) return;
    const timer=setTimeout(()=>setTurn(null),900);
    return ()=>clearTimeout(timer);
  },[turn]);
  const [ink]=useState(noteInk);
  const strokes=useRef<HTMLSpanElement>(null);
  const message=useRef<HTMLTextAreaElement>(null);
  const mirror=useRef<HTMLSpanElement>(null);
  const mobilePen=useRef<HTMLSpanElement>(null);

  useEffect(()=>{
    const input=message.current,copy=mirror.current,pen=mobilePen.current;
    if(!input || !copy || !pen || page!==1 || turn) return;
    let frame=0,traceFrame=0;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let trace:{index:number;time:number}|null=null;
    function place(){
      if(!input || !copy || !pen) return;
      const active=document.activeElement===input;
      const lines=strokes.current;
      if(!lines) return;
      const bounds=input.getBoundingClientRect();
      const style=getComputedStyle(input);
      copy.style.width=input.clientWidth+"px";
      copy.style.fontFamily=style.fontFamily;
      copy.style.fontWeight=style.fontWeight;
      copy.style.fontSize=style.fontSize;
      copy.style.letterSpacing=style.letterSpacing;
      copy.style.lineHeight=style.lineHeight;
      ink.edit(input.value,input.selectionEnd);
      const text=document.createTextNode(input.value+"\u200b");
      copy.replaceChildren(text);
      const box=copy.getBoundingClientRect();
      const range=document.createRange();
      cancelAnimationFrame(traceFrame);
      lines.replaceChildren();
      let tracing:HTMLElement|undefined;
      for(const {start,end} of ink.ranges()){
        range.setStart(text,start);
        range.setEnd(text,end);
        for(const rect of range.getClientRects()){
          const line=document.createElement("i");
          line.style.left=(rect.left-box.left-input.scrollLeft)+"px";
          line.style.top=(rect.top-box.top+rect.height*.55-input.scrollTop)+"px";
          line.style.width=rect.width+"px";
          lines.appendChild(line);
          if(trace && start<=trace.index && trace.index<end) tracing=line;
        }
      }
      if(!active){
        caret.current=null;
        pen.hidden=true;
        return;
      }
      const index=input.selectionDirection==="backward"?input.selectionStart:input.selectionEnd;
      range.setStart(text,index);
      range.setEnd(text,index+1);
      const first=range.getClientRects()[0];
      if(!first) return;
      const x=first.left-box.left-input.scrollLeft;
      const y=first.top-box.top+first.height*.78-input.scrollTop;
      const layer=input.closest<HTMLElement>(".paper-reply")!;
      function moveTip(x:number,y:number){
        if(!input || !pen) return;
        const visible=y>=0 && y<=input.clientHeight;
        pen.hidden=!visible;
        pen.style.left=x+"px";
        pen.style.top=y+"px";
        caret.current=visible && getComputedStyle(pen).display==="none" ? {x:bounds.left+x,y:bounds.top+y,layer} : null;
      }
      function drawStrike(){
        if(trace && tracing){
          const progress=Math.min(1,(performance.now()-trace.time)/320);
          tracing.style.clipPath="inset(0 "+(100*(1-progress))+"% 0 0)";
          if(progress<1){
            moveTip(tracing.offsetLeft+tracing.offsetWidth*progress,tracing.offsetTop);
            traceFrame=requestAnimationFrame(drawStrike);
            return;
          }
          trace=null;
        }
        moveTip(x,y);
      }
      drawStrike();
    }
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(place);};
    const crossOut=(event:KeyboardEvent|InputEvent)=>{
      if(event.isComposing || !event.cancelable) return;
      if("key" in event ? event.key!=="Backspace" : !["deleteContentBackward","deleteWordBackward"].includes(event.inputType)) return;
      event.preventDefault();
      if("repeat" in event && event.repeat) return;
      ink.edit(input.value,input.selectionEnd);
      const mark=ink.strike(input.selectionStart,input.selectionEnd);
      if(!mark) return;
      trace=reduced.matches?null:{index:mark.start,time:performance.now()};
      const pos=input.selectionEnd;
      input.setSelectionRange(pos,pos);
      input.setCustomValidity(ink.clean()?"":"Please write a note.");
      schedule();
    };
    input.addEventListener("keydown",crossOut);
    input.addEventListener("beforeinput",crossOut);
    const stopTrace=()=>{trace=null;schedule();};
    input.addEventListener("input",stopTrace);
    input.addEventListener("blur",stopTrace);
    const events=["focus","scroll","select","keyup","pointerup","selectionchange"];
    events.forEach(name=>input.addEventListener(name,schedule));
    window.addEventListener("resize",schedule);
    document.fonts.addEventListener("loadingdone",schedule);
    input.closest(".paper-reply")?.addEventListener("animationend",schedule);
    schedule();
    return ()=>{
      cancelAnimationFrame(frame);
      cancelAnimationFrame(traceFrame);
      input.removeEventListener("input",stopTrace);
      input.removeEventListener("blur",stopTrace);
      input.removeEventListener("keydown",crossOut);
      input.removeEventListener("beforeinput",crossOut);
      events.forEach(name=>input.removeEventListener(name,schedule));
      window.removeEventListener("resize",schedule);
      document.fonts.removeEventListener("loadingdone",schedule);
      input.closest(".paper-reply")?.removeEventListener("animationend",schedule);
      caret.current=null;
    };
  },[caret,page,state,ink,turn]);
  const useGmail = !directMail || state==="error" || state==="draft";

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state==="sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (key:string)=>String(data.get(key)??"").trim();
    const name=field("name"),email=field("email"),message=ink.clean();
    if (!name || !message) return;
    if (useGmail) {
      window.open(gmailDraft(name,email,message),"_blank","noopener,noreferrer");
      setState("draft");
      turnPage(2);
      return;
    }
    setState("sending");
    try {
      const response=await fetch("/api/contact",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name,email,message,website:field("website")}),
      });
      if (!response.ok) throw new Error();
      form.reset();
      ink.edit("",0);
      setState("sent");
      turnPage(2);
    } catch { setState("error"); }
  }

  const action=state==="sending" ? "Sending…" : useGmail ? "Open in Gmail" : "Send note";
  return <section className="contact-paper" data-letterpress={letterpress} aria-label="A note for Adarsh" data-page={page}
    onAnimationEnd={event=>{if(event.animationName==="sheet-lift") setTurn(null);}}>
    <article className="paper-letter" {...sheetProps(0)}>
      <svg className="paper-visitor" aria-hidden="true" viewBox="0 0 13 10">
        <path fill="currentColor" fillRule="evenodd" d={visitor}/>
      </svg>
      <p className="paper-hello">Hello there,</p>
      <h2>I’m <a className="paper-social" href="https://x.com/Adarshj08" target="_blank" rel="noopener noreferrer" aria-label="Adarsh Jha on X">Adarsh Jha<span aria-hidden="true">
        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 2h6.3l5.2 7.1L19.7 2H22l-7.5 8.5L22.6 22h-6.3l-5.7-7.9L3.7 22H1.3l8.2-9.3Zm3.3 1.7 11.9 16.6h2.2L7.5 3.7Z" fillRule="evenodd"/></svg>
      </span></a></h2>
      <div className="paper-copy">
        <p>{letterLines[0]} {letterLines[1]}</p>
        <p>{letterLines[2]}</p>
      </div>
      <button className="email-ink" type="button" aria-label="Email me" onClick={()=>turnPage(1)}>Email me</button>
    </article>
    <div className="paper-reply" {...sheetProps(1)}>
      <form onSubmit={submit} aria-busy={state==="sending"}>
        <header><h2>Dear Adarsh,</h2>
          <button className="read-ink" type="button" aria-label="Read note" disabled={state==="sending"} onClick={()=>turnPage(0)}>← Read note</button>
        </header>
        <div className="paper-byline">
          <label>Your name<input name="name" autoComplete="name" required maxLength={70} pattern=".*\S.*"/></label>
          <label>Your email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        </div>
        <input type="hidden" name="website" defaultValue=""/>
        <label className="paper-message">Your note
          <span className="writing-line">
          <textarea ref={message} name="message" required maxLength={1200} rows={5} onInput={e=>{
            const input=e.currentTarget;
            ink.edit(input.value,input.selectionEnd);
            input.setCustomValidity(ink.clean() ? "" : "Please write a note.");
          }}/>
          <span ref={mirror} className="caret-copy" aria-hidden="true"/>
          <span ref={strokes} className="ink-strokes" aria-hidden="true"/>
          <span ref={mobilePen} className="mobile-pen" hidden aria-hidden="true"/>
          </span>
        </label>
        <footer>
          <small className="paper-status" role="status">{state==="error" ? "Delivery failed. Try Gmail instead." :
            state==="draft" ? "Finish sending your note in Gmail." : recipient}</small>
          <button className="send-ink" disabled={state==="sending"} aria-label={action}>
            {action}
          </button>
        </footer>
      </form>
    </div>
    <div className="paper-thanks" {...sheetProps(2)}>
      <p role="status">{state==="sent" ? "Your note is on its way. Thank you!" : "Your draft is ready. Press Send in Gmail to finish."}</p>
      <button className="desk-back" aria-label={state==="sent"?"Write another":"Edit note"} onClick={()=>{
        if(state==="sent") setState("ready");
        turnPage(1);
      }}>
        <LedArrow left label={state==="sent"?"Write another":"Edit note"}/>
      </button>
    </div>
  </section>;
}
