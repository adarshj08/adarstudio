import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { convexMirror } from "./convex-mirror.ts";

function fixture(t,focused=true) {
  const scene = new THREE.Scene();
  for (const name of ["Poster thin grey frame","Poster paper","Black portrait silhouette"]) {
    const part = new THREE.Group();
    part.name = name;
    scene.add(part);
  }
  const label = {};
  const button = {querySelector:()=>label,setAttribute(k,v){this[k]=v;}};
  const track = Object.assign(new EventTarget(),{stopped:false,stop(){this.stopped=true;}});
  const stream = {getTracks:()=>[track],getVideoTracks:()=>[track]};
  const camera = {videoWidth:640,videoHeight:480,currentTime:0,play:async()=>{},pause(){}};
  const doc = Object.assign(new EventTarget(),{createElement:()=>camera});
  const mediaDevices = {getUserMedia:async options=>{
    assert.equal(options.audio,false);
    return stream;
  }};
  for (const [key,value] of Object.entries({document:doc,window:new EventTarget(),navigator:{mediaDevices}})) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>previous ? Object.defineProperty(globalThis,key,previous) : delete globalThis[key]);
  }
  const control = convexMirror(scene,button,()=>{button.approached=true;});
  control.setView(focused,false);
  t.after(()=>{ if (button.onclick) control.dispose(); });
  return {scene,control,button,doc,mediaDevices,track,stream,camera,label,mirror:scene.getObjectByName("Convex mirror")};
}

test("the circular mirror bulges outward and reflects video locally until toggled off",async t=>{
  const {scene,mirror,button,track,control,camera} = fixture(t);
  assert.equal(scene.getObjectByName("Black portrait silhouette").visible,false);
  assert.equal(scene.getObjectByName("Poster thin grey frame").visible,false);
  assert.equal(control.frame(),-1);
  await button.onclick();
  const {position,uv} = mirror.geometry.attributes;
  const {thetaSegments,phiSegments,outerRadius} = mirror.geometry.parameters;
  const row = thetaSegments+1;
  const rim = row*phiSegments;
  assert.ok(outerRadius < .23);
  assert.ok(position.getZ(0)>.035 && position.getZ(0)<.05);
  assert.ok(Math.abs(position.getZ(rim))<.00001);
  const visor = scene.getObjectByName("Mirror visor");
  const bounds = new THREE.Box3().setFromObject(visor);
  assert.ok(bounds.min.y>=-.001 && bounds.max.z>position.getZ(0));
  assert.ok(visor.material.color.r>visor.material.color.g*2);
  for (let i=rim;i<position.count;i++) {
    assert.ok(Math.abs(Math.hypot(position.getX(i),position.getY(i))-outerRadius)<.00001);
  }
  assert.ok(uv.getX(rim+thetaSegments/2)>uv.getX(rim));
  assert.ok(uv.getX(rim-row)-uv.getX(rim)>3*(uv.getX(0)-uv.getX(row)));
  for (const aspect of [4/3,16/9,1,9/16]) {
    camera.videoWidth = camera.videoHeight*aspect;
    camera.onresize();
    assert.ok(uv.array.every(v=>v>=0 && v<=1));
  }
  assert.equal(mirror.material.emissiveMap.image,camera);
  assert.equal(track.stopped,false);
  camera.currentTime = 1;
  assert.equal(control.frame(),30);
  await button.onclick();
  assert.equal(track.stopped,true);
  assert.equal(camera.srcObject,null);
  assert.equal(mirror.material.emissiveMap,null);
  control.dispose();
});

test("a late permission grant cannot turn the camera on after leaving the desk",async t=>{
  const {mediaDevices,track,stream,control,button}=fixture(t);
  let grant;
  mediaDevices.getUserMedia=()=>new Promise(resolve=>{grant=resolve;});
  const pending=button.onclick();
  control.stop();
  grant(stream);
  await pending;
  assert.equal(track.stopped,true);
  assert.equal(control.frame(),-1);
  control.dispose();
});

test("denial permits retry and hiding the tab releases the camera",async t=>{
  const {mediaDevices,doc,button,track,control,label}=fixture(t);
  const allow=mediaDevices.getUserMedia;
  mediaDevices.getUserMedia=async()=>{throw new DOMException("Blocked","NotAllowedError");};
  await button.onclick();
  assert.match(label.textContent,/blocked/);
  mediaDevices.getUserMedia=allow;
  await button.onclick();
  doc.hidden=true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(track.stopped,true);
  assert.equal(control.frame(),-1);
  control.dispose();
});

test("the first click only approaches, and darkness stops and blocks the camera",async t=>{
  const {button,control,mirror,track,label,mediaDevices}=fixture(t,false);
  let requests=0;
  const allow=mediaDevices.getUserMedia;
  mediaDevices.getUserMedia=options=>{requests++;return allow(options);};
  assert.equal(label.textContent,"mirror");
  await button.onclick();
  assert.equal(button.approached,true);
  assert.equal(requests,0);
  control.setView(true,false);
  assert.equal(label.textContent,"enable camera");
  await button.onclick();
  assert.equal(requests,1);
  assert.equal(label.textContent,"stop camera");
  control.setView(true,true);
  assert.equal(track.stopped,true);
  assert.equal(mirror.material.isMeshBasicMaterial,true);
  assert.equal(mirror.material.color.getHex(),0);
  assert.equal(button.disabled,true);
  await button.onclick();
  assert.equal(requests,1);
  control.setView(false,false);
  assert.equal(label.textContent,"mirror");
  assert.equal(button.disabled,false);
  assert.equal(mirror.material.emissiveMap,null);
  control.dispose();
});

test("the room probe excludes the mirror, refreshes on changes and sleeps in darkness", t=>{
  const {scene,control,mirror}=fixture(t,false);
  const world = new THREE.Scene();
  world.add(scene);
  const background = world.background = new THREE.Color(0x324234);
  const shader = {...THREE.ShaderLib.standard,uniforms:{}};
  mirror.material.onBeforeCompile(shader,{});
  assert.ok(shader.uniforms.roomView.value.isCubeTexture);
  let captures=0;
  t.mock.method(THREE.CubeCamera.prototype,"update",function(renderer,room) {
    captures++;
    assert.equal(room,world);
    assert.ok(room.background.isColor && room.background!==background);
    assert.equal(mirror.parent.visible,false);
    assert.ok(this.position.z>mirror.parent.position.z);
  });
  control.capture({},world,"closed",0,true);
  control.capture({},world,"closed",500,true);
  assert.equal(captures,1);
  assert.equal(world.background,background);
  assert.equal(mirror.parent.visible,true);
  control.capture({},world,"open",700,true);
  assert.equal(captures,2);
  control.setView(false,true);
  control.capture({},world,"night",1000,true);
  assert.equal(captures,2);
  control.dispose();
});
