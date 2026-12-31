import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('2026 Rewind can deal five distinct 12-category matches', () => {
  const cards = JSON.parse(readFileSync(new URL('../tv-app/FamilyGameNight/BallDropBlitz/blitz.json', import.meta.url)));
  assert.equal(cards.length, 60);
  assert.equal(new Set(cards.map(c => c.q)).size, 60);
  const topics = new Set(cards.map(c => c.category));
  assert.equal(topics.size, 12);
  for (const topic of topics) assert.equal(cards.filter(c => c.category === topic).length, 5, topic);
  for (const card of cards) {
    assert.equal(new URL(card.source).protocol, "https:");
    assert.equal(card.choices.length, 4);
    assert.equal(new Set(card.choices).size, 4);
    assert.ok([card.q, card.category, card.fact, ...card.choices].every(s => s.trim().length));
  }
});
