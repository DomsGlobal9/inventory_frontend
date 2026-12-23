import React from 'react';
import { Link } from 'react-router-dom';
import { ConsolePage, Tag } from '../../components/admin/ConsoleKit';
import { CONSOLE_NAV, useConsoleActions, useConsoleCounts } from '../../layouts/AdminConsoleLayout';
import { usePlatformAdmin } from '../../context/PlatformAdminContext';

/** Every Console page on one screen: what "More" opens on a phone. */
export default function ConsoleMorePage() {
  const { admin } = usePlatformAdmin();
  const { theme, toggleTheme, signOut } = useConsoleActions();
  const counts = useConsoleCounts();
  return (
    <ConsolePage title="All pages">
      {CONSOLE_NAV.map(([group, items]) => (
        <section key={group} style={{ marginBottom: 18 }}>
          <h2 className="cx-day">{group}</h2>
          <div className="cx-list">
            {items.map(i => (
              <Link key={i.path} className="cx-row" style={{ minHeight: 52 }} to={`/platformconsole/${i.path}`}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><i.icon size={20} aria-hidden="true" />{i.name}</span>
                <span className="cx-r">{counts[i.path] ? <Tag tone="red">{counts[i.path].count}</Tag> : null}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p style={{ margin: '0 4px 10px', fontSize: 14, color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>Signed in as {admin?.name}, {admin?.email}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button type="button" className="btn-secondary" onClick={toggleTheme}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
        <button type="button" className="btn-danger" onClick={signOut}>Sign out</button>
      </div>
    </ConsolePage>
  );
}
