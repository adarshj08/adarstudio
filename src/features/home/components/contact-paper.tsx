"use client";

import { useState, useRef, useEffect, type RefObject, type FormEvent } from "react";
import { gmailDraft, recipient, noteInk } from "./contact-note";

type PaperProps={
  directMail:boolean;
  reply:boolean;
  setReply:(reply:boolean)=>void;
  caret:RefObject<{x:number;y:number;layer:HTMLElement}|null>;
};

export function ContactPaper({directMail,caret,reply,setReply}:PaperProps) {
  const [state,setState]=useState<"ready"|"sending"|"sent"|"draft"|"error">("ready");
  const [cycling,setCycling]=useState(false);
  function turnPage(){
    if(cycling) return;
    setCycling(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setReply(!reply);
  }
  const [ink]=useState(noteInk);
  const strokes=useRef<HTMLSpanElement>(null);
  const message=useRef<HTMLTextAreaElement>(null);
  const mirror=useRef<HTMLSpanElement>(null);
  const mobilePen=useRef<HTMLSpanElement>(null);

  useEffect(()=>{
    const input=message.current,copy=mirror.current,pen=mobilePen.current;
    if(!input || !copy || !pen || !reply) return;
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
  },[caret,reply,state,ink]);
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
    } catch { setState("error"); }
  }

  return <section className="contact-paper" aria-label="A note for Adarsh" data-turn={cycling?reply?"forward":"back":undefined}
    onAnimationEnd={event=>{if(event.animationName==="sheet-front") setCycling(false);}}>
    <article className="paper-letter" hidden={reply} inert={reply}>
      <p>Hello there, I’m Adarsh.</p>
      <p>I made this website just to show my creative side. Feel free to explore this, and if you got any suggestion or message for me, feel free to <button type="button" onClick={turnPage}>email me</button>.</p>
      <p>— Adarsh</p>
    </article>
    <div className="paper-reply" hidden={!reply} inert={!reply}>
    {state==="sent" ? <div className="paper-thanks" role="status">
      <p>Your note is on its way. Thank you!</p>
      <button onClick={()=>setState("ready")}>Write another</button>
    </div> :
      <form onSubmit={submit} aria-busy={state==="sending"}>
        <header><p>Dear Adarsh,</p><button type="button" onClick={turnPage}>Read note</button></header>
        <div className="paper-byline">
          <label>Your name<input name="name" autoComplete="name" required maxLength={70} pattern=".*\S.*"/></label>
          <label>Your email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        </div>
        <input type="hidden" name="website" defaultValue=""/>
        <label className="paper-message">Your note
          <span className="writing-line">
          <textarea ref={message} name="message" required maxLength={1200} rows={4} onInput={e=>{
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
          <small role="status">{state==="error" ? "Delivery failed. Try Gmail instead." :
            state==="draft" ? "Finish sending your note in Gmail." : recipient}</small>
          <button disabled={state==="sending"}>{state==="sending" ? "Sending…" : useGmail ? "Open in Gmail" : "Send note"}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 10 22 2l-7 20-4-9-9-3Zm9 3L22 2"/>
            </svg>
          </button>
        </footer>
      </form>}
    </div>
  </section>;
}
