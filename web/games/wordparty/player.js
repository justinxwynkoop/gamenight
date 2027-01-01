import { h, setKids } from '../../common.js';
import { loadStyles, theme, wordCards, roster, scoreboard } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let step = null;
  let draft = '';
  let confirmEnd = false;
  let view;
  let clockEnd;
  const clock = h('span', { class: 'wp-clock' });
  const timer = setInterval(() => {
    clock.textContent = clockEnd == null ? '' : `${Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000))}s left`;
  }, 250);
  const sendForStep = (t, args) => send({ t, ...args, step });
  const button = (label, t, { secondary = false, disabled = false, args } = {}) =>
    h('button', { type: 'button', class: secondary ? 'wp-secondary' : '', disabled, onclick: () => sendForStep(t, args) }, label);

  function form(label, type, max) {
    const submit = h('button', { type: 'submit', disabled: !draft.trim() }, label);
    const input = h('input', {
      type: 'text', value: draft, maxLength: max, spellcheck: false, autocomplete: 'off',
      autocapitalize: 'off', placeholder: 'Type here', 'aria-label': type === 'link' ? 'Your link word' : 'Your guess',
      oninput: (event) => { draft = event.target.value; submit.disabled = !draft.trim(); },
    });
    return h('form', {
      onsubmit: (event) => {
        event.preventDefault();
        if (draft.trim()) sendForStep(type, { word: draft });
      },
    }, input, submit);
  }

  function body(g) {
    const { me } = g;
    if (g.phase === 'lobby') {
      const scoring = g.game === 'wordlink'
        ? 'Matched words earn both players 3, 2, or 1 point depending on the try. Everyone takes turns pairing up.'
        : 'Vote for another player. A tie lets the impostor escape. If caught, the impostor can still escape by guessing the word.';
      return [h('p', {}, g.rules), h('p', {}, scoring), scoreboard(g),
        button(g.ready ? 'Start game' : `Waiting for ${g.minPlayers} connected players`, 'start', { disabled: !g.ready })];
    }
    if (g.phase === 'over') return [scoreboard(g), me.playing ? button('Play again', 'play-again', { disabled: !g.ready }) : null];
    if (!me.playing) return h('p', {}, 'Watch this game. You can join the next one.');
    if (g.phase === 'result') return [roster(g), button(g.retry ? 'Try the new words' : g.round === g.total ? 'See final scores' : 'Next round', 'next')];
    if (g.phase === 'link') {
      if (me.word) return h('p', {}, `Locked in: ${me.word}`);
      if (!me.canLink) return [roster(g), h('p', {}, 'Watch this pair and get ready for your turn.')];
      return form('Lock in my word', 'link', 24);
    }
    if (g.phase === 'guess' && !me.impostor) return h('p', {}, 'Keep the word to yourself while the impostor guesses.');
    const role = h('div', { class: 'wp-private' }, h('small', {}, 'Only you can see this'),
      h('strong', {}, me.impostor ? 'You are the impostor' : me.secret),
      me.impostor ? h('p', {}, `Category: ${me.category}. ${g.phase === 'discuss' ? 'Blend in with a clue.' : ''}`) : null);
    if (g.phase === 'discuss') return [role, roster(g), button('Open voting', 'open-vote')];
    if (g.phase === 'guess') return [role, form('Lock in my guess', 'guess', 40), button('Pass', 'pass', { secondary: true })];
    return [role, me.vote
      ? h('p', {}, `Vote locked in for ${g.players.find((p) => p.id === me.vote)?.name ?? 'this player'}.`)
      : h('div', { class: 'wp-votes' }, g.players.filter((p) => p.id !== me.id)
        .map((p) => button(`Vote for ${p.name}`, 'vote', { args: { target: p.id } })))];
  }

  function render() {
    const g = view;
    setKids(container, h('section', { class: `wp-phone ${theme(g)}` },
      h('header', {}, h('h2', {}, g.lobbyTitle), g.round ? h('small', {}, `Round ${g.round} of ${g.total}`) : null),
      g.line ? h('h3', {}, g.line) : null, wordCards(g), g.detail ? h('p', { class: 'wp-detail' }, g.detail) : null,
      g.seconds != null ? clock : null, body(g),
      g.phase !== 'lobby' && g.me.playing ? h('button', {
        type: 'button', class: 'wp-secondary', onclick: () => {
          if (confirmEnd) sendForStep('end-game');
          else { confirmEnd = true; render(); }
        },
      }, confirmEnd ? 'Confirm end game' : 'End game') : null));
  }

  return {
    update(v) {
      if (!v.game?.me) return;
      view = v.game;
      clockEnd = view.seconds == null ? null : performance.now() + view.seconds * 1000;
      if (step !== view.step) {
        step = view.step;
        draft = '';
        confirmEnd = false;
      } else if (container.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && !view.me.word) {
        // Keep the keyboard open when someone else locks in or reconnects.
        return;
      }
      render();
    },
    onMessage() {},
    destroy() { clearInterval(timer); },
  };
}
