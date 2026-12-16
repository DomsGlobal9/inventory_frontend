import { useEffect, useState } from 'react';

/**
 * The language of the "How it works" pop-ups (16 Dec 2026, owner: "all how it works also should be in all langs").
 *
 * One choice for the Help Center and every pop-up: the same saved key the Help Center uses (HelpLayout LANG_KEY), so a
 * shopkeeper who reads Help in Telugu gets Telugu pop-ups, and choosing a language inside a pop-up changes Help too.
 * Screen and button names stay in English in every language, as in the Help Center: the app itself is in English.
 *
 * Translations of the page pop-ups (help/pageHelp) live in help/pageHelp/i18n/<lang>/<part>.txt, loaded only when that
 * language is chosen. Their format, one entry after another, the same order as the English:
 *   @id|Title|Summary
 *     S|Bold start of a step|the rest of the step
 *     G|A "good to know" line
 * Anything missing falls back to English, so a pop-up is never blank.
 */
export const POPUP_LANGS = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'te', name: 'తెలుగు' },
  { code: 'ta', name: 'தமிழ்' },
  { code: 'kn', name: 'ಕನ್ನಡ' }
];
export const LANG_KEY = 'scaleezy_help_lang';
const CHANGED = 'scaleezy:help-lang';
const known = (code) => POPUP_LANGS.some(l => l.code === code);

export function getLang() {
  try { const v = localStorage.getItem(LANG_KEY); return known(v) ? v : 'en'; } catch { return 'en'; }
}
export function setLang(code) {
  if (!known(code)) return;
  try { localStorage.setItem(LANG_KEY, code); } catch { /* storage unavailable: this page only */ }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: code }));
}
/** [language, setLanguage], kept in step across every open pop-up and other tabs. */
export function useHelpLang() {
  const [lang, set] = useState(getLang);
  useEffect(() => {
    const sync = () => set(getLang());
    window.addEventListener(CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(CHANGED, sync); window.removeEventListener('storage', sync); };
  }, []);
  return [lang, setLang];
}

/** The pop-up's own words. */
const CHROME = {
  en: { steps: 'Steps', good: 'Good to know', guide: 'Read the full guide', ok: 'Got it', language: 'Language', close: 'Close' },
  hi: { steps: 'स्टेप', good: 'जानने लायक', guide: 'पूरी गाइड पढ़ें', ok: 'ठीक है', language: 'भाषा', close: 'बंद करें' },
  te: { steps: 'స్టెప్‌లు', good: 'తెలుసుకోవాల్సినవి', guide: 'పూర్తి గైడ్ చదవండి', ok: 'సరే', language: 'భాష', close: 'మూసివేయండి' },
  ta: { steps: 'படிகள்', good: 'தெரிந்துகொள்ள வேண்டியவை', guide: 'முழு வழிகாட்டியைப் படியுங்கள்', ok: 'சரி', language: 'மொழி', close: 'மூடு' },
  kn: { steps: 'ಹಂತಗಳು', good: 'ತಿಳಿದುಕೊಳ್ಳಬೇಕಾದದ್ದು', guide: 'ಪೂರ್ಣ ಮಾರ್ಗದರ್ಶಿ ಓದಿ', ok: 'ಸರಿ', language: 'ಭಾಷೆ', close: 'ಮುಚ್ಚಿ' }
};
export const chrome = (lang, key) => CHROME[lang]?.[key] ?? CHROME.en[key];

/** "@id|..." text -> { id: { title, summary, steps: [{ b, t }], good: [] } }. */
export function parsePopups(text) {
  const out = {};
  let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const [id, title, summary] = line.slice(1).split('|');
      cur = out[id.trim()] = { title: title?.trim(), summary: summary?.trim(), steps: [], good: [] };
    } else if (cur && line.startsWith('S|')) {
      const [, b, t] = line.split('|');
      cur.steps.push({ b: b?.trim(), t: t?.trim() ?? '' });
    } else if (cur && line.startsWith('G|')) {
      cur.good.push(line.slice(2).trim());
    }
  }
  return out;
}

// help/pageHelp/i18n/<lang>/<part>.txt (selling, stock, settings: the same parts as the English files).
const loaders = import.meta.glob('./pageHelp/i18n/*/*.txt', { query: '?raw', import: 'default' });
const cache = new Map();
/** Every page pop-up in one language (null for English or a language not written yet). */
export function pageHelpIn(lang) {
  const parts = Object.keys(loaders).filter(k => k.startsWith(`./pageHelp/i18n/${lang}/`));
  if (lang === 'en' || !parts.length) return Promise.resolve(null);
  if (!cache.has(lang)) cache.set(lang, Promise.all(parts.map(k => loaders[k]())).then(texts => Object.assign({}, ...texts.map(parsePopups))).catch(() => null));
  return cache.get(lang);
}
