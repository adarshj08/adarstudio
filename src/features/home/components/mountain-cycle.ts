export const MOUNTAIN_WIDTH = 640;
export const MOUNTAIN_HEIGHT = 480;
export const MOUNTAIN_PHASES = ["dawn", "day", "dusk", "night"] as const;
const PHASE_SECONDS = 18;
const HOLD_SECONDS = 7;

export function mountainPhase(seconds: number) {
  const elapsed = ((seconds % 72) + 72) % 72;
  const current = Math.floor(elapsed / PHASE_SECONDS);
  const progress = Math.max(0, (elapsed % PHASE_SECONDS - HOLD_SECONDS) / (PHASE_SECONDS - HOLD_SECONDS));
  const mix = progress * progress * (3 - 2 * progress);
  return { current, next: (current + 1) % 4, mix };
}

function inside(x: number, y: number, polygon: number[][]) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
}

export function mountainMasks(day: Uint8ClampedArray, night: Uint8ClampedArray, width: number, height: number) {
  const masks = new Uint8Array(width * height);
  const lake = [[.36,.665],[.58,.665],[.65,.69],[.72,.72],[.67,.765],[.55,.78],[.46,.755],[.33,.755],[.32,.72],[.28,.695]];
  const falls = [[.57,.80],[.70,.80],[.74,.85],[.70,.90],[.69,.98],[.47,.98],[.48,.93],[.52,.89],[.51,.85]];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      const offset = pixel * 4;
      const r = day[offset], g = day[offset + 1], b = day[offset + 2];
      if (inside(x / width, y / height, lake)) masks[pixel] = 1;
      else if (inside(x / width, y / height, falls) && b - r > 15 && b > 65) masks[pixel] = 2;
      else if (y < height * .40 && b > r * 1.3 && g > r * 1.08) {
        masks[pixel] = Math.min(night[offset], night[offset + 1], night[offset + 2]) > 135 ? 4 : 3;
      }
    }
  }
  return masks;
}

// Original image colors form four aligned palettes. Interpolating corresponding
// pixels changes the lighting without moving or regenerating the landscape.
export function renderMountainCycle(frames: Uint8ClampedArray[], masks: Uint8Array, output: Uint8ClampedArray, width: number, height: number, seconds: number, animate = true) {
  const { current, next, mix } = mountainPhase(seconds);
  const first = frames[current];
  const second = frames[next];
  const night = (current === 3 ? 1 - mix : 0) + (next === 3 ? mix : 0);
  // During the seven-second holds only the water and night sky move.
  if (mix===0) output.set(first);
  for (let y = 0; y < height; y++) {
    const rippleShift = Math.round(Math.sin(y * .31 - seconds * .9) * 1.6);
    const waterfallShift = Math.round(Math.sin(y * .27 - seconds * 2.1) * 2);
    const skyShift = Math.round(Math.sin(y * .035 + seconds * .13) * 2 * night);
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      const offset = pixel * 4;
      const mask = masks[pixel];
      const moving=animate && mask && (mask<3 || night>0);
      if (!moving && mix===0) {
        output[offset+3]=255;
        continue;
      }
      let source = pixel;
      let light = 0;
      if (moving) {
        let sx = x, sy = y;
        if (mask === 1) {
          sx += rippleShift;
          light = Math.sin(y * .81 + x * .055 - seconds * 1.4) * 6;
        } else if (mask === 2) {
          sy += waterfallShift;
          // Moving bright palette bands trace the downward flow.
          light = Math.sin(y * .34 + x * .10 - seconds * 2.8) * 15;
        } else if (mask === 3) {
          sx += skyShift;
          light = Math.sin(x * .018 + y * .025 - seconds * .3) * 8 * night;
        } else {
          light = Math.sin(seconds * 1.4 + pixel * .17) * 38 * night;
        }
        if (sx >= 0 && sx < width && sy >= 0 && sy < height && masks[sy * width + sx] === mask) source = sy * width + sx;
      }
      for (let channel = 0; channel < 3; channel++) {
        const a = first[source * 4 + channel];
        const b = second[source * 4 + channel];
        output[offset + channel] = a + (b - a) * mix + light;
      }
      output[offset + 3] = 255;
    }
  }
}
