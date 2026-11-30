// The No-Brainer question editor: questions in three groups by level (Gimme, Should-Know, Brain-Bender), each with the
// right answer, one to three wrong ones, a category and an optional "did you know". The page (editor.js) handles the PIN,
// the Save bar and importing; this fills the rest and hands back { save, remove, canDelete, dirty, label }.
import { h, setKids } from '../../common.js';
import { field, row, btn, accordionGroup, slug } from '../../editkit.js';

const LEVELS = [
  { level: 1, name: 'Gimmes', sub: 'Everybody knows these. A miss costs 3 brain cells.', color: '#ff4fa3' },
  { level: 2, name: 'Should-Knows', sub: 'You really should know these. A miss costs 2.', color: '#22d3ee' },
  { level: 3, name: 'Brain-Benders', sub: 'Honestly tough. A miss costs only 1.', color: '#facc15' },
];
const blankQ = (level) => ({ level, cat: '', q: '', a: '', w1: '', w2: '', w3: '', fact: '' });
const blank = () => ({ title: '', about: '', questions: [blankQ(1), blankQ(2), blankQ(3)] });
// The editor's rows are laid out for Family Feud (answer, points, buttons); these have one wide field and at most a remove button.
const ROW = { gridTemplateColumns: '26px minmax(0, 1fr)' };
const ROW_X = { gridTemplateColumns: '26px minmax(0, 1fr) 44px' };
const filled = (q) => q.q.trim() && q.a.trim() && [q.w1, q.w2, q.w3].some((w) => w.trim());

/** "Question | Right answer | wrong; wrong; wrong | Category" (the category is optional), one per line. */
export function parseLines(text, level) {
  const found = []; const bad = [];
  for (const line of String(text).split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = line.split(/\s*\|\s*|\t+/);
    const wrong = (m[2] ?? '').split(';').map((x) => x.trim()).filter(Boolean);
    if (m[0] && m[1] && wrong.length) found.push({ ...blankQ(level), q: m[0], a: m[1], w1: wrong[0] ?? '', w2: wrong[1] ?? '', w3: wrong[2] ?? '', cat: m[3] ?? '' });
    else bad.push(line);
  }
  return { found, bad };
}

export function mount(container, api, ui) {
  let sets = [];
  let id = '';
  let isNew = true;
  let doc = blank();
  let dirty = false;
  let label = '';
  let openKey = 'l1';
  const touch = () => { dirty = true; ui.changed(); };

  const fromSet = (s) => ({
    title: s.title ?? '', about: s.about ?? '',
    questions: (s.questions ?? []).map((q) => ({ level: [1, 2, 3].includes(q.level) ? q.level : 2, cat: q.cat ?? '', q: q.q ?? '', a: q.a ?? '', w1: q.wrong?.[0] ?? '', w2: q.wrong?.[1] ?? '', w3: q.wrong?.[2] ?? '', fact: q.fact ?? '' })),
  });

  async function refresh() {
    try { sets = await api.list(); } catch (e) { ui.toast(e.message, 'bad'); }
    render();
  }
  async function open(setId) {
    if (dirty && !confirm('Discard your unsaved changes?')) { render(); return; }
    try { doc = fromSet(await api.get(setId)); id = setId; isNew = false; dirty = false; openKey = 'l1'; label = ''; } catch (e) { ui.toast(e.message, 'bad'); }
    render(); ui.changed();
  }
  function startNew() {
    if (dirty && !confirm('Discard your unsaved changes?')) { render(); return; }
    doc = blank(); id = ''; isNew = true; dirty = false; openKey = 'l1'; label = ''; render(); ui.changed();
  }
  /** What gets saved: empty rows are dropped. */
  function tidy() {
    const out = { title: doc.title.trim(), questions: doc.questions.filter(filled).map((q) => {
      const item = { level: q.level, cat: q.cat.trim() || 'Everyday', q: q.q.trim(), a: q.a.trim(), wrong: [q.w1, q.w2, q.w3].map((w) => w.trim()).filter(Boolean) };
      if (q.fact.trim()) item.fact = q.fact.trim();
      return item;
    }) };
    if (doc.about.trim()) out.about = doc.about.trim();
    return out;
  }
  async function save() {
    const t = tidy();
    if (!t.questions.length) return { ok: false, text: 'Write at least one question, with its right answer and a wrong one.' };
    const sid = isNew ? slug(id || doc.title) : id;
    if (!sid) return { ok: false, text: 'Give the set a title first.' };
    await api.put(sid, t);
    id = sid; isNew = false; dirty = false; label = `Saved “${doc.title}”`;
    sets = await api.list();
    render();
    return { ok: true, text: `Saved “${doc.title}”.` };
  }
  async function remove() {
    if (isNew || !confirm(`Delete “${doc.title}”? This cannot be undone.`)) return null;
    await api.del(id);
    doc = blank(); id = ''; isNew = true; dirty = false; label = '';
    sets = await api.list(); render();
    return { ok: true, text: 'Deleted.' };
  }

  function levelAcc(group, L) {
    let item;
    const mine = () => doc.questions.filter((q) => q.level === L.level);
    const summary = () => ({ title: L.name, meta: `${mine().filter(filled).length} questions`, ok: true });
    const after = () => item?.update(summary());
    const list = h('div', { class: 'answers' });
    const draw = () => {
      list.replaceChildren(...mine().map((q, n) => h('div', { class: 'ans-item' },
        h('div', { class: 'ans', style: ROW_X },
          h('div', { class: 'rank' }, String(n + 1)),
          field('input', q, 'q', { placeholder: 'Question', maxLength: 240, autocomplete: 'off' }, () => { touch(); after(); }),
          btn('✕', () => { doc.questions.splice(doc.questions.indexOf(q), 1); touch(); draw(); after(); }, { small: true, aria: 'Remove this question' })),
        h('div', { class: 'ans', style: ROW }, h('div', { class: 'rank' }, '✓'), field('input', q, 'a', { placeholder: 'Right answer', maxLength: 120, autocomplete: 'off' }, () => { touch(); after(); })),
        ['w1', 'w2', 'w3'].map((k, i) => h('div', { class: 'ans', style: ROW }, h('div', { class: 'rank' }, '✗'), field('input', q, k, { placeholder: i ? 'Another wrong answer (optional)' : 'Wrong answer', maxLength: 120, autocomplete: 'off' }, () => { touch(); after(); }))),
        h('div', { class: 'ans', style: ROW }, h('div', { class: 'rank' }, '#'), field('input', q, 'cat', { placeholder: 'Category, e.g. Kitchen', maxLength: 30, autocomplete: 'off' }, touch)),
        h('div', { class: 'ans', style: ROW }, h('div', { class: 'rank' }, 'i'), field('input', q, 'fact', { placeholder: 'Did you know? (optional, shown with the answer)', maxLength: 200, autocomplete: 'off' }, touch)))));
    };
    const pasteBox = h('textarea', { rows: 4, placeholder: 'One per line: question | right answer | wrong; wrong; wrong | category\nIs a penguin a bird? | Yes | No, a mammal; No, a fish | Nature' });
    const pasteOut = h('div', { class: 'tag' });
    const paste = h('div', { class: 'paste hidden' }, pasteBox,
      btn('Add these questions', () => {
        const { found, bad } = parseLines(pasteBox.value, L.level);
        doc.questions = doc.questions.filter((q) => q.level !== L.level || q.q.trim() || q.a.trim()).concat(found);
        pasteOut.textContent = bad.length ? `Could not read: ${bad.join(' · ')}` : `Added ${found.length}.`;
        if (!bad.length) pasteBox.value = '';
        touch(); draw(); after();
      }, { small: true }), pasteOut);
    const body = h('div', { style: { display: 'contents' } },
      h('div', { class: 'tag' }, L.sub),
      list,
      h('div', { class: 'row-actions' },
        btn('＋ Add a question', () => { doc.questions.push(blankQ(L.level)); touch(); draw(); after(); }, { small: true }),
        btn('Paste a list', () => paste.classList.toggle('hidden'), { small: true })),
      paste);
    item = group.add({ badge: h('span', { style: { display: 'inline-block', width: '14px', height: '14px', borderRadius: '4px', background: L.color } }), ...summary(), body, open: `l${L.level}` === openKey, onToggle: (on) => { if (on) openKey = `l${L.level}`; } });
    draw();
    return item.el;
  }

  function render() {
    const group = accordionGroup();
    const picker = h('select', { 'aria-label': 'Question set', onchange: (e) => { if (e.target.value === '') startNew(); else open(e.target.value); } },
      h('option', { value: '' }, '＋ New question set'), sets.map((x) => h('option', { value: x.id, selected: !isNew && x.id === id }, x.title)));
    const setCard = h('div', { class: 'card' }, row('Question set', picker),
      row('Title', field('input', doc, 'title', { maxLength: 80, placeholder: 'e.g. Things the Smiths Should Know', autocomplete: 'off' }, touch)),
      row('About', field('input', doc, 'about', { maxLength: 200, placeholder: 'A line about the set (optional)', autocomplete: 'off' }, touch)));
    setKids(container, setCard,
      h('div', { class: 'tag' }, 'Every question has one right answer and up to three wrong ones; the game shuffles them. Easy questions cost more to miss, so put the ones everybody knows under Gimmes.'),
      LEVELS.map((L) => levelAcc(group, L)));
  }

  refresh();
  return { save, remove, canDelete: () => !isNew, dirty: () => dirty, label: () => label || (isNew ? 'New set' : `Editing ${doc.title || id}`) };
}
