import * as THREE from "three";

type Track = {title:string;artist?:string;src:string};
const clamp = THREE.MathUtils.clamp;

export function roomSound(distance:number,side:number) {
  const away = Math.max(0,distance-.6);
  return {
    gain:1/(1+.28*away),
    pan:clamp(side/Math.max(distance,.6),-.78,.78),
    cutoff:19000/(1+.32*away),
  };
}

// The analyser reads the song before volume and room attenuation. No mic input.
function audioGraph(audio:HTMLAudioElement) {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  const samples = new Float32Array(analyser.fftSize);
  const gain = context.createGain();
  const tone = context.createBiquadFilter();
  tone.type = "lowpass";
  tone.Q.value = -.7;
  const pan = context.createStereoPanner();
  context.createMediaElementSource(audio).connect(analyser).connect(gain)
    .connect(tone).connect(pan).connect(context.destination);
  // A quiet, low-passed noise bed shares the music's gain and spatial mix.
  // Generate once, then let Web Audio loop it without per-frame CPU work.
  const noise = context.createBuffer(1,context.sampleRate*3,context.sampleRate);
  const data = noise.getChannelData(0);
  let value = 0;
  for (let i=0;i<data.length;i++) {
    value += .15*(Math.random()*2-1-value);
    data[i] = value*.004;
  }
  let hiss:AudioBufferSourceNode|null = null;
  function roomNoise(active:boolean) {
    if (active && !hiss) {
      hiss = context.createBufferSource();
      hiss.buffer = noise;
      hiss.loop = true;
      hiss.connect(gain);
      hiss.start();
    } else if (!active && hiss) {
      hiss.stop();
      hiss.disconnect();
      hiss = null;
    }
  }
  return {context,gain,tone,pan,analyser,samples,roomNoise};
}

export function wheelSeconds(from:number,to:number) {
  const angle = to-from;
  return Math.atan2(Math.sin(angle),Math.cos(angle))*30/(2*Math.PI);
}

export class MusicTransport {
  readonly audio:HTMLAudioElement;
  private tracks:Track[] = [];
  private index = 0;
  private graph?:ReturnType<typeof audioGraph>;
  private abort = new AbortController();
  private previousMix = "";
  private source = new THREE.Vector3();
  private playing = false;
  private status = "Loading";
  volume = 62;
  level = 0;
  pressed = "";
  releaseAt = 0;
  constructor(audio:HTMLAudioElement) {
    this.audio = audio;
    const options = {signal:this.abort.signal};
    audio.addEventListener("playing",()=>{this.playing=true;this.status="";this.graph?.roomNoise(true);},options);
    for (const event of ["pause","ended","waiting","emptied","error"]) {
      audio.addEventListener(event,()=>this.graph?.roomNoise(false),options);
    }
    audio.addEventListener("pause",()=>{this.playing=false;},options);
    audio.addEventListener("error",()=>{this.playing=false;this.status="Track error";},options);
    audio.addEventListener("ended",()=>this.track(1,true),options);
  }
  async load() {
    try {
      const response = await fetch("/api/music",{signal:this.abort.signal,cache:"no-store"});
      if (!response.ok) throw new Error();
      const tracks:Track[] = await response.json();
      if (this.abort.signal.aborted) return;
      const current = this.tracks[this.index]?.src;
      const retained = tracks.findIndex(track=>track.src===current);
      this.index = Math.max(0,retained);
      this.tracks = tracks;
      this.status = tracks.length ? "" : "No songs";
      if (tracks.length && retained<0) this.audio.src = tracks[0].src;
      if (!tracks.length && current) {
        this.audio.pause();
        this.audio.removeAttribute("src");
        this.audio.load();
      }
    } catch { if (!this.tracks.length) this.status = "Offline"; }
  }
  get title(){ return this.status || this.tracks[this.index]?.title || "music"; }
  get artist(){ return this.status ? "" : this.tracks[this.index]?.artist ?? ""; }
  get next(){ return this.playing && this.tracks.length ? this.tracks[(this.index+1)%this.tracks.length].title : ""; }
  private async start() {
    if (!this.tracks.length) return;
    try {
      if (!this.graph && typeof AudioContext!=="undefined") {
        this.graph = audioGraph(this.audio);
        this.graph.gain.gain.value = this.volume/100;
        this.graph.tone.frequency.value = 19000;
        this.previousMix = "";
      }
      await Promise.all([this.graph?.context.resume(),this.audio.play()]);
    } catch (error) {
      if ((error as Error).name!=="AbortError") this.status = "Play error";
    }
  }
  track(step:number,resume=!this.audio.paused) {
    if (!this.tracks.length) return;
    this.index = (this.index+step+this.tracks.length)%this.tracks.length;
    this.status = "";
    this.audio.src = this.tracks[this.index].src;
    if (resume) void this.start();
  }
  seek(seconds:number) {
    if (Number.isFinite(this.audio.duration))
      this.audio.currentTime = clamp(this.audio.currentTime+seconds,0,this.audio.duration);
  }
  setVolume(value:number){ this.volume = clamp(Math.round(value),0,100); }
  press(part:string,until=Infinity) {
    this.pressed = part;
    this.releaseAt = until;
  }
  release() { this.releaseAt = performance.now()+90; }
  command(part:string) {
    switch(part) {
      case "Play_Pause": if (this.audio.paused) void this.start(); else this.audio.pause(); break;
      case "Rewind": this.seek(-10); break;
      case "Forward": this.track(1); break;
      case "Volume_Up": this.setVolume(this.volume+2); break;
      case "Volume_Down": this.setVolume(this.volume-2); break;
      case "Display": this.track(1); break;
    }
  }
  listen(camera:THREE.Camera,position:THREE.Vector3) {
    const local = this.source.copy(position).applyMatrix4(camera.matrixWorldInverse);
    const mix = roomSound(local.length(),local.x);
    const volume = mix.gain*this.volume/100;
    const key = [volume,mix.pan,mix.cutoff].join("/");
    if (key===this.previousMix) return;
    this.previousMix = key;
    if (!this.graph) { this.audio.volume = typeof AudioContext==="undefined" ? volume : 1; return; }
    const {gain,pan,tone,context} = this.graph;
    gain.gain.setTargetAtTime(volume,context.currentTime,.045);
    pan.pan.setTargetAtTime(mix.pan,context.currentTime,.055);
    tone.frequency.setTargetAtTime(mix.cutoff,context.currentTime,.06);
  }
  sample() {
    let energy = 0;
    if (this.graph && !this.audio.paused) {
      const {analyser,samples} = this.graph;
      analyser.getFloatTimeDomainData(samples);
      for (const x of samples) energy += x*x;
      energy = Math.min(1,3*Math.sqrt(energy/samples.length));
    }
    this.level = Math.max(energy,this.level*.76);
    if (this.level<.002) this.level = 0;
  }
  dispose() {
    this.graph?.roomNoise(false);
    this.abort.abort();
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    void this.graph?.context.close();
  }
}
