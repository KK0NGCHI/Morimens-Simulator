import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, state } from '../planner-fixture.ts';
import { decodeIngameDeckCode, encodeIngameDeckCode } from '../../lib/planner/domain/ingame-codec.ts';
import { applyCommand } from '../../lib/planner/storage/commands.ts';
import { validateCanonical } from '../../lib/planner/storage/schema-v4.ts';

test('decodes and re-encodes observed in-game deck code example 1 byte-for-byte', () => {
  const sample = '@@TuxgXxWxfoxTyPyOxbZoDmn2@@';
  const decoded = decodeIngameDeckCode(sample, catalog);
  assert.equal(decoded.key, 'k28');
  assert.equal(decoded.characters.filter(m => m.id !== null).length, 4);
  assert.equal(decoded.characters.filter(m => m.covenant).length, 4);
  const reencoded = encodeIngameDeckCode({ id: 1, name: 'Test 1', stage: '', characters: decoded.characters, key: decoded.key }, catalog);
  assert.equal(reencoded.code, sample);
  assert.deepEqual(reencoded.warnings, []);
});

test('decodes and re-encodes observed in-game deck code example 2 byte-for-byte', () => {
  const sample = '@@TxnwWxWxfy1yZxKZxV1okmn2@@';
  const decoded = decodeIngameDeckCode(sample, catalog);
  assert.equal(decoded.key, 'k28');
  const reencoded = encodeIngameDeckCode({ id: 1, name: 'Test 2', stage: '', characters: decoded.characters, key: decoded.key }, catalog);
  assert.equal(reencoded.code, sample);
  assert.deepEqual(reencoded.warnings, []);
});

test('decodes and re-encodes empty team with single posse (example 3) and extracts from multi-line block', () => {
  const block = `-, -, -, -\n-, -, -, -\n머릿속의 목소리\n\n@@aaaaaaaaaaaaaaaah@@`;
  const decoded = decodeIngameDeckCode(block, catalog);
  assert.equal(decoded.key, 'k1');
  assert.ok(decoded.characters.every(m => m.id === null && m.wheels[0] === null && m.wheels[1] === null && !m.covenant));
  const reencoded = encodeIngameDeckCode({ id: 1, name: 'Empty', stage: '', characters: decoded.characters, key: decoded.key }, catalog);
  assert.equal(reencoded.code, '@@aaaaaaaaaaaaaaaah@@');
});

test('round-trips 2-character posse token (k33 -> xb) and validates commands in canonical schema', () => {
  const s0 = state();
  const decoded = decodeIngameDeckCode('@@TuxgXxWxfoxTyPyOxbZoDmn2@@', catalog);
  let s1 = applyCommand(s0, { type: 'import-ingame-deck', deckId: 1, characters: decoded.characters, key: 'k33' }, catalog, '2026-11-29T00:00:00Z');
  validateCanonical(s1, catalog);
  const encoded = encodeIngameDeckCode(s1.decks[0], catalog);
  assert.ok(encoded.code.endsWith('xb@@'));
  const decoded2 = decodeIngameDeckCode(encoded.code, catalog);
  assert.equal(decoded2.key, 'k33');

  const covId = Object.values(catalog.items).find(i => i.kind === 'covenant')!.id;
  s1 = applyCommand(s1, { type: 'set-deck-covenant', deckId: 1, index: 0, covenantId: covId }, catalog, '2026-11-29T00:00:00Z');
  assert.equal(s1.decks[0].characters[0].covenant, covId);
  validateCanonical(s1, catalog);
});
