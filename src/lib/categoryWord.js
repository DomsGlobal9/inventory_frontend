/** How a product category is read on screen: WOMEN is kept in the database, people read "Women". A shop's own names stay as typed. */
export const categoryWord = (c) => (typeof c === 'string' && /^[A-Z][A-Z ]+$/.test(c) ? c[0] + c.slice(1).toLowerCase() : c);
