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
  for (const act of [0,1,2,3]) {
    const group = cards.filter(c => c.act === act);
    assert.equal(group.length, 15);
    assert.equal(new Set(group.map(c => c.category)).size, 3);
  }
  for (const card of cards) {
    assert.equal(new URL(card.source).protocol, "https:");
    assert.equal(card.choices.length, [3,2,3,4][card.act]);
    assert.equal(new Set(card.choices).size, card.choices.length);
    assert.ok([card.q, card.category, card.fact, ...card.choices].every(s => s.trim().length));
  }
});
