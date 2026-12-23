import React from 'react';
import AppScene from './AppScene';
import { APP_INFO } from '../../lib/switchApp';

/** While another app opens: the whole screen in that app's colour, so going there feels like one movement. */
export default function AppOpening({ app }) {
  return (
    <div className={`pka-opening pka-${app}`} role="status" data-testid="app-opening">
      <AppScene app={app} />
      <p>Opening {APP_INFO[app]?.name ?? 'your app'}</p>
    </div>
  );
}
