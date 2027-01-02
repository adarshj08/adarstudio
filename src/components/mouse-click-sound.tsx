"use client";

import { useEffect } from "react";

export function MouseClickSound() {
  useEffect(() => {
    // A small pool lets fast clicks overlap without cutting off the last click.
    const players = Array.from({ length: 4 }, (_,index) => {
      const audio = new Audio("/sounds/mouse-click.mp3");
      audio.preload = index===0 ? "auto" : "none";
      audio.volume = 0.5;
      return audio;
    });
    let next = 0;
    const setVolume = (value: number) => {
      if (!Number.isFinite(value)) return;
      players.forEach(audio => { audio.volume = Math.max(0, Math.min(1, value)); });
    };
    const changeVolume = (event: Event) => setVolume((event as CustomEvent<number>).detail);
    try { const stored = window.localStorage.getItem("mac.volume"); if (stored !== null) setVolume(Number(stored) / 100); } catch {}
    window.addEventListener("workspace-volume", changeVolume);

    function playClick(event: PointerEvent) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      const audio = players[next];
      next = (next + 1) % players.length;
      audio.currentTime = 0;
      void audio.play().catch(() => {
        // Audio availability must never interfere with the clicked action.
      });
    }

    window.addEventListener("pointerdown", playClick, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", playClick, { capture: true });
      window.removeEventListener("workspace-volume", changeVolume);
      players.forEach(audio => { audio.pause(); audio.removeAttribute("src"); audio.load(); });
    };
  }, []);

  return null;
}
