// The native TV owns the questions, clock, star and scores. This page is only a controller.
import { Realtime } from '../relay/phoenix.js';

import { castVote, currentVote, liveScreen, chooseStake, selectedStake } from './live.js';

const main = document.querySelector('main');
const status = document.querySelector('#status');
const code = (new URLSearchParams(location.search).get('join') || '').trim().toUpperCase();
const logo = '<h1 class="title" aria-label="2026 Rewind">◀◀ 2026<strong>REWIND</strong></h1>';
const key = 'blitz-player-' + code;
const id = localStorage.getItem(key) || crypto.randomUUID();
const topic = 'ball-drop:' + code;
const esc = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const form = (label,max) => `<form><input aria-label="${label}" placeholder="${label}" maxlength="${max}" required autocomplete="off"><button>Join</button></form>`;
const valid = /^[A-Z]{5}$/.test(code);
const change = '<a href="/blitz">Change room</a>';
let state, me, pending, armed, last = '', received = Date.now(), deadline = 0, relay;

function send() {
  if (pending && relay.up) relay.send(topic, 'play', pending);
}
function clock(){
  const digits = document.querySelector('#seconds');
  if (!digits) return;
  const remaining = Math.max(0, deadline - Date.now());
  digits.textContent = Math.ceil(remaining/1000);
  const bar = document.querySelector('.track i');
  if (bar) bar.style.width = Math.min(100,remaining/(state.duration*10)) + '%';
}
function draw(){
  const { phase, teams, round, players, deck, turn } = state;
  const picking = teams && state.teamNames?.length;
  if (picking && phase === 'lobby' && me) {
    const buttons = state.teamNames.map((team,i)=>{
      const members=players.filter(p=>p.team===team).map(p=>esc(p.name));
      return '<button class="choice '+(me.team===team?'selected':'')+'" style="min-width:0;overflow-wrap:anywhere" data-team="'+i+'" aria-pressed="'+(me.team===team)+'"><span>'+esc(team)+(me.team===team?' ✓':'')+'<small style="display:block;white-space:normal;overflow-wrap:anywhere;font-size:.68em">'+(members.join(', ')||'Join first')+'</small></span></button>';
    }).join('');
    main.innerHTML='<section class="stack"><h2>'+esc(me.name)+(me.team?' · '+esc(me.team):', pick a team')+'</h2><div class="choices">'+buttons+'</div><p>Switch until the game starts. Everyone answers. Team scores are averages.</p>'+change+'</section>';
    return;
  }
  if (phase === 'lobby' || !me) {
    const prompt = teams && !picking ? 'Team name' : 'Your name';
    const content = me ? `<h2>${esc(me.name)}, you’re in!</h2><p>Watch the TV for the first question.</p>` :
      phase === 'lobby' ? form(prompt,18) : '<h3>Match in progress</h3><p>Join when the lobby reopens.</p>';
    main.innerHTML = `<section class="stack">${logo}<h3>${teams?'Teams':'Individuals'} · ${code}</h3>${content}
      <p>One phone per ${teams&&!picking?'team':'player'}.</p>${change}</section>`;
    return;
  }
  const board = picking ? state.standings : players;
  const team = picking && board.find(t=>t.name===me.team);
  const place = board.filter(p=>p.score>(team||me).score).length+1;
  const rank = (board.filter(p=>p.score===(team||me).score).length>1?'Tied for ':'')+'#'+place;
  const score = `<p><strong class="rank">${rank}</strong>${team?esc(team.name)+' · '+team.score+' avg<br>':''}${esc(me.name)} · ${me.score} points</p>`;
  if (phase === 'finish') {
    if(state.rex && players.length===1){
      const result=me.score>1000?'You beat Rex!':me.score===1000?'Tie!':'Rex wins';
      main.innerHTML='<section class="stack"><h1>'+result+'</h1><p>You '+me.score+' • Rex '+(2000-me.score)+'</p>'+change+'</section>';
      return;
    }
    const list = [...board].sort((a,b)=>b.score-a.score);
    const winners = list.filter(p=>p.score===list[0].score).map(p=>esc(p.name));
    main.innerHTML = `<section class="stack"><div class="kicker">✦ HAPPY 2027 ✦</div>
      <h1 class="finish">${winners.join(' & ')}</h1><h3>First place · ${list[0].score} points</h3>${score}${change}</section>`;
    return;
  }
  if(state.mode) {
    main.innerHTML=liveScreen({state,me,esc,score,pending});
    clock();
    return;
  }
  const card = deck[round], open = phase==='ask', locked = me.pick !== null;
  const value = round>=9 ? 200 : 100;
  const star = armed === turn;
  const choices = card.choices.map((answer,i)=>{
    const right = !open && card.correct===i;
    const selected = open && me.pick===i;
    const votes = open ? 0 : players.filter(p=>p.pick===i).length;
    const label = `<b>${'ABCD'[i]}</b>${esc(answer)}${right?' ✓':''}${votes?'<small class="votes">'+votes+(votes===1?' vote':' votes')+'</small>':''}`;
    const style = right?'right':selected?'selected':open?'':'faded';
    return open ? `<button class="choice ${style}" data-pick="${i}" ${locked||pending?'disabled':''}>${label}</button>` :
      `<div class="choice ${style}">${label}</div>`;
  }).join('');
  const bonus = open && !locked && !pending && me.starRound===-1 ?
    `<button class="star" aria-pressed="${star}">${star?'★ Playing for '+value*2+' pts · Cancel':'☆ Double this answer · Once per game'}</button>` : '';
  const feedback = open ? (locked ? 'Locked in · '+'ABCD'[me.pick] : pending?'Sending…':'Tap your answer') :
    me.pick===card.correct ? 'Correct! +'+value*(me.starRound===round?2:1) : locked?'Answer · '+'ABCD'[card.correct]:'Time’s up';
  main.innerHTML = `<section class="play"><header class="bar"><div class="brand">2026 Rewind</div><b>${round+1} / 12</b>
    ${open?'<div class="clock" id="seconds"></div>':'<b>Results</b>'}</header>
    ${open?'<div class="track"><i></i></div>':''}<div class="kicker">${esc(card.category)} · ${value} pts</div>
    <h2>${esc(open ? card.q : card.fact)}</h2><div class="choices">${choices}</div>${bonus}<h3 role="status">${feedback}</h3>${score}</section>`;
  clock();
}
function message(channel,event,v){
  if(channel!==topic || !v)return;
  if(event==='notice' && v.id===id){pending=null;status.textContent=v.error;return;}
  if(event!=='view' || v.room!==code || !Number.isFinite(v.now) || v.now<state?.now ||
    !Number.isInteger(v.round) || !Array.isArray(v.players) || !v.players.every(p=>Number.isInteger(p.score))) return;
  received=Date.now();
  if(status.textContent.startsWith('Waiting'))status.textContent='';
  state=v;
  me=v.players.find(p=>p.id===id);
  deadline=received+v.until-v.now;
  if(pending?.team){
    if(!me || !v.teams || v.phase!=='lobby' || me.team===pending.team)pending=null;
  } else if(me && (pending?.join || me.pick!==null || (v.phase==='wager' ? me.committed : v.phase!=='ask')))pending=null;
  if(pending && !pending.team && !pending.join && pending.turn!==v.turn)pending=null;
  // Other players locking in must not replace buttons under a finger or interrupt name entry.
  const signature=JSON.stringify([v.turn,v.phase,v.teams,me,v.phase==='reveal'||v.phase==='finish'||(v.phase==='lobby'&&me&&v.teamNames?.length)?v.players:null]);
  if(signature===last)return;
  last=signature;
  draw();
}
main.addEventListener('submit',e=>{
  e.preventDefault();
  const name=e.target.querySelector('input').value.trim();
  if(!name)return;
  if(e.target.id==='guess'){
    if(!me||pending||state.phase!=='ask'||!state.guess||me.pick!==null||!/^\d{1,6}$/.test(name))return;
    pending={id,turn:state.turn,pick:Number(name),bet:0};
    send();draw();return;
  }
  if(!valid){location.search='?join='+encodeURIComponent(name.toUpperCase());return;}
  status.textContent='';
  pending={id,join:true,name};
  send();
});
main.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b && me && state.phase==='lobby' && b.hasAttribute('data-team')){
    const team=state.teamNames[Number(b.dataset.team)];
    if(team){pending={id,team};send()}
    return;
  }
  if(b && me && !pending && state.phase==='wager' && !me.committed && b.hasAttribute('data-risk')){
    pending={id,turn:state.turn,bet:Number(b.dataset.risk)};
    send();draw();return;
  }
  if(state?.guess)return; // Let the numeric form submit before redrawing.
  if(!b || !me || pending || state.phase!=='ask' || me.pick!==null)return;
  if(state.poll){
    if(b.hasAttribute('data-vote'))castVote(Number(b.dataset.vote));
    if(b.hasAttribute('data-predict') && currentVote()!==null){
      pending={id,turn:state.turn,pick:currentVote(),prediction:Number(b.dataset.predict),bet:0};
      send();
    }
    draw();return;
  }
  if(b.hasAttribute('data-bet')) chooseStake(Number(b.dataset.bet));
  else if(b.classList.contains('star'))armed=armed===state.turn?null:state.turn;
  else if(b.hasAttribute('data-pick')){
    pending={id,turn:state.turn,bet:selectedStake(),pick:Number(b.dataset.pick),star:armed===state.turn};
    send();
  }
  draw();
});
if(!valid){
  main.innerHTML=`<section class="stack">${logo}${form('Room code',5)}</section>`;
}else if(!globalThis.GN_RELAY){
  main.innerHTML='<h2>Open the QR code on the Apple TV to play.</h2>';
}else{
  localStorage.setItem(key,id);
  main.innerHTML=`<section class="stack">${logo}<h3>Joining ${code}…</h3>${change}</section>`;
  relay=new Realtime({...globalThis.GN_RELAY,onBroadcast:message,onJoined:send});
  relay.join(topic);
  relay.connect();
  setInterval(clock,150);
  setInterval(()=>{
    if(Date.now()-received>7000)status.textContent='Waiting for the TV. Check the room code.';
    send();
  },1200);
}
