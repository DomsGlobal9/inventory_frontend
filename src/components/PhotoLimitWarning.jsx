import React from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle } from 'lucide-react';
import { usePhotoLimit } from '../hooks/usePhotoJobs';

/**
 * This month's photo limit, said as a warning BEFORE anyone presses Make (owner 9 Dec: "when the monthly limit is reached
 * it's not warning, just showing a line"). The press still works: the photos wait in line and are made by themselves
 * once ScaleEzy raises the limit -- that is said too, so nobody presses again and again.
 *   kind: 'views' (the three views count against the shop's allowance too) or 'shots' (product photos only)
 */
export default function PhotoLimitWarning({ kind = 'views', style }) {
  const { data } = usePhotoLimit();
  const why = data?.[kind];
  if (!why) return null;
  return (
    <div role="alert" className="photo-limit-warn" style={style}>
      <AlertTriangle size={18} aria-hidden="true" />
      <div>
        <strong>{why}</strong>
        <span>
          Photos you ask for now wait in line and are made by themselves once ScaleEzy raises the limit, or when the next
          month starts. Nothing is charged while they wait. <Link to="/settings?section=SUPPORT">Ask ScaleEzy to raise it</Link>.
        </span>
      </div>
    </div>
  );
}

/** The same warning as a pop-up, for the moment someone presses Make while the limit is reached (amber, stays 12 s). */
export function limitToast(message, id) {
  return toast(message, {
    id, duration: 12000, icon: <AlertTriangle size={18} color="#B45309" />,
    style: { background: 'color-mix(in srgb, #F59E0B 14%, var(--bg-card, #fff))', border: '1px solid color-mix(in srgb, #F59E0B 55%, transparent)', color: 'var(--text-primary, #111)', fontWeight: 500 }
  });
}
