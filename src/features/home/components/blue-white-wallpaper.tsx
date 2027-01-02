"use client";

import { painted, wallpaperInterval } from "./room-performance";
import { useEffect, useRef } from "react";

export function BlueWhiteWallpaper() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;
    const image = new Image();
    const desktop = context.canvas.closest("section");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let animation = 0;
    let previous = -Infinity;
    let render: ((time: number) => void) | undefined;

    const tick = (time: number) => {
      if (disposed) return;
      if (time - previous >= wallpaperInterval(desktop,125)) {
        render?.(time);
        previous = time;
        painted(desktop);
      }
      animation = requestAnimationFrame(tick);
    };
    const restart = () => {
      cancelAnimationFrame(animation);
      render?.(0);
      previous = -Infinity;
      if (!reduced.matches && render) animation = requestAnimationFrame(tick);
    };
    image.onload = () => {
      if (disposed) return;
      surface.width = Math.min(900, image.naturalWidth);
      surface.height = Math.round(surface.width * image.naturalHeight / image.naturalWidth);
      context.imageSmoothingEnabled = true;
      context.drawImage(image, 0, 0, surface.width, surface.height);
      const original = context.getImageData(0, 0, surface.width, surface.height);
      const output = context.createImageData(surface.width, surface.height);
      const blue = [94, 166, 227];
      const indices = new Float32Array(surface.width * surface.height);
      for (let pixel = 0; pixel < indices.length; pixel++) {
        indices[pixel] = Math.max(0, Math.min(1, (original.data[pixel * 4] - blue[0]) / (255 - blue[0])));
      }
      // Three independent circular wave sources. Precompute the spatial terms
      // so every frame needs only six trigonometric evaluations, not millions.
      const centers = [[0.18, 0.28, 0.047], [0.73, 0.62, 0.037], [0.48, 1.12, 0.058]];
      const fields = centers.map(([cx, cy, frequency]) => {
        const field = new Float32Array(indices.length * 4);
        for (let y = 0; y < surface.height; y++) {
          for (let x = 0; x < surface.width; x++) {
            const dx = x - cx * surface.width;
            const dy = (y - cy * surface.height) * 1.35;
            const radius = Math.max(1, Math.hypot(dx, dy));
            const offset = (y * surface.width + x) * 4;
            field[offset] = Math.sin(radius * frequency);
            field[offset + 1] = Math.cos(radius * frequency);
            field[offset + 2] = dx / radius;
            field[offset + 3] = dy / radius;
          }
        }
        return field;
      });
      const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      render = (time: number) => {
        if (time === 0 || reduced.matches) {
          context.putImageData(original, 0, 0);
          return;
        }
        const phases = fields.map((_, index) => {
          const phase = time / 1000 * (0.48 + index * 0.11);
          return [Math.cos(phase), Math.sin(phase)];
        });
        for (let y = 0; y < surface.height; y++) {
          for (let x = 0; x < surface.width; x++) {
            const pixel = y * surface.width + x;
            const offset = pixel * 4;
            let shiftX = 0;
            let shiftY = 0;
            let crest = 0;
            for (let index = 0; index < fields.length; index++) {
              const field = fields[index];
              const wave = field[offset] * phases[index][0] - field[offset + 1] * phases[index][1];
              shiftX += field[offset + 2] * wave * 7;
              shiftY += field[offset + 3] * wave * 5;
              crest += wave;
            }
            const sampleX = Math.max(0, Math.min(surface.width - 1, Math.round(x + shiftX)));
            const sampleY = Math.max(0, Math.min(surface.height - 1, Math.round(y + shiftY)));
            // White patches bend and brighten on circular crests; blue remains
            // the water. No straight wipe and no global color inversion.
            const value = Math.max(0, Math.min(1, indices[sampleY * surface.width + sampleX] + crest * 0.11));
            const white = value > (bayer[(y % 4) * 4 + x % 4] + 0.5) / 16;
            output.data[offset] = white ? 255 : blue[0];
            output.data[offset + 1] = white ? 255 : blue[1];
            output.data[offset + 2] = white ? 255 : blue[2];
            output.data[offset + 3] = 255;
          }
        }
        context.putImageData(output, 0, 0);
      };
      restart();
      context.canvas.dataset.painted = "";
    };
    image.onerror = () => { context.canvas.dataset.painted = ""; };
    image.src = process.env.WATER || "/wallpapers/blue-white-water.png";
    reduced.addEventListener("change", restart);
    return () => {
      disposed = true;
      cancelAnimationFrame(animation);
      image.onload = image.onerror = null;
      reduced.removeEventListener("change", restart);
    };
  }, []);

  return <canvas ref={canvas} className="lake-wallpaper blue-white-wallpaper" role="img" aria-label="Blue water with white dithered highlights bending into slow overlapping circular ripples" />;
}
