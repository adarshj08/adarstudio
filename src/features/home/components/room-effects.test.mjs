import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import * as THREE from "three";
import { deskParallax } from "./room-parallax.ts";
import { roomOcclusion, roomDust } from "./room-occlusion.ts";
import { addFiberRelief } from "./surface-relief.ts";

test("fiber relief preserves earlier shader hooks and offsets both texture lookups", () => {
  const keys = new Set();
  for (const name of ["Carpet • moss fibers","Diagonal weave • seat.001","Diagonal weave • back"]) {
    const mat = new THREE.MeshStandardMaterial({map:new THREE.Texture(), normalMap:new THREE.Texture()});
    mat.name = name;
    mat.onBeforeCompile = shader => { shader.uniforms.roomDiffuse = {value:42}; };
    addFiberRelief(mat);
    keys.add(mat.customProgramCacheKey());
    const shader = {...THREE.ShaderLib.standard,uniforms:{}};
    mat.onBeforeCompile(shader,{});
    assert.equal(shader.uniforms.roomDiffuse.value,42);
    assert.match(shader.fragmentShader,/textureGrad\(map,vMapUv\+offsetFiber/);
    assert.match(shader.fragmentShader,/normalMap, \(vNormalMapUv \+ offsetFiber\)/);
    assert.equal(shader.fragmentShader.match(/float fiberDepth\(/g).length,1);
  }
  assert.equal(keys.size,2);
  const plain = new THREE.MeshStandardMaterial();
  plain.name = "Carpet";
  const original = plain.onBeforeCompile;
  addFiberRelief(plain);
  assert.equal(plain.onBeforeCompile,original);
});

test("room pass resolves depth, returns to the canvas and releases both buffers", () => {
  const targets = [], draws = [], disposed = [];
  const renderer = {
    getContext:()=>({getInternalformatParameter:()=>new Int32Array()}),
    getDrawingBufferSize:out=>out.set(2400,1350),
    setRenderTarget(target) {
      targets.push(target);
      target?.addEventListener("dispose",()=>disposed.push(target));
    },
    render(object) { draws.push(object.material); },
  };
  const camera = new THREE.PerspectiveCamera(40,16/9,.01,60);
  const effects = roomOcclusion(renderer,camera);
  const pivot = new THREE.Vector3(-.91,.39,1.31);
  effects.render(new THREE.Scene(),pivot,5);
  assert.equal(draws[2].uniforms.spin.value,5);
  assert.deepEqual(draws[2].uniforms.swivel.value,pivot);
  const [scene,ao,canvas] = targets;
  assert.equal(scene.width,2400);
  assert.equal(scene.height,1350);
  assert.equal(scene.samples,0);
  assert.equal(ao.width,800);
  assert.equal(canvas,null);
  assert.equal(draws[1].uniforms.depthTex.value,scene.depthTexture);
  assert.equal(draws[2].uniforms.aoTex.value,ao.texture);
  assert.equal(draws[2].uniforms.inverseProjection.value,camera.projectionMatrixInverse);
  effects.dispose();
  assert.deepEqual(disposed,[scene,ao]);
});

test("dust stays fixed in world space across remounts and leaves scene depth intact", () => {
  const a = roomDust(), b = roomDust();
  assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array);
  assert.equal(a.material.depthWrite,false);
  for(const dust of [a,b]) {
    dust.geometry.dispose();
    dust.material.dispose();
  }
});

function deskCamera(aspect) {
  const vfov = 2*Math.atan(Math.tan(.399596484*1.04/2)*16/9/aspect);
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(vfov),aspect,.01,60);
  camera.position.set(4.9,2.65,7.4);
  camera.quaternion.set(-.07056589,.28989643,.02143842,.95421225).normalize();
  camera.rotateX(.0075);
  camera.updateMatrixWorld();
  return camera;
}

test("desk parallax shifts the chair more than the keyboard and back wall on both axes",()=>{
  const rest = deskCamera(16/9);
  const shifted = rest.clone();
  deskParallax(shifted,1,1);
  shifted.updateMatrixWorld();
  function movement(x,y,z) {
    const point = new THREE.Vector3(x,y,z);
    const screen = point.clone().project(shifted);
    assert.ok(screen.clone().unproject(shifted).distanceTo(point)<1e-9);
    return screen.sub(point.project(rest));
  }
  const chair = movement(-.99,1.04,1.664);
  const keyboard = movement(-.31,1.30,.47);
  const wall = movement(0,2,-1.42);
  for(const axis of ["x","y"]) {
    assert.ok(Math.abs(chair[axis]) > Math.abs(keyboard[axis]));
    assert.ok(Math.abs(keyboard[axis]) > 3*Math.abs(wall[axis]));
  }
});

test("plastic pendant stays right of the mirror and its cord reaches past the viewport", async()=>{
  const {roomPendant} = await import("./desk-details.ts");
  const pendant = roomPendant();
  const cord = new THREE.Box3().setFromObject(pendant);
  const [rope,grip] = pendant.children;
  assert.equal(rope.material,grip.material);
  assert.equal(rope.material.metalness,0);
  for (const aspect of [.4,.56,.75,1,16/9,21/9]) {
    for (const x of [-1,1]) for (const y of [-1,1]) {
      const camera = deskCamera(aspect);
      deskParallax(camera,x,y);
      camera.updateMatrixWorld();
      const tip = cord.getCenter(new THREE.Vector3()).setY(cord.max.y-.255).project(camera);
      assert.ok(tip.y>1,"end should be above the viewport");
      const pull = cord.getCenter(new THREE.Vector3()).setY(cord.min.y).project(camera);
      const rim = new THREE.Vector3(1.46+.228,2.17,-1.388).project(camera);
      assert.ok(pull.x-rim.x > .05 && pull.x-rim.x < .12,"pull should sit just right of the mirror");
    }
  }
  rope.geometry.dispose();
  grip.geometry.dispose();
  grip.material.dispose();
});

test("balloon can reach the floor, then rises and keeps its horizontal placement", async()=>{
  const {balloonMotion} = await import("./helium-balloon.ts");
  for (const aspect of [.45,1,16/9,21/9]) {
    const motion = balloonMotion();
    motion.update(aspect,0,true);
    const ceiling = motion.y;
    assert.equal(ceiling,0,"the top edge bisects the resting balloon");
    assert.ok(motion.radius<.06 && motion.height<.125);
    assert.ok(motion.x < .2);
    motion.grab();
    motion.move(2,2);
    const right = motion.x;
    assert.ok(right>.85 && right+motion.radius<1);
    assert.ok(motion.y+motion.height>.94 && motion.y+motion.height<1);
    motion.release();
    const floor = motion.y;
    motion.update(aspect,1/60,false);
    assert.ok(motion.y<floor && motion.y>ceiling);
    for(let i=0;i<240;i++) motion.update(aspect,1/60,false);
    assert.equal(motion.y,ceiling);
    assert.equal(motion.x,right);
    motion.grab();
    motion.move(-1,.7);
    motion.release();
    motion.update(aspect,1/60,true);
    assert.ok(motion.x>motion.radius && motion.x<.2);
    assert.equal(motion.y,ceiling);
  }
});

async function loadBalloon() {
  const bytes = await readFile(new URL("../../../../public/workspace/helium-balloon.glb",import.meta.url));
  const loader = new GLTFLoader();
  // Node has no browser image decoder. Parse the real meshes and materials
  // while substituting empty textures for the two embedded image maps.
  loader.register(()=>({name:"testTexture",loadTexture:async()=>new THREE.Texture()}));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  return scene;
}

test("dragging changes only the balloon's projected x and y at fixed camera depth", async()=>{
  const {heliumBalloon} = await import("./helium-balloon.ts");
  const button = Object.assign(new EventTarget(),{style:{},setPointerCapture(){}});
  const model = await loadBalloon();
  const balloon = heliumBalloon(button,{getBoundingClientRect:()=>({width:1000,height:600})},model);
  assert.equal(balloon.group,model);
  assert.ok(model.getObjectByName("Balloon_Body").material.clearcoat>0);
  assert.ok(model.getObjectByName("Balloon_Knot"));
  assert.equal(model.getObjectByName("Balloon_Ribbon").parent.name,"Ribbon_Anchor");
  const camera = deskCamera(5/3);
  deskParallax(camera,1,-1);
  camera.updateMatrixWorld();
  const update = ()=>balloon.update(camera,true,1/60,false,1);
  update();
  const start = balloon.group.position.clone().project(camera);
  const before = balloon.group.position.clone().applyMatrix4(camera.matrixWorldInverse);
  for (const [name,clientX,clientY] of [["pointerdown",145,138],["pointermove",645,438]]) {
    button.dispatchEvent(Object.assign(new Event(name),{button:0,pointerId:1,clientX,clientY}));
  }
  update();
  const after = balloon.group.position.clone().applyMatrix4(camera.matrixWorldInverse);
  assert.ok(after.x>before.x && after.y<before.y);
  assert.ok(Math.abs(after.z-before.z)<1e-10);
  const projected = balloon.group.position.clone().project(camera);
  assert.ok(Math.abs(projected.x-start.x-1)<1e-8 && Math.abs(projected.y-start.y+1)<1e-8);
  balloon.dispose();
});

test("ribbon lags the knot, settles, and gathers slack against the floor",async()=>{
  const {balloonRibbon} = await import("./helium-balloon.ts");
  const model = await loadBalloon();
  const mesh = model.getObjectByName("Balloon_Ribbon");
  const rope = balloonRibbon(mesh);
  const positions = mesh.geometry.attributes.position;
  const initialTip = positions.getX(positions.count-1);
  const attachment = new THREE.Vector3().fromBufferAttribute(positions,0);
  const drop = -mesh.geometry.boundingBox.min.y/.15;
  const tip = rope.points.at(-1);
  rope.update(.5,0,-6,1/60,false);
  assert.ok(tip.x<-.35);
  assert.ok(positions.getX(positions.count-1)<initialTip-.04);
  assert.equal(rope.points[0].length(),0);
  assert.ok(attachment.equals(new THREE.Vector3().fromBufferAttribute(positions,0)));
  for (let i=0;i<180;i++) rope.update(0,0,-6,1/60,false);
  assert.ok(Math.abs(tip.x)<.05 && Math.abs(tip.y+drop)<.06);
  const rest = rope.update(0,0,-6,1/60,false);
  assert.equal(rope.update(0,0,-6,1/60,false),rest);
  for(let i=1;i<=30;i++) rope.update(0,-.19,-6+.19*i,1/60,false);
  for(let i=0;i<180;i++) rope.update(0,0,-.3,1/60,false);
  assert.ok(rope.points.every(p=>p.y>=-.301));
  assert.ok(rope.points.some(p=>Math.abs(p.x)>.1));
  rope.update(0,5.7,-6,1/60,true);
  assert.equal(tip.x,0);
  assert.ok(Math.abs(tip.y+drop)<1e-6);
  rope.mesh.geometry.dispose();
  rope.mesh.material.dispose();
});

test("monitor approach passes the balloon and ribbon before hiding them, then reverses",async()=>{
  const {heliumBalloon} = await import("./helium-balloon.ts");
  const button = Object.assign(new EventTarget(),{style:{},hidden:true});
  const model = await loadBalloon();
  const balloon = heliumBalloon(button,{},model);
  const camera = deskCamera(16/9);
  const pose = (travel,active=false)=>{
    balloon.update(camera,active,1/60,false,1,travel);
    model.updateMatrixWorld(true);
    return model.position.clone().project(camera);
  };
  const desk = pose(0,true);
  assert.equal(model.getObjectByName("Balloon_Body").material.transmission,0);
  assert.equal(button.hidden,false);
  assert.ok(pose(0).distanceTo(desk)<1e-8);
  assert.equal(button.hidden,true);
  assert.equal(model.visible,true);
  const midway = pose(.1);
  assert.ok(midway.y>desk.y);
  pose(.419);
  assert.equal(model.visible,true);
  const bounds = new THREE.Box3().setFromObject(model);
  const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  assert.ok(bounds.applyMatrix4(projection).min.y>1,"even the ribbon clears the frame");
  pose(1);
  assert.equal(model.visible,false);
  assert.ok(pose(.1).distanceTo(midway)<1e-8);
  assert.equal(model.visible,true);
  assert.ok(pose(0,true).distanceTo(desk)<1e-8);
  assert.equal(button.hidden,false);
  balloon.dispose();
});

test("ribbon coalesces fast input, limits large jumps and stops uploading idle geometry",async()=>{
  const {balloonRibbon} = await import("./helium-balloon.ts");
  const model = await loadBalloon();
  const mesh = model.getObjectByName("Balloon_Ribbon");
  const rope = balloonRibbon(mesh);
  const positions = mesh.geometry.attributes.position;
  const start = positions.version;
  rope.update(14,0,-10,1/120,false);
  assert.ok(Math.abs(rope.points.at(-1).x)<1);
  for(let i=1;i<120;i++) rope.update(.01,0,-10,1/120,false);
  assert.equal(positions.version-start,30);
  for(let i=0;i<200;i++) rope.update(0,0,-10,1/120,false);
  const asleep = positions.version;
  for(let i=0;i<120;i++) rope.update(0,0,-10,1/120,false);
  assert.equal(positions.version,asleep);
});

test("monitor light ramps in both directions and stops changing at rest",async()=>{
  const {monitorFade} = await import("./monitor-power.ts");
  const fade = monitorFade();
  assert.equal(fade(false,.016,false),0);
  let light = fade(true,.016,false);
  assert.ok(light>0 && light<.01);
  for(let frame=0;frame<16;frame++) light=fade(true,.016,false);
  assert.ok(light>.4 && light<.6);
  const reversed = fade(false,.016,false);
  assert.ok(reversed<light && reversed>light-.07);
  for(let frame=0;frame<40;frame++) light=fade(true,.016,false);
  assert.equal(light,1);
  assert.equal(fade(true,.016,false),1);
  assert.ok(fade(false,.016,false)>.99);
  for(let frame=0;frame<30;frame++) light=fade(false,.016,false);
  assert.equal(light,0);
  assert.equal(fade(true,0,true),1);
  assert.equal(fade(false,0,true),0);
});

test("the OLED is recessed and visible only through the power-symbol holes",async()=>{
  const {monitorPower} = await import("./monitor-power.ts");
  const key = monitorPower(new THREE.Box3(new THREE.Vector3(-.731,1.76,.162),new THREE.Vector3(.011,2.37,.174)),
    new THREE.Box3(new THREE.Vector3(-.625,1.865,.102),new THREE.Vector3(-.095,2.265,.158)));
  key.button.updateMatrixWorld();
  const hit = (x,y)=>new THREE.Raycaster(key.button.position.clone().add(new THREE.Vector3(x*.0159,y*.0159,.01)),
    new THREE.Vector3(0,0,-1)).intersectObject(key.button)[0];
  const stem=hit(0,.3), cap=hit(0,-.18);
  assert.equal(stem.object.name,"Power OLED");
  assert.equal(cap.object.name,"Cutout power cap");
  assert.ok(stem.distance>cap.distance);
  for (const theta of [0,-.8,-1.57,-2.4,-Math.PI]) {
    assert.equal(hit(.47*Math.cos(theta),.47*Math.sin(theta)).object,stem.object);
  }
  key.setBrightness(0);
  const dark=stem.object.material.color.b;
  key.setBrightness(.5);
  const half=stem.object.material.color.b;
  key.setBrightness(1);
  assert.ok(dark<half && half<stem.object.material.color.b);
});

test("camera motion reuses lighter buffers and restores full detail on arrival",()=>{
  const targets=[],materials=[];
  const renderer={
    getContext:()=>({getInternalformatParameter:()=>new Int32Array([2])}),
    getDrawingBufferSize:v=>v.set(2400,1350),
    setRenderTarget(t){targets.push(t);},render(o){materials.push(o.material);},
  };
  const pass=roomOcclusion(renderer,new THREE.PerspectiveCamera());
  for (const [time,moving] of [[10,true],[26,true],[42,false]]) {
    pass.render(new THREE.Scene(),new THREE.Vector3(),0,moving,time);
    assert.equal(materials.at(-1).uniforms.shutter.value>0,time===26);
  }
  assert.equal(targets[0],targets[3]);
  assert.equal(targets[0].samples,0);
  assert.equal(targets[0].width,1440);
  assert.equal(targets[1],targets[4]);
  assert.equal(targets[1].width*3,targets[0].width);
  assert.equal(targets[1].height*3,targets[0].height);
  assert.equal(targets[7].width,800);
  assert.equal(materials.at(-1).uniforms.aoTex.value,targets[7].texture);
  assert.equal(targets[6].width,2400);
  assert.equal(targets[6].samples,2);
  assert.equal(materials.at(-1).uniforms.depthTex.value,targets[6].depthTexture);
  pass.dispose();
});

test("unchanged camera and geometry skip outline work while moved and remounted targets update",async()=>{
  const {housingOutline}=await import("./desk-details.ts");
  const scene=new THREE.Scene(),mesh=new THREE.Mesh(new THREE.BoxGeometry());
  mesh.name="prop";
  scene.add(mesh);
  scene.updateMatrixWorld(true);
  const camera=new THREE.PerspectiveCamera();
  camera.position.z=3;
  camera.updateMatrixWorld();
  let writes=0;
  const button={style:{},querySelector:()=>({setAttribute:()=>{writes++;}})};
  const outline=housingOutline(scene,["prop"],mesh);
  for(let i=0;i<60;i++) outline(button,camera,800,450);
  assert.equal(writes,1);
  mesh.position.x+=.1;
  outline(button,camera,800,450);
  camera.position.z+=.1;
  camera.updateMatrixWorld();
  outline(button,camera,800,450);
  outline(button,camera,900,450);
  outline({...button},camera,900,450);
  assert.equal(writes,5);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("painted plaster shares a repeatable filtered tile and preserves wall lighting",async()=>{
  const {plasterTexture,addWallPlaster}=await import("./surface-relief.ts");
  const tile=plasterTexture(),second=plasterTexture();
  assert.deepEqual(tile.image.data,second.image.data);
  assert.equal(tile.wrapS,THREE.RepeatWrapping);
  assert.equal(tile.wrapT,THREE.RepeatWrapping);
  assert.equal(tile.generateMipmaps,true);
  assert.equal(tile.minFilter,THREE.LinearMipmapLinearFilter);
  for(const side of [true,false]){
    const mat=new THREE.MeshStandardMaterial();
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <transmission_fragment>",
        "totalDiffuse *= bakeWeight;\n#include <transmission_fragment>");
    };
    addWallPlaster(mat,tile,side);
    const shader={...THREE.ShaderLib.standard,uniforms:{}};
    mat.onBeforeCompile(shader,{});
    assert.equal(shader.uniforms.wallPlaster.value,tile);
    assert.ok(shader.fragmentShader.includes(side?"vec3(0.,0.,-1.)":"vec3(1.,0.,0.)"));
    assert.match(shader.fragmentShader,/totalDiffuse \*= bakeWeight;[\s\S]*totalDiffuse\*=clamp/);
    mat.dispose();
  }
  tile.dispose();
  second.dispose();
});

test("sage cloth preserves floor shadows and samples the pile without the outer hem",async()=>{
  const {installCloth}=await import("./surface-relief.ts");
  const png=await readFile(new URL("../../../../public/workspace/sage-cloth.png",import.meta.url));
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[828,658]);
  const mat=new THREE.MeshStandardMaterial({normalMap:new THREE.Texture()});
  const cloth=new THREE.Texture();
  mat.onBeforeCompile=shader=>{shader.uniforms.roomDiffuse={value:"baked"};};
  installCloth(mat,cloth);
  assert.equal(mat.map,cloth);
  assert.equal(mat.normalMap,null);
  assert.equal(cloth.colorSpace,THREE.SRGBColorSpace);
  assert.ok(mat.roughness>.95);
  assert.equal(mat.metalness,0);
  const shader={...THREE.ShaderLib.standard,uniforms:{}};
  mat.onBeforeCompile(shader,{});
  assert.equal(shader.uniforms.roomDiffuse.value,"baked");
  assert.match(shader.fragmentShader,/floorPoint=bakePosition.xz/);
  assert.match(shader.fragmentShader,/textureGrad\(map,uv/);
  assert.match(shader.fragmentShader,/pileTilt/);
  cloth.dispose();
  mat.dispose();
});

test("the balloon masks the monitor hand above the bezel and clears it after dragging away",async()=>{
  const {heliumBalloon}=await import("./helium-balloon.ts");
  const {balloonOcclusion}=await import("./desk-details.ts");
  const button=Object.assign(new EventTarget(),{style:{},setPointerCapture(){}});
  const model=await loadBalloon();
  const balloon=heliumBalloon(button,{getBoundingClientRect:()=>({width:1000,height:600})},model);
  const mask=balloonOcclusion(model);
  const monitor={style:{left:"400px",width:"200px",top:"240px",clipPath:""}};
  const camera=deskCamera(5/3);
  deskParallax(camera,1,-1);
  camera.updateMatrixWorld();
  function move(name,clientX,clientY){
    button.dispatchEvent(Object.assign(new Event(name),{button:0,pointerId:1,clientX,clientY}));
    balloon.update(camera,true,1/60,false,1);
    mask(monitor,camera,1000,600,balloon.bounds);
  }
  move("pointerdown",145,0);
  assert.equal(monitor.style.clipPath,"");
  move("pointermove",500,200);
  const path=monitor.style.clipPath;
  assert.match(path,/^polygon\(evenodd,/);
  const points=Array.from(path.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g),m=>[+m[1],+m[2]]);
  assert.ok(points.length>12);
  assert.ok(points.some(([x,y])=>x<50 && y<0));
  assert.ok(points.some(([x,y])=>x>150 && y<0));
  move("pointermove",900,200);
  assert.equal(monitor.style.clipPath,"");
  balloon.dispose();
});

test("models load with or without automatic HTTP decompression",async()=>{
  const {modelData}=await import("./model-data.ts");
  const {gzipSync}=await import("node:zlib");
  const bytes=Buffer.from("glTF");
  for(const payload of [bytes,gzipSync(bytes)]){
    assert.deepEqual(Buffer.from(await modelData(new Response(payload))),bytes);
  }
  await assert.rejects(modelData(new Response(null,{status:404})),/404/);
});

test("room loader tracks split headers for compressed and browser-decoded models",async()=>{
  const {modelData}=await import("./model-data.ts");
  const {gzipSync}=await import("node:zlib");
  const glb=Buffer.alloc(256);
  glb.write("glTF");
  glb.writeUInt32LE(glb.length,8);
  const compressed=gzipSync(glb);
  for(const bytes of [glb,compressed]){
    const stream=new ReadableStream({start(controller){
      controller.enqueue(bytes.subarray(0,1));
      controller.enqueue(bytes.subarray(1,16));
      controller.enqueue(bytes.subarray(16));
      controller.close();
    }});
    const progress=[];
    const response=new Response(stream,{headers:{"Content-Length":String(compressed.length)}});
    assert.deepEqual(Buffer.from(await modelData(response,f=>progress.push(f))),glb);
    assert.deepEqual(progress,[16/bytes.length,1]);
  }
});
