// Rewind Live shares the same join page with the original TestFlight release.
let turnKey, stake = 0, vote = null;
export function castVote(n) { vote=n; }
export function currentVote() { return vote; }
export function chooseStake(value) { stake = value; }
export function selectedStake() { return stake; }

export function liveScreen({state,me,esc,score,pending}) {
  const {turn,phase,round,players,deck,mode,rule,base,maxBet,factor} = state;
  if (turnKey !== turn) { stake = state.rex ? 100 : 0; turnKey = turn; vote = null; }
  const heading = state.total === 0 ? 'ENDLESS' : 'ROUND '+((state.stage ?? Math.floor(round/3))+1)+' OF 4';
  const banner = state.rex ? '<h2>Beat Rex • '+(round+1)+'/3</h2>' : '<div class="kicker">'+heading+'</div><h2>'+esc(mode)+'</h2>';
  if (phase === 'intro') return '<section class="stack">'+banner+'<p>'+esc(rule)+'</p>'+score+'</section>';
  if (phase === 'wager') {
    const clue = deck?.[round];
    const preview = clue?.format ? '<p>'+esc(clue.category)+' • '+esc(clue.format)+'</p>' : '';
    const controls = me.committed || pending ? '<h3>'+(pending?'Sending…':'Wager locked')+'</h3>' :
      '<p>Tap to lock your wager before the question. A hit pays triple plus 300. A miss costs the stake.</p><div class="bets">'+
      [0,100,300,600].filter(w=>w<=me.score).map(w=>'<button data-risk="'+w+'">'+w+'</button>').join('')+'</div>';
    return '<section class="stack">'+banner+'<div class="clock" id="seconds"></div>'+preview+controls+score+'</section>';
  }
  const card = deck[round], open = phase === 'ask', locked = me.pick != null;
  if (state.poll) {
    const a = players.filter(p=>p.pick===0).length, b = players.filter(p=>p.pick===1).length;
    const heading = '<section class="stack"><div class="kicker">READ THE ROOM • BONUS</div>';
    if(phase==='reveal') return heading+'<h2>A '+a+' &nbsp; / &nbsp; B '+b+'</h2><p>'+esc(card.choices[0])+' or '+esc(card.choices[1])+'</p><h3>'+
      (!locked?'Time’s up':a+b<2?'No contest':('You predicted '+me.prediction+' for A • +'+me.delta))+'</h3>'+score+'</section>';
    if(locked||pending||!open)return heading+'<h2>'+(pending?'Sending…':locked?'Vote and prediction locked':'Votes are in')+'</h2>'+score+'</section>';
    const pick = card.choices.map((answer,i)=>'<button class="choice '+(i===vote?'selected':'')+'" data-vote="'+i+'"><b>'+'AB'[i]+'</b>'+esc(answer)+'</button>').join('');
    const guess = vote===null?'<h3>First, choose your side</h3>':'<p>How many will pick <strong>A</strong>, including you? Tap to lock.</p><div class="predictions">'+
      Array.from({length:players.length+1},(_,i)=>'<button data-predict="'+i+'" '+(i===0&&vote===0||i===players.length&&vote===1?'disabled':'')+'>'+i+'</button>').join('')+'</div><small>Exact +500 • Off by one +200 with 4+ votes</small>';
    return heading+'<div id="seconds" class="clock"></div><h2>'+esc(card.q)+'</h2><div class="choices">'+pick+'</div>'+guess+'</section>';
  }
  if (phase === 'locked') return '<section class="stack">'+banner+'<h3>'+(locked?'Locked in':'Time’s up')+'</h3><p>'+
    (locked?state.guess?'Your guess · '+me.pick:esc(card.choices[me.pick])+(maxBet?' · '+me.bet+' at risk':''):'Watch the TV')+'</p>'+score+'</section>';
  if (state.guess) {
    const entry = locked || pending ? '<h3>'+(pending?'Sending…':'Guess locked')+'</h3>' :
      '<form id="guess"><input required aria-label="Your guess" placeholder="0–999999" inputmode="numeric" pattern="[0-9]{1,6}" maxlength="6" autocomplete="off"><button>Lock in</button></form>';
    return '<section class="stack">'+banner+(open?'<div class="clock" id="seconds"></div><h2>'+esc(card.q)+'</h2>'+entry:
      '<h2>'+esc(card.correct)+'</h2><p>'+esc(card.fact)+'</p><h3>'+(locked?'You guessed '+me.pick+(me.delta?' • '+(state.soloHit?'Double! ':'')+(me.delta>0?'+':'')+me.delta:''):'Time’s up')+'</h3>')+score+'</section>';
  }
  const safe = (state.rex ? (round===2?[100,300,600]:[100,200,300]) : [0,100,300,600]).filter(w => w <= maxBet && w <= me.score);
  if (!safe.includes(stake)) stake = 0;
  const bet = !maxBet || (factor===3 && state.total) || !open || locked || pending ? '' :
    '<div class="bets"><span>Risk</span>'+safe.map(w=>'<button data-bet="'+w+'" aria-pressed="'+(stake===w)+'">'+w+'</button>').join('')+'</div>'+
    '<p class="payout">Right +'+(base+factor*stake)+' &nbsp;·&nbsp; Wrong −'+stake+'</p>';
  const choices = card.choices.map((answer,i) => {
    const selected = me.pick===i;
    const style = open ? selected?'selected':'' : card.correct===i?'right':'faded';
    const votes = !open ? players.filter(p=>p.pick===i).length : 0;
    const label = '<b>'+'ABCD'[i]+'</b>'+esc(answer)+(selected?' • You':'')+(votes?'<small class="votes">'+votes+' ×</small>':'');
    if (!open) return '<div class="choice '+style+'">'+label+'</div>';
    return '<button data-pick="'+i+'" class="choice '+style+'" '+(locked||pending?'disabled':'')+'>'+label+'</button>';
  }).join('');
  const feedback = open ? (locked?'Locked in':pending?'Sending…':'Tap an answer to lock in') :
    (me.delta>0?(state.soloHit?'Only hit! Double points +':'Correct! +')+me.delta:me.delta<0?'Lost '+(-me.delta):locked?'Miss · No points lost':'Time’s up');
  return '<section class="play"><header class="bar"><div class="brand">'+esc(mode)+'</div><b>'+(round+1)+'/'+(state.total===0?'∞':state.total||12)+'</b>'+
    (open?'<div class="clock" id="seconds"></div>':'')+'</header>'+
    (open?'<div class="track"><i></i></div>':'')+
    '<h2>'+esc(open?card.q:card.fact)+'</h2>'+(state.rex && open?'<p class="payout">Rex says “'+esc(state.tip)+'”</p>':'')+bet+'<div class="choices">'+choices+'</div>'+
    '<h3 role="status">'+feedback+'</h3>'+score+'</section>';
}
