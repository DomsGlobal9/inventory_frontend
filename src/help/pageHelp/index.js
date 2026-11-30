/**
 * "How it works" for every page (30 Nov 2026). One file per part of the app, merged here; read by
 * components/common/PageHelp.jsx. Each entry, keyed by page id:
 *
 *   { title: 'How offers work', icon: 'Percent', summary: 'One line: what this page is for.',
 *     steps: [{ b: 'Make an offer.', t: 'The rest of the sentence.' }],   // 3-5, a real sequence
 *     good: ['A thing people get wrong.'],                                  // 2-4
 *     guide: '/help/offers/how-offers-work' }                               // the Help Center page it summarises
 *
 * Written from the page's Help Center guide (help/content/<section>/<page>.md), so the two say the same thing.
 */
import selling from './selling';
import stock from './stock';
import settings from './settings';

export const PAGE_HELP = { ...selling, ...stock, ...settings };
