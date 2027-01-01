"use client";

import { useState, useRef, useEffect, type RefObject, type FormEvent } from "react";
import { gmailDraft, recipient } from "./contact-note";

type PaperProps={
  directMail:boolean;
  reply:boolean;
  setReply:(reply:boolean)=>void;
  caret:RefObject<{x:number;y:number}|null>;
};

export function ContactPaper({directMail,caret,reply,setReply}:PaperProps) {
  const [state,setState]=useState<"ready"|"sending"|"sent"|"draft"|"error">("ready");
  const message=useRef<HTMLTextAreaElement>(null);
  const mirror=useRef<HTMLSpanElement>(null);
  const mobilePen=useRef<HTMLSpanElement>(null);

  useEffect(()=>{
    const input=message.current,copy=mirror.current,pen=mobilePen.current;
    if(!input || !copy || !pen || !reply) return;
    let frame=0;
    function place(){
      if(!input || !copy || !pen) return;
      if(document.activeElement!==input){
        caret.current=null;
        pen.hidden=true;
        return;
      }
      const bounds=input.getBoundingClientRect();
      const style=getComputedStyle(input);
      copy.style.width=input.clientWidth+"px";
      copy.style.fontFamily=style.fontFamily;
      copy.style.fontWeight=style.fontWeight;
      copy.style.fontSize=style.fontSize;
      copy.style.letterSpacing=style.letterSpacing;
      copy.style.lineHeight=style.lineHeight;
      const marker=document.createElement("span");
      const index=input.selectionDirection==="backward"?input.selectionStart:input.selectionEnd;
      marker.textContent=input.value.slice(index) || "\u200b";
      copy.replaceChildren(input.value.slice(0,index),marker);
      const first=marker.getClientRects()[0];
      if(!first) return;
      const box=copy.getBoundingClientRect();
      const x=first.left-box.left-input.scrollLeft;
      const y=first.top-box.top+first.height*.78-input.scrollTop;
      const visible=y>=0 && y<=input.clientHeight;
      pen.hidden=!visible;
      pen.style.left=x+"px";
      pen.style.top=y+"px";
      caret.current=visible && getComputedStyle(pen).display==="none" ? {x:bounds.left+x,y:bounds.top+y} : null;
    }
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(place);};
    const events=["focus","blur","input","scroll","select","keyup","pointerup","selectionchange"];
    events.forEach(name=>input.addEventListener(name,schedule));
    window.addEventListener("resize",schedule);
    document.fonts.addEventListener("loadingdone",schedule);
    input.closest(".paper-reply")?.addEventListener("animationend",schedule);
    schedule();
    return ()=>{
      cancelAnimationFrame(frame);
      events.forEach(name=>input.removeEventListener(name,schedule));
      window.removeEventListener("resize",schedule);
      document.fonts.removeEventListener("loadingdone",schedule);
      input.closest(".paper-reply")?.removeEventListener("animationend",schedule);
      caret.current=null;
    };
  },[caret,reply,state]);
  const useGmail = !directMail || state==="error" || state==="draft";

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state==="sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (key:string)=>String(data.get(key)??"").trim();
    const name=field("name"),email=field("email"),message=field("message");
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
      setState("sent");
    } catch { setState("error"); }
  }

  return <section className="contact-paper" aria-label="A note for Adarsh">
    {!reply && <article className="paper-letter">
      <p>Hello there, I’m Adarsh.</p>
      <p>I made this website just to show my creative side. Feel free to explore this, and if you got any suggestion or message for me, feel free to <button type="button" onClick={()=>setReply(true)}>email me</button>.</p>
      <p>— Adarsh</p>
    </article>}
    <div className="paper-reply" hidden={!reply}>
    {state==="sent" ? <div className="paper-thanks" role="status">
      <p>Your note is on its way. Thank you!</p>
      <button onClick={()=>setState("ready")}>Write another</button>
    </div> :
      <form onSubmit={submit} aria-busy={state==="sending"}>
        <header><p>Dear Adarsh,</p><button type="button" onClick={()=>setReply(false)}>Read note</button></header>
        <div className="paper-byline">
          <label>Your name<input name="name" autoComplete="name" required maxLength={70} pattern=".*\S.*"/></label>
          <label>Your email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        </div>
        <input type="hidden" name="website" defaultValue=""/>
        <label className="paper-message">Your note
          <span className="writing-line">
          <textarea ref={message} name="message" required maxLength={1200} rows={4} onInput={e=>{
            const input=e.currentTarget;
            input.setCustomValidity(input.value.trim() ? "" : "Please write a note.");
          }}/>
          <span ref={mirror} className="caret-copy" aria-hidden="true"/>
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
