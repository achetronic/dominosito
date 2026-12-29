import { $ } from '../dom.js';
import { t } from '../i18n.js';
import { localizedWinner } from './roster.js';

export function renderSummary(state, { isHost }) {
  const modal = $('summaryModal');
  if (!state.lastRound || state.started) { modal.classList.add('hidden'); return; }

  const r = state.lastRound;
  const titleEl = $('summaryTitle');

  if (state.matchWinner) {
    titleEl.textContent = t('summary.matchWin', { winner: localizedWinner(state, state.matchWinner) });
  } else if (r.reason === 'tablas') {
    titleEl.textContent = t('summary.drawTitle');
  } else if (r.reason === 'domino') {
    titleEl.textContent = t('summary.dominoTitle');
  } else {
    titleEl.textContent = t('summary.lockedTitle');
  }

  const table = $('summaryTable');
  const avatars = state.avatars || [];
  if (state.teamMode && state.teamScores?.length === 2) {
    table.innerHTML = [0, 1].map((team) => {
      const label = team === 0 ? t('summary.teamA') : t('summary.teamB');
      const teamAvatars = avatars
        .filter((_, i) => i % 2 === team)
        .map((a) => `<span class="avatar avatar-sm">${a || '👤'}</span>`)
        .join('');
      const isWin = r.teamWin === team;
      return `<div class="sum-row${isWin ? ' win' : ''}"><span class="sum-name">${label}<span class="team-avatars">${teamAvatars}</span></span><span>${isWin && r.points ? `<span class="sum-delta">+${r.points}</span>` : ''}${state.teamScores[team]} / ${state.targetScore}</span></div>`;
    }).join('');
  } else {
    table.innerHTML = (state.names || []).map((name, i) => {
      const delta = r.deltas?.[i] || 0;
      const isWin = delta > 0;
      return `<div class="sum-row${isWin ? ' win' : ''}"><span class="sum-name"><span class="avatar avatar-sm">${avatars[i] || '👤'}</span>${name} <small>${t('summary.inHand', { n: r.sums?.[i] ?? 0 })}</small></span><span>${delta > 0 ? `<span class="sum-delta">+${delta}</span>` : ''}${state.scores?.[i] ?? 0} / ${state.targetScore}</span></div>`;
    }).join('');
  }

  $('nextRoundBtn').textContent = t(state.matchWinner ? 'summary.newMatch' : 'summary.next');
  $('nextRoundBtn').disabled = !isHost;
  $('resetMatchBtn').disabled = !isHost;
  modal.classList.remove('hidden');
}
