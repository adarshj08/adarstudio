import { messageBody, recipient } from "../../../features/home/components/contact-note";

const recent:number[] = [];

export async function POST(request:Request) {
  const key=process.env.RESEND_API_KEY, from=process.env.CONTACT_FROM;
  if (!key || !from) return new Response(null,{status:503});
  if (request.headers.get("origin")!==new URL(request.url).origin) return new Response(null,{status:403});
  if (!request.headers.get("content-type")?.startsWith("application/json") ||
      Number(request.headers.get("content-length"))>10000) return new Response(null,{status:400});
  const data=await request.json().catch(()=>null);
  const field=(key:string)=>typeof data?.[key]==="string" ? data[key].trim() : "";
  const name=field("name"),email=field("email"),message=field("message");
  if (!name || name.length>70 || /[\r\n]/.test(name) || !message || message.length>1200 ||
      email.length>254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || field("website")) {
    return new Response(null,{status:400});
  }
  const now=Date.now();
  while (recent.length && recent[0]<now-60000) recent.shift();
  if (recent.length>=6) return new Response(null,{status:429});
  recent.push(now);
  try {
    const result=await fetch("https://api.resend.com/emails",{
      method:"POST",signal:AbortSignal.timeout(10000),
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({from,to:[recipient],reply_to:email,subject:"Portfolio note from "+name,
        text:messageBody(name,email,message)}),
    });
    if (result.ok) return new Response(null,{status:204});
  } catch { /* Let the visitor keep their note and open Gmail. */ }
  return new Response(null,{status:502});
}
