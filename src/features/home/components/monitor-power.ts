import * as THREE from "three";

// Keep the phase continuous if power reverses partway through the fade.
export function monitorFade() {
  let phase = 0;
  return (on:boolean,dt:number,reduced:boolean)=>{
    if (reduced) phase = on ? 1 : 0;
    else if (phase !== Number(on)) {
      const step = THREE.MathUtils.clamp(dt,0,.05);
      phase = THREE.MathUtils.clamp(phase + (on ? step/.56 : -step/.42),0,1);
    }
    return THREE.MathUtils.smoothstep(phase,0,1);
  };
}

// Dimensions are relative to the exported front bezel, in scene units.
export function monitorPower(face:THREE.Box3,screen:THREE.Box3) {
  const radius = (screen.min.x-face.min.x)*.15;
  const button = new THREE.Group();
  button.name = "Monitor power";
  button.position.set((face.min.x+screen.min.x)/2,
    screen.min.y-radius,face.max.z+.0005);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,.002,48),
    new THREE.MeshStandardMaterial({color:0x383e43,roughness:.65}));
  rim.rotation.x = Math.PI/2;
  // Two through-cuts in the cap, with one recessed light behind both.
  const faceShape = new THREE.Shape();
  faceShape.absarc(0,0,radius*.93,0,2*Math.PI,false);
  const line = radius*.064;
  const ring = radius*.47;
  const angle = Math.PI*.28;
  const x = ring*Math.cos(angle), y = ring*Math.sin(angle);
  const arc = new THREE.Path();
  arc.absarc(0,0,ring+line,angle,-Math.PI-angle,true);
  arc.absarc(-x,y,line,-Math.PI-angle,-2*Math.PI-angle,true);
  arc.absarc(0,0,ring-line,-Math.PI-angle,angle,false);
  arc.absarc(x,y,line,angle+Math.PI,angle,true);
  const stem = new THREE.Path();
  stem.absarc(0,radius*.55,line,Math.PI,0,true);
  stem.absarc(0,radius*.03,line,0,-Math.PI,true);
  faceShape.holes.push(arc,stem);
  const cap = new THREE.Mesh(new THREE.ExtrudeGeometry(faceShape,{
    depth:.0018,curveSegments:32,bevelEnabled:false,
  }),new THREE.MeshStandardMaterial({color:0xaba89f,roughness:.46}));
  cap.name = "Cutout power cap";
  cap.position.z = .0011;
  const oled = new THREE.Mesh(new THREE.CircleGeometry(radius*.72,48),
    new THREE.MeshBasicMaterial({color:0x101a26,toneMapped:false}));
  oled.name = "Power OLED";
  oled.position.z = .0023;
  const dark = new THREE.Color(0x101a26), blue = new THREE.Color(0x0758bd);
  button.add(rim,cap,oled);
  const center = new THREE.Vector3(),edge = new THREE.Vector3();
  return {
    button,
    setBrightness(level:number) {
      oled.material.color.lerpColors(dark,blue,level);
    },
    project(target:HTMLButtonElement,camera:THREE.Camera,width:number,height:number) {
      oled.getWorldPosition(center);
      edge.copy(center);
      edge.y += radius;
      center.project(camera);
      edge.project(camera);
      const size = Math.max(22,Math.abs(edge.y-center.y)*height);
      Object.assign(target.style,{left:(1+center.x)*width/2+"px",top:(1-center.y)*height/2+"px",
        width:size+"px",height:size+"px"});
    },
  };
}
