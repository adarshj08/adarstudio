import * as THREE from "three";

const clamp = THREE.MathUtils.clamp;
// Blender exported the model in metres. The interaction plane uses body radii.
const bodyRadius = .15;
const aspectRatio = .19/bodyRadius;
const anchorDrop = .196/bodyRadius;

// Coordinates are fractions of the visible plane, with y increasing downwards.
export function balloonMotion() {
  let x = .145, y = 0, velocity = 0;
  let radius = 0, height = 0;
  let held = false;
  function constrain() {
    x = clamp(x,radius+.018,1-radius-.018);
    y = clamp(y,-height*.16,1-height*1.2-.012);
  }
  return {
    get x(){ return x; },
    get y(){ return y; },
    get radius(){ return radius; },
    get height(){ return height; },
    grab(){ held = true; velocity = 0; },
    move(left:number,top:number){
      if (!held) return;
      x = left;
      y = top;
      constrain();
    },
    release(){ held = false; },
    update(aspect:number,dt:number,reduced:boolean){
      radius = Math.min(.056,.096/aspect);
      height = radius*aspect*aspectRatio;
      const ceiling = 0;
      if (!held) {
        // Buoyancy with drag and a soft rebound at the top of the room.
        const t = Math.min(dt,.05);
        velocity += clamp((ceiling-y)*39,-2.9,2.9)*t;
        velocity *= Math.exp(-(y>ceiling+.09 ? 3.8 : 8)*t);
        y += velocity*t;
        if (reduced || (Math.abs(y-ceiling)<.0004 && Math.abs(velocity)<.004)) {
          y = ceiling;
          velocity = 0;
        }
      }
      constrain();
    },
  };
}

export function heliumBalloon(button:HTMLButtonElement,surface:HTMLCanvasElement,group:THREE.Group) {
  const motion = balloonMotion();
  const body = group.getObjectByName("Balloon_Body") as THREE.Mesh<THREE.BufferGeometry,THREE.MeshPhysicalMaterial>;
  const ribbon = balloonRibbon(group.getObjectByName("Balloon_Ribbon") as THREE.Mesh);
  // Even the GLB's 7.5% transmission makes Three render the opaque room twice.
  // Keep the clearcoat and normal map, and use diffuse fill for the thin latex.
  body.material.transmission = 0;
  body.material.side = THREE.FrontSide;
  // Keep a faint blue silhouette in the CRT's indirect light at night.
  body.material.emissive.copy(body.material.color);
  let lastX = motion.x, lastY = motion.y;

  let drag: {id:number,dx:number,dy:number} | undefined;
  const controller = new AbortController();
  const options = {signal:controller.signal};
  button.addEventListener("pointerdown",event=>{
    if (drag || event.button!==0) return;
    const rect = surface.getBoundingClientRect();
    drag = {id:event.pointerId,dx:event.clientX-motion.x*rect.width,dy:event.clientY-motion.y*rect.height};
    button.setPointerCapture(event.pointerId);
    motion.grab();
  },options);
  button.addEventListener("pointermove",event=>{
    if (drag?.id!==event.pointerId) return;
    const rect = surface.getBoundingClientRect();
    motion.move((event.clientX-drag.dx)/rect.width,(event.clientY-drag.dy)/rect.height);
  },options);
  function release(){
    drag = undefined;
    motion.release();
  }
  for (const name of ["pointerup","pointercancel","lostpointercapture"] as const) {
    button.addEventListener(name,event=>{ if (drag?.id===event.pointerId) release(); },options);
  }
  button.addEventListener("keydown",event=>{
    if (!event.key.startsWith("Arrow") || drag) return;
    event.preventDefault();
    motion.grab();
    motion.move(motion.x+(event.key==="ArrowRight" ? .04 : event.key==="ArrowLeft" ? -.04 : 0),
      motion.y+(event.key==="ArrowDown" ? .08 : event.key==="ArrowUp" ? -.08 : 0));
  },options);
  button.addEventListener("keyup",event=>{ if (event.key.startsWith("Arrow") && !drag) release(); },options);
  button.addEventListener("blur",release,options);

  const depth = 4.2;
  let previous = "";
  return {
    group,
    bounds: motion,
    dispose(){ controller.abort(); },
    update(camera:THREE.PerspectiveCamera,active:boolean,dt:number,reduced:boolean,day:number,travel=active?0:1){
      // Let the camera pass the foreground object before culling it. Reverse
      // the same path on return, keeping the hotspot disabled throughout.
      const pass = clamp(travel/.42,0,1);
      group.visible = pass<1;
      if (button.hidden === active) button.hidden = !active;
      if (!active && previous) { release(); previous = ""; }
      if (!group.visible) return "";
      motion.update(camera.aspect,dt,reduced);
      const {x,y,radius,height} = motion;
      const state = [x,y,radius,height].join(":");
      if (active && state!==previous) {
        Object.assign(button.style,{left:(x-radius)*100+"%",top:(y-height)*100+"%",
          width:radius*200+"%",height:height*200+"%"});
        previous = state;
      }
      // Only x and y vary in view space. Keep the balloon in front of the furniture.
      const p = camera.projectionMatrix.elements;
      const zoom = 1+.38*pass;
      const screenY = y*(1-pass) - pass*(height*5.8+.05);
      group.position.set(((2*x-1)*zoom+p[8])*depth/p[0],(1-2*screenY+p[9])*depth/p[5],-depth)
        .applyMatrix4(camera.matrixWorld);
      group.quaternion.copy(camera.quaternion);
      group.scale.setScalar(zoom*2*radius*depth/(p[0]*bodyRadius));
      const units = aspectRatio/height;
      const revision = ribbon.update((x-lastX)/radius,(lastY-y)*units,
        anchorDrop-(1-y)*units,dt,reduced);
      lastX = x;
      lastY = y;
      body.material.emissiveIntensity = .018+.065*day;
      return state+":"+revision;
    },
  };
}

// Simulate in balloon radii, relative to the knot. The free end keeps its
// momentum as the knot moves, including when the balloon changes direction.
export function balloonRibbon(mesh:THREE.Mesh) {
  const geometry = mesh.geometry;
  geometry.computeBoundingBox();
  const drop = -geometry.boundingBox!.min.y;
  const count = 16, length = drop/bodyRadius/count;
  const points = Array.from({length:count+1},(_,i)=>new THREE.Vector2(0,-length*i));
  const old = points.map(p=>p.clone());
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  positions.setUsage(THREE.DynamicDrawUsage);
  const normals = geometry.attributes.normal as THREE.BufferAttribute;
  normals.setUsage(THREE.DynamicDrawUsage);
  const restNormals = normals.clone();
  // Bind each exported vertex to its two nearest simulation nodes once.
  const bindings: Array<{i:number,index:number,f:number,offset:number}> = [];
  for (let i=0;i<positions.count;i++) {
    if (positions.getY(i)>-.001) continue;
    const t = clamp(-positions.getY(i)/drop,0,1)*count;
    const index = Math.min(count-1,Math.floor(t));
    bindings.push({i,index,f:t-index,offset:positions.getX(i)});
  }
  const axes = points.map(()=>new THREE.Vector2());
  mesh.frustumCulled = false;
  let remaining = 0, revision = 0, previousStep = 1/90;
  let pendingX = 0, pendingY = 0, accumulated = 0;
  function draw() {
    // Bend the original satin mesh around the simulated centreline. Preserve
    // the exported width, twists, curled profile and vertices at the knot.
    for (let i=0;i<=count;i++) {
      const a = points[Math.max(0,i-1)], b = points[Math.min(count,i+1)];
      axes[i].set(a.y-b.y,b.x-a.x).normalize();
    }
    for (const {i,index,f,offset} of bindings) {
      const a = points[index], b = points[index+1], u = axes[index], v = axes[index+1];
      const cos = u.x+f*(v.x-u.x), sin = u.y+f*(v.y-u.y);
      positions.setXY(i,bodyRadius*(a.x+f*(b.x-a.x))+offset*cos,
        bodyRadius*(a.y+f*(b.y-a.y))+offset*sin);
      // Rotate the exported satin normals with the strip instead of rebuilding
      // every triangle normal and losing Blender's smoothing at UV seams.
      const nx = restNormals.getX(i), ny = restNormals.getY(i);
      normals.setXY(i,nx*cos-ny*sin,nx*sin+ny*cos);
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    revision++;
  }
  function step(dt:number,floor:number) {
    const damping = Math.exp(-5*dt)*dt/previousStep;
    previousStep = dt;
    for (let i=1;i<=count;i++) {
      const p = points[i], prev = old[i];
      const vx = (p.x-prev.x)*damping, vy = (p.y-prev.y)*damping;
      prev.copy(p);
      p.x += vx + .8*Math.sin(i*.4)*dt*dt;
      p.y += vy - 21*dt*dt;
    }
    // Keep segments inextensible, pin the knot and let slack collect at the floor.
    for (let pass=0;pass<8;pass++) {
      for (let i=1;i<=count;i++) {
        const a = points[i-1], b = points[i];
        const dx = b.x-a.x, dy = b.y-a.y;
        const correction = (1-length/Math.max(.00001,Math.sqrt(dx*dx+dy*dy)))*(i===1?1:.5);
        if (i>1) { a.x += dx*correction; a.y += dy*correction; }
        b.x -= dx*correction;
        b.y -= dy*correction;
        if (b.y<floor) {
          b.x += Math.sign(dx || 1)*Math.min(.012,(floor-b.y)*.35);
          b.y = floor;
        }
        // The ribbon slips around the underside of the balloon.
        if (b.y>0 && b.y<2.5) {
          const edge = .79*Math.sqrt(Math.max(0,1-((b.y-anchorDrop)/aspectRatio)**2));
          if (Math.abs(b.x)<edge) b.x = Math.sign(b.x || 1)*edge;
        }
      }
    }
  }
  return {
    mesh,points,
    update(dx:number,dy:number,floor:number,elapsed:number,reduced:boolean) {
      const waking = !remaining;
      if (dx || dy) remaining = 1.45;
      if (!remaining) return revision;
      // Respond immediately on grab, then coalesce pointer deltas at 30 Hz.
      // The body and the attachment still follow the pointer every frame.
      pendingX += dx;
      pendingY += dy;
      accumulated += elapsed;
      if (!reduced && !waking && accumulated<1/30-1e-6) return revision;
      // Let the whole thread travel with very fast pointer jumps. Only the
      // residual displacement feeds inertia, avoiding violent stretching.
      const scale = .6/Math.max(.6,Math.hypot(pendingX,pendingY));
      dx = pendingX*scale;
      dy = pendingY*scale;
      const dt = clamp(accumulated,1/120,.05);
      pendingX = pendingY = accumulated = 0;
      if (reduced) {
        for (let i=1;i<=count;i++) {
          points[i].set(Math.max(0,floor+i*length),Math.max(floor,-i*length));
          old[i].copy(points[i]);
        }
        remaining = 0;
      } else {
        // Bound work even if a pointer jumps across the whole canvas.
        const steps = Math.min(5,Math.max(2,Math.ceil(dt*90),Math.ceil(Math.hypot(dx,dy)/.3)));
        for (let s=0;s<steps;s++) {
          for (let i=1;i<=count;i++) {
            points[i].x -= dx/steps;
            points[i].y -= dy/steps;
            old[i].x -= dx/steps;
            old[i].y -= dy/steps;
          }
          step(dt/steps,floor-dy*(1-(s+1)/steps));
        }
        remaining = Math.max(0,remaining-dt);
        if (remaining<.45 && floor<=-length*count) {
          // Ease the last small oscillations back to the exported curl.
          const blend = dt/(remaining+dt);
          for (let i=1;i<=count;i++) {
            for (const p of [points[i],old[i]]) {
              p.x *= 1-blend;
              p.y += (-i*length-p.y)*blend;
            }
          }
        }
      }
      draw();
      return revision;
    },
  };
}
