import * as THREE from "three";

// Extrude a side section across the front. The hood rolls down over the
// finger pocket, with a sloped sill and a closed cheek at each end.
function cupPull() {
  const pull = new THREE.Group();
  pull.name = "Navy cup pull";
  const navy = new THREE.MeshStandardMaterial({
    color:0x03213e,roughness:.42,emissive:0x011124,
  });
  const profile = new THREE.Shape();
  profile.moveTo(0,-.052);
  profile.lineTo(0,.052);
  profile.lineTo(-.018,.052);
  profile.bezierCurveTo(-.037,.052,-.043,.041,-.043,.014);
  profile.quadraticCurveTo(-.043,.009,-.038,.009);
  profile.lineTo(-.032,.009);
  profile.lineTo(-.028,.031);
  profile.lineTo(-.007,.031);
  profile.lineTo(-.007,-.018);
  profile.lineTo(-.034,-.042);
  profile.lineTo(-.034,-.052);
  profile.closePath();
  const cheek = new THREE.Shape();
  cheek.moveTo(-.004,-.048);
  cheek.lineTo(-.004,.036);
  cheek.lineTo(-.035,.036);
  cheek.quadraticCurveTo(-.041,.006,-.032,-.048);
  cheek.closePath();
  function section(shape:THREE.Shape,width:number) {
    const geometry = new THREE.ExtrudeGeometry(shape,{
      depth:width,bevelThickness:.0015,bevelSize:.0015,bevelSegments:3,curveSegments:8,
    });
    geometry.translate(0,0,-width/2).rotateY(Math.PI/2);
    const part = new THREE.Mesh(geometry,navy);
    part.castShadow = part.receiveShadow = true;
    return part;
  }
  pull.add(section(profile,.235));
  const end = section(cheek,.009);
  end.position.x = -.112;
  const opposite = end.clone();
  opposite.position.x = .112;
  pull.add(end,opposite);
  return pull;
}

export function fileDrawer(scene: THREE.Object3D, button: HTMLButtonElement, focus: () => void) {
  const panel = scene.getObjectByName("File drawer • Open amount")!;
  const lower = scene.getObjectByName("Fixed lower panel")!;
  const closed = lower.position.z;
  const travel = (panel.position.z - closed) / panel.userData.Open;
  panel.position.z = closed;
  // Back the gap with the cabinet finish, leaving a recessed seam and 1 mm
  // of clearance below the moving front. Reuse the lower panel's paint and UVs.
  if (lower instanceof THREE.Mesh && panel instanceof THREE.Mesh) {
    lower.geometry.computeBoundingBox();
    panel.geometry.computeBoundingBox();
    const bounds = lower.geometry.boundingBox!;
    const pull = cupPull();
    pull.position.z = panel.geometry.boundingBox!.max.z;
    panel.add(pull);
    const fixedPull = pull.clone();
    fixedPull.position.z = bounds.max.z;
    lower.add(fixedPull);
    const top = lower.position.y + bounds.max.y;
    const gap = panel.position.y + panel.geometry.boundingBox!.min.y - top;
    const lip = new THREE.Mesh(lower.geometry,lower.material);
    lip.name = "Drawer divider";
    lip.scale.y = (gap-.001)/(bounds.max.y-bounds.min.y);
    lip.position.set(lower.position.x,top-bounds.min.y*lip.scale.y,closed-.005);
    lip.receiveShadow = lower.receiveShadow;
    scene.add(lip);

    // The original rails stopped at the cabinet face, leaving open slots
    // on either side of the extended tray. Carry the white sides all the
    // way from the back of the tray to the front, including its base.
    const lining = new THREE.MeshStandardMaterial({color:0xeeeae1,roughness:.74});
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1,.012,1.135),lining);
    shelf.name = "Drawer cavity floor";
    shelf.position.set(lower.position.x,top+.006,closed-.5925);
    shelf.receiveShadow = true;
    scene.add(shelf);
    for (const name of ["Slide rail","Slide rail.001","Drawer side","Drawer side.001"]) {
      const original = scene.getObjectByName(name);
      if (original) original.visible = false;
    }
    const channel = new THREE.BoxGeometry(.064,.251,1.112);
    for (const side of [-1,1]) {
      const liner = new THREE.Mesh(channel,lining);
      liner.name = "White drawer side";
      liner.position.set(side*.4675,-.05,-.5745);
      liner.castShadow = liner.receiveShadow = true;
      panel.add(liner);
    }
  }
  // Keep the entire front draggable, including the cup pull.
  const face = .019;
  const outline = button.querySelector("polygon")!;
  let amount = 0, target = 0;
  let tap: number | undefined;
  let gesture: {id:number; x:number; y:number; start:number; dragging:boolean; second:boolean} | undefined;
  const axis = new THREE.Vector2();
  let depthRatio = 1;
  const open = () => { target = 1; };
  function clearTap() {
    window.clearTimeout(tap);
    tap = undefined;
  }
  button.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || gesture) return;
    button.setPointerCapture(e.pointerId);
    const second = tap !== undefined;
    clearTap();
    gesture = {second,id:e.pointerId,x:e.clientX,y:e.clientY,start:amount,dragging:false};
  };
  button.onpointermove = e => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX-gesture.x, dy = e.clientY-gesture.y;
    if (!gesture.dragging && Math.hypot(dx,dy)<5) return;
    clearTap();
    gesture.dragging = true;
    // Perspective makes the last centimetre of travel appear longer than the first.
    const s = gesture.start;
    const projected = s*depthRatio/(1-s+s*depthRatio);
    const p = THREE.MathUtils.clamp(projected+(dx*axis.x+dy*axis.y)/Math.max(1,axis.lengthSq()),0,1);
    amount = target = p/(depthRatio*(1-p)+p);
  };
  button.onpointerup = e => {
    if (gesture?.id !== e.pointerId) return;
    const {dragging,second} = gesture;
    gesture = undefined;
    if (dragging) return;
    if (second) {
      clearTap();
      open();
      focus();
    } else {
      tap = window.setTimeout(() => { clearTap(); focus(); }, 300);
    }
  };
  button.onlostpointercapture = () => { gesture = undefined; };
  button.onclick = e => {
    if (e.detail === 0) {
      if (button.closest(".drawer")) open();
      else focus();
    }
  };
  button.onkeydown = e => {
    if (e.key === "Home" || e.key === "End") target = Number(e.key === "End");
    else if (["ArrowUp","ArrowDown"].includes(e.key))
      target = THREE.MathUtils.clamp(target + (e.key === "ArrowDown" ? .1 : -.1),0,1);
    else return;
    e.preventDefault();
  };
  return {
    update(dt:number, reduced:boolean) {
      amount = reduced ? target : THREE.MathUtils.damp(amount,target,9,dt);
      if(Math.abs(target-amount)<.001) amount = target;
      panel.position.z = closed + travel*amount;
      return amount;
    },
    project(camera:THREE.PerspectiveCamera, width:number, height:number) {
      const point = (x:number,y:number,z:number) => {
        const v = panel.position.clone().add(new THREE.Vector3(x,y,0));
        v.z = z;
        v.applyMatrix4(camera.matrixWorldInverse);
        const depth = -v.z;
        v.applyMatrix4(camera.projectionMatrix);
        return {x:(1+v.x)*width/2,y:(1-v.y)*height/2,depth};
      };
      const a = point(0,0,closed+face), b = point(0,0,closed+face+travel);
      axis.set(b.x-a.x,b.y-a.y);
      depthRatio = b.depth/a.depth;
      const center = point(0,0,panel.position.z+face);
      const corners = [[-.5,.18],[.5,.18],[.5,-.18],[-.5,-.18]]
        .map(([x,y]) => point(x,y,panel.position.z+face));
      const w = Math.max(44,...corners.map(p=>2*Math.abs(p.x-center.x)));
      const h = Math.max(32,...corners.map(p=>2*Math.abs(p.y-center.y)));
      const contour = corners.map(p=>
        (w/2+p.x-center.x)+","+(h/2+p.y-center.y)).join(" ");
      outline.setAttribute("points",contour);
      Object.assign(button.style,{left:center.x+"px",top:center.y+"px",
        width:w+"px",height:h+"px",pointerEvents:h===32 || w===44 ? "auto" : "none"});
    },
    dispose() {
      clearTap();
      button.onpointerdown = button.onpointermove = button.onpointerup = null;
      button.onlostpointercapture = button.onclick = button.onkeydown = null;
    }
  };
}
