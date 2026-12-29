const LANG_KEY = 'dominosito_lang';
export const SUPPORTED_LANGUAGES = ['es', 'en'];
let dict = {};
let lang = 'es';

export function getLang() {
  return lang;
}

export function t(key, vars = {}) {
  const raw = dict[key] ?? key;
  return String(raw).replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? `{${name}}`));
}

export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
}

export async function setLang(next) {
  lang = SUPPORTED_LANGUAGES.includes(next) ? next : 'es';
  localStorage.setItem(LANG_KEY, lang);
  const res = await fetch(`i18n/${lang}.json`);
  dict = await res.json();
  document.documentElement.lang = lang;
  applyStatic();
  return lang;
}

export async function initI18n() {
  const saved = localStorage.getItem(LANG_KEY);
  const browserLang = (navigator.language || 'es').slice(0, 2).toLowerCase();
  const initial = saved || (SUPPORTED_LANGUAGES.includes(browserLang) ? browserLang : 'es');
  await setLang(initial);
}
