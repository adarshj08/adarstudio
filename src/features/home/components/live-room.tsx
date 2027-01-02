"use client";
import { desktopImprint } from "./desktop-imprint";
import { LedLoadingBar } from "./computer-power";
import { preload } from "react-dom";
import { useEffect, useRef, type RefObject } from "react";
import { roomOcclusion, roomDust, directMotion } from "./room-occlusion";
import { addFiberRelief, addWallPlaster, installCloth, plasterTexture } from "./surface-relief";
import { monitorFade, monitorPower } from "./monitor-power";
import { cupCamera, cupDistance, frameCup, penNames, penMotion, writingPen, paperCamera, paperDistance, paperFov } from "./stationery";
import { cameraFlight } from "./camera-flight";
import { deskParallax, parallaxAxis } from "./room-parallax";
import { balloonOcclusion, screenHull, housingOutline, roomPendant, raiseRoom, refineMouse } from "./desk-details";
import { heliumBalloon } from "./helium-balloon";
import { convexMirror } from "./convex-mirror";
import { MusicPlayer } from "./music-player";
import { MusicTransport } from "./music-transport";
import { musicCamera, musicCenter, musicDistance, playerModel } from "./player-model";
import { deskNote } from "./desk-note";
import { swivelChair } from "./swivel-chair";
import { fileDrawer } from "./file-drawer";
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { letterTexture } from "./letter-texture";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { screenState, previewInterval, tightenBounds } from "./room-performance";
import { modelData } from "./model-data";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import layout from "../../../../public/workspace/keyboard-note/layout.json";
import on from "../../../../public/workspace/Light_On.json";
import { lightingSettings as settings, applyBake } from "./workstation-lighting";

const setDecoderWorkers=MeshoptDecoder.useWorkers;
const roomURL=process.env.ROOM_MODEL || "/workspace/Light_On.glb?baked=1";
const balloonURL=process.env.BALLOON_MODEL || "/workspace/helium-balloon.glb";
const playerURL=process.env.PLAYER_MODEL || "/workspace/music-player.glb";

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
  if (name.startsWith("Wall")) finish(0x396349, .92);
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
  clothURL:string;
  captureDesktop: RefObject<(() => void)|null>;
  computerOn: boolean;
  togglePower: () => void;
  motion: RefObject<{x:number;y:number}>;
  focusPaper: () => void;
  focusCup: () => void;
  cupFocused: boolean;
  caret: RefObject<{x:number;y:number;layer:HTMLElement}|null>;
  focusMusic: () => void;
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
export function LiveRoom({clothURL,captureDesktop:captureRef,computerOn,togglePower,noteStart,focusPaper,focusCup,cupFocused,caret,focusMusic,focusMirror,focusDrawer,pressedKeys,motion,monitor,keyboard,chain,pullDistance,play: playRef,dark}:Props) {
  const loading=useRef<HTMLDivElement>(null);
  preload(roomURL,{as:"fetch",crossOrigin:"anonymous",fetchPriority:"high"});
  const penButtons=useRef<(HTMLButtonElement|null)[]>([]);
  const drag=useRef<{id:number;index:number;dx:number;dy:number}|null>(null);
  const lens=useRef<THREE.PerspectiveCamera|null>(null);
  const cupButton = useRef<HTMLButtonElement>(null);
  const paperButton = useRef<HTMLButtonElement>(null);
  const pens=useRef<ReturnType<typeof penMotion>[]>([]);
  const powerButton = useRef<HTMLButtonElement>(null);
  const power = useRef(computerOn);
  useEffect(()=>{ power.current = computerOn; },[computerOn]);
  const musicButton = useRef<HTMLButtonElement>(null);
  const music = useRef<MusicTransport|null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const balloonButton = useRef<HTMLButtonElement>(null);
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
    const loaderPanel=loading.current!;
    let loaded=0;
    const progress=(value:number)=>{
      if(abort.signal.aborted || value<=loaded) return;
      loaded=value;
      loaderPanel.style.setProperty("--led-progress",String(value));
    };
    const options=new URLSearchParams(location.search);
    const adaptive=options.get("adaptive")!=="0";
    const abort=new AbortController();
    progress(8);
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
    lens.current=camera;
    RectAreaLightUniformsLib.init();
    const world=new THREE.Scene();
    const enhanced = !mobile && renderer.extensions.has("EXT_color_buffer_float");
    const occlusion = enhanced ? roomOcclusion(renderer,camera,options.get("blur")!=="0") : null;
    const directBlur = !enhanced && options.get("blur")!=="0" ? directMotion(renderer,camera) : null;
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
    const flight = cameraFlight();
    const glassReflection = {value:1};
    let finish:(()=>void)|undefined;
    const start=camera.clone();
    const daylight = {value:1};
    let powerKey: ReturnType<typeof monitorPower>;
    // Reuse the same texture throughout a power transition.
    const preview = document.createElement("canvas");
    preview.width = 640;
    preview.height = 480;
    let overlay:HTMLCanvasElement|null=null;
    let captureID=0;
    const phosphor = new THREE.CanvasTexture(preview);
    phosphor.colorSpace = THREE.SRGBColorSpace;
    const paintScreen = (on:boolean,wallpaper?:HTMLCanvasElement|null)=>{
      const ctx = preview.getContext("2d")!;
      ctx.setTransform(2,0,0,2,0,0);
      ctx.fillStyle = on ? "#587da2" : "#fff";
      ctx.fillRect(0,0,320,240);
      if (on) {
        // Match the live canvas's centered object-fit: cover crop.
        if (wallpaper?.width && wallpaper.height) {
          const scale = Math.max(320/wallpaper.width,226/wallpaper.height);
          const w = wallpaper.width*scale, h = wallpaper.height*scale;
          ctx.drawImage(wallpaper,(320-w)/2,14+(226-h)/2,w,h);
          if(wallpaper.classList.contains("rain-landscape") && wallpaper.nextElementSibling instanceof HTMLCanvasElement){
            ctx.save();
            ctx.globalCompositeOperation="screen";
            ctx.drawImage(wallpaper.nextElementSibling,(320-w)/2,14+(226-h)/2,w,h);
            ctx.restore();
          }
        }
        if(overlay) ctx.drawImage(overlay,0,0,320,240);
        else {
          ctx.fillStyle = "#ecede5";
          ctx.fillRect(0,0,320,14);
        }
      }
      phosphor.needsUpdate = true;
    };
    paintScreen(false);
    const glow = new THREE.RectAreaLight(settings.crtColor, 0);
    const key = new THREE.SpotLight(settings.mainColor, 0, 8, .89, .48);
    const bounceLight = new THREE.PointLight(settings.crtColor,0,1.65,2);
    const bakeWeight = {value:0};
    const drawerOpen = {value:0};
    let baked = false;
    let plaster:THREE.DataTexture|undefined;
    const diffuse = new THREE.TextureLoader().load(process.env.DIFFUSE || "/workspace/room-diffuse.png", () => {
      baked = true;
    });
    diffuse.colorSpace = THREE.NoColorSpace;
    let previousTime = performance.now();
    let exposure = daylightExposure;
    let day = 1;
    const fixtures = new Map<THREE.RectAreaLight, number>();
    const poses:Record<string,THREE.PerspectiveCamera>={};
    poses.cup = cupCamera();
    const distances:Record<string,number> = {cup:cupDistance,desk:0,monitor:1.66,mirror:1,drawer:2.6,music:musicDistance};
    let origin = "desk";
    const depth = surface.parentElement!;
    const compact = matchMedia("(max-width: 700px)");
    let initialWidth = 0;
    const keycaps = new Map<string, {mesh: THREE.Object3D; rest: number}>();
    let previousKeys: ReadonlySet<string> | undefined;
    let framing: Animation | undefined;
    let mirror: ReturnType<typeof convexMirror> | undefined;
    let mirrorOutline: ReturnType<typeof housingOutline>;
    captureRef.current=()=>{
      const wallpaper = depth.querySelector<HTMLCanvasElement>(".mac-desktop-area canvas");
      if (!wallpaper) return;
      const desktop=wallpaper.closest<HTMLElement>(".mac-desktop");
      const id=++captureID;
      overlay=null;
      paintScreen(true,wallpaper);
      lastFrame = "";
      if(desktop) void desktopImprint(desktop).then(layer=>{
        if(disposed || id!==captureID) return;
        overlay=layer;
        paintScreen(true,wallpaper);
        lastFrame="";
      }).catch(()=>{ /* Restricted browsers retain the native wallpaper. */ });
    };
    playRef.current=(to,done)=>{
      if (to==="music") {
        audio.preload="metadata";
        void deck.load();
      }
      drag.current=null;
      if(to!=="cup") pens.current.forEach(pen=>pen.reset());
      mirror?.stop();
      // Capture the visible pose before React changes the view class. The
      // implicit end keyframe uses the destination's CSS, including its zoom.
      const game = depth.querySelector(".physical-keyboard");
      const transform = getComputedStyle(depth).transform;
      const current = transform === "none" ? new DOMMatrix() : new DOMMatrix(transform);
      if (game) {
        const typing = getComputedStyle(game).transform;
        if (typing !== "none") current.multiplySelf(new DOMMatrix(typing));
      }
      framing?.cancel();
      if (!reduced.matches) {
        framing = depth.animate([{offset:0,transform:current.toString()}],{duration:1000,fill:"both"});
        framing.pause();
        framing.currentTime = 0;
      }
      origin = destination;
      destination=to;
      start.copy(camera);
      if (compact.matches && (origin==="music" || to==="music" || origin==="paper" || to==="paper" || origin==="cup" || to==="cup") && !reduced.matches) {
        // Hold the old canvas size across React's frame class change until
        // the first animation frame can measure the new containing block.
        initialWidth = surface.clientWidth;
        Object.assign(surface.style,{width:initialWidth+"px",height:surface.clientHeight+"px",margin:"auto"});
      }
      if (to==="cup") frameCup(poses.cup,THREE.MathUtils.clamp(window.innerWidth/window.innerHeight,.96,1.97));
      if (ready) flight.begin(start,poses[to],distances[origin],distances[to],performance.now());
      finish=done;
    };
    const ambient=new THREE.HemisphereLight(0xf0f8ff,0x99ae98,1.2);
    world.add(ambient);

    let extensionDistance = 0;
    const pendant = roomPendant();
    const restHeight = pendant.position.y;
    let balloon: ReturnType<typeof heliumBalloon> | undefined;
    world.add(pendant);
    let player: ReturnType<typeof playerModel> | undefined;
    poses.music = musicCamera();
    const audio=new Audio();
    audio.preload="none";
    const deck = new MusicTransport(audio);
    music.current = deck;
    void deck.load();
    let note: ReturnType<typeof deskNote>;
    let chair: ReturnType<typeof swivelChair> | undefined;
    let chairOutline: ReturnType<typeof housingOutline>;
    let previousAngle = 0;
    let drawer: ReturnType<typeof fileDrawer> | undefined;
    let previousAmount = 0;
    let glass:THREE.Mesh;

    // Dispatch large buffers to decoder workers. Small buffers cost less
    // to decode inline than they cost to clone and queue.
    let workers=false;
    if(navigator.hardwareConcurrency>=4 && typeof Worker!=="undefined"){
      try { setDecoderWorkers(2); workers=true; } catch { /* CSP may prohibit blob workers. */ }
    }
    const loader=new GLTFLoader().setMeshoptDecoder({
      ...MeshoptDecoder,
      async decodeGltfBufferAsync(count:number,size:number,source:Uint8Array,mode:string,filter?:string){
        if(count*size>=65536 && workers){
          try { return await MeshoptDecoder.decodeGltfBufferAsync(count,size,source,mode,filter); }
          catch { /* Retry inline if the worker failed. */ }
        }
        await MeshoptDecoder.ready;
        const target=new Uint8Array(count*size);
        MeshoptDecoder.decodeGltfBuffer(target,count,size,source,mode,filter);
        return target;
      }
    });
    let pendingModels=0;
    async function loadModel(url:string, onLoad:Parameters<GLTFLoader["load"]>[1]) {
      pendingModels++;
      async function parse(path:string){
        const response=await fetch(path,{signal:abort.signal,priority:url===roomURL?"high":"low"});
        if(url===roomURL) progress(20);
        const data=await modelData(response,url===roomURL ? fraction=>progress(20+Math.floor(48*fraction)) : undefined);
        if(url===roomURL) progress(68);
        if(!disposed) return loader.parseAsync(data,THREE.LoaderUtils.extractUrlBase(path));
      }
      try {
        const gltf=await parse(url).catch(error=>{
          if(disposed || !url.endsWith(".gz")) throw error;
          const name=url===roomURL?"Light_On":url===balloonURL?"helium-balloon":"music-player";
          return parse("/workspace/"+name+".glb");
        });
        if(gltf) onLoad(gltf);
      } catch(error) {
        if(!disposed){
          console.error("Unable to load room asset",url,error);
          if(url===roomURL) loaderPanel.querySelector("span")!.textContent="Room failed to load. Refresh to retry.";
        }
      } finally {
        if(--pendingModels===0 && workers && !disposed){
          setDecoderWorkers(0);
          workers=false;
        }
      }
    }
    const cord=new THREE.Box3().setFromObject(pendant);
    const pullTip = new THREE.Vector3();
    const pullTop = new THREE.Vector3();
    let occludeHand: ReturnType<typeof balloonOcclusion> | undefined;
    let computerOutline: ReturnType<typeof housingOutline>;
    let penOutlines: ReturnType<typeof housingOutline>[];
    let nib:THREE.Object3D;
    let penHull:ReturnType<typeof screenHull>;
    let inkLayer:HTMLElement|null=null;
    let writer: ReturnType<typeof writingPen>;
    let setOutline: ReturnType<typeof housingOutline>;
    let cupOutline: ReturnType<typeof housingOutline>;
    let letter:THREE.Mesh|undefined;
    let paperOutline: ReturnType<typeof housingOutline>;
    let keyboardOutline: ReturnType<typeof housingOutline>;
    let lastFrame = "";
    const clothSource="/workspace/sage-cloth.png";
    let floorMaterial:THREE.MeshStandardMaterial|undefined;
    let cloth:THREE.Texture|undefined;
    function attachCloth(){
      if (!cloth || !floorMaterial) return;
      installCloth(floorMaterial,cloth);
      lastFrame="";
    }
    function loadCloth(url:string){
      new THREE.TextureLoader().load(url,texture=>{
        if(disposed){texture.dispose();return;}
        texture.anisotropy=anisotropy;
        cloth=texture;
        attachCloth();
      },undefined,()=>{
        if(!disposed && url!==clothSource) loadCloth(clothSource);
      });
    }
    loadCloth(clothURL);
    let lit = false;
    let revision=-1;
    const projection=new THREE.Matrix4(),frustum=new THREE.Frustum(),glassBox=new THREE.Box3();
    let session:HTMLElement|null=null;
    let sessionCanvas:HTMLCanvasElement|null=null;
    function updateScreen(weight:number){
      if(!lit || !adaptive || reduced.matches || !finish || (origin!=="monitor" && destination!=="monitor")){
        if(session) screenState(session).interval=Infinity;
        if(!lit){ session=null; sessionCanvas=null; }
        return;
      }
      if(!session?.isConnected){
        session=depth.querySelector<HTMLElement>(".screen-interface[aria-label='Computer desktop']");
        sessionCanvas=null;
        revision=-1;
      }
      if(!session) return;
      const state=screenState(session);
      if(!session.inert) return;
      const visible=frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
        .intersectsBox(glassBox);
      state.interval=previewInterval(visible,weight);
      if(!visible || revision===state.revision) return;
      if(!sessionCanvas?.isConnected) sessionCanvas=session.querySelector(".mac-desktop-area canvas");
      if(!sessionCanvas?.hasAttribute("data-painted")) return;
      paintScreen(true,sessionCanvas);
      revision=state.revision;
      lastFrame="";
    }
    const fadePower = monitorFade();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const approach = (value:number, target:number, speed:number, dt:number) => {
      const next = target + (value-target)*Math.exp(-speed*dt);
      return reduced.matches || Math.abs(next-target)<.002 ? target : next;
    };
    const easeX = parallaxAxis(), easeY = parallaxAxis();
    const draw=(now:number)=>{
      frame=requestAnimationFrame(draw);
      if(!ready || document.hidden)return;
      const target=poses[destination];
      const ease=finish && !reduced.matches ? flight.advance(now) : 1;
      if (framing) framing.currentTime = 1000*ease;
      const fromDesk = origin === "desk";
      if (initialWidth && surface.style.width) {
        Object.assign(surface.style,{width:"",height:"",margin:""});
      }
      // Read layout once, before any hotspot styles change.
      const width=surface.clientWidth, height=Math.max(1,surface.clientHeight);
      const aspect = width/height;
      if (destination==="cup" && ease===1) frameCup(target,aspect);
      flight.pose(camera,start,target,ease);
      camera.fov=THREE.MathUtils.lerp(start.fov,target.fov,ease);
      camera.aspect = THREE.MathUtils.lerp(start.aspect, destination === "desk" || destination === "mirror" || destination === "drawer" || destination==="music" || destination==="paper" || destination==="cup" ? aspect : 16 / 9, ease);
      // On phones the player uses the full viewport and the room is
      // letterboxed. Match the canvas to the changing lens during the move.
      if (initialWidth) {
        const scale = THREE.MathUtils.lerp(initialWidth/width,1,ease);
        surface.style.transform = ease===1 ? "" : `scale(${scale},${scale*aspect/camera.aspect})`;
        if (ease===1) initialWidth = 0;
      }
      if (destination==="paper") camera.fov=THREE.MathUtils.lerp(start.fov,paperFov(aspect),ease);
      if (destination==="music") {
        const fit = THREE.MathUtils.radToDeg(2*Math.atan(.108/(musicDistance*aspect)));
        camera.fov = THREE.MathUtils.lerp(start.fov,Math.max(target.fov,fit),ease);
      }
      if (destination === "desk") {
        const fittedFov = THREE.MathUtils.radToDeg(2 * Math.atan(
          Math.tan(THREE.MathUtils.degToRad(target.fov / 2)) * (16 / 9) / aspect
        ));
        camera.fov = THREE.MathUtils.lerp(start.fov, fittedFov, ease);
      }
      const dt = Math.max(0,(now-previousTime)/1000);
      previousTime = now;
      const resting = reduced.matches || destination!=="desk" || ease<1;
      const lookX = easeX(motion.current.x,dt,resting);
      const lookY = easeY(motion.current.y,dt,resting);
      camera.updateProjectionMatrix();
      if (destination==="desk" && ease===1) {
        deskParallax(camera,lookX,lookY);
      } else if (finish && fromDesk) {
        // Ease the lens offset away along with the camera slide.
        camera.projectionMatrix.elements[8] = start.projectionMatrix.elements[8]*(1-ease);
        camera.projectionMatrix.elements[9] = start.projectionMatrix.elements[9]*(1-ease);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      camera.updateMatrixWorld();
      const night=lighting.current.dark;
      mirror!.setView(destination==="mirror" && ease===1,night);
      const elapsed=now-lighting.current.since;
      day = approach(day,night ? 0 : 1,night ? 26 : 8,dt);
      const targetExposure = night ? (elapsed < 1400 && !reduced.matches ? .35 : settings.nightExposure) : daylightExposure;
      exposure = approach(exposure,targetExposure,night ? (elapsed < 1400 ? 11 : settings.darkSpeed) : settings.lightSpeed,dt);
      const amount = drawer!.update(dt,reduced.matches);
      const angle = chair!.update(dt,reduced.matches);
      let penMoving=false;
      for(const pen of pens.current) if(pen.update(dt,reduced.matches)) penMoving=true;
      const writing=destination==="paper" && !finish ? caret.current : null;
      if(writer(writing,camera,surface,dt,reduced.matches)){
        penMoving=true;
        // The paper text is HTML above WebGL. Cut its ink away exactly
        // under the moving barrel and nib, including during the return.
        if(writing) inkLayer=writing.layer;
        if(inkLayer){
          if(destination==="paper" && nib.visible){
            const box=inkLayer.getBoundingClientRect();
            const rect=surface.getBoundingClientRect();
            const hull=penHull(camera,rect.width,rect.height);
            const points=hull.map(p=>(p.x+rect.left-box.left).toFixed(1)+"px "+(p.y+rect.top-box.top).toFixed(1)+"px");
            inkLayer.style.clipPath="polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,"+points.join(",")+","+points[0]+")";
          } else {
            inkLayer.style.clipPath="";
            inkLayer=null;
          }
        }
      }
      const movingFurniture = penMoving || angle !== previousAngle || amount !== previousAmount;
      if (movingFurniture) renderer.shadowMap.needsUpdate = true;
      previousAngle = angle;
      previousAmount = drawerOpen.value = amount;
      const spin = chair!.spin;
      if(!audio.paused || finish) deck.listen(camera,musicCenter);
      const noteVersion = note.update(noteStart.current,ease===1 && !!finish,deck.next);
      const playerVisible = destination==="desk" || destination==="keyboard" || destination==="drawer";
      const playerVersion = playerVisible || destination==="music" || finish
        ? player?.update(deck.title,deck.audio,!reduced.matches,deck,destination==="music",now,dt) : 0;
      // Convert pointer travel in CSS pixels into vertical travel at the pendant.
      const drag = pullDistance.current;
      if (drag !== null && !cord.isEmpty()) {
        const depth = -cord.getCenter(pullTip).setY(cord.min.y).applyMatrix4(camera.matrixWorldInverse).z;
        extensionDistance = Math.min(.2, 2*drag*depth/(Math.max(1,height)*camera.projectionMatrix.elements[5]));
      } else {
        extensionDistance = approach(extensionDistance,0,19,dt);
      }
      const deskTravel = destination==="desk" ? 1-ease : finish && fromDesk ? ease : 1;
      const balloonPose = balloon?.update(camera,destination==="desk" && !finish,dt,reduced.matches,day,deskTravel);
      if (lit!==power.current) {
        lit = power.current;
        if(!lit){ captureID++; overlay=null; }
        // Leave the last frame on the glass while its emission fades out.
        if (lit) paintScreen(true,depth.querySelector<HTMLCanvasElement>(".mac-desktop-area canvas"));
        lastFrame = "";
      }
      const display = destination === "monitor" ? ease : origin === "monitor" ? 1-ease : 0;
      updateScreen(display);
      const brightness = fadePower(lit,dt,reduced.matches);
      const state = finish || penMoving ? "" : `${brightness}:${playerVersion}:${balloonPose}:${extensionDistance}:${movingFurniture}:${mirror!.frame()}:${noteVersion}:${!!noteStart.current}:${spin}:${angle}:${amount}:${width}:${aspect}:${destination}:${lookX}:${lookY}:${day}:${exposure}:${baked}:${elapsed<550?elapsed:0}:${!!monitor.current}:${!!penButtons.current[0]}`;
      const pressed = pressedKeys.current;
      if(state===lastFrame && !finish && !penMoving && previousKeys === pressed)return;
      if (previousKeys !== pressed) {
        for (const [code, {mesh, rest}] of keycaps) {
          mesh.position.y = rest - (pressed.has(code) ? .004 : 0);
        }
        previousKeys = pressed;
        renderer.shadowMap.needsUpdate = true;
      }
      lastFrame=state;
      // The close-up takes over with interactive HTML sheets at camera arrival.
      if(letter) letter.visible=destination!=="paper" || !!finish;
      renderer.toneMappingExposure = exposure;
      bakeWeight.value = baked ? day : 0;
      ambient.intensity = settings.fill * day;
      world.environmentIntensity = settings.environment * day;
      for (const [light, intensity] of fixtures) light.intensity = intensity * day;
      key.intensity = settings.mainIntensity * day;
      // The 3D glass stays illuminated underneath the desktop overlay.
      // Camera travel affects the dust only, never the CRT or its spill.
      powerKey.setBrightness(brightness);
      glow.intensity = brightness * settings.crtSpill * (1-day);
      bounceLight.intensity = brightness * settings.bezelBounce * (1-day);
      daylight.value = day;
      const material=glass.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = brightness * 1.25/Math.max(.68,exposure);
      const bounce = -extensionDistance + (drag === null && !reduced.matches && elapsed<550
        ? -.055*Math.sin(elapsed*.014)*Math.exp(-elapsed/210) : 0);
      pendant.position.y = restHeight + bounce;
      if (!finish && playerVisible && player && musicButton.current) {
        player.outline(musicButton.current,camera,width,height);
      }
      if (!finish && destination==="music" && controls.current) {
        player?.project(controls.current,camera,width,height);
      }
      if (!finish && noteStart.current) note.project(noteStart.current,camera,width,height);
      if (!finish && powerButton.current && (destination==="desk" || destination==="drawer" || destination==="monitor")) {
        powerKey.project(powerButton.current,camera,width,height);
      }
      if (!finish && (destination==="desk" || destination==="drawer" || destination==="cup") && cupButton.current && paperButton.current) {
        if(destination==="cup") penOutlines.forEach((outline,i)=>{
          const button=penButtons.current[i];
          if(button) outline(button,camera,width,height);
        });
        const outline=destination==="cup"?cupOutline:setOutline;
        outline(cupButton.current,camera,width,height);
        paperOutline(paperButton.current,camera,width,height);
      }
      if (!finish && monitor.current) {
        computerOutline(monitor.current,camera,width,height);
        if (destination==="desk" && balloon) {
          occludeHand?.(monitor.current,camera,width,height,balloon.bounds);
        } else {
          monitor.current.style.clipPath="";
        }
      }
      if (!finish && keyboard.current) {
        keyboardOutline(keyboard.current,camera,width,height);
      }
      if (!finish && (destination==="desk" || destination==="drawer" || destination==="mirror") && mirrorButton.current) {
        const button = mirrorButton.current;
        mirrorOutline(button,camera,width,height);
      }
      if(destination==="desk" && !finish) {
        if(chairButton.current && !spin) chairOutline(chairButton.current,camera,width,height);
        if(chain.current && !cord.isEmpty()) {
          const button = chain.current;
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
        drawer!.project(camera,width,height);
      glassReflection.value = 1-.94*brightness*THREE.MathUtils.smoothstep(display,.42,.98);
      if (dust) dust.material.opacity = .17*day*(1-display);
      if (!night && (destination==="desk" || destination==="drawer" || destination==="mirror")) {
        mirror!.capture(renderer,world,`${baked}:${angle}:${amount}:${day===1}:${brightness===1}`,now,!movingFurniture || ease===1 && !!finish);
      }
      if (occlusion) occlusion.render(world,chair!.pivot.position,spin,ease>0 && ease<1,now);
      else {
        renderer.render(world,camera);
        directBlur?.render(ease>0 && ease<1,now,THREE.MathUtils.lerp(distances[origin]||5,distances[destination]||5,ease));
      }
      if(!surface.hasAttribute("data-ready")){
        surface.dataset.ready="";
        progress(100);
        loaderPanel.dataset.complete="";
      }
      if (ease===1 && finish) {
        framing?.cancel();
        framing = undefined;
        const done = finish;
        finish = undefined;
        done();
      }
    };
    loadModel(balloonURL,({scene})=>{
      if (disposed) { disposeScene(scene); return; }
      balloon = heliumBalloon(balloonButton.current!,surface,scene);
      world.add(balloon.group);
      occludeHand = balloonOcclusion(balloon.group);
      lastFrame = "";
    });
    loadModel(roomURL,gltf=>{
      if(disposed){
        disposeScene(gltf.scene);
        return;
      }
      progress(85);
      world.add(gltf.scene);
      gltf.scene.traverse(obj=>{ if(obj.userData.name) obj.name=obj.userData.name; });
      raiseRoom(gltf.scene);
      const prepared = new Set<THREE.MeshStandardMaterial>();
      const reliefMaterials = new Set<THREE.MeshStandardMaterial>();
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
      const screenUV = new Float32Array(vertices.count*2);
      for (let i=0; i<vertices.count; i++) {
        const x = (vertices.getX(i)-middle.x)/radius.x;
        const y = (vertices.getY(i)-middle.y)/radius.y;
        screenUV[i*2] = (x+1)/2;
        screenUV[i*2+1] = (y+1)/2;
        const crown = (1-x*x)*(1-y*y);
        vertices.setZ(i,vertices.getZ(i)+.018*crown);
        glowProfile[i] = THREE.MathUtils.smoothstep(crown,0,.65);
      }
      // Fade the daytime phosphor toward the bezel without dimming reflections.
      glass.geometry.setAttribute("phosphor",new THREE.BufferAttribute(glowProfile,1));
      const crt = glass.material as THREE.MeshStandardMaterial;
      glass.geometry.setAttribute("uv",new THREE.BufferAttribute(screenUV,2));
      crt.emissive.set(0xffffff);
      crt.emissiveMap = phosphor;
      crt.onBeforeCompile = shader => {
        shader.uniforms.daylight = daylight;
        shader.uniforms.glassReflection = glassReflection;
        shader.vertexShader = "attribute float phosphor; varying float vPhosphor;\n" +
          shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\n vPhosphor = phosphor;");
        shader.fragmentShader = "uniform float daylight, glassReflection; varying float vPhosphor;\n" +
          shader.fragmentShader.replace("#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\n totalEmissiveRadiance *= mix(1., .38 + .62*vPhosphor, daylight);")
            .replace("#include <opaque_fragment>",
              "outgoingLight = mix(totalEmissiveRadiance, outgoingLight, glassReflection);\n#include <opaque_fragment>");
      };
      vertices.needsUpdate = true;
      glass.geometry.computeVertexNormals();
      glass.geometry.computeBoundingBox();
      glass.geometry.computeBoundingSphere();
      const screen=new THREE.Box3().setFromObject(glass);
      glassBox.copy(screen);
      powerKey = monitorPower(new THREE.Box3().setFromObject(gltf.scene.getObjectByName("ABS face")!),screen);
      world.add(powerKey.button);
      const keyboardRoot = gltf.scene.getObjectByName("Keyboard and note")!;
      // Move each cap with its legends in the keyboard's local coordinates.
      for (const {code, object} of layout.keys) {
        const mesh = keyboardRoot.getObjectByName(object);
        if (mesh) keycaps.set(code, {mesh, rest: mesh.position.y});
      }
      const sheet = gltf.scene.getObjectByName("Stacked blue stationery.003")!;
      poses.paper = paperCamera(sheet);
      distances.paper = paperDistance;
      pens.current=penNames.map((name,i)=>penMotion(gltf.scene.getObjectByName(name) as THREE.Mesh,i));
      writer=writingPen(pens.current[1].mesh);
      gltf.scene.updateMatrixWorld(true);
      nib=gltf.scene.getObjectByName("Writing nib")!;
      const barrel=pens.current[1].mesh;
      penHull=screenHull(gltf.scene,[barrel.name,nib.name],barrel);
      penOutlines=pens.current.map(({mesh})=>housingOutline(gltf.scene,[mesh.name],mesh));
      const holder=["Open pen holder","Cup curved handle"];
      cupOutline=housingOutline(gltf.scene,holder,undefined,"square");
      setOutline=housingOutline(gltf.scene,[...holder,...penNames],undefined,"square");
      paperOutline = housingOutline(gltf.scene,[sheet.name]);
      computerOutline = housingOutline(gltf.scene,["ABS face","Macintosh deep rear ABS shell",
        "Macintosh lower front with grille","Macintosh bottom identification strip","Macintosh ribbed base"]);
      keyboardOutline = housingOutline(keyboardRoot,["Lower ABS pan","Upper wedge ABS shell"]);
      gltf.scene.traverse(obj=>{
        if(obj instanceof THREE.Mesh){
          if (obj.name === "Brass pull" || obj.name.startsWith("Pull chain link")) {
            obj.visible = false;
            return;
          }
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
          if ((obj.name==="Green partition wall" || obj.name==="Corner return") &&
              obj.material instanceof THREE.MeshStandardMaterial) {
            plaster ??= plasterTexture();
            addWallPlaster(obj.material,plaster,obj.name==="Corner return");
          }
          if (obj.name==="Continuous carpet" && obj.material instanceof THREE.MeshStandardMaterial) {
            floorMaterial=obj.material;
            attachCloth();
          } else if (enhanced && obj.material instanceof THREE.MeshStandardMaterial &&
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
        }
      });
      // Use the mesh's local axes so the printed note follows every camera.
      gltf.scene.getObjectByName("Stacked blue stationery")!.visible=false;
      (sheet as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material.color.set(0xfaf8ef);
      letterTexture().then(page=>{
        if(disposed) return;
        const map=new THREE.Texture(page);
        map.needsUpdate=true;
        map.colorSpace=THREE.SRGBColorSpace;
        map.anisotropy=anisotropy;
        letter=new THREE.Mesh(new THREE.PlaneGeometry(.64,.42),
          new THREE.MeshStandardMaterial({map,roughness:.96,polygonOffset:true,polygonOffsetUnits:-2}));
        letter.rotation.x=-Math.PI/2;
        letter.position.y=.00135;
        letter.receiveShadow=true;
        sheet.add(letter);
        lastFrame="";
      }).catch(error=>console.warn("Note texture unavailable",error));
      mirror = convexMirror(gltf.scene,mirrorButton.current!,()=>approachMirror.current(),mobile ? 24 : 32);
      const frame = gltf.scene.getObjectByName("Poster thin grey frame")!;
      poses.mirror = camera.clone();
      poses.mirror.position.copy(frame.getWorldPosition(new THREE.Vector3()));
      poses.mirror.position.z += 1;
      poses.mirror.fov = 38;
      mirrorOutline = housingOutline(gltf.scene,["Mirror housing","Mirror visor","Mirror visor lip"]);
      note = deskNote(keyboardRoot);
      loadModel(playerURL,({scene:model})=>{
        if (disposed) { disposeScene(model); return; }
        player = playerModel(model);
        gltf.scene.getObjectByName("Monitor small peripheral")!.visible = false;
        world.add(model);
        renderer.shadowMap.needsUpdate = true;
        lastFrame = "";
      });
      refineMouse(gltf.scene);

      chair = swivelChair(gltf.scene,chairButton.current!);
      const silhouette = chair.pivot.children.filter(part => part.visible &&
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
      distances.keyboard = poses.keyboard.position.distanceTo(typingTarget);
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
      if(options.get("culling")!=="0") tightenBounds(gltf.scene,()=>destination!=="desk" && !finish);
      camera.copy(poses.desk);
      if(finish) {
        start.copy(camera);
        flight.begin(start,poses[destination],distances[origin],distances[destination],performance.now());
      }
      renderer.shadowMap.needsUpdate=true;
      ready=true;
      draw(performance.now());

    });
    return ()=>{
      disposed=true;
      abort.abort();
      if(workers) setDecoderWorkers(0);
      mirror?.dispose();
      deck.dispose();
      music.current = null;
      balloon?.dispose();
      chair?.dispose();
      drawer?.dispose();
      framing?.cancel();
      captureRef.current=null;
      playRef.current=null;
      cancelAnimationFrame(frame);
      if (!glass) phosphor.dispose();
      disposeScene(world);
      diffuse.dispose();
      plaster?.dispose();
      if(!floorMaterial) cloth?.dispose();
      key.dispose();
      reflections.dispose();
      occlusion?.dispose();
      directBlur?.dispose();
      dust?.geometry.dispose();
      dust?.material.dispose();
      renderer.dispose();
    };
  },[motion,monitor,keyboard,chain,pullDistance,playRef,pressedKeys,noteStart,captureRef,caret,clothURL]);
  function pointer(event:React.PointerEvent) {
    const rect=canvas.current!.getBoundingClientRect();
    const ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(2*(event.clientX-rect.left)/rect.width-1,
      1-2*(event.clientY-rect.top)/rect.height),lens.current!);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),.22),new THREE.Vector3())!;
  }
  function movePen(event:React.PointerEvent) {
    const held=drag.current;
    if(held?.id!==event.pointerId) return;
    const p=pointer(event);
    const radius=.40*lens.current!.aspect-.13;
    const center=lens.current!.position.x;
    pens.current[held.index].drag(THREE.MathUtils.clamp(p.x+held.dx,center-radius,center+radius),p.y+held.dy);
  }
  function endDrag(event:React.PointerEvent,cancel=false) {
    const held=drag.current;
    if(!held || held.id!==event.pointerId) return;
    if(!cancel) movePen(event);
    drag.current=null;
    pens.current[held.index].release(cancel);
  }
  return <>
    <div ref={loading} className="room-loading"><LedLoadingBar label="Loading..." /></div>
    <canvas ref={canvas} className="live-room" aria-hidden="true"/>
    <button className="bezel-power" ref={powerButton} aria-label="Monitor power"
      aria-pressed={computerOn} onClick={togglePower}/>
    {cupFocused && penNames.map((name,i)=><button key={name} className="stationery-hotspot pen-grip monitor-hotspot"
      ref={el=>{penButtons.current[i]=el;}} aria-label={"Move pen "+(i+1)}
      onClick={event=>{if(!event.detail) pens.current[i].toggle();}}
      onPointerDown={event=>{
        if(drag.current || event.button!==0) return;
        const pen=pens.current[i],p=pointer(event);
        drag.current={id:event.pointerId,index:i,dx:pen.mesh.position.x-p.x,dy:pen.mesh.position.y-p.y};
        event.currentTarget.setPointerCapture(event.pointerId);
        pen.grab();
      }}
      onPointerMove={movePen}
      onPointerUp={event=>endDrag(event)} onPointerCancel={event=>endDrag(event,true)}
      onLostPointerCapture={event=>endDrag(event,true)}>
      <svg aria-hidden="true"><polygon /></svg>
    </button>)}
    <button className="stationery-hotspot cup-grip monitor-hotspot" ref={cupButton} aria-label={cupFocused?"Return all pens":"Look at the pen cup"}
      onClick={()=>cupFocused?pens.current.forEach(pen=>pen.reset()):focusCup()}>
      <svg aria-hidden="true"><polygon /></svg>
    </button>
    <button className="stationery-hotspot monitor-hotspot" ref={paperButton} aria-label="Write to Adarsh" onClick={focusPaper}>
      <svg aria-hidden="true"><polygon /></svg><span>write to me</span>
    </button>
    <MusicPlayer button={musicButton} controls={controls} transport={music} focusMusic={focusMusic} />
    <button ref={balloonButton} className="helium-balloon" hidden
      aria-label="Blue helium balloon. Drag or use arrow keys to move. Release to float up." />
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
