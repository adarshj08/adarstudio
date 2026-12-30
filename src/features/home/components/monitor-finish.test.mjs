import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";

const directory = new URL("../../../../public/workspace/", import.meta.url);

test("CRT curvature stays neutral at center and gently bends opposite edges symmetrically", async () => {
  const {data,info} = await sharp(new URL("crt-barrel-map.png", directory).pathname).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const at = (x,y,c) => data[(y*info.width+x)*4+c];
  const center = Math.floor(info.width/2);
  assert.ok(Math.abs(at(center,center,0)-128) <= 1);
  assert.ok(Math.abs(at(center,center,1)-128) <= 1);
  assert.ok(at(0,0,0) < 128 && at(info.width-1,0,0) > 128);
  assert.ok(at(0,0,1) < 128 && at(0,info.height-1,1) > 128);
  assert.ok(Math.abs(at(0,0,0)+at(info.width-1,info.height-1,0)-255) <= 1);
  let largest = 0;
  for(let i=0;i<data.length;i+=4) largest=Math.max(largest,Math.abs(data[i]/255-.5)*7,Math.abs(data[i+1]/255-.5)*7);
  assert.ok(largest < 3, "The screen bulge should remain subtle and keep targets readable");
});
