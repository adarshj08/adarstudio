import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { painted, previewInterval, screenState, tightenBounds, wallpaperInterval } from "./room-performance.ts";
import { directMotion } from "./room-occlusion.ts";

test("a live desktop runs at native speed, a distant CRT slows and hidden screens sleep",t=>{
  globalThis.document={hidden:false};
  t.after(()=>{delete globalThis.document;});
  const section={inert:true};
  const state=screenState(section);
  assert.equal(wallpaperInterval(section,50),Infinity);
  state.interval=previewInterval(true,0);
  assert.equal(wallpaperInterval(section,50),1000/12);
  assert.equal(wallpaperInterval(section,125),125);
  assert.equal(previewInterval(true,1),1000/16);
  assert.equal(previewInterval(false,1),Infinity);
  painted(section);
  assert.equal(screenState(section).revision,1);
  section.inert=false;
  assert.equal(wallpaperInterval(section,50),50);
  document.hidden=true;
  assert.equal(wallpaperInterval(section,50),Infinity);
});

test("close-up box culling follows rigid motion and leaves wide shots alone",()=>{
  const camera=new THREE.PerspectiveCamera(60,1,.1,100);
  const frustum=new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(.2,10,.2));
  mesh.position.set(4,0,-4);
  mesh.updateMatrixWorld();
  let close=false;
  tightenBounds(mesh,()=>close);
  assert.ok(mesh.intersectsFrustum(frustum));
  close=true;
  assert.equal(mesh.intersectsFrustum(frustum),false);
  mesh.position.x=0;
  mesh.updateMatrixWorld();
  assert.ok(mesh.intersectsFrustum(frustum));
  assert.ok(mesh.visible);
});

test("direct blur skips the first frame, idle views and slow frames",()=>{
  const copies=[];
  const renderer={
    getDrawingBufferSize:v=>v.set(1280,720),
    copyFramebufferToTexture(texture){copies.push(texture);},render(){}
  };
  const motion=directMotion(renderer,new THREE.PerspectiveCamera());
  for(const time of [10,26,42,300]) motion.render(true,time,1);
  motion.render(false,316,1);
  assert.equal(copies.length,2);
  assert.equal(copies[0],copies[1]);
  motion.dispose();
});
