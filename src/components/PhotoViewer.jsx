import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus } from 'lucide-react';

/*
 * Photos to look through (10 Dec 2026, owner: "a scroll option for those pics from below to the main one, for viewing").
 * The big photo slides sideways -- swiped on a phone, with arrows or the arrow keys on a computer -- and the small ones
 * under it scroll too: pressing one brings it up big. Whole photos, never cropped. Pressing the big one opens it full size.
 * photos: [{ src, label }]. With none, `onAdd` is offered instead of an empty grey box.
 */
export default function PhotoViewer({ photos, onOpen, onAdd }) {
  const [at, setAt] = useState(0);
  const track = useRef(null);
  const strip = useRef(null);
  // While the photos slide to one that was pressed, the sliding itself must not choose another.
  const going = useRef(0);
  const n = photos.length;
  const now = Math.min(at, Math.max(0, n - 1));

  const slideTo = (box, i, smooth = true) => {
    const el = box?.children[i];
    if (el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  const go = (i) => {
    const to = Math.max(0, Math.min(n - 1, i));
    going.current = Date.now() + 700;
    setAt(to);
    slideTo(track.current, to);
  };
  // The small photo of the one on show is kept in sight.
  useEffect(() => { slideTo(strip.current, now); }, [now]);

  const onScroll = () => {
    const box = track.current;
    if (!box || Date.now() < going.current) return;
    // From the first photo at the left end to the last at the right end, whatever the width of each.
    const far = box.scrollWidth - box.clientWidth;
    const eye = box.scrollLeft + box.clientWidth * (far > 0 ? box.scrollLeft / far : 0);
    let best = 0, near = Infinity;
    [...box.children].forEach((el, i) => { const gap = Math.abs(el.offsetLeft + el.offsetWidth / 2 - eye); if (gap < near) { near = gap; best = i; } });
    setAt(best);
  };

  if (!n) {
    return (
      <button type="button" className="pv-none" onClick={onAdd}>
        <ImagePlus size={30} aria-hidden="true" /><strong>Add a photo</strong><small>Shoppers buy what they can see</small>
      </button>
    );
  }
  return (
    <div className="pv-view" role="group" aria-label={`Photos, ${now + 1} of ${n}`}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(now + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(now - 1); } }}>
      <div className="pv-stage">
        <div ref={track} className="pv-track" onScroll={onScroll}>
          {photos.map((p, i) => (
            <button key={p.src} type="button" className="pv-slide" onClick={() => onOpen(p.src)} tabIndex={i === now ? 0 : -1}
              aria-label={`${p.label || `Photo ${i + 1}`}: see it full size`}>
              <img src={p.src} alt="" draggable="false" />
              {p.label && <span className="up-tag">{p.label}</span>}
            </button>
          ))}
        </div>
        {n > 1 && <>
          <button type="button" className="pv-arrow left" onClick={() => go(now - 1)} disabled={now === 0} aria-label="Photo before"><ChevronLeft size={20} /></button>
          <button type="button" className="pv-arrow right" onClick={() => go(now + 1)} disabled={now === n - 1} aria-label="Next photo"><ChevronRight size={20} /></button>
          <span className="pv-count" aria-hidden="true">{now + 1} of {n}</span>
        </>}
      </div>
      {n > 1 && (
        <div ref={strip} className="pv-strip">
          {photos.map((p, i) => (
            <button key={p.src} type="button" className={`pv-small${i === now ? ' on' : ''}`} onClick={() => go(i)} aria-pressed={i === now} aria-label={`Show ${p.label || `photo ${i + 1}`}`}>
              <img src={p.src} alt="" draggable="false" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
