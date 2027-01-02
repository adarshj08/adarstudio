"use client";

import { painted, wallpaperInterval } from "./room-performance";
import { useEffect, useRef } from "react";

// Palette cycling follows moving rain trails; the supplied landscape stays intact.
export function RainWallpaper() {
  const landscape = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // Keep the landscape separate from the animated, transparent rain.
    // The CRT can sample this first canvas without repainting it every tick.
    const base = landscape.current?.getContext("2d");
    if (!base || base.canvas.hasAttribute("data-painted")) return;
    const image = new Image();
    image.onload = () => {
      base.drawImage(image,0,0,640,480);
      base.canvas.dataset.painted = "";
    };
    image.onerror = () => { base.canvas.dataset.painted = ""; };
    image.src = process.env.RAIN || "/workspace/psychedelic-rain.png";
    return () => { image.onload = image.onerror = null; };
  }, []);
  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;
    surface.width = 640;
    surface.height = 480;
    const desktop = context.canvas.closest("section");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous = 0;
    const palette = ["#64f5ed", "#91a4ff", "#d992ff", "#ff8ace", "#a9f6c1", "#81cfff"];
    const draw = (time: number) => {
      if (time - previous >= wallpaperInterval(desktop,70)) {
        previous = time;
        painted(desktop);
        context.clearRect(0, 0, 640, 480);
        const seconds = time / 1000;
        for (let index = 0; index < 430; index++) {
          const depth = 0.35 + (index % 7) / 10;
          const y = ((index * 137.37 + seconds * 125 * depth) % 520) - 20;
          const x = ((index * 83.71 + y * 0.34 + seconds * 12 * depth) % 700) - 30;
          const phase = Math.floor(seconds * 2 + index * 0.37 + y / 65) % palette.length;
          context.strokeStyle = palette[phase];
          context.globalAlpha = 0.13 + depth * 0.27;
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(Math.round(x), Math.round(y));
          context.lineTo(Math.round(x + 3 * depth), Math.round(y + 12 * depth));
          context.stroke();
          // Small spectral rings bloom where near raindrops meet the ground.
          if (index % 9 === 0) {
            const life = (seconds * 0.65 + index * 0.123) % 1;
            context.globalAlpha = (1 - life) * 0.2;
            context.beginPath();
            context.ellipse((index * 71.3) % 640, 325 + (index * 31.7) % 150, 1 + life * 10, 0.5 + life * 3, 0, 0, Math.PI * 2);
            context.stroke();
          }
        }
      }
      frame = requestAnimationFrame(draw);
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      context.clearRect(0, 0, 640, 480);
      if (!reduced.matches) frame = requestAnimationFrame(draw);
    };
    restart();
    reduced.addEventListener("change", restart);
    return () => { cancelAnimationFrame(frame); reduced.removeEventListener("change", restart); };
  }, []);
  return <div className="rain-wallpaper" aria-hidden="true">
    <canvas ref={landscape} className="rain-landscape" width={640} height={480} />
    <canvas ref={canvas} />
  </div>;
}
