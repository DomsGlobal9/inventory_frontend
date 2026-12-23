import React from 'react';
import './apps.css';

/**
 * Each app's picture (23 Dec 2026): folded silk with zari borders, two customers and a heart, the billing machine with a
 * bill. Rendered from 3D models kept in PLAN-help/robot/icons3d; the files are in public/apps, the same ones CRM uses, and
 * the colour behind is the .pka-<app> it stands on. `large`: on a panel instead of in an icon. Decoration only.
 */
export default function AppScene({ app, large = false }) {
  return <img className="pka-scene" src={`/apps/${app}${large ? '' : '-small'}.webp`} alt="" aria-hidden="true" draggable="false" />;
}
