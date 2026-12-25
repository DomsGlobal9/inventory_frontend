/**
 * Dates as this app writes them, whatever language the laptop is set to (25 Dec 2026): "25 Dec 2026" and
 * "25 Dec 2026, 11:21 am". A bare toLocaleDateString() follows the browser, so one screen read 12/25/2026 while the
 * next read 25 Dec 2026.
 */
const at = (value) => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };

export const dateShown = (value) => at(value)?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) ?? '';

export const dateTimeShown = (value) => {
  const d = at(value);
  if (!d) return '';
  return `${dateShown(d)}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}`;
};

/** Today in India (YYYY-MM-DD). toISOString() alone is the day in London, which is yesterday here until 5:30 am. */
export const todayInIndia = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
