import assert from "node:assert/strict";
import test from "node:test";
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

test("chain continues past the desk frustum even at the lowest point of a pull", async()=>{
  const {extendPullChain} = await import("./desk-details.ts");
  const cord = new THREE.Box3(new THREE.Vector3(.615,2.432,.225),new THREE.Vector3(.665,3.2946,.275));
  const links = extendPullChain(cord,new THREE.MeshStandardMaterial());
  const first = new THREE.Matrix4();
  links.getMatrixAt(0,first);
  assert.ok(Math.abs(first.elements[13] - 3.30)<.00001);
  links.computeBoundingBox();
  for (const aspect of [.4,.56,.75,1,16/9,21/9]) {
    for (const x of [-1,1]) for (const y of [-1,1]) {
      const camera = deskCamera(aspect);
      deskParallax(camera,x,y);
      camera.updateMatrixWorld();
      const tip = new THREE.Vector3(.64,links.boundingBox.max.y-.255,.25).project(camera);
      assert.ok(tip.y>1,"end should be above the viewport");
    }
  }
  links.geometry.dispose();
  links.material.dispose();
  links.dispose();
});
