import * as THREE from "three";

const chairClearance = .18;

const upper = /^(Armrest •|Back attachment|Back support|Bent steel arm|Bolted arm bracket|Grip fastener|Height adjustment lever|Hex mounting bolt|High padded back|Rear arm joint|Seat cushion|Steel seat frame|Underside seat mechanism)/;
const base = /^(Gas lift|Caster axle|Caster swivel collar|Five star base spoke|Twin caster wheel)/;

// The cabinet shares this rubber material. Only the chair mat receives
// these contact shadows, centered on the actual stationary caster axles.
function casterContacts(scene: THREE.Object3D, pivot: THREE.Group) {
  const mat = scene.getObjectByName("Chair floor protector");
  if (!(mat instanceof THREE.Mesh && mat.material instanceof THREE.MeshStandardMaterial)) return;
  const groundPoint = (part: THREE.Object3D) => {
    const p = part.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector2(p.x,p.z);
  };
  const wheels = scene.children.filter(child=>child.name.startsWith("Twin caster wheel")).map(groundPoint);
  if (!wheels.length) return;
  const center = groundPoint(pivot);
  const rubber = mat.material = mat.material.clone();
  rubber.customProgramCacheKey = () => "chair-contacts-"+wheels.length;
  rubber.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.wheelCenters = {value:wheels};
    shader.uniforms.chairCenter = {value:center};
    const varying = "varying vec2 matPosition;\n";
    shader.vertexShader = varying + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      matPosition = (modelMatrix * vec4(position,1.)).xz;
    `);
    shader.fragmentShader = varying + `
      uniform vec2 wheelCenters[${wheels.length}];
      uniform vec2 chairCenter;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 fromLift = matPosition - chairCenter;
      float contact = 0.;
      float spoke = 0.;
      for (int i = 0; i < ${wheels.length}; i++) {
        vec2 delta = matPosition - wheelCenters[i];
        float d2 = dot(delta,delta);
        contact = max(contact,.65*exp(-d2/.0013) + .29*exp(-d2/.0064));
        vec2 arm = wheelCenters[i] - chairCenter;
        float t = clamp(dot(fromLift,arm)/max(dot(arm,arm),.001),0.,1.);
        vec2 edge = fromLift - t*arm;
        spoke = max(spoke,.24*exp(-dot(edge,edge)/.009));
      }
      float seat = .32*exp(-dot(fromLift,fromLift)/.18);
      outgoingLight *= (1.-contact)*(1.-spoke)*(1.-seat);
      #include <opaque_fragment>
    `);
  };
}

export function swivelChair(scene: THREE.Object3D, button: HTMLButtonElement) {
  const pivot = new THREE.Group();
  pivot.name = "Chair swivel";
  scene.add(pivot);
  pivot.position.copy(scene.getObjectByName("Gas lift piston")!.position);
  const parts = scene.children.filter(part => upper.test(part.name));
  for (const part of parts) pivot.attach(part);

  // Leave clearance for the outer corner of the backrest at the desk edge.
  pivot.position.z += chairClearance;
  for (const part of scene.children) {
    if (base.test(part.name)) part.position.z += chairClearance;
  }
  pivot.updateMatrixWorld(true);
  casterContacts(scene,pivot);

  type Sample = {x:number; time:number};
  let drag: {id:number; start:number; angle:number; scale:number; samples:Sample[]; moved:boolean} | undefined;
  let speed = 0;
  let nudged = false;
  function launch(velocity:number, nudge=false) {
    nudged = nudge;
    speed = velocity;
    button.disabled = true;
  }
  button.onpointerdown = event => {
    if (drag || speed || !event.isPrimary || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    const scale = Math.PI / Math.max(80,button.parentElement!.clientWidth*.135);
    drag = {id:event.pointerId,start:event.clientX,angle:pivot.rotation.y,scale,
      samples:[{x:event.clientX,time:event.timeStamp}],moved:false};
  };
  function move(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX-drag.start;
    if (!drag.moved && Math.abs(dx)<4) return;
    drag.moved = true;
    pivot.rotation.y = drag.angle + dx*drag.scale;
    const history = drag.samples;
    if (event.clientX === history[history.length-1].x) return;
    history.push({x:event.clientX,time:event.timeStamp});
    while (history.length>2 && event.timeStamp-history[1].time>120) history.shift();
  }
  button.onpointermove = move;
  button.onpointerup = event => {
    if (!drag || drag.id !== event.pointerId) return;
    move(event);
    const {samples,scale,moved,start} = drag;
    drag = undefined;
    if (!moved) {
      launch(1.9,true);
      return;
    }
    // Measure the final stroke, not the delay between the last move and release.
    // Ignore a couple of pixels of mouse jitter when determining its direction.
    const last = samples[samples.length-1];
    let first = last;
    for (let i=samples.length-2;i>=0;i--) {
      const dx = last.x-samples[i].x;
      if (Math.abs(dx)<3) continue;
      if ((last.x-first.x)*dx < 0) break;
      if (Math.abs(dx)>Math.abs(last.x-first.x)) first=samples[i];
      else if (Math.abs(samples[i].x-first.x)>3) break;
    }
    const distance = last.x-first.x || last.x-start;
    const velocity = distance*scale*1000/Math.max(16,last.time-first.time);
    launch(Math.sign(distance || 1)*THREE.MathUtils.clamp(Math.abs(velocity),1.45,16));
  };
  button.onlostpointercapture = button.onpointercancel = event => {
    if (drag?.id === event.pointerId) {
      drag = undefined;
      speed = 0;
    }
  };
  button.onkeydown = event => {
    if (speed || drag) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    speed = 0;
    pivot.rotation.y += (event.key === "ArrowLeft" ? -1 : 1)*Math.PI/12;
  };
  button.onclick = event => {
    if (!drag && !speed && event.detail === 0) launch(1.9,true);
  };

  return {
    pivot,
    get spin() { return drag ? 0 : speed; },
    update(dt:number,reduced:boolean) {
      if (!drag && speed) {
        // Integrate bearing drag and rolling friction until the chair stops.
        const rate = .56, friction = 1.35;
        const initial = Math.abs(speed);
        if (reduced && nudged) pivot.rotation.y += Math.PI/12;
        const time = reduced ? 0 : Math.min(dt,Math.log1p(initial/friction)/rate);
        const next = (initial+friction)*Math.exp(-rate*time)-friction;
        pivot.rotation.y += Math.sign(speed)*((initial-next)/rate-friction*time);
        speed = reduced || next < .001 ? 0 : Math.sign(speed)*next;
        if (!speed) button.disabled = false;
      }
      return pivot.rotation.y;
    },
    dispose() {
      button.disabled = false;
      button.onpointerdown = button.onpointermove = button.onpointerup = null;
      button.onlostpointercapture = button.onpointercancel = null;
      button.onkeydown = button.onclick = null;
    }
  };
}
