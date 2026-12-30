"use client";
import { useEffect, useRef, type RefObject } from "react";
import { roomOcclusion, roomDust } from "./room-occlusion";
import { addFiberRelief } from "./surface-relief";
import { deskParallax, parallaxAxis } from "./room-parallax";
import { extendPullChain, housingOutline, raiseRoom, refineMouse } from "./desk-details";
import { convexMirror } from "./convex-mirror";
import { deskNote } from "./desk-note";
import { swivelChair } from "./swivel-chair";
import { fileDrawer } from "./file-drawer";
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import layout from "../../../../public/workspace/keyboard-note/layout.json";
import on from "../../../../public/workspace/Light_On.json";
import { lightingSettings as settings, applyBake } from "./workstation-lighting";

function restoreSurface(material: THREE.MeshStandardMaterial, anisotropy: number) {
  const name = material.name;
  const finish = (color: number, roughness: number, metalness = 0) => {
    material.color.setHex(color);
    material.roughness = roughness;
    material.metalness = metalness;
  };
  for (const map of [material.map, material.emissiveMap]) {
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = anisotropy;
    }
  }
  material.aoMapIntensity = settings.ambientOcclusion;
  for (const map of [material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap]) {
    if (map) map.colorSpace = THREE.NoColorSpace;
  }
  if (name.startsWith("Carpet")) {
    material.color.setRGB(1.1, 1.12, .96);
    if (material.map && material.normalMap) {
      for (const map of [material.map, material.normalMap]) {
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(33, 33);
        map.needsUpdate = true;
      }
    }
    material.normalScale.setScalar(.32);
    material.roughness = .96;
  } else if (name.startsWith("Wall")) finish(0x396349, .92);
  else if (name.startsWith("Chair mat")) finish(0x43584f, .87);
  else if (name.startsWith("Crumpled paper")) {
    material.normalScale.setScalar(.06);
    material.roughness = .96;
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        float paper = smoothstep(.22,.55,diffuseColor.g);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.84,.82,.76),.62*paper);
      `);
    };
  }
  else if (name.startsWith("Shell •")) finish(0xc3b79e,.52);
  else if (name.startsWith("Keycaps • pale")) finish(0xc1c3b9,.47);
  else if (name.startsWith("Modifiers")) finish(0xa8aba1,.5);
  else if (name.startsWith("Spacebar")) finish(0xc5aa7c,.48);
  else if (name.startsWith("Internal switch")) finish(0x474b42,.61,.3);
  else if (/weave|upholstery|cushion|fabric/i.test(name)) {
    material.color.setRGB(1.7, 1.72, 1.74);
    material.normalScale.setScalar(.52);
    material.roughness = .91;
  } else if (name.startsWith("Pearl grey piping")) finish(0xe6e4db, .85);
  else if (/powder coat/i.test(name)) finish(0x363838, .53, .32);
  else if (/polished dark steel/i.test(name)) finish(0x363838, .27, .9);
  else if (name.startsWith("Brushed steel")) finish(0xb6bcbd, .32, 1);
  else if (name.startsWith("Antique brass")) finish(0xd5a463, .28, .6);
  else if (name.startsWith("Computer")) {
    material.color.setRGB(.94, 1, 1.09);
    material.normalScale.setScalar(.25);
    material.roughness = .48;
  }
  else if (name.startsWith("Desk")) {
    material.normalScale.setScalar(.24);
    material.roughness = .61;
    // The exported cabinet charts sample black padding across visible faces.
    material.aoMap = null;
  }
  else if (name.startsWith("CRT")) {
    finish(0x111a2d, .19);
    if (material instanceof THREE.MeshPhysicalMaterial) {
      material.ior = 1.5;
      material.clearcoat = .16;
      material.clearcoatRoughness = .14;
    }
  }
}

function disposeScene(scene: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  const maps = new Set<THREE.Texture>();
  scene.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    obj.geometry.dispose();
    for (const mat of [obj.material].flat()) materials.add(mat);
  });
  for (const mat of materials) {
    for (const value of Object.values(mat)) if (value instanceof THREE.Texture) maps.add(value);
    mat.dispose();
  }
  for (const map of maps) map.dispose();
}

type Props = {
  motion: RefObject<{x:number;y:number}>;
  focusDrawer: () => void;
  focusMirror: () => void;
  noteStart: RefObject<HTMLButtonElement|null>;
  monitor: RefObject<HTMLButtonElement|null>;
  keyboard: RefObject<HTMLButtonElement|null>;
  chain: RefObject<HTMLButtonElement|null>;
  pullDistance: RefObject<number|null>;
  play: RefObject<((to:string, done:()=>void)=>void)|null>;
  pressedKeys: RefObject<ReadonlySet<string>>;
  dark: boolean;
};
export function LiveRoom({noteStart,focusMirror,focusDrawer,pressedKeys,motion,monitor,keyboard,chain,pullDistance,play: playRef,dark}:Props) {
  const mirrorButton = useRef<HTMLButtonElement>(null);
  const chairButton = useRef<HTMLButtonElement>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const approachMirror = useRef(focusMirror);
  useEffect(() => { approachMirror.current = focusMirror; }, [focusMirror]);
  const focus = useRef(focusDrawer);
  useEffect(() => { focus.current = focusDrawer; }, [focusDrawer]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lighting = useRef({dark, since:0});
  useEffect(()=>{ lighting.current={dark,since:performance.now()}; },[dark]);
  useEffect(()=>{
    const surface=canvas.current!;
    const renderer=new THREE.WebGLRenderer({canvas:surface,antialias:true});
    renderer.toneMapping = THREE.AgXToneMapping;
    const daylightExposure = settings.dayExposure;
    const mobile = matchMedia("(pointer: coarse), (max-width: 760px)").matches;
    const anisotropy = Math.min(mobile ? 4 : 8,renderer.capabilities.getMaxAnisotropy());
    renderer.toneMappingExposure = daylightExposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(mobile ? Math.min(devicePixelRatio,1.5) : THREE.MathUtils.clamp(devicePixelRatio,1.2,1.5));
    renderer.setSize(mobile ? 960 : 1600,mobile ? 540 : 900,false);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;
    const camera=new THREE.PerspectiveCamera(40,16/9,.01,60);
    RectAreaLightUniformsLib.init();
    const world=new THREE.Scene();
    const enhanced = !mobile && renderer.extensions.has("EXT_color_buffer_float");
    const occlusion = enhanced ? roomOcclusion(renderer,camera) : null;
    const dust = enhanced ? roomDust() : null;
    if (dust) world.add(dust);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const studio = new RoomEnvironment();
    const reflections = pmrem.fromScene(studio, .04);
    studio.dispose();
    pmrem.dispose();
    world.environment = reflections.texture;
    world.environmentIntensity = settings.environment;
    let disposed=false;
    let frame=0;
    let ready=false;
    let destination="desk";
    let started=0;
    let finish:(()=>void)|undefined;
    const start=camera.clone();
    const dayGlass = new THREE.Color(0x607c94);
    const daylight = {value:1};
    const glow = new THREE.RectAreaLight(settings.crtColor, 0);
    const key = new THREE.SpotLight(settings.mainColor, 0, 8, .89, .48);
    const bounceLight = new THREE.PointLight(settings.crtColor,0,1.65,2);
    const bakeWeight = {value:0};
    const drawerOpen = {value:0};
    let baked = false;
    const diffuse = new THREE.TextureLoader().load("/workspace/room-diffuse.png", () => {
      baked = true;
    });
    diffuse.colorSpace = THREE.NoColorSpace;
    let previousTime = performance.now();
    let exposure = daylightExposure;
    let day = 1;
    const fixtures = new Map<THREE.RectAreaLight, number>();
    const poses:Record<string,THREE.PerspectiveCamera>={};
    const aim = new THREE.Vector3();
    const startAim = new THREE.Vector3();
    const endAim = new THREE.Vector3();
    let origin = "desk";
    const depth = surface.parentElement!;
    const keycaps = new Map<string, {mesh: THREE.Object3D; rest: number}>();
    let previousKeys: ReadonlySet<string> | undefined;
    let keyboardDistance = 0;
    let departure: Animation | undefined;
    let mirror: ReturnType<typeof convexMirror> | undefined;
    let mirrorOutline: ReturnType<typeof housingOutline>;
    playRef.current=(to,done)=>{
      mirror?.stop();
      // Both DOM layers zoom around the frame center. Preserve even a partial
      // typing zoom when the game unmounts, then release it during the dolly.
      const game = depth.querySelector(".physical-keyboard");
      if (game && !reduced.matches) {
        const matrix = (node: Element) => {
          const value = getComputedStyle(node).transform;
          return value === "none" ? new DOMMatrix() : new DOMMatrix(value);
        };
        const current = matrix(depth).multiply(matrix(game));
        departure = depth.animate([{transform:current.toString()}, {transform:"none"}],
          {duration:950, easing:"ease-in-out"});
      }
      origin = destination;
      destination=to;
      started=performance.now();
      start.copy(camera);
      finish=done;
    };
    const ambient=new THREE.HemisphereLight(0xf0f8ff,0x99ae98,1.2);
    world.add(ambient);

    let extensionDistance = 0;
    const pull=new Map<THREE.Object3D,number>();
    let note: ReturnType<typeof deskNote>;
    let chair: ReturnType<typeof swivelChair> | undefined;
    let chairOutline: ReturnType<typeof housingOutline>;
    let previousAngle = 0;
    let drawer: ReturnType<typeof fileDrawer> | undefined;
    let previousAmount = 0;
    let glass:THREE.Mesh;

    const loader=new GLTFLoader();
    const cord=new THREE.Box3();
    const pullTip = new THREE.Vector3();
    const pullTop = new THREE.Vector3();
    let computerOutline: ReturnType<typeof housingOutline>;
    let keyboardOutline: ReturnType<typeof housingOutline>;
    let lastFrame = "";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const approach = (value:number, target:number, speed:number, dt:number) => {
      const next = target + (value-target)*Math.exp(-speed*dt);
      return reduced.matches || Math.abs(next-target)<.002 ? target : next;
    };
    const easeX = parallaxAxis(), easeY = parallaxAxis();
    const draw=(now:number)=>{
      frame=requestAnimationFrame(draw);
      if(!ready)return;
      const target=poses[destination];
      const t=finish && !reduced.matches?Math.min(1,(now-started)/1500):1;
      const ease = THREE.MathUtils.smoothstep(t, 0, 1);
      const proximity = destination === "keyboard" ? ease : origin === "keyboard" ? 1 - ease : 0;
      if (finish) {
        depth.style.setProperty("--arrival-scale", String(reduced.matches ? 1 : 1 + .025 * proximity));
      }
      camera.position.lerpVectors(start.position,target.position,ease);
      camera.quaternion.slerpQuaternions(start.quaternion,target.quaternion,ease);
      // The Blender entrance tracks the subject early, with a slower final approach.
      const fromDesk = origin === "desk";
      if (finish && t < 1 && (fromDesk || destination === "desk")) {
        const wide = fromDesk ? start : target;
        const close = fromDesk ? target : start;
        const subject = fromDesk ? destination : origin;
        const focusDistance = subject === "mirror" ? 1 : subject === "drawer" ? 2.6 : subject === "monitor" ? 1.66 : keyboardDistance;
        close.getWorldDirection(endAim).multiplyScalar(focusDistance).add(close.position);
        wide.getWorldDirection(startAim).multiplyScalar(wide.position.distanceTo(endAim)).add(wide.position);
        const travel = fromDesk ? ease : 1 - ease;
        camera.lookAt(aim.lerpVectors(startAim, endAim, 1 - (1 - travel) ** 3));
      }
      camera.fov=THREE.MathUtils.lerp(start.fov,target.fov,ease);
      const aspect = surface.clientWidth / Math.max(1, surface.clientHeight);
      camera.aspect = THREE.MathUtils.lerp(start.aspect, destination === "desk" || destination === "mirror" || destination === "drawer" ? aspect : 16 / 9, ease);
      if (destination === "desk") {
        const fittedFov = THREE.MathUtils.radToDeg(2 * Math.atan(
          Math.tan(THREE.MathUtils.degToRad(target.fov / 2)) * (16 / 9) / aspect
        ));
        camera.fov = THREE.MathUtils.lerp(start.fov, fittedFov, ease);
      }
      const dt = Math.max(0,(now-previousTime)/1000);
      previousTime = now;
      const resting = reduced.matches || destination!=="desk" || t<1;
      const lookX = easeX(motion.current.x,dt,resting);
      const lookY = easeY(motion.current.y,dt,resting);
      camera.updateProjectionMatrix();
      if (destination==="desk" && t===1) {
        deskParallax(camera,lookX,lookY);
      } else if (finish && fromDesk) {
        // Ease the lens offset away along with the camera slide.
        camera.projectionMatrix.elements[8] = start.projectionMatrix.elements[8]*(1-ease);
        camera.projectionMatrix.elements[9] = start.projectionMatrix.elements[9]*(1-ease);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      camera.updateMatrixWorld();
      const night=lighting.current.dark;
      mirror!.setView(destination==="mirror" && t===1,night);
      const elapsed=now-lighting.current.since;
      day = approach(day,night ? 0 : 1,night ? 26 : 8,dt);
      const targetExposure = night ? (elapsed < 1400 && !reduced.matches ? .35 : settings.nightExposure) : daylightExposure;
      exposure = approach(exposure,targetExposure,night ? (elapsed < 1400 ? 11 : settings.darkSpeed) : settings.lightSpeed,dt);
      const amount = drawer!.update(dt,reduced.matches);
      const angle = chair!.update(dt,reduced.matches);
      const movingFurniture = angle !== previousAngle || amount !== previousAmount;
      if (movingFurniture) renderer.shadowMap.needsUpdate = true;
      previousAngle = angle;
      previousAmount = drawerOpen.value = amount;
      const spin = chair!.spin;
      const noteVersion = note.update(noteStart.current,t===1 && !!finish);
      // Convert pointer travel in CSS pixels into vertical travel at the pendant.
      const drag = pullDistance.current;
      if (drag !== null && !cord.isEmpty()) {
        const depth = -cord.getCenter(pullTip).setY(cord.min.y).applyMatrix4(camera.matrixWorldInverse).z;
        extensionDistance = Math.min(.2, 2*drag*depth/(Math.max(1,surface.clientHeight)*camera.projectionMatrix.elements[5]));
      } else {
        extensionDistance = approach(extensionDistance,0,19,dt);
      }
      const state = finish ? "" : `${extensionDistance}:${movingFurniture}:${mirror!.frame()}:${noteVersion}:${!!noteStart.current}:${spin}:${angle}:${amount}:${surface.clientWidth}:${aspect}:${destination}:${lookX}:${lookY}:${day}:${exposure}:${baked}:${elapsed<550?elapsed:0}:${!!monitor.current}`;
      const pressed = pressedKeys.current;
      if(state===lastFrame && !finish && previousKeys === pressed)return;
      if (previousKeys !== pressed) {
        for (const [code, {mesh, rest}] of keycaps) {
          mesh.position.y = rest - (pressed.has(code) ? .004 : 0);
        }
        previousKeys = pressed;
        renderer.shadowMap.needsUpdate = true;
      }
      lastFrame=state;
      renderer.toneMappingExposure = exposure;
      bakeWeight.value = baked ? day : 0;
      ambient.intensity = settings.fill * day;
      world.environmentIntensity = settings.environment * day;
      for (const [light, intensity] of fixtures) light.intensity = intensity * day;
      key.intensity = settings.mainIntensity * day;
      glow.intensity = settings.crtSpill * (1-day);
      bounceLight.intensity = settings.bezelBounce * (1-day);
      const material=glass.material as THREE.MeshStandardMaterial;
      daylight.value = day;
      material.emissive.set(settings.crtColor).lerp(dayGlass,day);
      // The desktop supplies the phosphor image at close range. Leave dark
      // glass behind its curved edges instead of a second illuminated rim.
      const display = destination === "monitor" ? ease : origin === "monitor" ? 1-ease : 0;
      material.emissiveIntensity = (1-display)*(.36*day + settings.crtEmission*(1-day)/Math.max(.68,exposure));
      const bounce = -extensionDistance + (drag === null && !reduced.matches && elapsed<550
        ? -.055*Math.sin(elapsed*.014)*Math.exp(-elapsed/210) : 0);
      for(const [link,rest] of pull) {
        link.position.y=rest+bounce;
        link.visible = !night || link.name === "Brass pull";
      }
      if (!finish && noteStart.current) note.project(noteStart.current,camera,surface.clientWidth,surface.clientHeight);
      if (!finish && monitor.current) {
        computerOutline(monitor.current,camera,surface.clientWidth,surface.clientHeight);
      }
      if (!finish && keyboard.current) {
        keyboardOutline(keyboard.current,camera,surface.clientWidth,surface.clientHeight);
      }
      if (!finish && (destination==="desk" || destination==="drawer" || destination==="mirror") && mirrorButton.current) {
        const button = mirrorButton.current;
        mirrorOutline(button,camera,surface.clientWidth,surface.clientHeight);
        if (destination==="mirror") depth.style.setProperty("--mirror-left",button.style.left);
      }
      if(destination==="desk" && !finish) {
        if(chairButton.current && !spin) chairOutline(chairButton.current,camera,surface.clientWidth,surface.clientHeight);
        if(chain.current && !cord.isEmpty()) {
          const button = chain.current;
          const width = surface.clientWidth, height = surface.clientHeight;
          cord.getCenter(pullTip);
          pullTip.y = cord.min.y+bounce;
          pullTop.copy(pullTip).setY(cord.max.y+bounce).project(camera);
          pullTip.project(camera);
          const top = 3;
          // Intersect the projected chain with the viewport edge so its
          // offscreen continuation doesn't pull the hit area sideways.
          const fraction = THREE.MathUtils.clamp((1-pullTip.y)/(pullTop.y-pullTip.y),0,1);
          pullTop.lerpVectors(pullTip,pullTop,fraction);
          const bottom = (1-pullTip.y)*height/2+6;
          const center = (2+pullTop.x+pullTip.x)*width/4;
          const boxWidth = Math.max(44,(bottom-top)*.15);
          Object.assign(button.style,{left:center-boxWidth/2+"px",top:top+"px",
            width:boxWidth+"px",height:bottom-top+"px"});
        }
      }
      if (destination === "desk" || destination === "drawer")
        drawer!.project(camera,surface.clientWidth,surface.clientHeight);
      if (dust) dust.material.opacity = .17*day*(1-display);
      if (!night && (destination==="desk" || destination==="drawer" || destination==="mirror")) {
        mirror!.capture(renderer,world,`${baked}:${angle}:${amount}:${day===1}`,now,!movingFurniture || t===1 && !!finish);
      }
      if (occlusion) occlusion.render(world,chair!.pivot.position,spin);
      else renderer.render(world,camera);
      if(t===1&&finish){const done=finish;finish=undefined;done();}
    };
    loader.load("/workspace/Light_On.glb?baked=1",gltf=>{
      if(disposed){
        disposeScene(gltf.scene);
        return;
      }
      world.add(gltf.scene);
      gltf.scene.traverse(obj=>{ if(obj.userData.name) obj.name=obj.userData.name; });
      raiseRoom(gltf.scene);
      const prepared = new Set<THREE.MeshStandardMaterial>();
      const reliefMaterials = new Set<THREE.MeshStandardMaterial>();
      const chainMetal = new THREE.MeshStandardMaterial({color:0xbcbab2, metalness:.9, roughness:.28});
      const wide=gltf.cameras[0] as THREE.PerspectiveCamera;
      poses.desk=camera.clone();
      poses.desk.position.copy(wide.getWorldPosition(new THREE.Vector3()));
      poses.desk.quaternion.copy(wide.getWorldQuaternion(new THREE.Quaternion()));
      poses.desk.rotateX(.0075);
      poses.desk.fov = wide.fov*1.04;
      glass=gltf.scene.getObjectByName("Curved glass") as THREE.Mesh;
      // Increase the crown of the curved glass while keeping its rim seated.
      const vertices = glass.geometry.getAttribute("position");
      glass.geometry.computeBoundingBox();
      const bounds = glass.geometry.boundingBox!;
      const middle = bounds.getCenter(new THREE.Vector3());
      const radius = bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
      const glowProfile = new Float32Array(vertices.count);
      for (let i=0; i<vertices.count; i++) {
        const x = (vertices.getX(i)-middle.x)/radius.x;
        const y = (vertices.getY(i)-middle.y)/radius.y;
        const crown = (1-x*x)*(1-y*y);
        vertices.setZ(i,vertices.getZ(i)+.018*crown);
        glowProfile[i] = THREE.MathUtils.smoothstep(crown,0,.65);
      }
      // Fade the daytime phosphor toward the bezel without dimming reflections.
      glass.geometry.setAttribute("phosphor",new THREE.BufferAttribute(glowProfile,1));
      const crt = glass.material as THREE.MeshStandardMaterial;
      crt.onBeforeCompile = shader => {
        shader.uniforms.daylight = daylight;
        shader.vertexShader = "attribute float phosphor; varying float vPhosphor;\n" +
          shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\n vPhosphor = phosphor;");
        shader.fragmentShader = "uniform float daylight; varying float vPhosphor;\n" +
          shader.fragmentShader.replace("#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\n totalEmissiveRadiance *= mix(1., .38 + .62*vPhosphor, daylight);");
      };
      vertices.needsUpdate = true;
      glass.geometry.computeVertexNormals();
      glass.geometry.computeBoundingBox();
      glass.geometry.computeBoundingSphere();
      const screen=new THREE.Box3().setFromObject(glass);
      const keyboardRoot = gltf.scene.getObjectByName("Keyboard and note")!;
      // Move each cap with its legends in the keyboard's local coordinates.
      for (const {code, object} of layout.keys) {
        const mesh = keyboardRoot.getObjectByName(object);
        if (mesh) keycaps.set(code, {mesh, rest: mesh.position.y});
      }
      computerOutline = housingOutline(gltf.scene,["ABS face","Macintosh deep rear ABS shell",
        "Macintosh lower front with grille","Macintosh bottom identification strip","Macintosh ribbed base"]);
      keyboardOutline = housingOutline(keyboardRoot,["Lower ABS pan","Upper wedge ABS shell"]);
      gltf.scene.traverse(obj=>{
        if(obj instanceof THREE.Mesh){
          if (obj.name.startsWith("Pull chain link")) obj.material = chainMetal;
          for (const material of [obj.material].flat()) {
            if (material instanceof THREE.MeshStandardMaterial && !prepared.has(material)) {
              restoreSurface(material,anisotropy);
              prepared.add(material);
            }
          }
          if (obj.name === "Square edged painted wood tabletop") {
            // Keep the timber UVs and exact surface height. Narrow the exported
            // bevel and give the wide faces flat normals for a crisp paint edge.
            const geometry = obj.geometry;
            geometry.computeBoundingBox();
            const half = geometry.boundingBox!.max;
            const positions = geometry.getAttribute("position");
            const normals = geometry.getAttribute("normal");
            const p = new THREE.Vector3();
            for (let i=0;i<positions.count;i++) {
              p.fromBufferAttribute(positions,i);
              for (const axis of ["x","y","z"] as const) {
                const inset = half[axis]-Math.abs(p[axis]);
                if (inset <= .00081) p[axis] = Math.sign(p[axis])*(half[axis]-inset*.35);
                if (inset < .000001) {
                  const n = new THREE.Vector3();
                  n[axis] = Math.sign(p[axis]);
                  normals.setXYZ(i,n.x,n.y,n.z);
                }
              }
              positions.setXYZ(i,p.x,p.y,p.z);
            }
          }
          applyBake(obj,diffuse,bakeWeight,drawerOpen);
          if (enhanced && obj.material instanceof THREE.MeshStandardMaterial &&
              !reliefMaterials.has(obj.material)) {
            addFiberRelief(obj.material);
            reliefMaterials.add(obj.material);
          }
          if (obj.name.startsWith("Paper note")) {
            const normals = obj.geometry.getAttribute("normal");
            const n = new THREE.Vector3();
            for (let i=0;i<normals.count;i++) {
              n.fromBufferAttribute(normals,i);
              n.set(n.x*.25,n.y,n.z*.25).normalize();
              normals.setXYZ(i,n.x,n.y,n.z);
            }
          }
          obj.castShadow=true;
          obj.receiveShadow=!obj.name.startsWith("Paper note");
          if(obj.name === "Brass pull" || obj.name.startsWith("Pull chain link")){
            obj.castShadow = false;
            pull.set(obj,obj.position.y);
            cord.expandByObject(obj);
          }
        }
      });
      if (!cord.isEmpty()) {
        const extension = extendPullChain(cord,chainMetal);
        gltf.scene.add(extension);
        pull.set(extension,0);
      }
      mirror = convexMirror(gltf.scene,mirrorButton.current!,()=>approachMirror.current(),mobile ? 24 : 32);
      const frame = gltf.scene.getObjectByName("Poster thin grey frame")!;
      poses.mirror = camera.clone();
      poses.mirror.position.copy(frame.getWorldPosition(new THREE.Vector3()));
      poses.mirror.position.z += 1;
      poses.mirror.fov = 38;
      mirrorOutline = housingOutline(gltf.scene,["Mirror housing","Mirror visor","Mirror visor lip"]);
      note = deskNote(keyboardRoot);
      refineMouse(gltf.scene);

      chair = swivelChair(gltf.scene,chairButton.current!);
      const silhouette = chair.pivot.children.filter(part =>
        /^(High padded back|Armrest|Bent steel arm|Seat cushion|Steel seat frame|Underside seat mechanism)/.test(part.name));
      chairOutline = housingOutline(chair.pivot,silhouette.map(part=>part.name),chair.pivot,"square");
      drawer = fileDrawer(gltf.scene,drawerButton.current!,() => focus.current());
      poses.drawer = camera.clone();
      poses.drawer.position.set(1.68,2.28,3.14);
      poses.drawer.lookAt(.76,1.46,.88);
      poses.drawer.fov = 48;
      const center=screen.getCenter(new THREE.Vector3());
      center.z=screen.max.z;
      poses.monitor=camera.clone();
      poses.monitor.position.copy(center).add(new THREE.Vector3(0,0,1.66));
      // Match the projected glass to the desktop overlay (73.5% of frame height).
      const glassHeight = screen.getSize(new THREE.Vector3()).y;
      poses.monitor.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan(glassHeight / (2 * .735 * (poses.monitor.position.z - screen.min.z)))
      );
      poses.keyboard=camera.clone();
      // build_keyboard_game.py used a 3x keyboard, a 36 mm sensor and a
      // 48 mm lens. Convert Blender Z-up offsets into the GLB parent space.
      const localPoint = (x:number,y:number,z:number) =>
        keyboardRoot.localToWorld(new THREE.Vector3(x,y,z).divideScalar(3));
      const typingTarget = localPoint(-.28,.07,-.04);
      poses.keyboard.position.copy(localPoint(-.28,1.87,1.21));
      poses.keyboard.lookAt(typingTarget);
      keyboardDistance = poses.keyboard.position.distanceTo(typingTarget);
      poses.keyboard.fov = THREE.MathUtils.radToDeg(2 * Math.atan(36 * 9 / (16 * 2 * 48)));
      for(const [name,source] of Object.entries(on)){
        const fixture=gltf.scene.getObjectByName(name);
        if(!fixture)continue;
        const ceiling = name.startsWith("Ceiling");
        const height = ceiling ? .25 : name.endsWith(".001") ? 1.8 : 2.3;
        const light = new THREE.RectAreaLight(new THREE.Color().fromArray(source.color), 0, source.size, height);
        if (ceiling) light.color.set(settings.mainColor);
        light.name = name;
        light.position.copy(fixture.getWorldPosition(new THREE.Vector3()));
        light.quaternion.copy(fixture.getWorldQuaternion(new THREE.Quaternion()));
        fixtures.set(light, ceiling ? settings.ceilingPanel : settings.reflectionCards);
        world.add(light);
        if (ceiling) {
          key.position.copy(light.position).add(new THREE.Vector3(0, .75, .38));
          key.target.position.set(0, .85, .15);
          key.castShadow = true;
          key.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
          const deskBounds = new THREE.Box3();
          for (const name of ["Square edged painted wood tabletop", "Chair floor protector", "Cabinet floor protector", "Curved glass"]) {
            const part = gltf.scene.getObjectByName(name);
            if (part) deskBounds.expandByObject(part);
          }
          const bounds = deskBounds.getBoundingSphere(new THREE.Sphere());
          const distance = key.position.distanceTo(bounds.center);
          key.shadow.camera.near = Math.max(.1, distance - bounds.radius - .4);
          key.distance = distance + bounds.radius + 1;
          key.shadow.camera.far = key.distance;
          key.shadow.focus = .85;
          key.shadow.radius = settings.shadowSoftness * (mobile ? .5 : enhanced ? 1.3 : 1);
          key.shadow.normalBias = .0015;
          key.shadow.bias = -.00008;
          world.add(key, key.target);
        }
      }
      const size = screen.getSize(new THREE.Vector3());
      const outward = new THREE.Vector3(0,0,1).applyQuaternion(glass.getWorldQuaternion(new THREE.Quaternion()));
      glow.width = size.x;
      glow.height = size.y;
      glow.position.copy(center).addScaledVector(outward,size.z*1.35);
      glow.lookAt(glow.position.clone().add(outward).add(new THREE.Vector3(0,-.33,0)));
      bounceLight.position.copy(glow.position).addScaledVector(outward,size.x*.46);
      bounceLight.position.y -= size.y*.52;
      world.add(glow,bounceLight);
      camera.copy(poses.desk);
      if(finish)start.copy(camera);
      renderer.shadowMap.needsUpdate=true;
      ready=true;
      draw(performance.now());
    });
    return ()=>{
      disposed=true;
      mirror?.dispose();
      chair?.dispose();
      drawer?.dispose();
      departure?.cancel();
      playRef.current=null;
      cancelAnimationFrame(frame);
      disposeScene(world);
      diffuse.dispose();
      key.dispose();
      reflections.dispose();
      occlusion?.dispose();
      dust?.geometry.dispose();
      dust?.material.dispose();
      renderer.dispose();
    };
  },[motion,monitor,keyboard,chain,pullDistance,playRef,pressedKeys,noteStart]);
  return <>
    <canvas ref={canvas} className="live-room" aria-hidden="true"/>
    <button ref={mirrorButton} className="wall-mirror monitor-hotspot" aria-label="mirror" aria-pressed="false">
      <svg aria-hidden="true"><polygon /></svg><span aria-live="polite">mirror</span>
    </button>
    <button ref={chairButton} className="chair-swivel monitor-hotspot" aria-label="Rotate chair"
      aria-describedby="chair-instructions">
      <svg aria-hidden="true"><polygon /></svg>
    </button>
    <span className="typing-sr-only" id="chair-instructions">Click to nudge or drag sideways to spin. Left and right arrows turn the chair.</span>
    <button ref={drawerButton} className="drawer-pull monitor-hotspot" aria-label="File drawer"
      title="Tap to focus, double-tap to open, or drag the drawer front. Home closes and End opens.">
      <svg aria-hidden="true"><polygon /></svg><span>drawer</span>
    </button>
  </>;
}
