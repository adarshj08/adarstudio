import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export function refineMouse(scene: THREE.Object3D) {
  for (const name of ["lower ABS shell","upper ABS body","front single button","button separation"]) {
    scene.getObjectByName("Mouse "+name)!.visible = false;
  }
  // Run a continuous lead from the strain relief to the right side of the case.
  scene.getObjectByName("Mouse beige cable")!.visible = false;
  const lead = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.34,1.321,.321),
    new THREE.Vector3(.34,1.318,.282),
    new THREE.Vector3(.362,1.294,.197),
    new THREE.Vector3(.386,1.294,.081),
    new THREE.Vector3(.328,1.294,-.008),
    new THREE.Vector3(.17,1.294,-.086),
    new THREE.Vector3(.095,1.414,-.117),
    new THREE.Vector3(.044,1.432,-.117),
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(lead,96,.005,12,false),
    new THREE.MeshStandardMaterial({color:0x383839,roughness:.57}));
  cable.castShadow = cable.receiveShadow = true;
  scene.add(cable);
  for (const [x,length,radius,color] of [
    [.01,.012,.024,0x423f38], [.026,.026,.018,0xb4ab97], [.045,.018,.009,0x8a8275],
  ]) {
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,24),
      new THREE.MeshStandardMaterial({color,roughness:.55}));
    plug.rotation.z = Math.PI/2;
    plug.position.set(x,1.432,-.117);
    plug.castShadow = true;
    scene.add(plug);
  }
  const mouse = new THREE.Group();
  mouse.position.set(.34,1.2875,.43);
  scene.add(mouse);
  mouse.name = "Wired mouse";
  const ivory = new THREE.MeshStandardMaterial({color:0xdcd6bf,roughness:.47});
  const inset = new THREE.MeshStandardMaterial({color:0x201f1c,roughness:.68});
  const graphite = new THREE.MeshStandardMaterial({color:0x686c72,roughness:.39,metalness:.18});
  const trim = new THREE.MeshStandardMaterial({color:0xaaa592,roughness:.55});
  function mount(geometry:THREE.BufferGeometry,material:THREE.Material,x:number,y:number,z:number) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.castShadow = mesh.receiveShadow = true;
    mouse.add(mesh);
    return mesh;
  }
  function box(material:THREE.Material,w:number,h:number,d:number,r:number,x:number,y:number,z:number) {
    return mount(new RoundedBoxGeometry(w,h,d,3,r),material,x,y,z);
  }
  box(inset,.125,.005,.182,.002,0,.0025,0);
  box(trim,.137,.011,.196,.004,0,.009,0);
  box(inset,.135,.003,.194,.001,0,.015,0);

  // Taper the lid above the straight side walls, keeping the LED bore vertical.
  const lid = new THREE.Shape();
  lid.moveTo(-.06,-.099);
  lid.lineTo(.06,-.099);
  lid.quadraticCurveTo(.069,-.099,.069,-.09);
  lid.lineTo(.069,.09);
  lid.quadraticCurveTo(.069,.099,.06,.099);
  lid.lineTo(-.06,.099);
  lid.quadraticCurveTo(-.069,.099,-.069,.09);
  lid.lineTo(-.069,-.09);
  lid.quadraticCurveTo(-.069,-.099,-.06,-.099);
  const bore = new THREE.Path();
  bore.absarc(-.014,.009,.007,0,Math.PI*2,true);
  lid.holes.push(bore);
  const cap = new THREE.ExtrudeGeometry(lid,{depth:.054,steps:2,bevelEnabled:false,curveSegments:8});
  const points = cap.getAttribute("position");
  for (let i=0;i<points.count;i++) {
    const x=points.getX(i), y=points.getY(i);
    if (points.getZ(i)>.02 && points.getZ(i)<.04) points.setZ(i,.034);
    if (points.getZ(i)>.04 && (Math.abs(x)>.05 || Math.abs(y)>.08)) {
      points.setXY(i,x*.80,y*.82);
    }
  }
  cap.computeVertexNormals();
  cap.rotateX(-Math.PI/2);
  mount(cap,ivory,0,.016,0);
  mount(new THREE.CylinderGeometry(.0069,.0069,.01,24),inset,-.014,.061,-.009);
  const led = new THREE.MeshStandardMaterial({color:0x22bf42,emissive:0x14ed39,emissiveIntensity:.85});
  mount(new THREE.SphereGeometry(.0046,20,12),led,-.014,.065,-.009);

  // Split rocker, dark key well and a raised tactile mark on the right key.
  box(inset,.108,.005,.059,.002,0,.071,-.051);
  for (const side of [-1,1]) {
    box(graphite,.0505,.009,.054,.0035,side*.0265,.075,-.051);
  }
  box(inset,.003,.002,.013,.001,.042,.08,-.04);
  box(trim,.0014,.0009,.012,.0004,.042,.081,-.04);
  box(trim,.024,.001,.022,.0004,.031,.0702,.055);
  box(ivory,.016,.001,.004,.0004,.031,.071,.055);
  box(ivory,.004,.001,.015,.0004,.031,.071,.055);
  // The port faces the room camera. The nested lip leaves a dark opening.
  box(inset,.001,.014,.055,.0004,.069,.033,.003);
  box(trim,.001,.01,.025,.0004,.0696,.033,.014);
  box(inset,.001,.006,.021,.0004,.0702,.033,.014);
  const pin = mount(new THREE.CylinderGeometry(.0025,.0025,.001,16),inset,.069,.033,.04);
  pin.rotation.z = Math.PI/2;
}

// Project the housing vertices and walk their outer contour in screen space.
export function screenHull(scene:THREE.Object3D, names:string[], movingRoot?:THREE.Object3D) {
  const vertices: THREE.Vector3[] = [];
  const inverse = movingRoot?.matrixWorld.clone().invert();
  for (const name of names) {
    const mesh = scene.getObjectByName(name) as THREE.Mesh;
    const positions = mesh.geometry.getAttribute("position");
    const transform = inverse ? inverse.clone().multiply(mesh.matrixWorld) : mesh.matrixWorld;
    // Bound the projection cost for dense upholstered meshes.
    const stride = Math.ceil(positions.count/1500);
    for(let i=0;i<positions.count;i+=stride) {
      vertices.push(new THREE.Vector3().fromBufferAttribute(positions,i).applyMatrix4(transform));
    }
  }
  const points = vertices.map(()=>new THREE.Vector3());
  const transform=new THREE.Matrix4(), previous=new THREE.Matrix4();
  let lastWidth=0,lastHeight=0;
  let hull:THREE.Vector3[]|undefined;
  function half(sorted:THREE.Vector3[]) {
    const edge: THREE.Vector3[] = [];
    for(const p of sorted) {
      while(edge.length>=2) {
        const a=edge[edge.length-2], b=edge[edge.length-1];
        if((b.x-a.x)*(p.y-a.y) > (b.y-a.y)*(p.x-a.x)) break;
        edge.pop();
      }
      edge.push(p);
    }
    edge.pop();
    return edge;
  }
  return (camera:THREE.Camera,width:number,height:number) => {
    movingRoot?.updateWorldMatrix(true,false);
    transform.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(movingRoot) transform.multiply(movingRoot.matrixWorld);
    // Audio meters, the balloon and other props can animate independently.
    if(hull && width===lastWidth && height===lastHeight && previous.equals(transform)) return hull;
    previous.copy(transform);
    lastWidth=width;
    lastHeight=height;
    points.forEach((p,i)=>{
      p.copy(vertices[i]).applyMatrix4(transform);
      p.x=(1+p.x)*width/2;
      p.y=(1-p.y)*height/2;
    });
    points.sort((a,b)=>a.x-b.x || a.y-b.y);
    hull=half(points).concat(half(points.reverse()));
    return hull;
  };
}

// The LED hand extends above its HTML button, in a layer over the WebGL room.
// Cut only the projected balloon silhouette out of that layer.
export function balloonOcclusion(group:THREE.Group) {
  group.updateWorldMatrix(true,true);
  const project=screenHull(group,["Balloon_Body"],group);
  return (button:HTMLButtonElement,camera:THREE.Camera,width:number,height:number,
    bounds:{x:number,y:number,radius:number,height:number}) => {
    const style=button.style;
    const left=parseFloat(style.left), top=parseFloat(style.top);
    const tip=left+parseFloat(style.width)/2;
    // Allow for the rotated hand, hover enlargement and glow. Skip mesh
    // projection entirely while the balloon is away from the pointer.
    if (Math.abs(bounds.x*width-tip)>bounds.radius*width+100 ||
        (bounds.y+bounds.height)*height<top-120 || (bounds.y-bounds.height)*height>top+20) {
      if (style.clipPath) style.clipPath="";
      return;
    }
    const points=project(camera,width,height).map(p=>
      (p.x-left).toFixed(1)+"px "+(p.y-top).toFixed(1)+"px");
    const outer="-200vw -200vh,200vw -200vh,200vw 200vh,-200vw 200vh,-200vw -200vh";
    style.clipPath="polygon(evenodd,"+outer+","+points.join(",")+","+points[0]+")";
  };
}

export function housingOutline(scene:THREE.Object3D, names:string[], movingRoot?:THREE.Object3D, outline:"contour"|"square"="contour") {
  const project=screenHull(scene,names,movingRoot);
  let previousHull:THREE.Vector3[]|undefined;
  let previousButton:HTMLButtonElement|undefined;
  return (button:HTMLButtonElement,camera:THREE.Camera,width:number,height:number) => {
    const hull=project(camera,width,height);
    if(hull===previousHull && button===previousButton) return;
    previousButton=button;
    previousHull=hull;
    const {min,max} = new THREE.Box3().setFromPoints(hull);
    if (outline === "square") {
      // Center the frame around the projected seat while retaining the polygon hit area.
      const side = Math.max(max.x-min.x,max.y-min.y)+10;
      min.x = (min.x+max.x-side)/2;
      min.y = (min.y+max.y-side)/2;
      max.x = min.x+side;
      max.y = min.y+side;
    }
    Object.assign(button.style,{left:min.x+"px",top:min.y+"px",width:max.x-min.x+"px",height:max.y-min.y+"px"});
    button.querySelector("polygon")!.setAttribute("points",hull.map(p=>
      (p.x-min.x).toFixed(2)+","+(p.y-min.y).toFixed(2)).join(" "));
  };
}

// Continue the alternating links at the top of the exported chain. One
// instanced mesh keeps the extra length inexpensive on tall screens.
export function roomPendant() {
  const pendant = new THREE.Group();
  pendant.position.set(2.52,2.48,.25);
  const plastic = new THREE.MeshStandardMaterial({
    color:0x03213e, roughness:.42, emissive:0x011124,
  });
  // A continuous flexible cord extends above even the tallest portrait framing.
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(.009,.009,8,16),plastic);
  cord.position.y = 4.05;
  const profile = [
    [0,-.075],[.038,-.075],[.042,-.073],[.044,-.069],
    [.044,.069],[.042,.073],[.038,.075],[.015,.075],[.012,.085],[0,.085],
  ].map(([x,y])=>new THREE.Vector2(x,y));
  const grip = new THREE.Mesh(new THREE.LatheGeometry(profile,48),plastic);
  pendant.add(cord,grip);
  return pendant;
}

// Extend the set above the tallest portrait framing, keeping the lower
// edges at floor level and the suspended lights at their original height.
export const railLift = .15;
export function raiseRoom(scene:THREE.Object3D) {
  for (const name of ["Green partition wall","Corner return","Partition upright","Partition upright.001"]) {
    const wall = scene.getObjectByName(name) as THREE.Mesh;
    wall.geometry.computeBoundingBox();
    const bounds = wall.geometry.boundingBox!;
    const floor = wall.position.y + bounds.min.y*wall.scale.y;
    wall.scale.y = 12/(bounds.max.y-bounds.min.y);
    wall.position.y = floor-bounds.min.y*wall.scale.y;
  }
  scene.getObjectByName("Upper partition rail")!.position.y += railLift;
  scene.updateMatrixWorld(true);
}
