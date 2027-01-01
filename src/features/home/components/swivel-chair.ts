import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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

// Sweep a rounded rectangular section in the YZ plane. Each station gives
// depth, height, width and thickness, in metres. The section follows the bend.
function moulding(stations:number[][]) {
  const curve=new THREE.CatmullRomCurve3(stations.map(([z,y])=>new THREE.Vector3(0,y,z)));
  const steps=stations.length*4, ring=16;
  const points:number[]=[],indices:number[]=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,p=curve.getPoint(t),tangent=curve.getTangent(t);
    const s=t*(stations.length-1),k=Math.min(stations.length-2,Math.floor(s));
    const half=(axis:number)=>THREE.MathUtils.lerp(stations[k][axis],stations[k+1][axis],s-k)*.5;
    const w=half(2),h=half(3),radius=Math.min(w,h)*.69;
    for(let j=0;j<ring;j++){
      const quadrant=Math.floor(j/4);
      const angle=(quadrant+(j%4)/3)*Math.PI/2;
      const x=(quadrant===0 || quadrant===3?1:-1)*(w-radius)+radius*Math.cos(angle);
      const y=(quadrant<2?1:-1)*(h-radius)+radius*Math.sin(angle);
      points.push(x,p.y+y*tangent.z,p.z-y*tangent.y);
      if(i<steps){
        const a=i*ring+j,b=i*ring+(j+1)%ring;
        indices.push(a,b,b+ring,a,b+ring,a+ring);
      }
    }
  }
  const end=steps*ring;
  for(let j=1;j<ring-1;j++) indices.push(0,j+1,j,end,end+j,end+j+1);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function chairHardware(scene:THREE.Object3D,pivot:THREE.Group) {
  const seat=pivot.getObjectByName("Seat cushion");
  if(!(seat instanceof THREE.Mesh)) return;
  const yaw=seat.quaternion;
  const casters=scene.children.filter(part=>part.name.startsWith("Twin caster wheel"));
  if(casters.length!==5) return;
  for(const part of pivot.children){
    if(/^(Armrest|Bent steel arm|Bolted arm bracket|Grip fastener|Rear arm joint|Back attachment|Hex mounting bolt)/.test(part.name)) part.visible=false;
  }
  for(const part of scene.children) if(/^(Caster |Five star base spoke|Twin caster wheel)/.test(part.name)) part.visible=false;

  const nylon=new THREE.MeshStandardMaterial({color:0x212225,roughness:.42});
  const rubber=new THREE.MeshStandardMaterial({color:0x131417,roughness:.74});
  const enamel=new THREE.MeshStandardMaterial({color:0x202125,roughness:.31,metalness:.35});
  const cap=new THREE.MeshStandardMaterial({color:0x303135,roughness:.49});
  const add=(parent:THREE.Object3D,name:string,geometry:THREE.BufferGeometry,material:THREE.Material)=>{
    const part=new THREE.Mesh(geometry,material);
    part.name=name;
    part.castShadow=part.receiveShadow=true;
    parent.add(part);
    return part;
  };
  // The seat's front is local -Z. Sweep from the front mount around the
  // palm rest, then back into the rear seat bracket.
  const loop=moulding([
    [-.205,.19,.081,.048],[-.257,.345,.075,.045],[-.294,.49,.08,.043],
    [-.294,.554,.088,.042],[-.265,.596,.095,.039],[-.18,.617,.101,.034],
    [.015,.62,.099,.033],[.205,.61,.094,.036],[.285,.587,.082,.047],
    [.309,.515,.07,.052],[.284,.35,.07,.06],[.237,.188,.08,.067],
  ]);
  const brace=moulding([
    [-.279,.528,.054,.033],[-.203,.553,.051,.026],[-.07,.525,.049,.028],
    [.08,.457,.05,.033],[.213,.342,.055,.043],[.257,.25,.065,.048],
  ]);
  const grip=moulding([
    [-.266,.61,.075,.008],[-.237,.624,.094,.018],[-.162,.637,.103,.023],
    [.01,.641,.101,.024],[.154,.635,.098,.021],[.22,.626,.087,.012],[.239,.621,.073,.006],
  ]);
  const foot=new RoundedBoxGeometry(.17,.046,.54,3,.019);
  for(const side of [-1,1]){
    function mount(name:string,geo:THREE.BufferGeometry,material:THREE.Material,x:number,y=0,z=0){
      const part=add(pivot,"Armrest "+name+" "+side,geo,material);
      part.quaternion.copy(yaw);
      part.position.set(side*x,y,z).applyQuaternion(part.quaternion);
    }
    mount("loop",loop,nylon,.467);
    mount("arch",brace,nylon,.467);
    mount("pad",grip,rubber,.467);
    mount("mount",foot,nylon,.417,.18,.012);
  }

  // Keep the original wheel centers for the mat's contact shadows. Each
  // fork is offset from its swivel pin, like a trailing office-chair caster.
  const lathe=(profile:number[][])=>new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32);
  const spoke=moulding([
    [.039,.206,.123,.095],[.111,.207,.109,.09],[.27,.194,.086,.073],
    [.403,.177,.071,.061],[.467,.159,.064,.053],[.496,.136,.061,.047],[.506,.112,.058,.041],
  ]);
  const wheel=lathe([[0,-.019],[.043,-.019],[.049,-.018],[.053,-.014],[.054,-.01],
    [.054,.01],[.053,.014],[.049,.018],[.043,.019],[0,.019]]).rotateZ(Math.PI/2);
  const hub=lathe([[0,-.003],[.036,-.003],[.039,0],[.037,.002],[.032,.003],[.03,.001],[0,.001]]).rotateZ(-Math.PI/2);
  const fork=new RoundedBoxGeometry(.031,.072,.091,4,.015).rotateX(.36);
  const collar=new THREE.CylinderGeometry(.03,.026,.044,24);
  const center=pivot.position;
  const baseParts=new Map<THREE.MeshStandardMaterial,THREE.BufferGeometry[]>();
  function place(geometry:THREE.BufferGeometry,material:THREE.MeshStandardMaterial,x:number,y:number,z:number,yaw=0){
    const copy=geometry.clone().rotateY(yaw).translate(x,y,z);
    copy.deleteAttribute("uv");
    const list=baseParts.get(material) ?? [];
    list.push(copy.index?copy.toNonIndexed():copy);
    baseParts.set(material,list);
  }
  const ground=scene.getObjectByName("Chair floor protector");
  const axleY=(ground?new THREE.Box3().setFromObject(ground).max.y:.007)+.054;
  for(const caster of casters){
    const x=caster.position.x-center.x,z=caster.position.z-center.z;
    const angle=Math.atan2(x,z);
    const dx=Math.sin(angle),dz=Math.cos(angle);
    place(spoke,enamel,0,0,0,angle);
    place(collar,nylon,x-.031*dx,.111,z-.031*dz);
    place(fork,nylon,x-.014*dx,axleY+.018,z-.014*dz,angle);
    for(const side of [-1,1]){
      place(wheel,rubber,x+side*.032*dz,axleY,z-side*.032*dx,angle);
      place(hub,cap,x+side*.051*dz,axleY,z-side*.051*dx,angle+(side<0?Math.PI:0));
    }
  }
  const boss=lathe([[0,.15],[.082,.15],[.091,.16],[.091,.244],[.084,.254],[.065,.258],[0,.258]]);
  place(boss,enamel,0,0,0);
  // Batch the five legs and ten wheels by finish to limit draw calls.
  for(const [material,parts] of baseParts){
    const base=add(scene,"Chair base "+material.color.getHexString(),mergeGeometries(parts),material);
    base.position.set(center.x,0,center.z);
    for(const part of parts) part.dispose();
  }
  for(const geometry of [spoke,wheel,hub,fork,collar,boss]) geometry.dispose();
  const sleeve=scene.getObjectByName("Gas lift telescoping cover");
  if(sleeve instanceof THREE.Mesh) sleeve.material=nylon;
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
  chairHardware(scene,pivot);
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
