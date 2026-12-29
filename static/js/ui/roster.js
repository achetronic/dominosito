import { $ } from '../dom.js';
import { t } from '../i18n.js';

export function localizedWinner(state, winner) {
  if (state.teamMode) {
    if (winner === 'Equipo A') return t('roster.teamA');
    if (winner === 'Equipo B') return t('roster.teamB');
  }
  return winner;
}

export function renderRoster(state, { canShow, open }) {
  const rosterEl = $('roster');
  $('rosterBtn').classList.toggle('hidden', !canShow);
  rosterEl.classList.toggle('hidden', !(canShow && open));
  if (!canShow) return;

  const names = state.names || [];
  const avatars = state.avatars || [];
  const counts = state.counts || [];
  const scores = state.scores || [];
  const readies = state.readies || [];
  const teamMode = Boolean(state.teamMode && state.teamScores?.length === 2);
  const scoreOf = (i) => (teamMode ? state.teamScores[i % 2] ?? 0 : scores[i] ?? 0);
  const order = names.map((_, i) => i).sort((x, y) => scoreOf(y) - scoreOf(x) || x - y);

  const metaHtml = `
    <div class="roster-summary">
      <span>${t('roster.round', { n: state.round || 1 })}</span>
      <span>${t('roster.meta', { n: state.targetScore || 100 })}</span>
    </div>`;
  const teamHtml = teamMode
    ? `<div class="team-banner">${[0, 1]
        .sort((a, b) => state.teamScores[b] - state.teamScores[a] || a - b)
        .map((team) => `<div class="team-box ${team === 0 ? 'a' : 'b'}"><span>${t(team === 0 ? 'roster.eqA' : 'roster.eqB')}</span><span>${state.teamScores[team]}</span></div>`)
        .join('')}</div>`
    : '';
  const itemsHtml = order.map((i) => {
    const isTurn = state.started && state.turn === i;
    const meta = state.started ? t('roster.tiles', { n: counts[i] ?? 0 }) : (readies[i] ? t('roster.ready') : '');
    const sub = teamMode
      ? t(i % 2 === 0 ? 'roster.teamA' : 'roster.teamB')
      : t('roster.pts', { n: scores[i] ?? 0 });
    return `
      <div class="roster-item${isTurn ? ' turn' : ''}">
        <span class="avatar">${avatars[i] || '👤'}</span>
        <div class="roster-left">
          <span class="roster-name">${names[i]}</span>
          <span class="roster-score">${sub}</span>
        </div>
        <span class="roster-meta">${meta}</span>
      </div>`;
  }).join('');

  const history = state.roundHistory || [];
  const roundsHtml = history.length ? `
    <div class="roster-section">
      <div class="roster-summary"><span>${t('roster.byRounds')}</span></div>
      ${history.map((r) => {
        const cells = teamMode
          ? [0, 1].map((team) => {
            const d = (r.deltas || []).reduce((acc, v, i) => (i % 2 === team ? acc + (v || 0) : acc), 0);
            return `<span class="round-score team ${team === 0 ? 'a' : 'b'}">${team === 0 ? 'A' : 'B'} ${d > 0 ? `+${d}` : '0'}</span>`;
          }).join('')
          : names.map((_, i) => {
            const d = r.deltas?.[i] || 0;
            return `<span class="round-score"><span class="avatar avatar-xs">${avatars[i] || '👤'}</span>${d > 0 ? `+${d}` : '0'}</span>`;
          }).join('');
        return `<div class="round-row"><span class="round-label">R${r.round}</span><span class="round-scores">${cells}</span></div>`;
      }).join('')}
    </div>` : '';

  $('rosterContent').innerHTML = `<div class="roster-section">${metaHtml}${teamHtml}${itemsHtml}</div>${roundsHtml}`;
}
