import { $ } from '../dom.js';

const SHOW_MS = 1300;
const FADE_MS = 500;

export function initSplash() {
  const el = $('splash');
  if (!el) return;

  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    el.classList.add('hide');
    setTimeout(() => el.remove(), FADE_MS);
  };

  const timer = setTimeout(dismiss, SHOW_MS);
  el.addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
  });
}
