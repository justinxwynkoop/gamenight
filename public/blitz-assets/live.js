// Rewind Live shares the same join page with the original TestFlight release.
let turnKey, stake = 0;
export function chooseStake(value) { stake = value; }
export function selectedStake() { return stake; }

export function liveScreen({state,me,esc,score,pending}) {
  const {turn,phase,round,players,deck,mode,rule,base,maxBet,factor} = state;
  if (turnKey !== turn) { stake = state.rex ? 100 : 0; turnKey = turn; }
  const banner = state.rex ? '<h2>Beat Rex • '+(round+1)+'/3</h2>' : '<div class="kicker">ROUND '+(Math.floor(round/3)+1)+' OF 4</div><h2>'+esc(mode)+'</h2>';
  if (phase === 'intro') return '<section class="stack">'+banner+'<p>'+esc(rule)+'</p>'+score+'</section>';
  if (phase === 'wager') {
    const controls = me.committed || pending ? '<h3>'+(pending?'Sending…':'Wager locked')+'</h3>' :
      '<p>Tap to lock your wager before the question. A hit pays triple plus 300. A miss costs the stake.</p><div class="bets">'+
      [0,100,300,600].filter(w=>w<=me.score).map(w=>'<button data-risk="'+w+'">'+w+'</button>').join('')+'</div>';
    return '<section class="stack">'+banner+'<div class="clock" id="seconds"></div>'+controls+score+'</section>';
  }
  const card = deck[round], open = phase === 'ask', locked = me.pick != null;
  if (phase === 'locked') return '<section class="stack">'+banner+'<h3>'+(locked?'Locked in':'Time’s up')+'</h3><p>'+
    (locked?state.guess?'Your guess · '+me.pick:esc(card.choices[me.pick])+' · '+me.bet+' at risk':'Watch the TV')+'</p>'+score+'</section>';
  if (state.guess) {
    const entry = locked || pending ? '<h3>'+(pending?'Sending…':'Guess locked')+'</h3>' :
      '<form id="guess"><input required aria-label="Your guess" placeholder="0–999999" inputmode="numeric" pattern="[0-9]{1,6}" maxlength="6" autocomplete="off"><button>Lock in</button></form>';
    return '<section class="stack">'+banner+(open?'<div class="clock" id="seconds"></div><h2>'+esc(card.q)+'</h2>'+entry:
      '<h2>'+esc(card.correct)+'</h2><p>'+esc(card.fact)+'</p><h3>'+(locked?'You guessed '+me.pick+(me.delta?' • +'+me.delta:''):'Time’s up')+'</h3>')+score+'</section>';
  }
  const safe = (state.rex ? (round===2?[100,300,600]:[100,200,300]) : [0,100,300,600]).filter(w => w <= maxBet && w <= me.score);
  if (!safe.includes(stake)) stake = 0;
  const bet = (factor===3 && state.total) || !open || locked || pending ? '' :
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
    (me.delta>0?'Correct! +'+me.delta:me.delta<0?'Lost '+(-me.delta):locked?'Miss · No points lost':'Time’s up');
  return '<section class="play"><header class="bar"><div class="brand">'+esc(mode)+'</div><b>'+(round+1)+'/'+(state.total||12)+'</b>'+
    (open?'<div class="clock" id="seconds"></div>':'')+'</header>'+
    (open?'<div class="track"><i></i></div>':'')+
    '<h2>'+esc(open?card.q:card.fact)+'</h2>'+(state.rex && open?'<p class="payout">Rex says “'+esc(state.tip)+'”</p>':'')+bet+'<div class="choices">'+choices+'</div>'+
    '<h3 role="status">'+feedback+'</h3>'+score+'</section>';
}
