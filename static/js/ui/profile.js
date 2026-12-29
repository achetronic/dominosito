import { $ } from '../dom.js';
import { t } from '../i18n.js';
import { storedName, storedAvatar, saveName, saveAvatar } from '../profile.js';
import { showToast } from '../toast.js';

export class ProfilePanel {
  constructor({ onChange }) {
    this.onChange = onChange;
    this.avatar = storedAvatar();
    $('playerName').value = storedName();
    this.renderAvatar();

    $('avatarBtn').onclick = () => {
      if (!customElements.get('emoji-picker')) {
        showToast(t('toast.emojiUnavailable'));
        return;
      }
      $('emojiPickerWrap').classList.toggle('hidden');
    };

    $('emojiPicker').addEventListener('emoji-click', (e) => {
      const emoji = e.detail?.unicode || e.detail?.emoji?.unicode || '';
      if (!emoji) return;
      this.avatar = emoji;
      this.renderAvatar();
      $('emojiPickerWrap').classList.add('hidden');
      this.commit();
    });

    $('playerName').addEventListener('input', () => saveName(this.name));
    $('playerName').addEventListener('change', () => this.commit());
  }

  get name() {
    const raw = ($('playerName').value || '').trim().slice(0, 16);
    return raw || t('common.defaultPlayerName');
  }

  get avatarValue() {
    return this.avatar || '🐶';
  }

  renderAvatar() {
    $('avatarBtn').textContent = this.avatarValue;
  }

  commit() {
    saveName(this.name);
    saveAvatar(this.avatarValue);
    this.onChange?.({ name: this.name, avatar: this.avatarValue });
  }
}
