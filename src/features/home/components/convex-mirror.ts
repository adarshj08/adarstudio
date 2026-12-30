import * as THREE from "three";

const radius = .216;
const rise = .044;
export const rimRadius = radius+.012;
const sphere = (radius*radius + rise*rise)/(2*rise);

// A spherical cap, with the camera image sampled more densely at the center.
// Map the disk toward a rectangle at the perimeter to retain the wide view.
function curve(geometry: THREE.RingGeometry, aspect: number) {
  const {position,normal,uv} = geometry.attributes;
  for (let i=0;i<position.count;i++) {
    const px = position.getX(i), py = position.getY(i);
    const x = px/radius, y = py/radius;
    const r2 = Math.min(1,x*x+y*y);
    const z = Math.sqrt(sphere*sphere-radius*radius*r2);
    position.setZ(i,z-sphere+rise);
    normal.setXYZ(i,px/sphere,py/sphere,z/sphere);
    // Preserve proportions at the center, with increasing barrel distortion
    // toward the rim. Reverse only X as in a real mirror.
    const bend = .60 / (1-.40*r2);
    const u = x*bend*THREE.MathUtils.lerp(Math.min(1,1/aspect),1,r2);
    const v = y*bend*THREE.MathUtils.lerp(Math.min(1,aspect),1,r2);
    uv.setXY(i,.5-.499*u/Math.sqrt(1-.76*y*y),.5+.499*v/Math.sqrt(1-.76*x*x));
  }
  uv.needsUpdate = true;
}

// A rolled visor that projects furthest at the crown and tapers into the rim.
function sunHood(paint: THREE.MeshStandardMaterial) {
  const hood = new THREE.Group();
  const surface = new THREE.PlaneGeometry(1,1,96,6);
  const positions = surface.attributes.position;
  const lip: THREE.Vector3[] = [];
  for (let row=0;row<=6;row++) {
    const t = row/6;
    for (let i=0;i<=96;i++) {
      const angle = Math.PI*i/96;
      const arc = Math.sin(angle);
      const r = rimRadius-.002 + .009*t*arc;
      const point = new THREE.Vector3(r*Math.cos(angle),r*arc,-.005+t*(.008+.064*arc));
      positions.setXYZ(row*97+i,point.x,point.y,point.z);
      if (row===6) lip.push(point);
    }
  }
  surface.computeVertexNormals();
  const shell = new THREE.Mesh(surface,paint);
  shell.name = "Mirror visor";
  shell.castShadow = true;
  const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip),96,.0024,8),paint);
  edge.name = "Mirror visor lip";
  hood.add(shell,edge);
  return hood;
}

export function convexMirror(scene:THREE.Object3D, button:HTMLButtonElement, approach:()=>void, resolution=32) {
  const frame = scene.getObjectByName("Poster thin grey frame")!;
  scene.traverse(part=>{
    if (part.name.startsWith("Poster ") || part.name==="Black portrait silhouette") part.visible = false;
  });
  const housing = new THREE.Group();
  housing.position.copy(frame.position);
  scene.add(housing);
  const paint = new THREE.MeshStandardMaterial({
    color:0xff571a,metalness:.14,roughness:.34,side:THREE.DoubleSide,
  });
  const rubber = new THREE.MeshStandardMaterial({color:0x241d1b,roughness:.65});
  const backing = new THREE.Mesh(new THREE.CylinderGeometry(rimRadius,rimRadius-.006,.031,128),paint);
  backing.name = "Mirror housing";
  backing.rotation.x = Math.PI/2;
  backing.position.z = -.016;
  backing.castShadow = true;
  housing.add(backing,sunHood(paint));
  for (const [size,thickness,material] of [
    [radius+.006,.006,paint],[radius,.0018,rubber],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(size,thickness,12,128),material);
    housing.add(ring);
  }
  const geometry = new THREE.RingGeometry(0,radius,128,48);
  curve(geometry,4/3);
  const glass = new THREE.MeshStandardMaterial({
    color:0x9bb6bc,metalness:.94,roughness:.36,emissive:0x000000,
  });
  const unlit = new THREE.MeshBasicMaterial({color:0x000000,toneMapped:false});
  const mirror = new THREE.Mesh<THREE.RingGeometry,THREE.Material>(geometry,glass);
  mirror.name = "Convex mirror";
  housing.add(mirror);
  housing.updateWorldMatrix(true,true);

  // Keep only broad color and light in the room reflection. The camera feed
  // uses separate, full-resolution UVs and never goes through this filter.
  const target = new THREE.WebGLCubeRenderTarget(resolution);
  const probe = new THREE.CubeCamera(.025,40,target);
  probe.position.copy(housing.getWorldPosition(new THREE.Vector3()));
  probe.position.z += rise;
  glass.onBeforeCompile = shader => {
    shader.uniforms.roomView = {value:target.texture};
    shader.fragmentShader = "uniform samplerCube roomView;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>", `
        vec3 ray = reflect(-normalize(vViewPosition),normal);
        ray = transformDirectionByInverseViewMatrix(ray,viewMatrix);
        float edge = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        #ifdef USE_EMISSIVEMAP
          outgoingLight = totalEmissiveRadiance + .04*totalSpecular;
        #else
          vec3 tangentU = normalize(cross(abs(ray.y)<.95 ? vec3(0,1,0) : vec3(1,0,0),ray));
          vec3 tangentV = cross(ray,tangentU);
          vec3 blurred = vec3(0.);
          for (int j=-2;j<=2;j++) {
            for (int i=-2;i<=2;i++) {
              vec2 offset = vec2(float(i),float(j));
              float weight = exp(-.5*dot(offset,offset));
              blurred += weight*textureCube(roomView,ray+.061*(offset.x*tangentU+offset.y*tangentV)).rgb;
            }
          }
          vec3 silver = vec3(.39,.45,.47) + .10*ray.y;
          outgoingLight = mix(silver,blurred/6.169,.49) + .045*totalSpecular;
        #endif
        outgoingLight *= 1.-.65*edge;
        #include <opaque_fragment>
      `);
  };
  const reflectedBackdrop = new THREE.Color(0xbcc9ce);
  let captured = "";
  let lastCapture = -Infinity;
  let close = false;
  let dark = false;
  let video: HTMLVideoElement | null = null;
  let feed: THREE.VideoTexture | null = null;
  const label = button.querySelector("span")!;
  function status(text:string,active=false) {
    label.textContent = text;
    button.setAttribute("aria-label",text);
    button.setAttribute("aria-pressed",String(active));
  }
  function stop() {
    const current = video;
    video = null;
    if (current) {
      current.onresize = null;
      current.onended = null;
      current.onerror = null;
      current.pause();
      const stream = current.srcObject as MediaStream|null;
      stream?.getTracks().forEach(track=>track.stop());
      current.srcObject = null;
    }
    if (feed) {
      feed.dispose();
      feed = null;
      glass.emissiveMap = null;
      glass.emissive.setHex(0);
      glass.color.setHex(0x9bb6bc);
      glass.needsUpdate = true;
    }
    status(close ? "enable camera" : "mirror");
  }
  async function toggle() {
    if (dark) return;
    if (!close) { approach(); return; }
    if (video) { stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
      status("Camera unavailable · use HTTPS or localhost");
      return;
    }
    const current = document.createElement("video");
    video = current;
    current.muted = true;
    current.playsInline = true;
    status("Waiting for camera · cancel",true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio:false,video:{facingMode:"user",width:{ideal:1280},frameRate:{ideal:24}},
      });
      // A permission prompt can outlive the desk view or a cancelled request.
      if (video!==current) {
        stream.getTracks().forEach(track=>track.stop());
        return;
      }
      const ended = () => { if (video===current) stop(); };
      stream.getVideoTracks().forEach(track=>track.addEventListener("ended",ended,{once:true}));
      current.onended = current.onerror = ended;
      current.srcObject = stream;
      await current.play();
      if (video!==current) return;
      const fit = () => {
        if (current.videoHeight) curve(geometry,current.videoWidth/current.videoHeight);
      };
      current.onresize = fit;
      fit();
      feed = new THREE.VideoTexture(current);
      feed.colorSpace = THREE.SRGBColorSpace;
      glass.emissiveMap = feed;
      glass.emissive.setHex(0xffffff);
      glass.color.setHex(0x394649);
      glass.needsUpdate = true;
      status("stop camera",true);
    } catch (error) {
      if (video!==current) return;
      stop();
      status(error instanceof Error && error.name==="NotAllowedError"
        ? "Camera blocked · allow in browser and retry" : "Camera unavailable · retry");
    }
  }
  const visibility = () => { if (document.hidden) stop(); };
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pagehide",stop);
  button.onclick = toggle;
  status("mirror");
  return {
    stop,
    capture(renderer:THREE.WebGLRenderer,world:THREE.Scene,revision:string,now:number,settled:boolean) {
      if (dark || feed || captured===revision || (!settled && now-lastCapture<220)) return;
      const background = world.background;
      housing.visible = false;
      try {
        // Never expose the studio lighting rig through the open sides of the set.
        world.background = reflectedBackdrop;
        probe.update(renderer,world);
        captured = revision;
        lastCapture = now;
      } finally {
        housing.visible = true;
        world.background = background;
      }
    },
    setView(focused:boolean, lightsOut:boolean) {
      if (close===focused && dark===lightsOut) return;
      close = focused;
      dark = lightsOut;
      if (dark) captured = "";
      stop();
      button.disabled = dark;
      mirror.material = dark ? unlit : glass;
    },
    frame() {
      if (!feed || !video) return -1;
      return typeof video.requestVideoFrameCallback === "function" ? feed.version : Math.floor(video.currentTime*30);
    },
    dispose() {
      mirror.material = glass;
      target.dispose();
      unlit.dispose();
      button.onclick = null;
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("pagehide",stop);
      stop();
    },
  };
}
