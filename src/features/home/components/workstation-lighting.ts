import * as THREE from "three";
import { railLift } from "./desk-details";
import { rimRadius } from "./convex-mirror";
import atlas from "../../../../public/workspace/room-diffuse.json";

export const lightingSettings = {
  mainIntensity: 23,
  mainColor: 0xfff2df,
  ceilingPanel: 4.8,
  reflectionCards: 1.45,
  shadowSoftness: 5,
  environment: .13,
  fill: .18,
  ambientOcclusion: .48,
  bakedDiffuse: .19,
  dayExposure: 1.24,
  nightExposure: 1.6,
  darkSpeed: .68,
  lightSpeed: 4,
  crtColor: 0xb6e6ef,
  crtEmission: 1.13,
  crtSpill: 1.65,
  bezelBounce: .0015,
};

// The Cycles pass captures the stationary room. Restore contact contrast
// below the pedestal and soften the edge of the shadow across the carpet.
function deskShading(name:string) {
  if (name === "Cabinet floor protector" || name === "Continuous carpet") return `
    float underDesk = (1. - smoothstep(.68,1.48,abs(bakePosition.x+.2)))
                    * (1. - smoothstep(.32,1.0,abs(bakePosition.z+.14)));
    float shade = 1. - .28*underDesk;
    totalDiffuse *= mix(1.,shade,bakeWeight);
    totalSpecular *= mix(1.,shade*shade,bakeWeight);
  `;
  if (name === "Fixed lower panel") return `
    // The fixed panel's atlas contains a permanent shadow from the open drawer.
    // Match the closed front and shade only the narrow lip as the drawer moves.
    float lip = smoothstep(.67,.81,bakePosition.y) * drawerOpen;
    totalDiffuse *= mix(1.,.40 - .055*lip,bakeWeight);
    totalSpecular *= mix(1.,.16,bakeWeight);
  `;
  if (/^(Drawer |Folder|File pages|Tab(\.|$))/.test(name)) return `
    // The desktop ends at z=.71. Let the files emerge from its shadow as
    // the drawer slides forward, with softer light down between folders.
    float daylightReach = smoothstep(.44,.99,bakePosition.z);
    float heightReach = smoothstep(.86,1.10,bakePosition.y);
    float shade = mix(.075,1.,daylightReach)*mix(.28,1.,heightReach);
    totalDiffuse *= mix(1.,shade,bakeWeight);
    totalSpecular *= mix(1.,shade*shade,bakeWeight);
  `;
  if (name.startsWith("File drawer")) return `
    float exposed = smoothstep(.40,.86,bakePosition.z);
    float shade = mix(.15,1.,exposed);
    totalDiffuse *= mix(1.,shade,bakeWeight);
    totalSpecular *= mix(1.,shade*shade,bakeWeight);
  `;
  return "";
}

// Apply Cycles diffuse only on the receiving faces. Specular, moving parts
// and all nighttime illumination stay in the live renderer.
export function applyBake(mesh: THREE.Mesh, texture: THREE.Texture, weight: THREE.IUniform<number>, drawerOpen: THREE.IUniform<number>) {
  // The mat's atlas tile includes obsolete wheel and spoke silhouettes.
  // Keep live lighting and the caster contacts installed by swivelChair.
  if (mesh.name === "Chair floor protector") return;
  const planes = mesh.name === "Fixed lower panel" ? undefined : atlas[mesh.name as keyof typeof atlas];
  const shading = deskShading(mesh.name);
  if ((!planes && !shading) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
  const mat = mesh.material = mesh.material.clone();
  // Balance the original Cycles cards against the real-time specular pass.
  const gain = mesh.name === "Corner return" ? .52 :
    /panel|slab support|Cabinet side$/.test(mesh.name) ? .32 :
    mesh.name === "Cabinet side.001" ? 1.7 :
    mesh.name === "Green partition wall" ? 1.05 :
    mesh.name === "Continuous carpet" ? 1.05 : 1;
  const recessed = /^(Cabinet side|Left slab support|Inset modesty panel)/.test(mesh.name);
  const edges = recessed ? "totalDiffuse *= 1. - .55 * bakeWeight;" : "";
  // The old portrait occludes a rectangle in the baked wall tile. Recover
  // its illumination from adjacent wall samples and seat the round frame.
  const wallPatch = mesh.name === "Green partition wall" ? `
    vec2 local = bakePosition.xy - vec2(1.46,2.17);
    float patchWeight = 1.-smoothstep(.80,1.,max(abs(local.x)/.31,abs(local.y)/.39));
    if (patchWeight>0.) {
      vec2 sides = (vec2(1.15,1.77)-bounds.x)/(bounds.z-bounds.x);
      vec3 leftLight = texture2D(roomDiffuse,tile.xy+vec2(sides.x,st.y)*tile.zw).rgb;
      vec3 rightLight = texture2D(roomDiffuse,tile.xy+vec2(sides.y,st.y)*tile.zw).rgb;
      light = mix(light,mix(leftLight,rightLight,local.x/.62+.5),patchWeight);
    }
    light *= mix(.50,1.,smoothstep(${rimRadius-.008},${rimRadius+.03},length(local-vec2(.004,-.008))));
  ` : "";
  // Move the rail shadow with the trim and stretch only the uppermost
  // strip of indirect light, avoiding a hard seam at the old wall height.
  const upperWall = mesh.name === "Green partition wall" || mesh.name === "Corner return";
  const wallHeight = upperWall ? `
    surface.y -= ${railLift} * smoothstep(2.52,3.01,surface.y);
    float above = max(0.,surface.y-3.18);
    float rangeY = ${mesh.name==="Corner return" ? ".30" : ".80"};
    surface.y = min(surface.y,3.18)+rangeY*above/(rangeY+above);
  ` : "";
  const code = edges + (planes ?? []).map(({axis, bounds, rect}) => {
    const index = Math.abs(axis)-1;
    const coords = ["yz","xz","xy"][index];
    return `{
      vec4 bounds = vec4(${bounds.join(",")});
      vec4 tile = vec4(${rect.join(",")});
      vec3 surface = bakePosition;
      ${wallHeight}
      vec2 st = clamp((surface.${coords}-bounds.xy)/(bounds.zw-bounds.xy),0.,1.);
      vec3 light = texture2D(roomDiffuse, tile.xy + st * tile.zw).rgb;
      ${wallPatch}
      float coverage = smoothstep(.55,.95,bakeNormal[${index}] * ${Math.sign(axis)}.0);
      // Occlude studio reflections in the same recesses as diffuse light.
      float visibility = smoothstep(.0,.44,light.g);
      totalSpecular *= mix(1.,visibility,coverage * bakeWeight);
      totalDiffuse = mix(totalDiffuse, material.diffuseContribution * light * light * 16.0 * ${(gain * lightingSettings.bakedDiffuse).toFixed(3)}, coverage * bakeWeight);
    }`;
  }).join("\n") + shading;
  mat.customProgramCacheKey = () => code;
  mat.onBeforeCompile = shader => {
    shader.uniforms.roomDiffuse = {value:texture};
    shader.uniforms.bakeWeight = weight;
    shader.uniforms.drawerOpen = drawerOpen;
    const varying = "varying vec3 bakePosition, bakeNormal;\n";
    shader.vertexShader = varying + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      bakePosition = (modelMatrix * vec4(position,1.)).xyz;
      bakeNormal = normalize(mat3(modelMatrix) * normal);
    `);
    shader.fragmentShader = varying + "uniform sampler2D roomDiffuse; uniform float bakeWeight, drawerOpen;\n" +
      shader.fragmentShader.replace("#include <transmission_fragment>",code+"\n#include <transmission_fragment>");
  };
}
