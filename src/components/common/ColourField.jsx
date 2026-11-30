import React, { useEffect, useRef, useState } from 'react';
import Popover from './Popover';

/**
 * A colour swatch the app draws itself, in place of <input type="color"> (17 Nov 2026, owner: no native controls).
 *
 * The browser's colour box opens the operating system's colour window (Windows' grey "Edit colours" box). This opens
 * the colours garments actually come in, and -- since 30 Nov 2026 (owner: "the colour wheel also fix") -- our own
 * picker under them: a shade square (lighter / darker / richer) and a colour strip (the rainbow), drawn by the app so it
 * looks the same on every phone and laptop, works with touch, a mouse and the arrow keys, and shows the code as it
 * moves. onChange is given '#RRGGBB'.
 */
export const GARMENT_COLOURS = [
  ['Maroon', '#7B1E2B'], ['Red', '#C62828'], ['Rani pink', '#D81B60'], ['Pink', '#F06292'], ['Peach', '#F7B7A3'], ['Coral', '#F26B5B'],
  ['Rust', '#B7472A'], ['Orange', '#EF6C00'], ['Mustard', '#D4A017'], ['Yellow', '#F9D71C'], ['Cream', '#F3E9D2'], ['Beige', '#D9C3A0'],
  ['Mehendi', '#7A8B2E'], ['Parrot green', '#5FB33A'], ['Bottle green', '#0B5D3B'], ['Mint', '#A8DCC0'], ['Teal', '#00796B'], ['Rama green', '#1B8C8C'],
  ['Sky blue', '#7EC8E3'], ['Blue', '#1E5BB8'], ['Navy', '#1B2A4A'], ['Peacock blue', '#005F73'], ['Lavender', '#B9A3D9'], ['Purple', '#6A2C91'],
  ['Wine', '#5E1A2E'], ['Magenta', '#A3126B'], ['Brown', '#6D4C3D'], ['Coffee', '#4B3621'], ['Gold', '#C9A13B'], ['Silver', '#BFC1C2'],
  ['White', '#FFFFFF'], ['Off white', '#F5F1E8'], ['Grey', '#8C8C8C'], ['Charcoal', '#36454F'], ['Black', '#111111'], ['Copper', '#B4643C'],
];

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** '#RRGGBB' -> { h: 0-360, s: 0-1, v: 0-1 } */
export function hexToHsv(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}
/** { h, s, v } -> '#RRGGBB' */
export function hsvToHex({ h, s, v }) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (u) => Math.round((u + m) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

/**
 * The shades of a colour, light to deep (30 Nov 2026, owner: "suggest the shades after selecting a colour"): the same
 * hue, paler and lighter, then darker and deeper. The middle one is the colour itself. Named for Settings -> Colours.
 */
export const SHADE_STEPS = [
  { name: 'Very light', s: 0.25, v: 1.6 }, { name: 'Light', s: 0.55, v: 1.3 }, { name: 'Medium', s: 1, v: 1 },
  { name: 'Dark', s: 1.05, v: 0.75 }, { name: 'Deep', s: 1.1, v: 0.55 }, { name: 'Darkest', s: 1.1, v: 0.38 }
];
export function shadesOf(hex) {
  if (!HEX.test(String(hex || ''))) return [];
  const base = hexToHsv(hex);
  // A grey, white or black has no colour to keep: its shades are greys from light to dark.
  const grey = base.s < 0.08;
  return SHADE_STEPS.map(st => ({
    name: st.name,
    hex: hsvToHex({ h: base.h, s: grey ? 0 : clamp(base.s * st.s, 0, 1), v: clamp(grey ? [0.95, 0.8, base.v, 0.45, 0.3, 0.18][SHADE_STEPS.indexOf(st)] : base.v * st.v, 0.05, 1) })
  }));
}

/** Drag on an element: calls onAt(x 0-1, y 0-1) on press and while moving, with the pointer captured. */
function useDrag(onAt) {
  const ref = useRef(null);
  const at = (e) => {
    const r = ref.current.getBoundingClientRect();
    onAt(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
  };
  return {
    ref,
    onPointerDown: (e) => { e.preventDefault(); ref.current.setPointerCapture?.(e.pointerId); at(e); },
    onPointerMove: (e) => { if (e.buttons || e.pointerType === 'touch') at(e); }
  };
}

function ShadePicker({ value, onChange }) {
  // Kept here while dragging, so the colour strip does not jump when the square is pulled to white or black (their
  // hue is lost in the hex code).
  const [hsv, setHsv] = useState(() => hexToHsv(HEX.test(value || '') ? value : '#7B1E2B'));
  const last = useRef(null);
  useEffect(() => {
    if (HEX.test(value || '') && value.toUpperCase() !== last.current) setHsv(hexToHsv(value));
  }, [value]);
  const set = (next) => {
    setHsv(next);
    const hex = hsvToHex(next);
    last.current = hex;
    onChange(hex);
  };
  const square = useDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }));
  const strip = useDrag((x) => set({ ...hsv, h: x * 359.9 }));
  const keySquare = (e) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!moves) return;
    e.preventDefault();
    set({ ...hsv, s: clamp(hsv.s + moves[0], 0, 1), v: clamp(hsv.v + moves[1], 0, 1) });
  };
  const keyStrip = (e) => {
    const step = e.shiftKey ? 15 : 3;
    const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : 0;
    if (!d) return;
    e.preventDefault();
    set({ ...hsv, h: (hsv.h + d + 360) % 360 });
  };
  const hex = hsvToHex(hsv);
  return (
    <div className="cf-shade" data-colour-wheel>
      <div {...square} className="cf-square" role="slider" tabIndex={0} aria-label="Shade: left to right richer, top to bottom darker"
        aria-valuetext={hex} onKeyDown={keySquare}
        style={{ background: `hsl(${hsv.h}, 100%, 50%)` }}>
        <div className="cf-square-white" />
        <div className="cf-square-black" />
        <span className="cf-knob" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
      </div>
      <div {...strip} className="cf-strip" role="slider" tabIndex={0} aria-label="Colour" aria-valuemin={0} aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)} onKeyDown={keyStrip}>
        <span className="cf-knob cf-knob-strip" style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h}, 100%, 50%)` }} />
      </div>
      <div className="cf-now"><span style={{ background: hex }} />{hex}</div>
    </div>
  );
}

export default function ColourField({ value, onChange, size = 48, label = 'Pick a colour', disabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const hex = HEX.test(String(value || '')) ? value : '#000000';
  const pick = (h) => { onChange?.(h); setOpen(false); ref.current?.focus(); };
  return (
    <>
      <button ref={ref} type="button" className="cf-swatch" aria-label={`${label}: ${hex}`} title={label} disabled={disabled}
        aria-haspopup="dialog" aria-expanded={open}
        style={{ width: size, height: size, background: hex }} onClick={() => setOpen(o => !o)} />
      <Popover anchorRef={ref} open={open} onClose={(o) => { setOpen(false); if (o?.refocus) ref.current?.focus(); }} label={label} className="cf-pop">
        <div className="cf-grid">
          {GARMENT_COLOURS.map(([name, h]) => (
            <button key={h} type="button" className={`cf-dot${h.toLowerCase() === String(value || '').toLowerCase() ? ' cf-on' : ''}`}
              style={{ background: h }} title={name} aria-label={name} onClick={() => pick(h)} />
          ))}
        </div>
        {/* The shades of the colour chosen: one tap each, and the pop-up stays open to pick on. */}
        <p className="cf-label">Shades of this colour</p>
        <div className="cf-shades" data-shade-suggestions>
          {shadesOf(hex).map(sh => (
            <button key={sh.name} type="button" className={`cf-dot${sh.hex.toLowerCase() === String(value || '').toLowerCase() ? ' cf-on' : ''}`}
              style={{ background: sh.hex }} title={`${sh.name} ${sh.hex}`} aria-label={`${sh.name} shade ${sh.hex}`} onClick={() => onChange?.(sh.hex)} />
          ))}
        </div>
        <p className="cf-label">Or find the exact shade</p>
        <ShadePicker value={hex} onChange={(h) => onChange?.(h)} />
        <button type="button" className="cf-done" onClick={() => { setOpen(false); ref.current?.focus(); }}>Done</button>
      </Popover>
    </>
  );
}
