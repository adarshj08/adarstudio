import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import { execFileSync } from "node:child_process";

// Prepare lossless, content-addressed assets once, outside the request path.
// Next persists both the client URLs and response headers in the build.
export default function config(phase:string):NextConfig {
  if (phase!==PHASE_DEVELOPMENT_SERVER && phase!==PHASE_PRODUCTION_BUILD) {
    return {devIndicators:false};
  }
  const env:Record<string,string>=JSON.parse(
    execFileSync(process.execPath,["scripts/pack-room.mjs"],{encoding:"utf8"})
  );
  return {
    devIndicators:false,
    env,
    async headers(){
      return Object.values(env).map(source=>({source,headers:[
        ...(source.endsWith(".gz") ? [
          {key:"Content-Type",value:"model/gltf-binary"},
          {key:"Content-Encoding",value:"gzip"},
        ] : []),
        {key:"Cache-Control",value:"public, max-age=31536000, immutable"},
      ]}));
    },
  };
}
