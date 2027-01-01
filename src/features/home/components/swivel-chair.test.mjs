import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { swivelChair } from "./swivel-chair.ts";

function fixture() {
  const scene = new THREE.Scene();
  for (const name of ["Gas lift piston","High padded back","Armrest • steel carrier","Seat cushion","Twin caster wheel"]) {
    const part = new THREE.Group();
    part.name = name;
    part.position.set(-.91,.39,1.13);
    scene.add(part);
  }
  const button = {parentElement:{clientWidth:1600},setPointerCapture(){}};
  const chair = swivelChair(scene,button);
  const pointer = (clientX,timeStamp) => ({clientX,timeStamp,isPrimary:true,pointerId:1,button:0});
  function swipe(x,ms,pause=0) {
    button.onpointerdown(pointer(0,0));
    button.onpointermove(pointer(x,ms));
    button.onpointerup(pointer(x,ms+pause));
    return chair.pivot.rotation.y;
  }
  return {scene,button,chair,swipe,pointer};
}

test("backrest drag turns the seat and arms around the stationary lift", () => {
  const {scene,chair,swipe} = fixture();
  const wheel = scene.getObjectByName("Twin caster wheel");
  const before = wheel.getWorldPosition(new THREE.Vector3());
  const angle = swipe(-108,120);
  assert.ok(Math.abs(angle+Math.PI/2)<1e-6);
  assert.equal(chair.pivot.children.length,3);
  assert.equal(scene.getObjectByName("Gas lift piston").parent,scene);
  assert.deepEqual(wheel.getWorldPosition(new THREE.Vector3()),before);
});

test("faster swipes coast farther, decelerate, and eventually settle", () => {
  const fast=fixture(), slow=fixture();
  const start=fast.swipe(80,60);
  assert.equal(slow.swipe(80,400),start);
  const first=fast.chair.update(.1,false);
  assert.ok(first>slow.chair.update(.1,false));
  assert.ok(fast.chair.update(.1,false)-first<first-start);
  const end=fast.chair.update(5,false);
  assert.equal(fast.chair.update(.1,false),end);
});

test("a delayed release still carries the last stroke into a spin", () => {
  const {chair,swipe}=fixture();
  const held=swipe(90,50,200);
  assert.ok(chair.update(.1,false)>held);
});

test("cancellation and reduced motion prevent continued spin", () => {
  const {button,chair,swipe,pointer}=fixture();
  const reduced=swipe(90,50);
  assert.equal(chair.update(.1,true),reduced);
  button.onpointerdown(pointer(0,0));
  button.onpointermove(pointer(30,50));
  button.onpointercancel(pointer(30,60));
  assert.equal(chair.update(.1,false),chair.update(.2,false));
  chair.dispose();
  assert.equal(button.onpointerdown,null);
});

test("the upper chair ignores pointer and keyboard grabs while coasting, then unlocks", () => {
  const {button,chair,swipe,pointer} = fixture();
  swipe(140,65);
  const angle = chair.update(.2,false);
  const speed = chair.spin;
  assert.ok(speed>0 && button.disabled);
  button.onpointerdown(pointer(100,300));
  button.onpointermove(pointer(0,320));
  button.onpointerup(pointer(0,340));
  button.onkeydown({key:"ArrowLeft",preventDefault(){}});
  button.onclick({detail:0});
  assert.equal(chair.pivot.rotation.y,angle);
  assert.equal(chair.spin,speed);
  assert.ok(chair.update(.2,false)>angle);
  const stopped = chair.update(6,false);
  assert.equal(button.disabled,false);
  assert.equal(chair.spin,0);
  assert.ok(swipe(-40,100)<stopped);
});

test("a click or tiny pointer wobble nudges the chair and releases the lock", () => {
  for (const dx of [0,2]) {
    const {button,chair,swipe}=fixture();
    assert.equal(swipe(dx,100),0);
    const first=chair.update(.1,false);
    assert.ok(first>0 && first<.25);
    const stopped=chair.update(4,false);
    assert.ok(stopped>first && stopped<Math.PI/2);
    assert.equal(button.disabled,false);
  }
});

test("a small backward jitter doesn't reverse a flick but a deliberate reversal does", () => {
  for (const [x,direction] of [[89,1],[40,-1]]) {
    const {button,chair,pointer}=fixture();
    button.onpointerdown(pointer(0,0));
    button.onpointermove(pointer(90,60));
    button.onpointermove(pointer(x,100));
    button.onpointerup(pointer(x,150));
    assert.equal(Math.sign(chair.spin),direction);
  }
});

test("keyboard activation nudges once without coasting in reduced motion", () => {
  const {button,chair}=fixture();
  button.onclick({detail:0});
  assert.equal(chair.update(.016,true),Math.PI/12);
  assert.equal(chair.spin,0);
  assert.equal(button.disabled,false);
});

test("mat contact shadows match all five shifted wheels and leave the cabinet mat alone", () => {
  const scene = new THREE.Scene();
  const lift = new THREE.Group();
  lift.name = "Gas lift piston";
  lift.position.set(-.91,.39,1.13);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshStandardMaterial());
  mat.name = "Chair floor protector";
  const cabinet = mat.clone();
  cabinet.name = "Cabinet floor protector";
  scene.add(lift,mat,cabinet);
  const wheels = Array.from({length:5},(_,i)=>{
    const wheel = new THREE.Group();
    wheel.name = "Twin caster wheel."+i;
    const angle = 2*Math.PI*i/5;
    wheel.position.set(lift.position.x+.54*Math.cos(angle),.06,lift.position.z+.54*Math.sin(angle));
    scene.add(wheel);
    return wheel;
  });
  const chair = swivelChair(scene,{});
  const shader = {...THREE.ShaderLib.standard,uniforms:{}};
  mat.material.onBeforeCompile(shader,{});
  assert.notEqual(mat.material,cabinet.material);
  assert.match(shader.fragmentShader,/outgoingLight \*= \(1\.-contact\)/);
  assert.equal(shader.uniforms.wheelCenters.value.length,5);
  chair.pivot.rotation.y = 1.3;
  wheels.forEach((wheel,i)=>{
    const p = wheel.getWorldPosition(new THREE.Vector3());
    assert.deepEqual(shader.uniforms.wheelCenters.value[i].toArray(),[p.x,p.z]);
  });
});

test("the room chair has supported grips and grounded casters independent of seat rotation", async()=>{
  const {readFile}=await import("node:fs/promises");
  const {GLTFLoader}=await import("three/examples/jsm/loaders/GLTFLoader.js");
  const bytes=await readFile(new URL("../../../../public/workspace/Light_On.glb",import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:"geometryOnly",loadTexture:async()=>new THREE.Texture()}));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  scene.traverse(part=>{if(part.userData.name) part.name=part.userData.name;});
  scene.updateMatrixWorld(true);
  const {pivot}=swivelChair(scene,{});
  const bounds=part=>new THREE.Box3().setFromObject(part,true);
  const bases=scene.children.filter(o=>o.name.startsWith("Chair base "));
  assert.equal(bases.length,4);
  const tires=bases.find(o=>o.material.roughness===.74);
  const ground=bounds(scene.getObjectByName("Chair floor protector")).max.y;
  assert.ok(Math.abs(bounds(tires).min.y-ground)<1e-6);
  const wheels=scene.children.filter(o=>o.name.startsWith("Twin caster wheel"));
  assert.equal(wheels.length,5);
  for(const wheel of wheels){
    assert.equal(wheel.visible,false);
    const p=wheel.position.clone();
    p.y=.3;
    const axis=new THREE.Vector3().subVectors(wheel.position,pivot.position).setY(0).normalize();
    const tangent=new THREE.Vector3(-axis.z,0,axis.x);
    for(const side of [-1,1]){
      const ray=new THREE.Raycaster(p.clone().addScaledVector(tangent,.032*side),new THREE.Vector3(0,-1,0));
      assert.ok(ray.intersectObject(tires).length);
    }
  }
  const before=bounds(tires);
  for(const angle of [0,Math.PI/2,Math.PI]){
    pivot.rotation.y=angle;
    pivot.updateMatrixWorld(true);
    for(const side of [-1,1]){
      const part=name=>bounds(pivot.getObjectByName("Armrest "+name+" "+side));
      assert.ok(part("pad").intersectsBox(part("loop")));
      assert.ok(part("mount").intersectsBox(part("loop")));
      assert.ok(part("mount").intersectsBox(bounds(pivot.getObjectByName("Steel seat frame"))));
    }
    assert.ok(before.equals(bounds(tires)));
  }
});
