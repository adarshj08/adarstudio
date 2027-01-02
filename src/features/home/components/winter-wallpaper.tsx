"use client";

import { painted, wallpaperInterval } from "./room-performance";
import { useEffect, useRef } from "react";

const WIDTH = 720;
const HEIGHT = 540;
const snowPalette = ["#51436f", "#83739f", "#b6a8cb", "#e1d6e9"];
const ripplePalette = ["#302044", "#59406f", "#936b9a", "#ce91aa", "#936b9a", "#59406f"];
function random(index: number) {
  const n = Math.sin(index * 127.1 + 43.7) * 43758.5453;
  return n - Math.floor(n);
}

export function WinterWallpaper() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const image = new Image();
    const still = document.createElement("canvas");
    still.width = WIDTH;
    still.height = HEIGHT;
    const source = still.getContext("2d");
    if (!source) return;
    const desktop = context.canvas.closest("section");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let animation = 0;
    let lastFrame = -Infinity;
    let loaded = false;

    const draw = (milliseconds: number) => {
      if (!loaded) return;
      const t = reduced.matches ? 0 : milliseconds / 1000;
      context.imageSmoothingEnabled = false;
      context.drawImage(still, 0, 0);
      // Mask only the lake: the snowy banks and tree reflections at the edges
      // stay anchored while the open water gently shifts in horizontal bands.
      context.save();
      context.beginPath();
      [[.43,.74],[.53,.74],[.58,.78],[.64,.81],[.65,.90],[.60,.95],[.52,1],[.29,1],[.30,.96],[.35,.92],[.36,.87],[.33,.82],[.38,.78]].forEach(([x,y], i) => i ? context.lineTo(x*WIDTH,y*HEIGHT) : context.moveTo(x*WIDTH,y*HEIGHT));
      context.closePath();
      context.clip();
      for (let y = 400; y < HEIGHT; y += 2) {
        const depth = (y - 400) / (HEIGHT - 400);
        const shift = reduced.matches ? 0 : Math.round(Math.sin(y * .14 - t * .65) * (1 + depth * 2));
        context.drawImage(still, 0, y, WIDTH, 2, shift, y, WIDTH, 2);
      }
      if (!reduced.matches) {
        for (let i = 0; i < 10; i++) {
          const life = (t * .16 + random(i + 10)) % 1;
          const x = WIDTH * (.39 + random(i + 30) * .20);
          const y = HEIGHT * (.77 + random(i + 60) * .21);
          const radius = 2 + life * (9 + (y / HEIGHT) * 12);
          context.globalAlpha = Math.sin(life * Math.PI) * .25;
          context.strokeStyle = ripplePalette[Math.floor(life * ripplePalette.length)];
          context.lineWidth = 1;
          context.beginPath();
          context.ellipse(Math.round(x), Math.round(y), radius, radius * .22, 0, 0, Math.PI * 2);
          context.stroke();
        }
      }
      context.restore();
      // Snow uses a small icy palette along each drifting path, with a faint
      // three-pixel tail. Foreground flakes fall faster than distant ones.
      for (let i = 0; i < 30; i++) {
        const speed = 3 + random(i + 200) * 9;
        const depth = random(i + 400);
        const y = (random(i + 500) * HEIGHT + t * speed) % (HEIGHT + 12) - 6;
        const x = (random(i + 600) * WIDTH + Math.sin(t * .35 + i) * (5 + depth * 13) + t * 1.5) % WIDTH;
        const phase = Math.floor(t * .7 + i) % snowPalette.length;
        const size = depth > .78 ? 2 : 1;
        for (let trail = 2; trail >= 0; trail--) {
          context.globalAlpha = trail ? .10 : .35 + depth * .4;
          context.fillStyle = snowPalette[(phase + snowPalette.length - trail) % snowPalette.length];
          context.fillRect(Math.round(x - trail), Math.round(y - trail * 2), size, size);
        }
      }
      context.globalAlpha = 1;
      // A handful of copper leaves detach near the overhanging branches.
      for (let i = 0; i < 3; i++) {
        const progress = (t / (17 + i * 2) + random(i + 800)) % 1;
        const fromRight = i % 2 === 1;
        const startX = WIDTH * (fromRight ? .91 : .12 + random(i + 900) * .22);
        const x = startX + (fromRight ? -1 : 1) * progress * 55 + Math.sin(progress * 14 + i) * 12;
        const y = HEIGHT * (.10 + random(i + 950) * .25 + progress * .65);
        context.globalAlpha = Math.min(1, progress * 12, (1 - progress) * 10);
        context.fillStyle = ["#58405e", "#85617c", "#ae7c91"][Math.floor(progress * 9) % 3];
        const width = Math.abs(Math.cos(progress * 18)) > .5 ? 4 : 2;
        context.fillRect(Math.round(x), Math.round(y), width, 2);
        context.fillRect(Math.round(x) + 1, Math.round(y) - 1, 2, 4);
        context.fillStyle = "#44304f";
        context.fillRect(Math.round(x) + 1, Math.round(y) + 2, 1, 2);
      }
      context.globalAlpha = 1;
    };
    const tick = (time: number) => {
      if (time - lastFrame >= wallpaperInterval(desktop,1000 / 16)) {
        draw(time);
        lastFrame = time;
        painted(desktop);
      }
      if (!disposed && !reduced.matches) animation = requestAnimationFrame(tick);
    };
    const restart = () => {
      cancelAnimationFrame(animation);
      draw(0);
      lastFrame = -Infinity;
      if (loaded && !reduced.matches) animation = requestAnimationFrame(tick);
    };
    image.onload = () => {
      if (disposed) return;
      source.drawImage(image, 0, 0, WIDTH, HEIGHT);
      loaded = true;
      restart();
      context.canvas.dataset.painted = "";
    };
    image.onerror = () => { context.canvas.dataset.painted = ""; };
    image.src = process.env.WINTER || "/wallpapers/winter-forest-lake-v2.png";
    reduced.addEventListener("change", restart);
    return () => {
      disposed = true;
      cancelAnimationFrame(animation);
      image.onload = image.onerror = null;
      reduced.removeEventListener("change", restart);
    };
  }, []);
  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} className="lake-wallpaper winter-wallpaper" role="img" aria-label="Dark violet winter forest and pink dusk sky above a small rippling lake, with gentle snow and drifting leaves" />;
}
