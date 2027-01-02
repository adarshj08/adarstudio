import * as THREE from "three";

// The full desktop keeps each wallpaper's native cadence. The smaller CRT
// only needs a fresh texture when a wallpaper actually paints a new frame.
type Screen = { interval:number; revision:number };
const screens=new WeakMap<HTMLElement,Screen>();
export function screenState(section:HTMLElement){
  let state=screens.get(section);
  if(!state){
    state={interval:Infinity,revision:0};
    screens.set(section,state);
  }
  return state;
}
export function wallpaperInterval(section:HTMLElement|null,native:number){
  if(document.hidden) return Infinity;
  return section?.inert ? Math.max(native,screenState(section).interval) : native;
}
export function painted(section:HTMLElement|null){
  if(section) screenState(section).revision++;
}
export function previewInterval(visible:boolean,monitorWeight:number){
  if(!visible) return Infinity;
  return 1000/(12+4*THREE.MathUtils.smoothstep(monitorWeight,0,1));
}

// A second conservative test for rigid GLB meshes. The box follows the live
// world transform, including a swivelling chair. Never toggle .visible:
// shadows and reflection cameras need their own independent frustum tests.
export function tightenBounds(root:THREE.Object3D,closeUp:()=>boolean){
  const worldBox=new THREE.Box3();
  root.traverse(mesh=>{
    if(!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.SkinnedMesh ||
       mesh instanceof THREE.InstancedMesh || mesh.morphTargetInfluences ||
       !mesh.frustumCulled || !mesh.geometry.attributes.position) return;
    const geometry=mesh.geometry;
    const position=geometry.attributes.position;
    if(position.usage!==THREE.StaticDrawUsage) return;
    geometry.computeBoundingBox();
    const box=geometry.boundingBox!;
    const version=position.version;
    const sphere=mesh.intersectsFrustum;
    mesh.intersectsFrustum=function(frustum){
      if(!sphere.call(this,frustum)) return false;
      if(!closeUp() || !(frustum instanceof THREE.Frustum) ||
         this.geometry!==geometry || position.version!==version) return true;
      return frustum.intersectsBox(worldBox.copy(box).applyMatrix4(this.matrixWorld));
    };
  });
}
