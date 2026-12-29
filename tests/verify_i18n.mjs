import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const es = readJson('static/i18n/es.json');
const en = readJson('static/i18n/en.json');

assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort(), 'es.json and en.json must share the same keys');

const html = readFileSync(join(root, 'static/index.html'), 'utf8');
const attrKeys = [...html.matchAll(/data-i18n(?:-placeholder|-title|-aria)?="([^"]+)"/g)]
  .map((m) => m[1]);
const missing = attrKeys.filter((key) => !(key in es));
assert.deepEqual(missing, [], `Missing i18n keys used in index.html: ${missing.join(', ')}`);

for (const lang of ['es', 'en']) {
  const dict = readJson(`static/i18n/${lang}.json`);
  for (const [key, value] of Object.entries(dict)) {
    assert.equal(typeof value, 'string', `${lang}:${key} must be a string`);
    assert.ok(value.trim().length > 0, `${lang}:${key} must not be empty`);
  }
}

console.log('I18N_CHECKS_PASSED', Object.keys(es).length, 'keys', attrKeys.length, 'html refs');
