import * as THREE from "three";
import type {MusicTransport} from "./music-transport";

export const musicCenter = new THREE.Vector3(-1.01,1.318,.112);
export const musicDistance = .56;
export function musicCamera() {
  const camera = new THREE.PerspectiveCamera(33,16/9,.01,60);
  camera.position.copy(musicCenter);
  camera.position.y += musicDistance;
  camera.rotation.x = -Math.PI/2;
  camera.updateMatrixWorld();
  return camera;
}

// Full hit regions on the top-down view, in Blender metres.
const sizes:Record<string,[number,number]> = {
  Play_Pause:[.022,.032],Rewind:[.022,.032],Forward:[.022,.032],
  Jog_Wheel:[.082,.082],Volume_Knob:[.021,.019],Display:[.066,.012],
  Volume_Up:[.011,.011],Volume_Down:[.011,.011],
};

// The export combines the centre disk and outer rim in one nickel mesh.
// Assign only centre triangles to the same satin navy as the pendant.
function finishWheel(wheel:THREE.Object3D) {
  const nickel = wheel.getObjectByName("Jog_Wheel_1") as THREE.Mesh;
  const geometry = nickel.geometry;
  const indices = geometry.index!;
  const positions = geometry.attributes.position;
  const rim:number[] = [], hub:number[] = [];
  for (let i=0;i<indices.count;i+=3) {
    const v = indices.getX(i);
    const region = Math.hypot(positions.getX(v),positions.getY(v))<.011 ? hub : rim;
    region.push(v,indices.getX(i+1),indices.getX(i+2));
  }
  geometry.setIndex(rim.concat(hub));
  geometry.clearGroups();
  geometry.addGroup(0,rim.length,0);
  geometry.addGroup(rim.length,hub.length,1);
  nickel.material = [nickel.material as THREE.Material,
    new THREE.MeshStandardMaterial({color:0x03213e,roughness:.42,emissive:0x011124})];
}

function transportLights(key:THREE.Object3D) {
  key.getObjectByName("Play_Pause_2")!.visible = false;
  const cap = key.getObjectByName("Play_Pause_1") as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  const face = cap.material = cap.material.clone();
  // Cut the two glyphs through the key face. The OLEDs sit 0.14 mm below it
  // and share the key's hinge, so neither floats above the metal when pressed.
  face.onBeforeCompile = shader=>{
    shader.vertexShader = "varying vec3 keyPoint;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nkeyPoint=position*1000.;");
    shader.fragmentShader = "varying vec3 keyPoint;\n"+shader.fragmentShader.replace(
      "#include <clipping_planes_fragment>",`
      #include <clipping_planes_fragment>
      vec2 glyph = keyPoint.xy-vec2(0.,7.9);
      float bars = abs(abs(glyph.x-3.45)-1.35);
      bool pauseMark = bars<.79 && abs(glyph.y)<3.1;
      bool playMark = glyph.x > -6. && glyph.x < -.45 && abs(glyph.y)<(-.45-glyph.x)*.62;
      if (keyPoint.z>1. && (pauseMark || playMark)) discard;
    `);
  };
  const lights = [-.0033,.00345].map((x,i)=>{
    const led = new THREE.Mesh(new THREE.PlaneGeometry(.0064,.0074),
      new THREE.MeshStandardMaterial({color:0x03213e,emissive:0x03213e,roughness:.5}));
    led.name = i ? "Pause OLED" : "Play OLED";
    led.position.set(x,.0079,.00122);
    key.add(led);
    return led.material;
  });
  return (playing:boolean)=>{
    lights[0].emissiveIntensity = playing ? 0 : 30;
    lights[1].emissiveIntensity = playing ? 30 : 0;
  };
}

// Dimensions in Blender metres. The OLED sits inside a bevelled metal lip.
function oledPanel(display:THREE.Mesh) {
  const width=.064, height=.0106;
  function rounded(pad:number) {
    const shape = new THREE.Shape();
    const x=width/2+pad, y=height/2+pad, r=.0026+pad;
    shape.moveTo(-x+r,-y);
    shape.lineTo(x-r,-y);
    shape.absarc(x-r,-y+r,r,-Math.PI/2,0,false);
    shape.lineTo(x,y-r);
    shape.absarc(x-r,y-r,r,0,Math.PI/2,false);
    shape.lineTo(-x+r,y);
    shape.absarc(-x+r,y-r,r,Math.PI/2,Math.PI,false);
    shape.lineTo(-x,-y+r);
    shape.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5,false);
    return shape;
  }
  const pane = new THREE.ShapeGeometry(rounded(.0001),16);
  const uv = pane.attributes.uv;
  for (let i=0;i<uv.count;i++) {
    uv.setXY(i,.5+uv.getX(i)/width,.5+uv.getY(i)/height);
  }
  display.geometry.dispose();
  display.geometry = pane;
  display.position.z = .00795;
  const lip = rounded(.00095);
  lip.holes.push(rounded(0));
  const bezel = new THREE.Mesh(new THREE.ExtrudeGeometry(lip,{
    depth:.0007,bevelSegments:4,bevelSize:.00015,bevelThickness:.00016,curveSegments:16,
  }),new THREE.MeshStandardMaterial({color:0x303a43,metalness:.56,roughness:.32}));
  bezel.name = "OLED bezel";
  bezel.position.z = -.00032;
  display.add(bezel);
}

// The Blender model faces +Z. Lay the controls face-up with the volume
// knob toward the note and rest the lowest point on the painted desktop.
export function playerModel(model:THREE.Group) {
  model.rotation.x = -Math.PI/2;
  model.scale.setScalar(1.8);
  model.position.set(-1.01,0,.096);
  model.position.y = 1.2875-new THREE.Box3().setFromObject(model).min.y;
  model.updateMatrixWorld(true);
  model.traverse(part=>{
    if (!(part instanceof THREE.Mesh)) return;
    part.castShadow = true;
    part.receiveShadow = true;
  });

  const wheel = model.getObjectByName("Jog_Wheel")!;
  finishWheel(wheel);
  const glow = transportLights(model.getObjectByName("Play_Pause")!);
  const volumeKeys = ["Volume_Up","Volume_Down"].map(name=>{
    const part = model.getObjectByName(name)!;
    return {part,rest:part.position.z,depth:0};
  });
  const knob = model.getObjectByName("Volume_Knob")!;
  const output = model.getObjectByName("Volume_Level")!;
  const input = model.getObjectByName("Input_Level")!;
  const display = model.getObjectByName("Display") as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  const panel = document.createElement("canvas");
  oledPanel(display);
  panel.width = 768;
  panel.height = 140;
  const ctx = panel.getContext("2d")!;
  const map = new THREE.CanvasTexture(panel);
  map.flipY = true;
  map.colorSpace = THREE.SRGBColorSpace;
  display.material.map?.dispose();
  display.material.emissiveMap?.dispose();
  display.material.dispose();
  const screen = new THREE.MeshBasicMaterial({map,toneMapped:false});
  (display as THREE.Mesh).material = screen;
  const keys = ["Play_Pause","Rewind","Forward"].map(name=>{
    const part = model.getObjectByName(name)!;
    return {part,rest:part.position.clone(),angle:0};
  });
  let previous = "", version = 0, lastFrame = -1, lastSecond = -1, layout = "";
  const bounds = new THREE.Box3().setFromObject(model);
  const corners = Array.from({length:8},(_,i)=>new THREE.Vector3(
    i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z));
  return {
    outline(button:HTMLButtonElement,camera:THREE.Camera,width:number,height:number) {
      const box = new THREE.Box3().setFromPoints(corners.map(p=>p.clone().project(camera)));
      const side = Math.max((box.max.x-box.min.x)*width/2,(box.max.y-box.min.y)*height/2)+6;
      Object.assign(button.style,{left:((2+box.min.x+box.max.x)*width/4-side/2)+"px",
        top:((2-box.min.y-box.max.y)*height/4-side/2)+"px",width:side+"px",height:side+"px"});
    },
    project(controls:HTMLElement,camera:THREE.PerspectiveCamera,width:number,height:number) {
      const key = [width,height,camera.fov].join("/");
      if (key===layout) return;
      layout = key;
      for (const button of controls.querySelectorAll<HTMLButtonElement>("[data-part]")) {
        const name = button.dataset.part!;
        const [w,h] = sizes[name];
        const part = model.getObjectByName(name)!;
        const center = part.getWorldPosition(new THREE.Vector3());
        if (part===knob) center.z += .0085*model.scale.x;
        const depth = -center.clone().applyMatrix4(camera.matrixWorldInverse).z;
        const px = height*model.scale.x*camera.projectionMatrix.elements[5]/(2*depth);
        center.project(camera);
        Object.assign(button.style,{left:(1+center.x)*width/2+"px",top:(1-center.y)*height/2+"px",
          width:w*px+"px",height:h*px+"px"});
      }
    },
    update(title:string,audio:HTMLAudioElement|null,animate:boolean,deck?:MusicTransport,focused=false,now=0,dt=0) {
      const time = audio?.currentTime || 0;
      const playing = !!audio && !audio.paused && !audio.ended;
      const volume = deck?.volume ?? Math.round((audio?.volume ?? .62)*100);
      const artist = deck?.artist ?? "";
      const frame = Math.floor(now*.03);
      const tick = focused && frame!==lastFrame;
      if (tick && deck) {
        if (playing || deck.level) deck.sample();
        lastFrame = frame;
        if (playing || deck.level) version++;
      }
      const pressed = deck && now<deck.releaseAt ? deck.pressed : "";
      for (const key of keys) {
        const target = key.part.name===pressed ? .068 : 0;
        if (key.angle===target) continue;
        key.angle = animate ? THREE.MathUtils.damp(key.angle,target,36,dt) : target;
        if (Math.abs(key.angle-target)<.001) key.angle=target;
        // Hinge at the top edge, keeping it fixed as the lower edge dips.
        key.part.rotation.x = key.angle;
        key.part.position.y = key.rest.y+.0159*(1-Math.cos(key.angle));
        key.part.position.z = key.rest.z-.0159*Math.sin(key.angle);
        version++;
      }
      for (const key of volumeKeys) {
        const target = key.part.name===pressed ? .00052 : 0;
        if (key.depth===target) continue;
        key.depth = animate ? THREE.MathUtils.damp(key.depth,target,46,dt) : target;
        if (Math.abs(target-key.depth)<.00001) key.depth=target;
        key.part.position.z = key.rest-key.depth;
        version++;
      }
      const key = [title,artist,playing,volume].join("|");
      if (previous!==key) {
        previous = key;
        glow(playing);
        ctx.fillStyle = "#030608";
        ctx.fillRect(0,0,768,140);
        ctx.textAlign = "center";
        ctx.fillStyle = "#effaff";
        ctx.font = "bold 58px monospace";
        ctx.fillText(title,384,artist?63:90,696);
        if (artist) {
          ctx.fillStyle = "#8ad1ff";
          ctx.font = "bold 42px monospace";
          ctx.fillText(artist,384,114,696);
        }
        map.needsUpdate = true;
        knob.rotation.y = -volume*Math.PI/50;
        output.scale.y = Math.max(.001,volume/62);
        output.visible = volume>0;
        version++;
      }
      const level = deck?.level ?? 0;
      if (input.visible !== (level>0)) version++;
      input.visible = level>0;
      input.scale.y = Math.max(.001,level/.37);
      if (animate || !playing) {
        const angle = -time*Math.PI/15;
        const second = Math.floor(time);
        if (wheel.rotation.z!==angle && (focused ? !playing : second!==lastSecond)) version++;
        lastSecond = second;
        wheel.rotation.z = angle;
      }
      return version;
    },
  };
}
