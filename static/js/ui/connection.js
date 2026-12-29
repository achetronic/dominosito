import { $ } from '../dom.js';
import { t } from '../i18n.js';

export function renderConnection(conn) {
  $('connLabel').textContent = t(conn.key);
  const kind = conn.kind;
  $('connDot').className = 'status-dot' + (kind === 'ok' ? ' ok' : kind === 'err' ? ' err' : '');
  const detail = conn.detailText ?? (conn.detailKey ? t(conn.detailKey, conn.vars) : '');
  const msg = $('connMsg');
  if (detail) {
    msg.textContent = detail;
    msg.classList.remove('hidden');
  } else {
    msg.textContent = '';
    msg.classList.add('hidden');
  }
}
