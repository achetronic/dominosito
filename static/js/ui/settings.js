import { $, $$ } from '../dom.js';

export class SettingsPanel {
  constructor({ onRoleChange, onHelpChange, onOptionChange, onLanguageChange }) {
    this.onRoleChange = onRoleChange;
    this.onHelpChange = onHelpChange;
    this.onOptionChange = onOptionChange;
    this.onLanguageChange = onLanguageChange;
    this.role = 'host';
    this.targetScore = 100;
    this.slotHelp = 'near';
    this.el = $('settings');

    this.bindTabs();
    this.bindSegmented('#roleSeg', (btn) => {
      this.role = btn.dataset.role;
      this.onRoleChange?.(this.role);
    });
    this.bindSegmented('#targetSeg', (btn) => {
      this.targetScore = Number(btn.dataset.target) || 100;
      this.onOptionChange?.();
    });
    this.bindSegmented('#helpSeg', (btn) => {
      this.slotHelp = btn.dataset.help === 'full' ? 'full' : 'near';
      this.onHelpChange?.(this.slotHelp);
    });
    this.bindSegmented('#langSeg', (btn) => {
      this.onLanguageChange?.(btn.dataset.lang);
    });
    this.bindRules();
  }

  get drawMode() { return $('drawMode').checked; }
  get teamMode() { return $('teamMode').checked; }
  get turnTime() {
    if (!$('turnTimerOn').checked) return 0;
    const n = Math.round(Number($('turnSeconds').value));
    if (!Number.isFinite(n) || n <= 0) return 30;
    return Math.min(600, Math.max(5, n));
  }
  get isOpen() { return !this.el.classList.contains('hidden'); }

  bindTabs() {
    $$('.tab').forEach((btn) => {
      btn.onclick = () => {
        $$('.tab').forEach((b) => b.classList.remove('active'));
        $$('.tab-panel').forEach((p) => p.classList.add('hidden'));
        btn.classList.add('active');
        document.querySelector(`.tab-panel[data-panel="${btn.dataset.tab}"]`).classList.remove('hidden');
      };
    });
  }

  bindSegmented(selector, onSelect) {
    const buttons = $$(`${selector} .seg`);
    buttons.forEach((btn) => {
      btn.onclick = () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        onSelect(btn);
      };
    });
  }

  bindRules() {
    $('teamMode').addEventListener('change', () => this.onOptionChange?.());
    $('turnTimerOn').addEventListener('change', () => {
      const on = $('turnTimerOn').checked;
      $('turnSeconds').classList.toggle('hidden', !on);
      if (on && !$('turnSeconds').value) $('turnSeconds').value = '30';
    });
  }

  syncLanguage() {
    const current = document.documentElement.lang;
    $$('#langSeg .seg').forEach((b) => b.classList.toggle('active', b.dataset.lang === current));
  }

  open() { this.el.classList.remove('hidden'); }
  close() { this.el.classList.add('hidden'); }
  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }
}
