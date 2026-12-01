import ja from './ja.js';
import en from './en.js';
import zhCN from './zh-CN.js';

export const DICTS = Object.freeze({ ja, en, 'zh-CN': zhCN });
export const SUPPORTED_LANGS = Object.freeze(Object.keys(DICTS));

export function detectInitialLang(navLang) {
  if (typeof navLang !== 'string') return 'en';
  const l = navLang.toLowerCase();
  if (l.startsWith('ja')) return 'ja';
  if (l.startsWith('zh')) return 'zh-CN';
  return 'en';
}

export function normalizeLang(lang) {
  if (typeof lang !== 'string') return null;
  const lower = lang.toLowerCase();
  if (Object.hasOwn(DICTS, lower)) return lower;
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('zh')) return 'zh-CN';
  return null;
}

function interpolate(template, params) {
  if (!params || typeof template !== 'string') return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => (
    Object.hasOwn(params, key) && params[key] !== undefined && params[key] !== null
      ? String(params[key])
      : match
  ));
}

export function createI18n(initialLang = 'ja') {
  let currentLang = normalizeLang(initialLang) || 'en';
  const listeners = new Set();

  function getLang() {
    return currentLang;
  }

  function setLang(nextLang) {
    const normalized = normalizeLang(nextLang);
    if (!normalized || normalized === currentLang) return currentLang;
    currentLang = normalized;
    for (const fn of listeners) fn(currentLang);
    return currentLang;
  }

  function onLangChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function t(key, params) {
    const dict = DICTS[currentLang];
    const raw = (dict && Object.hasOwn(dict, key)) ? dict[key]
      : Object.hasOwn(en, key) ? en[key]
      : Object.hasOwn(ja, key) ? ja[key]
      : key;
    return interpolate(raw, params);
  }

  return { t, getLang, setLang, onLangChange };
}

const defaultInstance = createI18n('ja');
export const t = defaultInstance.t;
export const getLang = defaultInstance.getLang;
export const setLang = defaultInstance.setLang;
export const onLangChange = defaultInstance.onLangChange;
