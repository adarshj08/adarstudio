export const ROOM_PARALLAX_X = 0.02;
export const ROOM_PARALLAX_Y = 0.014;

// Back-to-front, complete object layers. These translate rigidly: no pixel
// reprojection across silhouettes and no baked foreground on the background.
export const ROOM_LAYERS = [
  { name: "background", weight: 0.06 },
  { name: "desk", weight: 0.58 },
  { name: "desktop", weight: 0.33 },
  { name: "chair", weight: 0.8 },
] as const;

export function roomLayerDisplacement(x: number, y: number, weight: number) {
  return { x: x * ROOM_PARALLAX_X * weight, y: y * ROOM_PARALLAX_Y * weight };
}

// Exact critically damped response. Keep velocity across pointer jumps, but
// cap elapsed time so resuming a background tab can't skip the whole ease.
export function parallaxAxis() {
  let value = 0, velocity = 0;
  return (target:number, elapsed:number, reduced=false) => {
    if (reduced) {
      value = velocity = 0;
      return 0;
    }
    const dt = Math.min(.05,Math.max(0,elapsed));
    const rate = 8;
    const decay = Math.exp(-rate*dt);
    const offset = value-target;
    const impulse = velocity+rate*offset;
    value = target+(offset+impulse*dt)*decay;
    velocity = (velocity-rate*impulse*dt)*decay;
    if (Math.abs(value-target)<.001 && Math.abs(velocity)<.01) {
      value = target;
      velocity = 0;
    }
    return value;
  };
}

// Slide the viewpoint parallel to the image plane. Offset the lens to keep
// the plane near the back wall still, leaving nearer objects free to shift.
export function deskParallax(camera: import("three").PerspectiveCamera, x:number, y:number) {
  const dx = x*.092, dy = -y*.063;
  const anchorDepth = 10.35;
  camera.translateX(dx);
  camera.translateY(dy);
  const projection = camera.projectionMatrix.elements;
  projection[8] -= dx*projection[0]/anchorDepth;
  projection[9] -= dy*projection[5]/anchorDepth;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
