import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { api } from '../lib/api';
import { SUPER_ADMIN_APP, VISIT_KEY as IMPERSONATION_KEY } from '../lib/supportVisit';

export default function ImpersonationBanner() {
  const [impersonation] = useState(() => {
    try {
      const raw = localStorage.getItem(IMPERSONATION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  if (!impersonation) return null;

  // Opened from Super Admin, or from this app's own console.
  const fromSuperAdmin = impersonation.from === 'superadmin';

  const handleExit = async () => {
    try {
      if (fromSuperAdmin) await api.post('/auth/visit/leave');
      else await api.post(`/admin/sessions/${impersonation.sessionId}/end`);
    } catch (error) {
      // Even if ending the audit record fails, the admin must still be able to leave --
      // clear local state and route back to the console regardless.
    }
    localStorage.removeItem(IMPERSONATION_KEY);
    window.location.href = fromSuperAdmin ? `${SUPER_ADMIN_APP}/shops/${encodeURIComponent(impersonation.clientId)}` : '/platformconsole/clients';
  };

  return (
    <div style={{
      background: 'linear-gradient(90deg, #7c2d12 0%, #9a3412 100%)',
      color: '#fff', padding: '8px 24px', display: 'flex', alignItems: 'center',
      justifyContent: 'center', gap: '10px', fontSize: '13px', fontWeight: 500,
      flexShrink: 0
    }}>
      <ShieldAlert size={16} />
      Viewing as <strong style={{ fontFamily: 'monospace' }}>{impersonation.clientId}</strong> — Platform Admin session
      <button
        onClick={handleExit}
        style={{ marginLeft: '12px', display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '6px', padding: '4px 10px', color: '#fff', cursor: 'pointer', fontSize: '12px' }}
      >
        <X size={12} /> {fromSuperAdmin ? 'Leave this shop' : 'Exit to Console'}
      </button>
    </div>
  );
}
