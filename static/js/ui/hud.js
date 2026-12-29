import { $ } from '../dom.js';
import { t } from '../i18n.js';

export function renderTurnIndicator(state, clockOffset = 0) {
  const turnEl = $('turnIndicator');
  const names = state.names || [];
  if (!state.started || names.length === 0) {
    turnEl.classList.add('hidden');
    return;
  }
  const mine = state.turn === state.you;
  const avatars = state.avatars || [];
  const turnAvatar = avatars[state.turn] || '👤';
  const label = mine ? t('turn.mine') : (names[state.turn] || '');
  const timerHtml = state.turnTime > 0 ? '<span class="turn-timer" id="turnTimer"></span>' : '';
  turnEl.innerHTML = `<span class="turn-avatar">${turnAvatar}</span><span class="turn-text">${label}</span>${timerHtml}`;
  turnEl.classList.toggle('my-turn', mine);
  turnEl.classList.remove('hidden');
  updateTurnTimer(state, clockOffset);
}

export function updateTurnTimer(state, clockOffset) {
  const el = $('turnTimer');
  if (!el) return;
  if (!state?.started || !state.turnTime || !state.turnEndsAt) {
    el.remove();
    return;
  }
  const rem = Math.max(0, state.turnEndsAt - (Date.now() + clockOffset));
  const secs = Math.ceil(rem / 1000);
  el.textContent = `${secs}s`;
  el.classList.toggle('low', secs <= 5);
}
