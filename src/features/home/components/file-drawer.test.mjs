import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { fileDrawer } from "./file-drawer.ts";

test("drawer focuses, opens fully, holds a partial drag and clamps at both stops", async () => {
  const scene = new THREE.Scene();
  const panel = new THREE.Group();
  panel.name = "File drawer • Open amount";
  panel.position.set(1.045,.995,1.1366);
  panel.userData.Open = .72;
  const lower = new THREE.Group();
  lower.name = "Fixed lower panel";
  lower.position.z = .54;
  scene.add(panel,lower);
  const outline = {setAttribute(name,value) { this[name] = value; }};
  const button = {style:{},setPointerCapture(){},querySelector:()=>outline};
  let focuses = 0;
  globalThis.window = globalThis;
  try {
    const drawer = fileDrawer(scene,button,()=>focuses++);
    assert.equal(panel.position.z,.54);
    const camera = new THREE.PerspectiveCamera(48,16/9,.01,60);
    camera.position.set(1.68,2.28,3.14);
    camera.lookAt(.76,1.46,.88);
    camera.updateMatrixWorld();
    function handle() {
      drawer.project(camera,1600,900);
      return {pointerId:1,isPrimary:true,button:0,clientX:parseFloat(button.style.left),clientY:parseFloat(button.style.top)};
    }
    const start = handle();
    const closedOutline = outline.points;
    assert.equal(closedOutline.split(" ").length,4);
    function tap() { button.onpointerdown(start); button.onpointerup(start); }
    tap();
    await new Promise(resolve=>setTimeout(resolve,320));
    assert.equal(focuses,1);
    assert.equal(drawer.update(1,true),0);
    tap(); tap();
    assert.equal(drawer.update(1,true),1);
    const end = handle();
    assert.notEqual(outline.points,closedOutline);
    assert.ok(end.clientY < 900 && end.clientY > start.clientY);
    function drag(from,to) {
      button.onpointerdown(from);
      button.onpointermove(to);
      button.onpointerup(to);
      return drawer.update(1,false);
    }
    const partial = drag(end,{...end,clientY:(start.clientY+end.clientY)/2});
    assert.ok(partial>0 && partial<1);
    assert.equal(drawer.update(10,false),partial);
    assert.equal(drag(handle(),{...start,clientY:-500}),0);
    assert.equal(drag(handle(),{...end,clientY:1500}),1);
    drawer.dispose();
  } finally {
    delete globalThis.window;
  }
});

test("cup pulls and full white sides follow the drawer while the divider stays fixed",()=>{
  const scene = new THREE.Scene();
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1,.6,.04));
  lower.name = "Fixed lower panel";
  lower.position.set(1.045,.5,.54);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1,.36,.038));
  upper.name = "File drawer • Open amount";
  upper.position.set(1.045,.995,1.1366);
  upper.userData.Open = .72;
  scene.add(lower,upper);
  const button = {querySelector:()=>({})};
  const drawer = fileDrawer(scene,button,()=>{});
  const divider = scene.getObjectByName("Drawer divider");
  const seam = new THREE.Box3().setFromObject(divider);
  const base = new THREE.Box3().setFromObject(lower);
  const front = new THREE.Box3().setFromObject(upper);
  assert.equal(divider.material,lower.material);
  assert.equal(seam.min.x,base.min.x);
  assert.equal(seam.max.x,base.max.x);
  assert.ok(Math.abs(seam.min.y-base.max.y)<1e-6);
  assert.ok(Math.abs(front.min.y-seam.max.y-.001)<1e-6);
  assert.ok(seam.max.z<upper.position.z+.019 && seam.max.z<lower.position.z+.02);
  const shelf = new THREE.Box3().setFromObject(scene.getObjectByName("Drawer cavity floor"));
  const liners = upper.children.filter(child=>child.name==="White drawer side");
  const movingPull = upper.getObjectByName("Navy cup pull");
  const fixedPull = lower.getObjectByName("Navy cup pull");
  assert.equal(movingPull.children[0].material.color.getHex(),0x03213e);
  assert.equal(movingPull.children[0].material,fixedPull.children[0].material);
  const fixedPosition = fixedPull.getWorldPosition(new THREE.Vector3());
  const closedPosition = movingPull.getWorldPosition(new THREE.Vector3());
  assert.equal(liners.length,2);
  assert.ok(shelf.max.y<front.min.y && Math.abs(shelf.max.z-seam.min.z)<1e-6);
  for (const liner of liners) {
    const box = new THREE.Box3().setFromObject(liner);
    assert.ok(box.min.y>shelf.max.y && box.max.z>=upper.position.z-.019);
    assert.ok(box.max.x<upper.position.x-.385 || box.min.x>upper.position.x+.385);
    assert.equal(liner.material.color.getHex(),0xeeeae1);
  }
  button.onkeydown({key:"End",preventDefault(){}});
  assert.equal(drawer.update(1,true),1);
  assert.ok(seam.equals(new THREE.Box3().setFromObject(divider)));
  assert.ok(fixedPosition.equals(fixedPull.getWorldPosition(new THREE.Vector3())));
  assert.ok(movingPull.getWorldPosition(new THREE.Vector3()).z>closedPosition.z+.8);
  // Check the former slots from the drawer camera along the exposed tray.
  scene.updateMatrixWorld(true);
  const eye = new THREE.Vector3(1.68,2.28,3.14);
  for (const side of [-1,1]) {
    for (const z of [.59,.8,1,1.2,1.33]) {
      const target = new THREE.Vector3(upper.position.x+side*.48,1.0705,z);
      const ray = new THREE.Raycaster(eye,target.sub(eye).normalize());
      assert.ok(ray.intersectObjects(liners).length>0);
    }
  }
});
