// Rewind Live shares the same join page with the original TestFlight release.
let turnKey, stake = 0;
export function chooseStake(value) { stake = value; }
export function selectedStake() { return stake; }

export function liveScreen({state,me,esc,score,pending}) {
  const {turn,phase,round,players,deck,mode,rule,base,maxBet,factor} = state;
  if (turnKey !== turn) { stake = 0; turnKey = turn; }
  const banner = '<div class="kicker">ROUND '+(Math.floor(round/3)+1)+' OF 4</div><h2>'+esc(mode)+'</h2>';
  if (phase === 'intro') return '<section class="stack">'+banner+'<p>'+esc(rule)+'</p>'+score+'</section>';
  const card = deck[round], open = phase === 'ask', locked = me.pick != null;
  if (phase === 'locked') return '<section class="stack">'+banner+'<h3>'+(locked?'Locked in':'Time’s up')+'</h3><p>'+
    (locked?esc(card.choices[me.pick])+' · '+me.bet+' at risk':'Watch the TV')+'</p>'+score+'</section>';
  const safe = [0,100,300,600].filter(w => w <= maxBet && w <= me.score);
  if (!safe.includes(stake)) stake = 0;
  const bet = !open || locked || pending ? '' :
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
  const feedback = open ? (locked?'Locked in · '+me.bet+' at risk':pending?'Sending…':'Tap an answer to lock in') :
    (me.delta>0?'Correct! +'+me.delta:me.delta<0?'Lost '+(-me.delta):locked?'Miss · No points lost':'Time’s up');
  return '<section class="play"><header class="bar"><div class="brand">'+esc(mode)+'</div><b>'+(round+1)+'/12</b>'+
    (open?'<div class="clock" id="seconds"></div>':'')+'</header>'+
    (open?'<div class="track"><i></i></div>':'')+
    '<h2>'+esc(open?card.q:card.fact)+'</h2>'+bet+'<div class="choices">'+choices+'</div>'+
    '<h3 role="status">'+feedback+'</h3>'+score+'</section>';
}
