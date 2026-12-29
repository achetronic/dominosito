import assert from 'node:assert/strict';
import { deriveRoomKey, generateRoomCode, openMessage, roomTopicId, sealMessage } from '../static/js/crypto.js';

const keyA = await deriveRoomKey('mesa-abc12345');
const keyB = await deriveRoomKey('mesa-abc12345');
const keyOther = await deriveRoomKey('mesa-zzzzzzzz');

const sealed = await sealMessage(keyA, 'id-1', { type: 'intent', token: 't', intent: { type: 'pass' } });
const opened = await openMessage(keyB, sealed);
assert.deepEqual(opened, { id: 'id-1', msg: { type: 'intent', token: 't', intent: { type: 'pass' } } }, 'same room decrypts');

assert.equal(await openMessage(keyOther, sealed), null, 'other room key must fail');

const tampered = JSON.parse(sealed);
tampered.c = tampered.c.slice(0, -2) + (tampered.c.endsWith('AA') ? 'BB' : 'AA');
assert.equal(await openMessage(keyA, JSON.stringify(tampered)), null, 'tampered ciphertext must fail');
assert.equal(await openMessage(keyA, 'not-json'), null, 'garbage must fail');
assert.equal(await openMessage(keyA, JSON.stringify({ i: 'x', c: 'y' })), null, 'invalid base64 must fail');

const topicA = await roomTopicId('mesa-abc12345');
const topicA2 = await roomTopicId('MESA-ABC12345');
const topicB = await roomTopicId('mesa-zzzzzzzz');
assert.equal(topicA, topicA2, 'topic id is case-insensitive and stable');
assert.notEqual(topicA, topicB, 'different rooms, different topics');
assert.ok(!topicA.includes('mesa'), 'topic id must not leak the room name');

const codes = new Set(Array.from({ length: 20 }, () => generateRoomCode()));
assert.equal(codes.size, 20, 'room codes must be unique');
for (const code of codes) assert.match(code, /^[a-z2-9]{16}$/);

console.log('CRYPTO_CHECKS_PASSED');
