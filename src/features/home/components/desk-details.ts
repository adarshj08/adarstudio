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
    new THREE.MeshStandardMaterial({color:0xbeb6a5,roughness:.65}));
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
  function part(w:number,h:number,d:number,r:number,y:number,z:number,color:number) {
    const geometry = new RoundedBoxGeometry(w,h,d,5,r);
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.52}));
    mesh.position.set(0,y,z);
    mesh.castShadow = mesh.receiveShadow = true;
    mouse.add(mesh);
    return geometry;
  }
  part(.119,.008,.17,.004,.004,0,0x38352e);
  part(.134,.019,.19,.008,.016,0,0xb5ac98);
  part(.132,.006,.188,.003,.026,0,0x514b40);
  const shell = part(.135,.042,.19,.016,.048,0,0xd4cbb6);
  const vertices = shell.getAttribute("position");
  for (let i=0;i<vertices.count;i++) {
    const x = vertices.getX(i)/.0675, z = vertices.getZ(i)/.095;
    const t = vertices.getY(i)/.042+.5;
    vertices.setY(i,vertices.getY(i)+t*(.007-.012*(z-.18)**2-.006*x*x));
  }
  shell.computeVertexNormals();
  part(.117,.008,.058,.004,.061,-.056,0x554f43);
  part(.111,.014,.052,.006,.067,-.056,0xaaa28f);
  for (const child of mouse.children.slice(-2)) child.rotation.x = -.14;
}

// Project the housing vertices and walk their outer contour in screen space.
export function housingOutline(scene:THREE.Object3D, names:string[], movingRoot?:THREE.Object3D, outline:"contour"|"square"="contour") {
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
  return (button:HTMLButtonElement,camera:THREE.Camera,width:number,height:number) => {
    movingRoot?.updateWorldMatrix(true,false);
    points.forEach((p,i)=>{
      p.copy(vertices[i]);
      if (movingRoot) p.applyMatrix4(movingRoot.matrixWorld);
      p.project(camera);
      p.x=(1+p.x)*width/2;
      p.y=(1-p.y)*height/2;
    });
    points.sort((a,b)=>a.x-b.x || a.y-b.y);
    const hull = half(points).concat(half(points.reverse()));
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
export function extendPullChain(cord:THREE.Box3, metal:THREE.Material) {
  const center = cord.getCenter(new THREE.Vector3());
  const pitch = .026;
  const count = 256;
  const geometry = new THREE.TorusGeometry(.011,.0026,8,20);
  geometry.scale(1,.018/.011,1);
  const links = new THREE.InstancedMesh(geometry,metal,count);
  links.name = "Upper pull chain";
  links.receiveShadow = true;
  const matrix = new THREE.Matrix4();
  const topCenter = cord.max.y-.0206;
  for (let i=0;i<count;i++) {
    matrix.makeRotationY((i%2)*Math.PI/2);
    matrix.setPosition(center.x,topCenter+(i+1)*pitch,center.z);
    links.setMatrixAt(i,matrix);
  }
  cord.max.y += count*pitch;
  return links;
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
