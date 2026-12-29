import { $ } from '../dom.js';

export function initAbout() {
  const modal = $('aboutModal');
  if (!modal) return;

  const open = () => modal.classList.remove('hidden');
  const close = () => modal.classList.add('hidden');

  $('aboutBtn').onclick = open;
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
  });
}
