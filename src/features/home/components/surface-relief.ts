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
