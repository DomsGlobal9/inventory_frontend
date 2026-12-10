import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Images, Camera, Trash2, Maximize2, Check } from 'lucide-react';
import { CameraButton } from './PhotoCamera';

/*
 * "Where does this photo come from?" -- the small sheet that slides up when a photo box is tapped (owner 9 Dec: "when I
 * tap it should ask from the bottom: upload or camera"). An empty box: gallery or camera. A box with a photo: see it,
 * replace it, remove it. A loose photo can also be marked (choices: Border / Work / Other). On a computer it is a box in
 * the middle. Drawn at the end of the page, so no animated parent can trap it.
 */
export default function PhotoAskSheet({ title, src = null, filled = false, several = false, camera = false, choices = [], onGallery, onCamera, onView, onRemove, onClose }) {
  const panel = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    const onKey = (e) => {
      // The camera opened from here is a dialog of its own and closes itself first.
      if (e.key === 'Escape' && document.querySelectorAll('[role=dialog]').length < 2) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="sp-ask-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} className="sp-ask" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="sp-grip" aria-hidden="true" />
        {src ? <div className="sp-ask-photo"><img src={src} alt="" /><h3>{title}</h3></div> : <h3>{title}</h3>}
        {choices.map(c => (
          <button key={c.label} type="button" className={`sp-ask-opt${c.on ? ' on' : ''}`} aria-pressed={c.on} onClick={c.pick}>
            {c.on ? <Check size={20} /> : <span className="sp-ask-dot" aria-hidden="true" />} {c.label}
            {c.hint && <small>{c.hint}</small>}
          </button>
        ))}
        {onGallery && (
          <button type="button" className="sp-ask-opt" onClick={onGallery}>
            <Images size={20} /> {filled ? 'Replace from gallery' : 'Upload from gallery'}{several && <small>Pick several</small>}
          </button>
        )}
        {camera && onCamera && (
          <CameraButton className="sp-ask-opt" title={`${title} photo`} onFiles={onCamera}>
            <Camera size={20} /> {filled ? 'Take a new photo' : 'Take a photo'}
          </CameraButton>
        )}
        {onView && <button type="button" className="sp-ask-opt" onClick={onView}><Maximize2 size={20} /> See it full size</button>}
        {onRemove && <button type="button" className="sp-ask-opt danger" onClick={onRemove}><Trash2 size={20} /> Remove this photo</button>}
        <button type="button" className="sp-ask-cancel" onClick={onClose}>Cancel</button>
      </div>
    </div>, document.body);
}
