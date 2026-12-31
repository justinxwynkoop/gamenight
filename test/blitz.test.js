import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('2026 Rewind can deal ten distinct 12-category matches', () => {
  const cards = JSON.parse(readFileSync(new URL('../tv-app/FamilyGameNight/BallDropBlitz/blitz.json', import.meta.url)));
  assert.equal(cards.length, 120);
  assert.equal(new Set(cards.map(c => c.q)).size, 120);
  const topics = new Set(cards.map(c => c.category));
  assert.equal(topics.size, 12);
  for (const topic of topics) assert.equal(cards.filter(c => c.category === topic).length, 10, topic);
  for (const act of [0,1,2,3]) {
    const group = cards.filter(c => c.act === act);
    assert.equal(group.length, 30);
    assert.equal(new Set(group.map(c => c.category)).size, 3);
  }
  for (let n = 0; n < 10; n++) {
    const set = cards.filter(c => c.show === n);
    assert.equal(new Set(set.map(c => c.category)).size, 12);
    assert.equal(new Set(set.map(c => c.source)).size, 12);
    for (const a of [0,1,2,3]) assert.equal(set.filter(c => c.act === a).length, 3);
  }
  for (const card of cards) {
    if (card.voice) assert.ok(readFileSync(new URL('../tv-app/FamilyGameNight/BallDropBlitz/'+card.voice+'.m4a', import.meta.url)).length > 1000);
    if (card.act === 2) assert.deepEqual([...card.choices].sort(), ['Bluff','True']);
    if (card.act === 1) assert.ok(Number.isInteger(card.number) && card.number >= 0 && card.number <= 999999);
    assert.equal(new URL(card.source).protocol, "https:");
    assert.equal(card.choices.length, [3,0,2,4][card.act]);
    assert.equal(new Set(card.choices).size, card.choices.length);
    assert.ok([card.q, card.category, card.fact, ...card.choices].every(s => s.trim().length));
  }
});
import {liveScreen, selectedStake, castVote} from '../public/blitz-assets/live.js';

test('blind bets, private guesses, Rex stakes and final lock screens', () => {
  const me = {score:500, pick:null, committed:false};
  const card = {q:'Question',choices:['A','B','C','D'],fact:'Fact',correct:0};
  const state = {turn:'a',round:9,total:12,phase:'wager',players:[me],mode:'Final',base:300,maxBet:600,factor:3,deck:{}};
  const screen = () => liveScreen({state,me,esc:String,score:''});
  assert.match(screen(), /data-risk="300"/);
  assert.doesNotMatch(screen(), /data-risk="600"|Question/);
  me.committed = true;
  assert.match(screen(), /Wager locked/);
  Object.assign(state,{turn:'b',deck:{9:card},phase:'ask'});
  assert.doesNotMatch(screen(), /data-bet|data-risk/);
  assert.match(screen(), /data-pick="3"/);
  Object.assign(state,{turn:'c',round:3,deck:{3:card},guess:true});
  assert.match(screen(), /inputmode="numeric"/);
  me.pick = -1;
  assert.match(screen(), /Guess locked/);
  Object.assign(state,{turn:'d',round:0,deck:{0:card},total:3,rex:true,tip:'C',guess:false,base:0,maxBet:300,factor:1});
  me.pick = null;
  assert.match(screen(), /data-bet="200"/);
  assert.doesNotMatch(screen(), /data-bet="0"/);
  assert.equal(selectedStake(), 100);
});

test('room votes require both a choice and an independent prediction before the reveal', () => {
  const cards = JSON.parse(readFileSync(new URL('../tv-app/FamilyGameNight/BallDropBlitz/roomvote.json', import.meta.url)));
  assert.equal(cards.length, 12);
  for (const card of cards) {
    assert.equal(card.choices.length, 2);
    assert.ok(readFileSync(new URL('../tv-app/FamilyGameNight/BallDropBlitz/'+card.voice+'.m4a', import.meta.url)).length > 1000);
  }
  const me = {pick:null,score:500};
  const state = {players:[me,{pick:null}],poll:true,round:2,turn:'poll',phase:'ask',deck:{2:cards[0]}};
  const screen = () => liveScreen({state,me,esc:String,score:''});
  assert.match(screen(), /data-vote="0"/);
  assert.doesNotMatch(screen(), /data-predict/);
  castVote(0);
  assert.match(screen(), /data-predict="0" disabled/);
  assert.match(screen(), /data-predict="2"/);
  me.pick=-1;
  assert.match(screen(), /Vote and prediction locked/);
  state.phase='reveal';
  me.pick=0;me.prediction=1;me.delta=500;state.players[1].pick=1;
  assert.match(screen(), /You predicted 1 for A • \+500/);
});
