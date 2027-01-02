"use client";

import { painted, wallpaperInterval } from "./room-performance";
import { useEffect, useRef } from "react";

const WIDTH = 480;
const HEIGHT = 360;
const SHORE = 180;
const waterPalette = ["#253749", "#2d4053", "#38465b", "#4a4e65", "#655970", "#82667c", "#a77887", "#c58b90", "#dfa297", "#edb395", "#f5c39d", "#ffd6a7"];

// Seeded noise keeps the landscape and the ripple field stable between visits.
function noise(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function LakeWallpaper({ animated = true }: { animated?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d", { alpha: false });
    if (!context) return;
    const still = document.createElement("canvas");
    still.width = WIDTH;
    still.height = HEIGHT;
    const sky = still.getContext("2d");
    if (!sky) return;
    sky.imageSmoothingEnabled = false;
    const skyColors = ["#53516f", "#68607d", "#826c88", "#a17b94", "#bf8b9a", "#d99c9c", "#eeb09d", "#f8c49f", "#ffdaad"];
    for (let y = 0; y < SHORE; y++) {
      const band = y / SHORE * (skyColors.length - 1);
      for (let x = 0; x < WIDTH; x++) {
        // Ordered, restrained dithering between the sunset palette bands.
        const threshold = ((x % 2) * 2 + (y % 2)) / 4;
        sky.fillStyle = skyColors[Math.min(skyColors.length - 1, Math.floor(band) + (band % 1 > threshold ? 1 : 0))];
        sky.fillRect(x, y, 1, 1);
      }
    }
    // Long, broken sunset clouds.
    for (let i = 0; i < 32; i++) {
      const x = Math.floor(noise(i, 1) * WIDTH);
      const y = 18 + Math.floor(noise(i, 2) * 94);
      sky.fillStyle = i % 3 === 0 ? "#edac9b" : "#b1879b";
      sky.fillRect(x, y, 14 + Math.floor(noise(i, 3) * 70), 1 + i % 2);
    }
    sky.fillStyle = "#ffdbac";
    sky.beginPath();
    sky.arc(301, 139, 16, 0, Math.PI * 2);
    sky.fill();

    function mountain(points: number[][], color: string, facets: { points: number[][]; color: string }[] = []) {
      if (!sky) return;
      const polygon = (vertices: number[][], fill: string) => {
        sky.fillStyle = fill;
        sky.beginPath();
        vertices.forEach(([x, y], index) => index ? sky.lineTo(x, y) : sky.moveTo(x, y));
        sky.closePath();
        sky.fill();
      };
      polygon([[0, SHORE], ...points, [WIDTH, SHORE]], color);
      facets.forEach(facet => polygon(facet.points, facet.color));
    }
    mountain([[0, 137], [43, 123], [66, 135], [119, 83], [151, 114], [182, 97], [223, 133], [264, 115], [302, 151], [359, 95], [388, 121], [428, 93], [480, 125]], "#9b819a");
    mountain([[0, 123], [39, 104], [70, 119], [119, 65], [161, 119], [189, 104], [240, 155], [289, 142], [327, 113], [365, 81], [409, 136], [450, 119], [480, 142]], "#68627f", [
      { points: [[119, 65], [102, 121], [137, 157], [161, 119]], color: "#7f6e89" },
      { points: [[365, 81], [348, 132], [375, 160], [409, 136]], color: "#7a6a85" },
      { points: [[119, 65], [102, 87], [116, 81], [123, 87], [132, 82]], color: "#d3acb2" },
    ]);
    mountain([[0, 143], [28, 131], [67, 150], [100, 144], [155, 167], [207, 157], [252, 174], [302, 164], [347, 157], [393, 136], [432, 147], [480, 125]], "#3e465f");
    mountain([[0, 165], [45, 156], [89, 170], [141, 174], [189, 176], [235, 178], [289, 175], [345, 168], [404, 157], [451, 162], [480, 151]], "#293c50");
    sky.fillStyle = "#e9b29c";
    sky.fillRect(156, SHORE - 1, 165, 1);

    let animation = 0;
    let lastFrame = -Infinity;
    const desktop = context.canvas.closest("section");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function draw(milliseconds: number) {
      if (!context) return;
      const time = reduced.matches || !animated ? 0 : milliseconds / 1000;
      context.drawImage(still, 0, 0);
      for (let y = SHORE; y < HEIGHT; y++) {
        const depth = (y - SHORE) / (HEIGHT - SHORE);
        // Perspective makes distant water fine and near ripples broader.
        const cell = 2 + Math.floor(depth * 6);
        const flow = time * (0.3 + depth * 0.8);
        for (let x = 0; x < WIDTH; x += cell) {
          const ripple = noise(Math.floor(x / cell), y);
          const reflection = Math.max(0, 1 - Math.abs(x - 297) / (40 + depth * 135));
          const cycle = Math.sin(x * 0.055 + y * 1.7 - flow * 2) * 0.5 + 0.5;
          const wave = Math.sin(y * 0.32 - flow + x * 0.014) * 0.5 + 0.5;
          const value = 1 + reflection * (4.6 + cycle * 2.4) + wave * 1.4 + ripple * 1.8 - depth * 1.7;
          const paletteIndex = Math.max(0, Math.min(waterPalette.length - 1, Math.floor(value)));
          context.fillStyle = waterPalette[paletteIndex];
          context.fillRect(x, y, cell, 1);
          if (ripple > 0.94 && reflection > 0.35 && cycle > 0.6) {
            context.fillStyle = waterPalette[Math.min(11, paletteIndex + 2)];
            context.fillRect(x, y, cell + 2, 1);
          }
        }
      }
    }
    const tick = (time: number) => {
      if (time - lastFrame >= wallpaperInterval(desktop,1000 / 12)) {
        draw(time);
        lastFrame = time;
        painted(desktop);
      }
      if (animated && !reduced.matches) animation = requestAnimationFrame(tick);
    };
    const restart = () => {
      cancelAnimationFrame(animation);
      draw(0);
      context.canvas.dataset.painted = "";
      if (animated && !reduced.matches) animation = requestAnimationFrame(tick);
    };
    restart();
    reduced.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(animation);
      reduced.removeEventListener("change", restart);
    };
  }, [animated]);

  return <canvas ref={canvas} className="lake-wallpaper" width={WIDTH} height={HEIGHT} role="img" aria-label="Pixel-art dusk lake, violet mountains and a warm sunset reflected in slowly flowing water" />;
}
