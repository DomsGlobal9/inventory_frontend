import React from 'react';
import './apps.css';

/**
 * A small drawing of what each app is for, in the app's own two colours (currentColor and --scene-2): sarees folded on
 * a shelf, customers with a message, a bill coming out of the counter's printer. One part of each moves when the app is
 * pointed at (apps.css, .pka-scene). Decoration only: hidden from a screen reader.
 */
const Fold = ({ x, y, w, tone, move }) => (
  <g className={move ? 'pka-move' : undefined}>
    <rect x={x} y={y} width={w} height="17" rx="8.5" className={tone} />
    <path d={`M${x + 12} ${y + 8.5}H${x + w - 26}`} className="pka-thread" />
  </g>
);

const SCENES = {
  inventory: (
    <>
      <Fold x={34} y={39} w={92} tone="b" move /><Fold x={28} y={59} w={104} tone="a" /><Fold x={34} y={79} w={94} tone="c" />
      <Fold x={162} y={59} w={98} tone="c" /><Fold x={156} y={79} w={108} tone="b" />
      <rect x="10" y="98" width="272" height="8" rx="4" className="a" />
      <Fold x={36} y={143} w={100} tone="b" /><Fold x={30} y={163} w={112} tone="c" />
      <Fold x={164} y={123} w={90} tone="a" move /><Fold x={158} y={143} w={102} tone="c" /><Fold x={164} y={163} w={94} tone="b" />
      <rect x="10" y="182" width="272" height="8" rx="4" className="a" />
    </>
  ),
  crm: (
    <>
      <circle cx="78" cy="112" r="25" className="c" /><path d="M28 192c2-30 22-46 50-46s48 16 50 46z" className="c" />
      <circle cx="214" cy="112" r="25" className="c" /><path d="M164 192c2-30 22-46 50-46s48 16 50 46z" className="c" />
      <circle cx="146" cy="100" r="31" className="b" /><path d="M84 192c2-36 28-55 62-55s60 19 62 55z" className="b" />
      <g className="pka-move">
        <path d="M184 14h72a18 18 0 0 1 18 18v20a18 18 0 0 1-18 18h-44l-20 18V70h-8a18 18 0 0 1-18-18V32a18 18 0 0 1 18-18z" className="a" />
        <path d="M220 57c-14-9-19-15-19-22 0-6 4-9 9-9 4 0 8 2 10 6 2-4 6-6 10-6 5 0 9 3 9 9 0 7-5 13-19 22z" className="cut" />
      </g>
    </>
  ),
  pos: (
    <>
      <g className="pka-move">
        <path d="M94 30h108v128l-13.500-9-13.500 9-13.500-9-13.500 9-13.500-9-13.500 9-13.500-9-13.500 9z" className="a" />
        <path d="M112 60h42M112 80h72M112 100h72M112 122h30M162 122h22" className="ink" />
      </g>
      <rect x="40" y="14" width="212" height="34" rx="17" className="b" /><rect x="78" y="27" width="136" height="8" rx="4" className="cut" />
      <circle cx="232" cy="31" r="5" className="a" />
    </>
  )
};

export default function AppScene({ app }) {
  return <svg className="pka-scene" viewBox="0 0 292 200" preserveAspectRatio="xMaxYMid" aria-hidden="true" focusable="false">{SCENES[app]}</svg>;
}
