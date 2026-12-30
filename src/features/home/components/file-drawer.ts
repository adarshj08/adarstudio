import * as THREE from "three";

export function fileDrawer(scene: THREE.Object3D, button: HTMLButtonElement, focus: () => void) {
  const panel = scene.getObjectByName("File drawer • Open amount")!;
  const closed = scene.getObjectByName("Fixed lower panel")!.position.z;
  const travel = (panel.position.z - closed) / panel.userData.Open;
  panel.position.z = closed;
  // The plain front doubles as the pull. Track its outer face in perspective.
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
