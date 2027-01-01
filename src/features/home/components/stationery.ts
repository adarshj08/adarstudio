import * as THREE from "three";

// Face the open wall above the rim, with the bottom rays landing on the desk.
export const cupDistance = 1.76;
export function cupCamera() {
  const camera = new THREE.PerspectiveCamera(32,16/9,.01,60);
  camera.position.set(.76,1.674,1.54);
  return camera;
}
export function frameCup(camera:THREE.PerspectiveCamera,aspect:number) {
  camera.aspect=aspect;
  camera.position.x=.7+Math.min(.14,Math.max(0,aspect-.8)*.18);
}

export const paperDistance = .87;
export function paperCamera(sheet:THREE.Object3D) {
  const camera = new THREE.PerspectiveCamera(36,16/9,.01,60);
  camera.position.copy(sheet.getWorldPosition(new THREE.Vector3()));
  camera.position.y += paperDistance+.001;
  camera.quaternion.copy(sheet.getWorldQuaternion(new THREE.Quaternion()));
  camera.rotateX(-Math.PI/2);
  return camera;
}

// Match the writing area to the 64 cm sheet, including on narrow screens.
export function paperFov(aspect:number) {
  const width = Math.min(.76*aspect,1.12);
  return THREE.MathUtils.radToDeg(2*Math.atan(.32/(width*paperDistance)));
}

const clamp=THREE.MathUtils.clamp;
const lerp=THREE.MathUtils.lerp;
const rim=1.43, center=.7, depth=-.22;
export const penNames=["Blue ballpoint pen","Blue ballpoint pen.001","Blue ballpoint pen.002","Blue ballpoint pen.003"];

export function penMotion(mesh:THREE.Mesh,index:number) {
  // Separate the overlapping exports inside the circular opening.
  mesh.geometry.computeBoundingBox();
  const half=mesh.geometry.boundingBox!.max.y;
  // A narrow clip makes the rotation of the round barrel visible.
  const clip=new THREE.Mesh(new THREE.BoxGeometry(.003,.044,.0015),
    new THREE.MeshStandardMaterial({color:0xb3cad8,roughness:.3,metalness:.5}));
  clip.position.set(0,half-.029,.0075);
  mesh.add(clip);
  const offset=[-.042,.042,-.014,.014][index];
  const home=new THREE.Vector3(center+offset,mesh.position.y,depth+(index%2?.014:-.014));
  const upright=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-offset*3);
  mesh.position.copy(home);
  mesh.quaternion.copy(upright);
  const start=home.clone(),target=home.clone(),rotation=upright.clone();
  let phase:"idle"|"held"|"drop"|"return"="idle";
  let time=0, inCup=true, side=1, landing=0, duration=0;
  const clearance=rim+half+.018;
  let prepare=0;
  function begin(){
    start.copy(mesh.position);
    rotation.copy(mesh.quaternion);
    time=0;
  }
  function grab(){
    begin();
    target.copy(start).setZ(depth);
    target.y=Math.max(start.y,clearance);
    phase="held";
  }
  function drag(x:number,y:number){
    if(phase!=="held") return;
    target.x=clamp(x,.32,1.41);
    target.y=clamp(y,Math.abs(x-center)<.118?clearance:1.30+half,2.09-half);
  }
  function release(cancel=false){
    if(phase!=="held") return;
    begin();
    // The marked catch area is a vertical strip, independent of height.
    // Use the final drag position even if the last frame is still easing.
    inCup=cancel || Math.abs(target.x-center)<=.071;
    // Complete the lift even on a quick flick before integrating the fall.
    target.y=Math.max(target.y,clearance+.05);
    prepare=start.y<clearance ? .19 : .045;
    phase=inCup?"return":"drop";
    side=target.x<center?-1:1;
    landing=side<0?clamp(target.x,.38,.50):clamp(target.x,.96,1.4);
    duration=Math.sqrt(2*(target.y-(inCup?home.y:1.2955))/6);
  }
  function update(dt:number,reduced:boolean){
    if(phase==="idle") return false;
    const before=time;
    time+=reduced?3:Math.min(.05,dt);
    const lift=THREE.MathUtils.smoothstep(time,0,phase==="held"?.19:prepare);
    if(phase==="held"){
      const follow=reduced?1:1-Math.exp(-32*dt);
      const last=mesh.position.clone();
      // Raise a resting pen clear of the holder before moving sideways.
      const x=mesh.position.x;
      mesh.position.lerp(target,follow);
      if(lift<1 && start.y<clearance){
        mesh.position.x=lerp(x,mesh.position.x,THREE.MathUtils.smoothstep(lift,.65,1));
      }
      if(lift===1) mesh.position.x=target.x;
      mesh.position.z=lerp(start.z,depth,lift);
      mesh.quaternion.slerpQuaternions(rotation,upright,lift);
      if(lift===1 && last.distanceToSquared(mesh.position)<1e-10) mesh.position.copy(target).setZ(depth);
      return before<.19 || !last.equals(mesh.position);
    }
    const t=Math.max(0,time-prepare);
    const fall=Math.min(1,t/duration);
    const after=Math.max(0,t-duration);
    const roll=1-(1-clamp(after/.54,0,1))**3;
    const turn=THREE.MathUtils.smoothstep(fall,0,.83);
    const bounce=(delay:number,length:number,height:number)=>{
      const u=clamp((after-delay)/length,0,1);
      return 4*height*u*(1-u);
    };
    const surface=side<0?1.2955:1.312;
    const y=lerp(lerp(start.y,target.y,lift),inCup?home.y:surface,fall*fall);
    const slide=start.y<clearance?THREE.MathUtils.smoothstep(lift,.65,1):lift;
    mesh.quaternion.slerpQuaternions(rotation,upright,lift);
    if(inCup){
      // Finish the end-over-end turn before the tip enters the opening.
      const spin=THREE.MathUtils.smoothstep(fall,0,.48);
      mesh.rotateZ(Math.PI*2*spin);
      mesh.position.lerpVectors(start,home,THREE.MathUtils.smoothstep(time,0,prepare+duration*.48));
      mesh.position.y=y+bounce(0,.12,.008);
      if(after>=.12){
        mesh.quaternion.copy(upright);
        mesh.position.copy(home);
        phase="idle";
      }
    } else {
      mesh.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),side*Math.PI/2),turn);
      mesh.rotateY(-side*roll*5);
      // Four separate lanes keep resting pens reachable even at the same x.
      const lane=side<0 ? -.345+index*.081 : -.10+index*.07;
      mesh.position.set(lerp(start.x,landing,slide),y+bounce(0,.16,.024)+bounce(.16,.09,.005),
        lerp(start.z,lane-.04,THREE.MathUtils.smoothstep(time,0,prepare+duration))+.04*roll);
      if(after>=.54) phase="idle";
    }
    return true;
  }
  return {mesh,grab,drag,release,update,
    toggle(){
      grab();
      target.x=inCup ? .50 : center;
      release();
    },
    reset(){if(!inCup || phase!=="idle"){grab();release(true);}}
  };
}

// Project the text caret onto the top sheet. Rotate about the nib so the
// barrel can lean toward the camera without shifting the contact point.
export function writingPen(mesh:THREE.Mesh) {
  const home=mesh.position.clone(), upright=mesh.quaternion.clone();
  const half=mesh.geometry.boundingBox!.max.y;
  const nib=new THREE.Mesh(new THREE.ConeGeometry(.0078,.021,16),
    new THREE.MeshStandardMaterial({color:0x97aabd,metalness:.65,roughness:.34}));
  nib.name="Writing nib";
  nib.rotation.z=Math.PI;
  nib.position.y=-half-.0105;
  nib.visible=false;
  mesh.add(nib);
  const axis=new THREE.Vector3(0,1,0);
  const tilt=new THREE.Quaternion().setFromUnitVectors(axis,new THREE.Vector3(.68,.56,-.48).normalize());
  const ray=new THREE.Raycaster(),sheet=new THREE.Plane(axis,-1.3045);
  const tip=new THREE.Vector3(),goal=new THREE.Vector3();
  let lift=0,stroke=0,lastX=0,lastY=0;
  return (point:{x:number;y:number}|null,camera:THREE.Camera,canvas:HTMLCanvasElement,dt:number,reduced:boolean)=>{
    if(!point && !lift) return false;
    if(point){
      const rect=canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(2*(point.x-rect.left)/rect.width-1,1-2*(point.y-rect.top)/rect.height),camera);
      ray.ray.intersectPlane(sheet,goal);
      if(!lift || reduced) tip.copy(goal);
      if(lastX!==point.x || lastY!==point.y){
        stroke=reduced?0:1;
        lastX=point.x;lastY=point.y;
      } else if(lift===1 && stroke===0 && tip.equals(goal)) return false;
    }
    lift=reduced?Number(!!point):clamp(lift+(point?1:-1)*Math.min(dt,.05)*2.3,0,1);
    stroke=Math.max(0,stroke-dt*7);
    tip.lerp(goal,1-Math.exp(-36*dt));
    if(tip.distanceToSquared(goal)<1e-10) tip.copy(goal);
    const travel=THREE.MathUtils.smoothstep(lift,.24,1);
    mesh.quaternion.slerpQuaternions(upright,tilt,travel);
    const offset=axis.clone().applyQuaternion(mesh.quaternion).multiplyScalar(half+.021);
    mesh.position.copy(tip).add(offset);
    mesh.position.z+=Math.sin(stroke*Math.PI*2)*.003;
    mesh.position.lerp(home,1-travel);
    mesh.position.y+=.26*Math.sin(Math.PI*lift);
    nib.visible=lift>0;
    return true;
  };
}
