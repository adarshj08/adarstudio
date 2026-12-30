"use client";

import { useEffect, useRef, useState } from "react";

const photos = ["IMG_20261229_104933.png", "IMG_20261229_110916.jpg"];

export function PhotoFolder() {
  const [selected, setSelected] = useState<number | null>(null);
  const firstPhoto = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { (selected === null ? firstPhoto : back).current?.focus({ preventScroll: true }); }, [selected]);
  return <div className="photo-folder" onKeyDown={event => {
    if (selected === null) return;
    if (event.key === "Escape") { event.stopPropagation(); setSelected(null); }
    if (event.key === "ArrowLeft") { event.preventDefault(); setSelected((selected + photos.length - 1) % photos.length); }
    if (event.key === "ArrowRight") { event.preventDefault(); setSelected((selected + 1) % photos.length); }
  }}>
    {selected === null ? <>
      <div className="photo-folder-bar"><span>photo</span><span>{photos.length} items</span></div>
      <div className="photo-grid">{photos.map((name, index) => <button key={name} ref={index === 0 ? firstPhoto : undefined} className="photo-file" onClick={() => setSelected(index)} aria-label={`Open ${name}`}>
        <span className="photo-thumbnail" style={{ backgroundImage: `url("/photos/${name}")` }} />
        <span>{name}</span>
      </button>)}</div>
    </> : <>
      <div className="photo-folder-bar"><button ref={back} onClick={() => setSelected(null)} aria-label="Return to photo folder">←</button><span>{photos[selected]}</span><span>{selected + 1} / {photos.length}</span></div>
      <div className="photo-preview" role="img" aria-label={photos[selected]} style={{ backgroundImage: `url("/photos/${photos[selected]}")` }} />
      <div className="photo-viewer-controls"><button onClick={() => setSelected((selected + photos.length - 1) % photos.length)} aria-label="Previous photo">←</button><button onClick={() => setSelected((selected + 1) % photos.length)} aria-label="Next photo">→</button></div>
    </>}
  </div>;
}
