import React, { useState } from 'react';
import ConfirmModal from '../components/ConfirmModal';

/**
 * A warning before every download of the shop's own data (owner, 18 Dec 2026: "add warning popup for all export btns").
 * A file on a phone or a laptop leaves the app's logins behind: anyone it is forwarded to can read it. So each Export
 * first says what is in the file and asks; Download goes ahead, Cancel sends nothing.
 *
 *   const [askExport, exportWarning] = useExportWarning();
 *   <button onClick={() => askExport({ what: 'the product list', count: 12, holds: 'prices and stock' }, handleExport)}>Export</button>
 *   {exportWarning}
 */
export function useExportWarning() {
  const [asked, setAsked] = useState(null);
  const askExport = ({ what, count = null, holds }, run) => setAsked({ what, count, holds, run });
  const rows = asked?.count == null ? 'It' : `${asked.count.toLocaleString('en-IN')} ${asked.count === 1 ? 'row' : 'rows'}`;
  const modal = (
    <ConfirmModal
      isOpen={!!asked}
      onClose={() => setAsked(null)}
      onConfirm={async () => { await asked?.run?.(); }}
      title={`Download ${asked?.what ?? 'this file'}?`}
      message={asked ? (
        <>
          <p style={{ margin: '0 0 10px' }}>{rows === 'It' ? 'The file' : rows} will be saved on this device{asked.holds ? <>, with <b>{asked.holds}</b></> : null}.</p>
          <p style={{ margin: 0 }}>Anyone who gets the file can read all of it, without logging in. Keep it on this device or share it only with people you trust.</p>
        </>
      ) : null}
      confirmText="Download"
    />
  );
  return [askExport, modal];
}
