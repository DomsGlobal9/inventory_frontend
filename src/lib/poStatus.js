/** A purchase order's colour: the same in the list and on its own page (its page painted every state gold). */
export const poStatusColor = (status) => {
  switch (status) {
    case 'DRAFT': return 'var(--text-secondary)';
    case 'SENT': return '#3b82f6';
    case 'PARTIALLY_RECEIVED': return 'var(--accent-gold)';
    case 'RECEIVED': return 'var(--accent-success)';
    case 'CANCELLED': return 'var(--accent-danger)';
    default: return 'var(--text-secondary)';
  }
};
