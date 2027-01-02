import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

const vertexShader = `
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy,0.,1.);
  }
`;
const reconstruct = `
  varying vec2 st;
  uniform sampler2D depthTex;
  uniform mat4 inverseProjection;
  vec3 viewPoint(vec2 p) {
    float z = texture2D(depthTex,p).x;
    vec4 v = inverseProjection * vec4(p*2.-1.,z*2.-1.,1.);
    return v.xyz/v.w;
  }
`;

// Integrate the visible cosine-weighted arc in three planes through the eye.
// Store linear depth alongside visibility for the edge-aware upsample.
const horizons = reconstruct + `
  uniform vec2 pixel;
  uniform vec2 focal;
  float arc(float h,float n) {
    return .25 * (cos(n)-cos(2.*h-n)+2.*h*sin(n));
  }
  vec3 derivativeAt(vec2 uv,vec3 p,vec2 delta) {
    vec3 a = p-viewPoint(uv-delta), b = viewPoint(uv+delta)-p;
    return abs(a.z)<abs(b.z) ? a : b;
  }
  void main() {
    // Reconstruct the ray through the exact depth texel we sampled. Mixing
    // fractional rays with nearest depths produces columns on flat surfaces.
    vec2 uv = (floor(st/pixel)+.5)*pixel;
    vec3 p = viewPoint(uv);
    vec3 normalRaw = cross(derivativeAt(uv,p,vec2(pixel.x,0.)),derivativeAt(uv,p,vec2(0.,pixel.y)));
    vec3 N = normalRaw / max(length(normalRaw),1e-12);
    vec3 V = normalize(-p);
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float visible = 0.;
    const float radius = .24;
    for(int i=0;i<3;i++) {
      float angle = (float(i)+jitter)*1.04719755;
      vec2 dir = vec2(cos(angle),sin(angle));
      vec3 T = normalize(vec3(dir,0.)-V*dot(V.xy,dir));
      vec2 projected = vec2(dot(N,V),dot(N,T));
      float n = atan(projected.y,max(.0001,projected.x));
      vec2 limits = vec2(-sin(n),sin(n));
      vec2 reach = dir * min(vec2(.12),radius*focal/(-p.z));
      for(int j=1;j<=5;j++) {
        float t = (float(j)-.55*jitter)/5.;
        vec2 delta = dir*pixel + reach*t*t;
        for(int side=0;side<2;side++) {
          vec2 q = uv + (side==0 ? delta : -delta);
          if(any(lessThan(q,vec2(0.))) || any(greaterThan(q,vec2(1.)))) continue;
          vec3 d = viewPoint((floor(q/pixel)+.5)*pixel)-p;
          float dist = max(.00001,length(d));
          float cosine = dot(d,V)/dist - .035;
          limits[side] += max(0.,cosine-limits[side]) * (1.-smoothstep(.04,radius,dist));
        }
      }
      vec2 h = acos(clamp(limits,-1.,1.));
      visible += length(projected)*(arc(h.x,n)+arc(-h.y,n));
    }
    gl_FragColor = vec4(clamp(visible/3.,0.,1.),-p.z,0.,1.);
  }
`;

const motionShader = `
  uniform mat4 previousClip;
  uniform float shutter;
  void applyMotion(vec3 point) {
    // Project the view-space point through the last lens. Perspective
    // yields radial trails for a dolly and parallel trails for a pan.
    if (shutter > 0.) {
      vec4 prev = previousClip * vec4(point,1.);
      if (prev.w > .001) {
        vec2 offset = (st - (prev.xy/prev.w*.5+.5))*shutter;
        vec2 pixels = vec2(textureSize(imageTex,0));
        offset *= min(1., min(8.,pixels.x*.006)/max(.001,length(offset*pixels)));
        if(length(offset*pixels) > .25){
          vec3 sum=gl_FragColor.rgb*5.;
          for(int i=1;i<=4;i++){
            vec2 stepUV=offset*(float(i)*.25);
            sum+=(5.-float(i))*(texture2D(imageTex,st-stepUV).rgb+texture2D(imageTex,st+stepUV).rgb);
          }
          gl_FragColor.rgb=sum/25.;
        }
      }
    }
  }
`;

function cameraMotion(camera:THREE.PerspectiveCamera) {
  const previous=new THREE.Matrix4();
  let lastTime=0;
  const uniforms={previousClip:{value:new THREE.Matrix4()},shutter:{value:0}};
  return {
    uniforms,
    update(moving:boolean,now:number){
      const dt=now-lastTime;
      uniforms.shutter.value=moving && lastTime>0 && dt>0 && dt<160 ? 10/Math.min(32,Math.max(dt,6)) : 0;
      uniforms.previousClip.value.multiplyMatrices(previous,camera.matrixWorld);
      previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      lastTime=now;
      return uniforms.shutter.value>0;
    }
  };
}

// Direct rendering has no depth texture. Approximate the visible surface
// at the focus plane, copying the resolved framebuffer only during travel.
export function directMotion(renderer:THREE.WebGLRenderer,camera:THREE.PerspectiveCamera){
  const motion=cameraMotion(camera);
  const size=new THREE.Vector2();
  const imageTex={value:null as THREE.FramebufferTexture|null};
  const distanceToSubject={value:1};
  const material=new THREE.ShaderMaterial({
    uniforms:{...motion.uniforms,imageTex,distanceToSubject,inverseProjection:{value:camera.projectionMatrixInverse}},
    vertexShader,depthTest:false,depthWrite:false,toneMapped:false,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D imageTex;
      uniform float distanceToSubject;
      uniform mat4 inverseProjection;
      ${motionShader}
      void main(){
        vec4 ray=inverseProjection*vec4(st*2.-1.,1.,1.);
        gl_FragColor=texture2D(imageTex,st);
        applyMotion(ray.xyz*(distanceToSubject/max(.001,-ray.z)));
      }
    `
  });
  const quad=new FullScreenQuad(material);
  return {
    render(moving:boolean,now:number,distance:number){
      if(!motion.update(moving,now)) return;
      renderer.getDrawingBufferSize(size);
      if(imageTex.value?.image.width!==size.x || imageTex.value?.image.height!==size.y){
        imageTex.value?.dispose();
        imageTex.value=new THREE.FramebufferTexture(size.x,size.y);
        imageTex.value.minFilter=imageTex.value.magFilter=THREE.LinearFilter;
      }
      distanceToSubject.value=distance;
      renderer.copyFramebufferToTexture(imageTex.value);
      quad.render(renderer);
    },
    dispose(){ imageTex.value?.dispose(); material.dispose(); quad.dispose(); }
  };
}

const composite = reconstruct + `
  uniform sampler2D imageTex, aoTex;
  uniform vec2 aoSize;
  uniform mat4 cameraWorld;
  uniform vec3 swivel;
  uniform float spin;
  ${motionShader}
  uniform vec2 focal;
  void main() {
    float depth = -viewPoint(st).z;
    vec2 pos = st*aoSize-.5;
    float sum = .001, weights = .001;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
      vec2 cell = floor(pos+.5)+vec2(float(x),float(y));
      vec2 sampleAO = texelFetch(aoTex,ivec2(clamp(cell,vec2(0.),aoSize-1.)),0).rg;
      vec2 delta = cell-pos;
      float w = exp(-.8*dot(delta,delta)-abs(depth-sampleAO.y)/(.009+.006*depth));
      weights += w;
      sum += w*sampleAO.x;
    }
    gl_FragColor = texture2D(imageTex,st);
    if (shutter > 0.) applyMotion(viewPoint(st));
    // Reconstruct the tangential screen velocity of the rotating upholstery.
    // The lift, casters and distant room stay sharp.
    if (abs(spin) > .1) {
      vec3 eye = viewPoint(st);
      vec3 r = (cameraWorld*vec4(eye,1.)).xyz-swivel;
      if (r.y > .095 && r.y < 1.08 && dot(r.xz,r.xz)<.47) {
        vec3 velocity = vec3(r.z,0.,-r.x)*mat3(cameraWorld);
        vec2 trail = focal*(velocity.xy+eye.xy*velocity.z/depth)*spin*.004/depth;
        trail /= max(1.,length(trail)*140.);
        gl_FragColor.rgb = gl_FragColor.rgb*.4
          + .2*(texture2D(imageTex,st-trail*.5).rgb+texture2D(imageTex,st+trail*.5).rgb)
          + .1*(texture2D(imageTex,st-trail).rgb+texture2D(imageTex,st+trail).rgb);
      }
    }
    gl_FragColor.rgb *= mix(.55,1.,sum/weights);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    gl_FragColor.rgb += grain*.009;
  }
`;

export function roomOcclusion(renderer:THREE.WebGLRenderer, camera:THREE.PerspectiveCamera,blur=true) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  // Match the capped canvas resolution so fine edges survive the final pass.
  const width = size.x, height = size.y;
  // Float targets can support fewer samples than the default canvas.
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const sampleCounts = gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES) as Int32Array;
  const samples = sampleCounts.some(count=>count>=2) ? 2 : 0;
  const depth = new THREE.DepthTexture(width,height);
  const scene = new THREE.WebGLRenderTarget(width,height,{
    type:THREE.HalfFloatType, depthTexture:depth, samples,
  });
  // Reuse a lighter color/depth pair during camera travel. The final
  // composite still fills the screen, and resting views retain full detail.
  const travel = new THREE.WebGLRenderTarget(1440,810,{
    type:THREE.HalfFloatType, depthTexture:new THREE.DepthTexture(1440,810),
  });
  const makeAO = (width:number,height:number)=>new THREE.WebGLRenderTarget(width,height,{
    type:THREE.HalfFloatType, format:THREE.RGFormat, depthBuffer:false,
    minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter,
  });
  // Each travel sample sits at the center of a 3x3 block of depth pixels.
  const ao=makeAO(800,450), travelAO=makeAO(travel.width/3,travel.height/3);
  const focal = new THREE.Vector2();
  const motion=cameraMotion(camera);
  const uniforms = {
    ...motion.uniforms,
    cameraWorld:{value:camera.matrixWorld}, swivel:{value:new THREE.Vector3()}, spin:{value:0},
    depthTex:{value:depth}, inverseProjection:{value:camera.projectionMatrixInverse},
    pixel:{value:new THREE.Vector2(1/width,1/height)}, focal:{value:focal},
    imageTex:{value:scene.texture}, aoTex:{value:ao.texture},
    aoSize:{value:new THREE.Vector2(ao.width,ao.height)},
  };
  const pass = (fragmentShader:string) => new THREE.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false,
  });
  const evaluate = pass(horizons), finish = pass(composite);
  const quad = new FullScreenQuad(evaluate);
  return {
    render(world:THREE.Scene,pivot:THREE.Vector3,spin:number,moving=false,now=performance.now()) {
      motion.update(blur && moving,now);
      const target = moving ? travel : scene;
      const visibility=moving ? travelAO : ao;
      uniforms.aoTex.value=visibility.texture;
      uniforms.aoSize.value.set(visibility.width,visibility.height);
      uniforms.depthTex.value = target.depthTexture!;
      uniforms.imageTex.value = target.texture;
      uniforms.pixel.value.set(1/target.width,1/target.height);
      uniforms.swivel.value.copy(pivot);
      uniforms.spin.value = spin;
      const matrix = camera.projectionMatrix.elements;
      focal.set(matrix[0]*.5,matrix[5]*.5);
      renderer.setRenderTarget(target);
      renderer.render(world,camera);
      renderer.setRenderTarget(visibility);
      quad.material = evaluate;
      quad.render(renderer);
      renderer.setRenderTarget(null);
      quad.material = finish;
      quad.render(renderer);
    },
    dispose() {
      quad.dispose();
      evaluate.dispose();
      finish.dispose();
      travel.dispose();
      scene.dispose();
      ao.dispose();
      travelAO.dispose();
    },
  };
}

// World-space motes move with camera parallax, keeping the idle frame cache.
export function roomDust() {
  const positions = new Float32Array(260*3);
  let seed = 137;
  const random = () => (seed = (seed*16807)%2147483647)/2147483647;
  for(let i=0;i<positions.length;i+=3) {
    positions[i] = (random()-.5)*4.8;
    positions[i+1] = .4+random()*2.7;
    positions[i+2] = -.7+random()*3.3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
  const material = new THREE.PointsMaterial({
    color:0xffedcc,size:.003,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <logdepthbuf_vertex>",
      "gl_PointSize = clamp(gl_PointSize,1.,3.);\n#include <logdepthbuf_vertex>");
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",`
      diffuseColor.a *= 1.-smoothstep(.08,.5,length(gl_PointCoord-.5));
      #include <opaque_fragment>
    `);
  };
  return new THREE.Points(geometry,material);
}
