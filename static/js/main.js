import { $ } from './dom.js';
import { initI18n, setLang } from './i18n.js';
import { DominoBoard } from './board.js';
import { GameSession } from './session.js';
import { Placement } from './placement.js';
import { showToast } from './toast.js';
import { SettingsPanel } from './ui/settings.js';
import { ProfilePanel } from './ui/profile.js';
import { renderConnection } from './ui/connection.js';
import { renderTurnIndicator, updateTurnTimer } from './ui/hud.js';
import { renderRoster } from './ui/roster.js';
import { renderSummary } from './ui/summary.js';
import { renderDock } from './ui/dock.js';
import { initSplash } from './ui/splash.js';
import { initAbout } from './ui/about.js';
import { generateRoomCode } from './crypto.js';

let localState = null;
let clockOffset = 0;
let rosterOpen = false;
let placement;
let profile;
let settings;

const board = new DominoBoard($('boardCanvas'), (slot) => placement.selectSlot(slot));

const session = new GameSession({
  onState: (state) => applyState(state),
  onConn: (conn) => renderConnection(conn),
  onToast: showToast,
});

placement = new Placement({
  board,
  getState: () => localState,
  sendIntent: (intent) => session.sendIntent(intent),
  toast: showToast,
  onDraftChange: ({ visible, canConfirm }) => {
    $('placeBar').classList.toggle('hidden', !visible);
    $('confirmPlaceBtn').disabled = !canConfirm;
  },
  onRerender: () => { if (localState) applyState(localState); },
});

settings = new SettingsPanel({
  onRoleChange: (role) => {
    session.setRole(role);
    rosterOpen = false;
    $('roster').classList.add('hidden');
    $('dock').classList.add('hidden');
    if (role === 'host') ensureHostRoomCode();
    else clearGeneratedRoomCode();
    updateStartAvailability();
  },
  onHelpChange: (mode) => placement.setHelp(mode),
  onOptionChange: () => updateStartAvailability(),
  onLanguageChange: async (lang) => {
    await setLang(lang);
    settings.syncLanguage();
    renderConnection(session.conn);
    if (localState) applyState(localState);
  },
});

function updateStartAvailability() {
  const btn = $('startBtn');
  btn.classList.toggle('hidden', session.role !== 'host');
  btn.disabled = !session.canStart({ teamMode: settings.teamMode });
}

function ensureHostRoomCode() {
  const input = $('roomId');
  if (session.role !== 'host' || input.value.trim()) return;
  input.value = generateRoomCode();
  input.dataset.generated = '1';
}

function clearGeneratedRoomCode() {
  const input = $('roomId');
  if (input.dataset.generated !== '1') return;
  input.value = '';
  delete input.dataset.generated;
}

function applyState(state) {
  localState = state;
  clockOffset = typeof state.now === 'number' ? state.now - Date.now() : 0;
  session.scheduleHostTurnTimer(state);

  const selTile = placement.selectedIdx !== null ? (state.hand?.[placement.selectedIdx] || null) : null;
  board.setState(state, selTile);
  if (!state.started) placement.clearDraft();

  renderTurnIndicator(state, clockOffset);
  updateStartAvailability();

  const names = state.names || [];
  const canShowRoster = session.inRoom && names.length > 0;
  if (!canShowRoster) rosterOpen = false;
  renderRoster(state, { canShow: canShowRoster, open: rosterOpen });

  renderSummary(state, { isHost: session.role === 'host' });
  renderDock({ state, selectedIdx: placement.selectedIdx, placement });
}

$('rotateBtn').onclick = () => placement.rotate();
$('confirmPlaceBtn').onclick = () => placement.confirm();
$('cancelPlaceBtn').onclick = () => placement.cancel();

$('nextRoundBtn').onclick = () => session.sendIntent({ type: 'nextRound' });
$('resetMatchBtn').onclick = () => session.sendIntent({ type: 'resetMatch' });

$('settingsBtn').onclick = () => {
  const willOpen = !settings.isOpen;
  settings.toggle();
  if (willOpen) {
    rosterOpen = false;
    $('roster').classList.add('hidden');
  }
};
$('closeSettingsBtn').onclick = () => settings.close();
$('closeRosterBtn').onclick = () => {
  rosterOpen = false;
  $('roster').classList.add('hidden');
};
$('rosterBtn').onclick = () => {
  rosterOpen = !rosterOpen;
  if (rosterOpen) {
    settings.close();
    $('roster').classList.remove('hidden');
  } else {
    $('roster').classList.add('hidden');
  }
};
$('centerBtn').onclick = () => {
  placement.clearDraft();
  board.center();
};
$('boneyardBtn').onclick = () => session.sendIntent({ type: 'draw' });
$('passBtn').onclick = () => session.sendIntent({ type: 'pass' });
$('readyBtn').onclick = () => session.sendIntent({
  type: 'ready',
  ready: !Boolean(localState?.readies?.[localState?.you]),
});

$('roomId').addEventListener('input', () => delete $('roomId').dataset.generated);

$('connectBtn').onclick = () => {
  if (session.role === 'host') {
    ensureHostRoomCode();
  } else {
    rosterOpen = false;
    $('roster').classList.add('hidden');
    $('dock').classList.add('hidden');
    if (!$('roomId').value.trim()) {
      session.setConn('conn.offline', 'err', 'conn.needRoom');
      return;
    }
  }
  session.connect($('roomId').value, { name: profile.name, avatar: profile.avatarValue });
};

$('startBtn').onclick = () => {
  if (session.role !== 'host') return;
  const errorKey = session.startGame({
    drawMode: settings.drawMode,
    teamMode: settings.teamMode,
    targetScore: settings.targetScore,
    turnTime: settings.turnTime,
  });
  if (errorKey) {
    session.setConn('conn.offline', 'err', errorKey);
    return;
  }
  placement.reset();
  settings.close();
};

await initI18n();
initSplash();
initAbout();
profile = new ProfilePanel({
  onChange: (nextProfile) => session.updateProfile(nextProfile),
});
settings.syncLanguage();
ensureHostRoomCode();
updateStartAvailability();
renderConnection(session.conn);
setInterval(() => updateTurnTimer(localState, clockOffset), 200);
settings.open();
