import { $ } from '../dom.js';
import { t } from '../i18n.js';
import { renderPipsHtml } from '../pips.js';

export function renderDock({ state, selectedIdx, placement }) {
  const dockEl = $('dock');
  const showDock = Boolean(state.lobbyOpen || state.started);
  dockEl.classList.toggle('hidden', !showDock);
  if (!showDock) return;

  const readies = state.readies || [];
  const showReadyDock = Boolean(state.lobbyOpen && !state.started && !state.lastRound);
  const readyBtn = $('readyBtn');
  const dockActions = document.querySelector('.dock-actions');
  const handEl = $('hand');

  readyBtn.classList.toggle('hidden', !showReadyDock);
  dockActions.classList.toggle('hidden', showReadyDock);
  handEl.classList.toggle('hidden', showReadyDock);

  if (showReadyDock) {
    const myReady = Boolean(readies[state.you]);
    readyBtn.textContent = myReady ? t('dock.readyDone') : t('dock.readyIdle');
    readyBtn.classList.toggle('primary', !myReady);
    return;
  }

  const boneCount = state.boneyard ?? 0;
  $('boneyardCount').textContent = String(boneCount);
  $('boneyardBtn').disabled = !state.drawMode || boneCount === 0 || !state.started || state.turn !== state.you;
  $('boneyardBtn').classList.toggle('hidden', !state.drawMode);
  $('passBtn').disabled = !state.started || state.turn !== state.you;

  handEl.innerHTML = '';
  (state.hand || []).forEach((tile, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile-btn' + (selectedIdx === i ? ' sel' : '');
    btn.innerHTML = `${renderPipsHtml(tile[0])}<hr />${renderPipsHtml(tile[1])}`;

    btn.onpointerdown = (e) => {
      if (placement.beginDrag(i, tile, e)) btn.setPointerCapture?.(e.pointerId);
    };
    btn.onpointermove = (e) => placement.dragMove(e);
    btn.onpointerup = () => placement.dragEnd();
    btn.onpointercancel = () => placement.dragCancel();
    btn.onclick = () => placement.clickTile(tile);
    handEl.appendChild(btn);
  });
}
