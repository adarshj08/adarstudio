import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {cupCamera,frameCup,paperCamera,paperFov,penMotion,penNames,writingPen} from "./stationery.ts";
import {gmailDraft} from "./contact-note.ts";

test("Gmail draft keeps the recipient fixed and encodes visitor text",()=>{
  const draft=new URL(gmailDraft("A & B","a+b@example.org","Hi!\n&to=someone@example.com"));
  assert.deepEqual(draft.searchParams.getAll("to"),["adarshkj08@gmail.com"]);
  assert.equal(draft.searchParams.get("body"),"Hi!\n&to=someone@example.com\n\nA & B\na+b@example.org");
});

test("the wall-facing view keeps each pen draggable, catches rim drops and shows desk landings",async()=>{
  const bytes=await readFile(new URL("../../../../public/workspace/Light_On.glb",import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:"testTexture",loadTexture:async()=>new THREE.Texture()}));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  scene.traverse(obj=>{if(obj.userData.name)obj.name=obj.userData.name;});
  scene.updateMatrixWorld(true);
  const sheet=scene.getObjectByName("Stacked blue stationery.003");
  const cup=scene.getObjectByName("Open pen holder");
  const pens=penNames.map((name,i)=>penMotion(scene.getObjectByName(name),i));
  const bounds=object=>new THREE.Box3().setFromObject(object,true);
  const table=scene.getObjectByName("Square edged painted wood tabletop");
  const cameras=[.96,1,4/3,16/9,1.97].map(aspect=>{
    const camera=cupCamera();
    frameCup(camera,aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const ray=new THREE.Raycaster();
    for(const x of [-1,1]) for(const y of [-1]){
      ray.setFromCamera(new THREE.Vector2(x,y),camera);
      assert.ok(ray.intersectObject(table,false).length,"floor visible at "+[aspect,x,y]);
    }
    ray.setFromCamera(new THREE.Vector2(0,.3),camera);
    assert.equal(ray.intersectObject(scene,true)[0].object.name,"Green partition wall");
    return camera;
  });
  function checkFrame(object) {
    object.updateWorldMatrix(true,false);
    const vertices=object.geometry.getAttribute("position");
    const point=new THREE.Vector3();
    for(const camera of cameras){
      const matrix=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(object.matrixWorld);
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(matrix);
        if(Math.abs(point.x)>1 || Math.abs(point.y)>1) assert.fail(object.name+" clipped at "+[camera.aspect,point.x,point.y]);
      }
    }
  }
  checkFrame(cup);
  checkFrame(scene.getObjectByName("Cup curved handle"));
  for(const motion of pens) {
    const pen=motion.mesh;
    const home=pen.position.clone(),rotation=pen.quaternion.clone();
    for(const x of [.50,.96]){
      motion.grab();
      for(let frame=0;frame<20;frame++) motion.update(1/60,false);
      assert.ok(bounds(pen).min.y>bounds(cup).max.y);
      motion.drag(x,1.81);
      for(let frame=0;frame<20;frame++) motion.update(1/60,false);
      assert.ok(Math.abs(pen.position.x-x)<.001);
      motion.release();
      let bounce=false;
      for(let frame=0;frame<120;frame++){
        const y=pen.position.y;
        motion.update(1/60,false);
        checkFrame(pen);
        if(y<1.33 && pen.position.y>y) bounce=true;
        assert.ok(bounds(pen).min.y>=1.2874);
      }
      assert.ok(bounce);
      assert.equal(motion.update(1/60,false),false);
      assert.ok(Math.abs(bounds(pen).min.y-(x<.7?1.2875:1.304))<.0003);
      scene.updateMatrixWorld(true);
      for(const camera of cameras){
        const ray=new THREE.Raycaster(camera.position,pen.position.clone().sub(camera.position).normalize());
        assert.equal(ray.intersectObject(scene,true)[0].object.name,pen.name);
      }
      motion.grab();
      motion.drag(.72,1.87);
      for(let frame=0;frame<20;frame++) motion.update(1/60,false);
      motion.release();
      for(let frame=0;frame<100;frame++) motion.update(1/60,false);
      assert.deepEqual(pen.position,home);
      assert.ok(pen.quaternion.equals(rotation));
    }
  }
  const writer=writingPen(pens[1].mesh);
  const camera=paperCamera(sheet);
  for(const aspect of [4/3,16/9,21/9]){
    camera.aspect=aspect;
    camera.fov=paperFov(aspect);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const top=sheet.localToWorld(new THREE.Vector3(.32,.001,-.21));
    const ray=new THREE.Raycaster(camera.position,new THREE.Vector3(0,-1,0));
    assert.equal(ray.intersectObject(scene,true)[0].object.name,sheet.name);
    const canvas={getBoundingClientRect:()=>({left:0,top:0,width:aspect*800,height:800})};
    for(let frame=0;frame<90;frame++) writer({x:aspect*400+40,y:480},camera,canvas,1/60,false);
    const nib=pens[1].mesh.children.at(-1);
    const projected=nib.localToWorld(new THREE.Vector3(0,.0105,0)).project(camera);
    assert.ok(Math.abs(projected.x*aspect*400-40)<.01 && Math.abs(projected.y+.2)<.001);
    writer(null,camera,canvas,0,true);
    top.project(camera);
    assert.ok(Math.abs(top.x-Math.min(.76,1.12/aspect))<.002);
    assert.ok(Math.abs(top.y-Math.min(.76*aspect,1.12)*.42/.64)<.002);
  }
});
