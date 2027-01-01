import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

// Prepare lossless, content-addressed assets once, outside the request path.
// Next persists both the client URLs and response headers in the build.
export default function config(phase:string):NextConfig {
  if (phase!==PHASE_DEVELOPMENT_SERVER && phase!==PHASE_PRODUCTION_BUILD) {
    return {devIndicators:false};
  }
  const folder=join(process.cwd(),"public","workspace");
  const env:Record<string,string>={};
  for(const [key,name] of Object.entries({
    ROOM_MODEL:"Light_On", BALLOON_MODEL:"helium-balloon", PLAYER_MODEL:"music-player",
  })){
    const bytes=readFileSync(join(folder,name+".glb"));
    const digest=createHash("sha256").update(bytes).digest("hex").slice(0,16);
    const file=name+"-"+digest+".glb.gz";
    if(!existsSync(join(folder,file))) writeFileSync(join(folder,file),gzipSync(bytes,{level:6}));
    env[key]="/workspace/"+file;
  }
  return {
    devIndicators:false,
    env,
    async headers(){
      return Object.values(env).map(source=>({source,headers:[
        {key:"Content-Type",value:"model/gltf-binary"},
        {key:"Content-Encoding",value:"gzip"},
        {key:"Cache-Control",value:"public, max-age=31536000, immutable"},
      ]}));
    },
  };
}
