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
