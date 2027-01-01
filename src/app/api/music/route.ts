import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

// Re-read local uploads when the player opens.
export const dynamic = "force-dynamic";

export async function GET() {
  const folder = path.join(process.cwd(),"public","music");
  const entries = await readdir(folder,{withFileTypes:true});
  const overrides:Record<string,{title:string;artist:string}> = entries.some(e=>e.isFile() && e.name==="tracks.json")
    ? JSON.parse(await readFile(path.join(folder,"tracks.json"),"utf8")) : {};
  const tracks = entries.filter(entry=>entry.isFile() && !entry.name.startsWith(".") &&
    /\.(mp3|m4a|ogg|opus|wav|aac|flac|webm)$/i.test(entry.name))
    .map(entry=>entry.name)
    .sort((a,b)=>a.localeCompare(b,"en",{numeric:true,sensitivity:"base"}))
    .map(name=>{
      const stem = name.slice(0,name.lastIndexOf("."));
      const clean = stem.replaceAll("_"," ").replace(/^\d+\s*[-. ]\s*/,"")
        .replace(/\s*[[(](?:mp3\.pm|\d+\s*kbps|official (?:music )?(?:audio|video))[\])]\s*$/i,"").trim();
      const parts = clean.split(/\s+[-–—]\s+/);
      const artist = parts.length>1 ? parts.shift() : undefined;
      const info = overrides[name] ?? {title:parts.join(" - ") || stem,artist};
      return {...info,src:"/music/"+encodeURIComponent(name)};
    });
  return Response.json(tracks);
}
