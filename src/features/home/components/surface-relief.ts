import * as THREE from "three";

// These two woven materials use matching colour and tangent-space UVs.
// Normalize their linear green-channel ranges to recover a scalar height field.
export function addFiberRelief(material: THREE.MeshStandardMaterial) {
  const carpet = material.name.startsWith("Carpet");
  if ((!carpet && !material.name.startsWith("Diagonal weave")) ||
      !material.map || !material.normalMap || material.map.channel !== material.normalMap.channel) return;
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (carpet ? ":pile" : ":weave");
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this,shader,renderer);
    const field = carpet ? "(.148 - value) / .042" : "(.0185 - value) / .008";
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", `
      float fiberDepth(vec2 uv, vec2 dx, vec2 dy) {
        float value = textureGrad(map,uv,dx,dy).g;
        return clamp(${field},0.,1.);
      }
      void main() {
    `).replace("#include <map_fragment>", `
      vec2 dxFiber = dFdx(vMapUv), dyFiber = dFdy(vMapUv);
      vec2 offsetFiber = vec2(0.);
      vec3 Nfiber = normalize(vNormal);
      #ifdef USE_TANGENT
        mat3 frameFiber = mat3(normalize(vTangent),normalize(vBitangent),Nfiber);
      #else
        mat3 frameFiber = getTangentFrame(-vViewPosition,Nfiber,vMapUv);
      #endif
      vec3 eyeFiber = normalize(vViewPosition) * frameFiber;
      float footprint = max(length(dxFiber),length(dyFiber));
      float relief = (1. - smoothstep(6.,13.,length(vViewPosition)))
                   * (1. - smoothstep(.005,.024,footprint))
                   * smoothstep(.06,.23,eyeFiber.z);
      float fiberLight = 1.;
      if (relief > .01) {
        float layers = floor(mix(24.,8.,clamp(eyeFiber.z,0.,1.)));
        float stepDepth = 1. / layers;
        vec2 stepUv = eyeFiber.xy * (${carpet ? ".0045" : ".0024"} * relief * stepDepth / max(.23,eyeFiber.z));
        float gap = fiberDepth(vMapUv,dxFiber,dyFiber);
        float depthFiber = 0.;
        for (int i=0; i<24; ++i) {
          if (gap <= 0.) break;
          offsetFiber -= stepUv;
          depthFiber += stepDepth;
          float nextGap = fiberDepth(vMapUv+offsetFiber,dxFiber,dyFiber)-depthFiber;
          if (nextGap <= 0.) {
            float overshoot = -nextGap / max(.00001,gap-nextGap);
            offsetFiber += stepUv * overshoot;
            depthFiber -= overshoot * stepDepth;
          }
          gap = nextGap;
        }
        vec3 upFiber = (mat3(viewMatrix) * vec3(0.,1.,0.)) * frameFiber;
        float ridge = fiberDepth(vMapUv+offsetFiber+upFiber.xy*.002,dxFiber,dyFiber);
        fiberLight -= .14 * relief * max(0.,depthFiber-ridge);
      }
      diffuseColor *= textureGrad(map,vMapUv+offsetFiber,dxFiber,dyFiber);
      diffuseColor.rgb *= fiberLight;
    `).replace("#include <normal_fragment_maps>",
      THREE.ShaderChunk.normal_fragment_maps.replaceAll("vNormalMapUv","(vNormalMapUv + offsetFiber)"));
  };
}

// A tile of painted plaster. RG stores the surface slope, B the grain height,
// and A the larger patches left by a roller. Wrap every tap across the seam.
export function plasterTexture() {
  const size=256, count=size*size;
  const noise=new Float32Array(count), height=new Float32Array(count);
  const pixels=new Uint8Array(count*4);
  let seed=7381;
  for(let i=0;i<count;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    noise[i]=seed/4294967296;
  }
  const at=(x:number,y:number)=>(x&255)+((y&255)<<8);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const i=at(x,y), grain=noise[i];
    const ridge=(noise[at(x-1,y-1)]+noise[at(x+1,y+1)])*.5;
    // Cluster grains along short diagonal strokes, with occasional pinholes.
    height[i]=.54*grain+.32*ridge+.14*noise[at(x+1,y)]-(grain<.055?.24:0);
  }
  const byte=(value:number)=>Math.round(255*THREE.MathUtils.clamp(value,0,1));
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const i=at(x,y);
    pixels[4*i]=byte(.5+.82*(height[at(x-1,y)]-height[at(x+1,y)]));
    pixels[4*i+1]=byte(.5+.82*(height[at(x,y-1)]-height[at(x,y+1)]));
    pixels[4*i+2]=byte(height[i]);
    const u=x>>3,v=y>>3;
    const a=THREE.MathUtils.smoothstep(x&7,0,8), b=THREE.MathUtils.smoothstep(y&7,0,8);
    const row=(j:number)=>THREE.MathUtils.lerp(noise[at(u,j&31)],noise[at((u+1)&31,j&31)],a);
    pixels[4*i+3]=byte(THREE.MathUtils.lerp(row(v),row(v+1),b));
  }
  const texture=new THREE.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Use the world coordinates supplied by applyBake so raising the partitions
// never stretches the grain. Rotate the second layer to hide the tile grid.
export function addWallPlaster(material:THREE.MeshStandardMaterial,texture:THREE.Texture,side:boolean) {
  const previous=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+":plaster:"+side;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.wallPlaster={value:texture};
    shader.fragmentShader="uniform sampler2D wallPlaster;\n"+shader.fragmentShader
      .replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        vec3 wallRight=${side?"vec3(0.,0.,-1.)":"vec3(1.,0.,0.)"};
        vec2 wallUV=vec2(dot(bakePosition,wallRight),bakePosition.y);
        mat2 grainTurn=mat2(.8,.6,-.6,.8);
        vec4 fleck=texture2D(wallPlaster,wallUV*3.1);
        vec4 baseCoat=texture2D(wallPlaster,grainTurn*wallUV*1.17);
        vec2 slope=(fleck.rg-.5)*1.10+((baseCoat.rg-.5)*grainTurn)*.52;
        vec3 relief=wallRight*slope.x+vec3(0.,slope.y,0.);
        normal=normalize(normal+mat3(viewMatrix)*relief);
      `)
      .replace("#include <transmission_fragment>",`
        // The atlas contains diffuse lighting for a flat wall. Retain its
        // shadows while recovering tiny highlights on the upper-left edges.
        float stipple=dot(vec2(fleck.b,baseCoat.b)-.5,vec2(.43,.23));
        float paintVariation=(baseCoat.a-.5)*.085+(fleck.a-.5)*.065;
        float grazingLight=dot(slope,vec2(-.48,.68))*bakeWeight;
        totalDiffuse*=clamp(1.+stipple+paintVariation+grazingLight,.48,1.58);
        #include <transmission_fragment>
      `);
  };
}

// Sample only the nap inside the stitched border. Mirror the interior and
// blend a rotated second scale to break up repeated patches in the pile.
export function installCloth(mat:THREE.MeshStandardMaterial,cloth:THREE.Texture) {
  cloth.colorSpace=THREE.SRGBColorSpace;
  mat.map=cloth;
  mat.normalMap=null;
  mat.roughness=.98;
  mat.metalness=0;
  mat.color.setRGB(.88,.90,.88);
  const previous=mat.onBeforeCompile;
  const key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+":sage-cloth";
  mat.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace("void main() {",`
      vec3 readNap(vec2 p) {
        vec2 uv=.04+.92*abs(fract(p*.5)*2.-1.);
        return textureGrad(map,uv,.92*dFdx(p),.92*dFdy(p)).rgb;
      }
      void main() {
    `).replace("#include <map_fragment>",`
      vec2 floorPoint=bakePosition.xz;
      vec3 fibers=readNap(floorPoint/vec2(1.82,1.45)+.32);
      vec3 nap=readNap(mat2(.8,.6,-.6,.8)*floorPoint/vec2(3.76,2.99)+.71);
      vec3 clothColor=mix(fibers,nap,.32);
      diffuseColor.rgb*=clothColor;
      vec2 napSlope=vec2(dFdx(clothColor.g),dFdy(clothColor.g));
    `).replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec3 pileTilt=vec3(clamp(napSlope*1.6,-.14,.14),0.);
      normal=normalize(normal-pileTilt+normal*dot(normal,pileTilt));
    `);
  };
  mat.needsUpdate=true;
}
