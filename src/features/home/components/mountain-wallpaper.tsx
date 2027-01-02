"use client";

import { painted, wallpaperInterval } from "./room-performance";
import { useEffect, useRef } from "react";
import { MOUNTAIN_WIDTH as WIDTH, MOUNTAIN_HEIGHT as HEIGHT, MOUNTAIN_PHASES, mountainMasks, renderMountainCycle } from "./mountain-cycle";

async function prepareMountain() {
  const source = document.createElement("canvas");
  source.width = WIDTH;
  source.height = HEIGHT;
  const reader = source.getContext("2d", { willReadFrequently: true });
  if (!reader) throw new Error("Missing 2D canvas");
  reader.imageSmoothingEnabled = false;
  const urls={dawn:process.env.DAWN,day:process.env.DAY,dusk:process.env.DUSK,night:process.env.NIGHT};
  const images = MOUNTAIN_PHASES.map(phase => {
    const image = new Image();
    image.src = urls[phase] || `/wallpapers/mountain-cycle/${phase}.png`;
    return image;
  });
  await Promise.all(images.map(image => image.decode()));
  const frames = images.map(image => {
    reader.clearRect(0, 0, WIDTH, HEIGHT);
    reader.drawImage(image, 0, 0, WIDTH, HEIGHT);
    return reader.getImageData(0, 0, WIDTH, HEIGHT).data;
  });
  const masks = mountainMasks(frames[1], frames[3], WIDTH, HEIGHT);
  return {frames, masks};
}

export function MountainWallpaper() {
  const prepared = useRef<ReturnType<typeof prepareMountain> | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Keep phase across Activity suspension when the CRT leaves the view.
  const savedTime = useRef(0);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const desktop = context.canvas.closest("section");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let animation = 0;
    let elapsed = savedTime.current;
    let lastTime: number | null = null;
    let previousPaint = -Infinity;
    let frames: Uint8ClampedArray[] = [];
    let masks: Uint8Array;
    const output = context.createImageData(WIDTH, HEIGHT);
    const draw = () => {
      if (!frames.length) return;
      renderMountainCycle(frames, masks, output.data, WIDTH, HEIGHT, reduced.matches ? 0 : elapsed, !reduced.matches);
      context.putImageData(output, 0, 0);
    };
    const tick = (time: number) => {
      if (disposed) return;
      const interval=wallpaperInterval(desktop,1000 / 16);
      if (Number.isFinite(interval)) {
        if (lastTime !== null) elapsed += Math.min((time - lastTime) / 1000, .1);
        if (time - previousPaint >= interval) {
          draw();
          previousPaint = time;
          painted(desktop);
        }
      }
      lastTime = Number.isFinite(interval) ? time : null;
      animation = requestAnimationFrame(tick);
    };
    const restart = () => {
      cancelAnimationFrame(animation);
      lastTime = null;
      draw();
      if (frames.length && !reduced.matches) animation = requestAnimationFrame(tick);
    };
    // Activity keeps refs alive when leaving the monitor. Reuse decoded
    // pixels and masks until the wallpaper changes or the computer shuts down.
    const pending = prepared.current ??= prepareMountain();
    void pending.then(data => {
      if (disposed) return;
      frames = data.frames;
      masks = data.masks;
      restart();
      context.canvas.dataset.painted = "";
    }).catch(error => {
      if (disposed) return;
      context.canvas.dataset.painted = "";
      prepared.current = null;
      console.error("Mountain wallpaper could not load", error);
    });
    reduced.addEventListener("change", restart);
    return () => {
      savedTime.current = elapsed;
      disposed = true;
      cancelAnimationFrame(animation);
      reduced.removeEventListener("change", restart);
    };
  }, []);
  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} className="lake-wallpaper mountain-wallpaper" role="img" aria-label="Mountain lake cycling through dawn, daylight, dusk and aurora night, with rippling reflections and flowing waterfalls" />;
}
