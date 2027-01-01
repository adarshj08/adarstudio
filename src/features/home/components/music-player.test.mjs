import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import * as THREE from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {cameraFlight} from "./camera-flight.ts";
import {GET} from "../../../app/api/music/route.ts";
import {musicCamera,playerModel} from "./player-model.ts";
import {MusicTransport,roomSound,wheelSeconds} from "./music-transport.ts";

test("music list sorts numbered files, encodes paths and skips hidden files and directories",async t=>{
  const root = await mkdtemp(join(tmpdir(),"desk-music-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  t.mock.method(process,"cwd",()=>root);
  const dir = join(root,"public","music");
  await mkdir(dir,{recursive:true});
  assert.deepEqual(await (await GET()).json(),[]);
  await mkdir(join(dir,"folder.mp3"));
  await writeFile(join(dir,"tracks.json"),JSON.stringify({"04.mp3":{artist:"Band",title:"Song"}}));
  await writeFile(join(dir,"04.mp3"),"");
  await writeFile(join(dir,"03 - Artist - Track.mp3"),"");
  for(const name of ["10 - Final_track.WAV","02 - A #1.mp3",".hidden.ogg","other.png"]) {
    await writeFile(join(dir,name),"");
  }
  assert.deepEqual(await (await GET()).json(),[
    {title:"A #1",src:"/music/02%20-%20A%20%231.mp3"},
    {artist:"Artist",title:"Track",src:"/music/03%20-%20Artist%20-%20Track.mp3"},
    {artist:"Band",title:"Song",src:"/music/04.mp3"},
    {title:"Final track",src:"/music/10%20-%20Final_track.WAV"},
  ]);
});

test("the player sits above the note with an onscreen keyboard hotspot and live display",async t=>{
  const loader = new GLTFLoader();
  loader.register(()=>({name:"testTexture",loadTexture:async()=>new THREE.Texture()}));
  const bytes = await readFile(new URL("../../../../public/workspace/music-player.glb",import.meta.url));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  const text = [];
  const ctx = {fillRect(){}, fillText(line){text.push(line);}};
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{delete globalThis.document;});
  const player = playerModel(scene);
  const bezel = scene.getObjectByName("OLED bezel");
  assert.equal(bezel.parent.name,"Display");
  bezel.geometry.computeBoundingBox();
  assert.ok(bezel.geometry.boundingBox.max.z+bezel.position.z>0);
  assert.ok(bezel.geometry.boundingBox.min.z+bezel.position.z<0);
  const box = new THREE.Box3().setFromObject(scene);
  assert.ok(Math.abs(box.min.y-1.2875)<1e-5);
  assert.ok(box.max.z<.47-2.18*.103);

  const camera = new THREE.PerspectiveCamera(2*Math.atan(36*9/(16*2*48))*180/Math.PI,16/9,.01,60);
  const local = (x,y,z)=>new THREE.Vector3(x,y,z).multiplyScalar(2.18/3).add(new THREE.Vector3(-.31,1.292,.47));
  camera.position.copy(local(-.28,1.87,1.21));
  camera.lookAt(local(-.28,.07,-.04));
  camera.updateMatrixWorld();
  const button = {style:{},querySelector:()=>({setAttribute(){}})};
  player.outline(button,camera,1600,900);
  assert.ok(parseFloat(button.style.top)>0 && parseFloat(button.style.left)>0);
  assert.ok(parseFloat(button.style.width)>70 && parseFloat(button.style.height)>70);
  const audio = {currentTime:63,duration:120,volume:.7,paused:false};
  assert.equal(button.style.width,button.style.height);
  const song = {artist:"Test artist",volume:70,level:0};
  const version = player.update("Test track",audio,true,song);
  assert.deepEqual(text,["Test track","Test artist"]);
  assert.equal(player.update("Test track",audio,true,song),version);
  const lights = ()=>["Play OLED","Pause OLED"].map(name=>scene.getObjectByName(name).material.emissiveIntensity>0);
  assert.deepEqual(lights(),[false,true]);
  player.update("Test track",{...audio,paused:true},true,song);
  assert.deepEqual(lights(),[true,false]);
  assert.equal(scene.getObjectByName("Jog_Wheel_1").material[1].color.getHex(),0x03213e);
  const close = musicCamera();
  const controls = ["Play_Pause","Rewind","Forward","Jog_Wheel","Volume_Knob","Volume_Up","Volume_Down","Display"]
    .map(part=>({dataset:{part},style:{}}));
  player.project({querySelectorAll:()=>controls},close,1600,900);
  const ray = new THREE.Raycaster();
  for (const {style,dataset} of controls) {
    ray.setFromCamera(new THREE.Vector2(parseFloat(style.left)/800-1,1-parseFloat(style.top)/450),close);
    const hit = ray.intersectObject(scene,true)[0]?.object;
    assert.ok(hit?.name===dataset.part || hit?.parent.name===dataset.part,"missed "+dataset.part+" on "+hit?.name);
    assert.ok(parseFloat(style.left)>0 && parseFloat(style.left)<1600);
    assert.ok(parseFloat(style.top)>0 && parseFloat(style.top)<900);
  }
  const deck = {volume:37,level:.6,releaseAt:Infinity,sample(){}};
  for (const name of ["Play_Pause","Rewind","Forward"]) {
    const key = scene.getObjectByName(name);
    const edge = y=>key.localToWorld(new THREE.Vector3(0,y,0)).y;
    const top = edge(.0159), bottom = edge(-.0159);
    deck.pressed=name;
    player.update("Test",audio,false,deck,true,100,.1);
    assert.ok(Math.abs(edge(.0159)-top)<1e-6);
    assert.ok(edge(-.0159)<bottom-.003);
    deck.pressed="";
    player.update("Test",audio,false,deck,true,200,.1);
    assert.equal(edge(-.0159),bottom);
  }
  for (const name of ["Volume_Up","Volume_Down"]) {
    const button = scene.getObjectByName(name);
    const rest = button.position.z;
    deck.pressed = name;
    player.update("Test",audio,false,deck,true,300,.1);
    assert.ok(button.position.z<rest);
    deck.pressed = "";
    player.update("Test",audio,false,deck,true,400,.1);
    assert.equal(button.position.z,rest);
  }
  assert.equal(scene.getObjectByName("Volume_Level").scale.y,37/62);
  assert.equal(scene.getObjectByName("Input_Level").scale.y,.6/.37);
});

test("wheel seeks both ways across the angle boundary and room audio follows the camera",()=>{
  assert.ok(Math.abs(wheelSeconds(0,Math.PI/2)-7.5)<1e-9);
  assert.ok(Math.abs(wheelSeconds(0,-Math.PI/2)+7.5)<1e-9);
  assert.ok(Math.abs(wheelSeconds(Math.PI-.1,-Math.PI+.1)-.2*30/(2*Math.PI))<1e-9);
  const near=roomSound(.56,0), far=roomSound(9,-2);
  assert.equal(near.gain,1);
  assert.ok(far.gain<.4 && far.pan<0 && far.cutoff<near.cutoff);
  assert.ok(roomSound(3,1).pan>0);
});

test("transport toggles playback, advances the queue and clamps seeks and volume",async t=>{
  const audio = Object.assign(new EventTarget(),{
    paused:true,duration:60,currentTime:7,
    play(){ this.paused=false;this.dispatchEvent(new Event("playing")); },
    pause(){ this.paused=true;this.dispatchEvent(new Event("pause")); },
    removeAttribute(){},load(){},
  });
  t.mock.method(globalThis,"fetch",async()=>Response.json([{title:"First",src:"a"},{title:"Second",src:"b"}]));
  const deck = new MusicTransport(audio);
  await deck.load();
  assert.equal(audio.paused,true);
  deck.command("Play_Pause");
  assert.equal(deck.next,"Second");
  deck.command("Rewind");
  assert.equal(audio.currentTime,0);
  deck.command("Forward");
  assert.equal(deck.title,"Second");
  assert.equal(audio.src,"b");
  assert.equal(audio.paused,false);
  deck.command("Forward");
  assert.equal(deck.title,"First");
  deck.seek(75);
  assert.equal(audio.currentTime,60);
  deck.setVolume(99);
  deck.command("Volume_Up");
  deck.command("Volume_Up");
  assert.equal(deck.volume,100);
  deck.command("Volume_Down");
  assert.equal(deck.volume,98);
  deck.setVolume(50);
  deck.command("Volume_Up");
  assert.equal(deck.volume,52);
  audio.dispatchEvent(new Event("ended"));
  assert.equal(deck.title,"Second");
  assert.equal(deck.next,"First");
  deck.command("Play_Pause");
  assert.ok(audio.paused);
  assert.equal(deck.next,"");
  deck.command("Forward");
  assert.equal(deck.title,"First");
  assert.equal(audio.paused,true);
  deck.dispose();
});

test("input meter samples the music before distance and volume changes",async t=>{
  const path = [];
  const param = ()=>({value:0,setTargetAtTime(value){this.value=value;}});
  const node = name=>({name,connect(next){path.push([name,next.name]);return next;}});
  const gain = param(),pan = param(),frequency = param();
  const noiseEvents = [];
  class Context {
    sampleRate = 48000;
    createBuffer(channels,length) {
      return {getChannelData:()=>new Float32Array(length)};
    }
    createBufferSource(){
      return {...node("hiss"),start(){noiseEvents.push("start");},stop(){noiseEvents.push("stop");},disconnect(){}};
    }
    destination = node("speakers");
    createMediaElementSource(){return node("source");}
    createAnalyser(){return {...node("meter"),getFloatTimeDomainData(data){data.fill(.125);}};}
    createGain(){return {...node("gain"),gain};}
    createStereoPanner(){return {...node("pan"),pan};}
    createBiquadFilter(){return {...node("filter"),frequency,Q:param()};}
    resume(){}
    close(){}
  }
  const previous = globalThis.AudioContext;
  globalThis.AudioContext = Context;
  t.after(()=>{if (previous) globalThis.AudioContext=previous; else delete globalThis.AudioContext;});
  t.mock.method(globalThis,"fetch",async()=>Response.json([{title:"Track",src:"a"}]));
  const audio = Object.assign(new EventTarget(),{
    paused:true,play(){this.paused=false;this.dispatchEvent(new Event("playing"));},pause(){this.paused=true;this.dispatchEvent(new Event("pause"));},removeAttribute(){},load(){},
  });
  const deck = new MusicTransport(audio);
  await deck.load();
  deck.command("Play_Pause");
  assert.deepEqual(path,[["source","meter"],["meter","gain"],["gain","filter"],["filter","pan"],["pan","speakers"],["hiss","gain"]]);
  const camera = musicCamera();
  const source = camera.position.clone().setY(camera.position.y-.56);
  deck.listen(camera,source);
  assert.equal(gain.value,.62);
  deck.sample();
  assert.equal(deck.level,.375);
  camera.position.x+=5;
  camera.updateMatrixWorld();
  deck.listen(camera,source);
  assert.ok(pan.value<0 && gain.value<.31 && frequency.value<10000);
  assert.equal(deck.volume,62);
  deck.setVolume(0);
  deck.listen(camera,source);
  assert.equal(gain.value,0);
  deck.sample();
  assert.equal(deck.level,.375);
  assert.deepEqual(noiseEvents,["start"]);
  deck.command("Play_Pause");
  assert.deepEqual(noiseEvents,["start","stop"]);
  deck.dispose();
});

test("camera approaches the overhead player continuously and retraces the move",()=>{
  const desk = new THREE.PerspectiveCamera();
  desk.position.set(4.9,2.65,7.4);
  desk.lookAt(0,1.3,0);
  const music = musicCamera(), camera = desk.clone(), reverse = desk.clone();
  const forward = cameraFlight(), back = cameraFlight();
  forward.begin(desk,music,0,.56,0);
  back.begin(music,desk,.56,0,0);
  let t = 0;
  for (let frame=1;frame<=150;frame++) {
    const previous = camera.quaternion.clone();
    const next = forward.advance(frame*16+(frame>50?500:0));
    assert.ok(next>=t && next-t<.05);
    t = next;
    forward.pose(camera,desk,music,t);
    back.pose(reverse,music,desk,1-t);
    assert.ok(camera.position.distanceTo(reverse.position)<1e-8);
    assert.ok(camera.quaternion.angleTo(previous)<.1);
  }
  assert.equal(t,1);
  assert.deepEqual(camera.position,music.position);
});

test("playlist refresh discovers a new upload without restarting the current song",async t=>{
  const tracks=[{title:"Immigrant",src:"z.mp3"}];
  t.mock.method(globalThis,"fetch",async()=>Response.json(tracks));
  let changes=0;
  const audio=new EventTarget();
  Object.assign(audio,{paused:true,pause(){},removeAttribute(){},load(){}});
  Object.defineProperty(audio,"src",{set(){changes++;}});
  const deck=new MusicTransport(audio);
  await deck.load();
  tracks.unshift({title:"Back In Black",src:"a.mp3"});
  await deck.load();
  assert.equal(changes,1);
  assert.equal(deck.title,"Immigrant");
  deck.command("Forward");
  assert.equal(deck.title,"Back In Black");
  assert.equal(changes,2);
  deck.dispose();
});
