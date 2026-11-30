// The Over Under question editor: a list of questions, each with a number for an answer and a line to guess against
// (more or less than the line?), plus an optional unit, category and fun fact shown with the answer. The page
// (editor.js) handles the PIN, the Save bar and importing; this fills the rest and hands back { save, remove, canDelete,
// dirty, label }.
import { h, setKids } from '../../common.js';
import { field, row, btn } from '../../editkit.js';

const blankQ = () => ({ q: '', line: '', a: '', unit: '', c: '', fact: '' });
const blank = () => ({ title: '', questions: [blankQ(), blankQ(), blankQ()] });
const num = (v) => Number(String(v ?? '').replace(/[, ]/g, ''));
const filled = (q) => String(q.q).trim() && String(q.a).trim() !== '' && String(q.line).trim() !== '';

/** "Question | line | answer | unit" (or tabs between them), one per line. */
export function parseLines(text) {
  const found = []; const bad = [];
  for (const line of String(text).split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = line.split(/\s*\|\s*|\t+/);
    if (m.length >= 3 && m[0] && Number.isFinite(num(m[1])) && Number.isFinite(num(m[2])) && num(m[1]) !== num(m[2])) found.push({ ...blankQ(), q: m[0], line: m[1], a: m[2], unit: m[3] ?? '' });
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
  const touch = () => { dirty = true; ui.changed(); };

  async function refresh() {
    try { sets = await api.list(); } catch (e) { ui.toast(e.message, 'bad'); }
    render();
  }
  async function open(setId) {
    if (dirty && !confirm('Discard your unsaved changes?')) { render(); return; }
    try {
      const d = await api.get(setId);
      doc = { title: d.title ?? '', questions: (d.questions ?? []).map((q) => ({ ...blankQ(), ...q, line: String(q.line ?? ''), a: String(q.a ?? '') })) };
      id = setId; isNew = false; dirty = false; label = '';
    } catch (e) { ui.toast(e.message, 'bad'); }
    render(); ui.changed();
  }
  function startNew() {
    if (dirty && !confirm('Discard your unsaved changes?')) { render(); return; }
    doc = blank(); id = ''; isNew = true; dirty = false; label = ''; render(); ui.changed();
  }
  function tidy() {
    return {
      title: doc.title.trim(),
      questions: doc.questions.filter(filled).map((q) => {
        const out = { q: q.q.trim(), line: num(q.line), a: num(q.a) };
        for (const k of ['unit', 'c', 'fact']) if (String(q[k] ?? '').trim()) out[k] = String(q[k]).trim();
        return out;
      }),
    };
  }
  async function save() {
    const t = tidy();
    if (!t.questions.length) return { ok: false, text: 'Write at least one question with a line and an answer.' };
    const badOne = t.questions.findIndex((q) => !Number.isFinite(q.a) || !Number.isFinite(q.line) || q.a === q.line);
    if (badOne >= 0) return { ok: false, text: `Question ${badOne + 1}: the line and the answer must be different numbers.` };
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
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

  function questionCard(q, n) {
    return h('div', { class: 'card' },
      h('div', { class: 'row-actions', style: { justifyContent: 'space-between' } }, h('b', {}, `Question ${n + 1}`),
        btn('✕', () => { doc.questions.splice(n, 1); if (!doc.questions.length) doc.questions.push(blankQ()); touch(); render(); }, { small: true, aria: 'Remove this question' })),
      row('Question', field('input', q, 'q', { placeholder: 'How tall is the Eiffel Tower, in feet?', maxLength: 240, autocomplete: 'off' }, touch)),
      row('The line', field('input', q, 'line', { placeholder: '700', inputMode: 'decimal', autocomplete: 'off' }, touch)),
      row('The real answer', field('input', q, 'a', { placeholder: '1083', inputMode: 'decimal', autocomplete: 'off' }, touch)),
      row('Unit (optional)', field('input', q, 'unit', { placeholder: 'feet', maxLength: 30, autocomplete: 'off' }, touch)),
      row('Category (optional)', field('input', q, 'c', { placeholder: 'Places', maxLength: 30, autocomplete: 'off' }, touch)),
      row('Fun fact (optional)', field('input', q, 'fact', { placeholder: 'Shown with the answer', maxLength: 240, autocomplete: 'off' }, touch)));
  }

  function render() {
    const picker = h('select', { 'aria-label': 'Question set', onchange: (e) => { if (e.target.value === '') startNew(); else open(e.target.value); } },
      h('option', { value: '' }, '＋ New question set'), sets.map((x) => h('option', { value: x.id, selected: !isNew && x.id === id }, x.title)));
    const titleInput = field('input', doc, 'title', { maxLength: 80, placeholder: 'e.g. The Smith Family Numbers', autocomplete: 'off' }, touch);
    const pasteBox = h('textarea', { rows: 4, placeholder: 'One per line, question | line | answer | unit:\nHow tall is the Eiffel Tower, in feet? | 700 | 1083 | feet' });
    const pasteOut = h('div', { class: 'tag' });
    setKids(container,
      h('div', { class: 'card' }, row('Question set', picker), row('Title', titleInput)),
      h('div', { class: 'tag' }, 'Each question has a number for an answer and a line: players guess whether the answer is more or less than the line. Keep the line well away from the answer, so a fact that is a little off does not flip it.'),
      doc.questions.map(questionCard),
      h('div', { class: 'row-actions' },
        btn('＋ Add a question', () => { doc.questions.push(blankQ()); touch(); render(); }, { small: true })),
      h('details', { class: 'card' }, h('summary', {}, 'Paste a list'), pasteBox,
        btn('Add these questions', () => {
          const { found, bad } = parseLines(pasteBox.value);
          doc.questions = doc.questions.filter((q) => q.q.trim() || String(q.a).trim()).concat(found);
          if (!doc.questions.length) doc.questions.push(blankQ());
          touch(); render();
          if (bad.length) ui.toast(`Could not read: ${bad.join(' · ')}`, 'bad');
        }, { small: true }), pasteOut));
  }

  refresh();
  return { save, remove, canDelete: () => !isNew, dirty: () => dirty, label: () => label || (isNew ? 'New set' : `Editing ${doc.title || id}`) };
}
