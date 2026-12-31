// Encerramento das sessões em que as questões são informadas só no final.
import { activeSession, subjectOf } from '../store.js';
import { sum, totalsFromCounts } from '../stats.js';
import { bindFinishFooter, finishFooter, finishTitle, paintResult } from './finish-actions.js';
import { esc, hours, perQuestion } from '../format.js';
import { coloredPct, subjectName } from '../ui.js';

const MAX_QUESTIONS = 9999;

/** Campos vazios valem zero, exceto os erros de uma matéria com questões feitas. */
function parseCounts({ n, wrong }) {
  const questions = Number(n);
  if (questions && wrong === '') return null;
  const errors = Number(wrong);
  const valid = [questions, errors].every((v) => Number.isInteger(v) && v >= 0);
  if (!valid || questions > MAX_QUESTIONS || errors > questions) return null;
  return { n: questions, correct: questions - errors };
}

function initialValues(ids, saved, timer) {
  if (timer?.state.typed) return timer.state.typed;
  return Object.fromEntries(
    ids.map((id) => {
      if (!saved) return [id, { n: '', wrong: '' }];
      const { n, correct } = saved.totals[id] ?? { n: 0, correct: 0 };
      return [id, { n: String(n), wrong: String(n - correct) }];
    }),
  );
}

const numberField = (name, value) =>
  `<input type="number" min="0" max="${MAX_QUESTIONS}" step="1" inputmode="numeric"
    name="${name}" value="${esc(value)}">`;

const subjectCard = (id, { n, wrong }) => `
  <section class="card" data-subject="${esc(id)}">
    <div class="subject-head">
      ${subjectName(subjectOf(id))}
      <span class="num muted" data-result></span>
    </div>
    <div class="counts">
      <label class="total">Fiz ${numberField('n', n)} questões</label>
      <label class="total">Errei ${numberField('wrong', wrong)}</label>
    </div>
    <p class="error small" role="alert"></p>
  </section>`;

export default function finishCounts(root, { saved, timer }) {
  const spent = saved ? saved.spent : timer.spent();
  const ids = Object.keys(spent);
  const time = sum(Object.values(spent));
  const typed = initialValues(ids, saved, timer);

  /** Devolve null enquanto algum campo não for válido. */
  function getTotals() {
    const counts = Object.fromEntries(ids.map((id) => [id, parseCounts(typed[id])]));
    return Object.values(counts).includes(null) ? null : totalsFromCounts(counts, spent);
  }

  root.innerHTML = `
    <div class="head">
      <div>
        <h1>${finishTitle(saved)}</h1>
        <p class="muted">
          ${hours(time)} de estudo. Informe quantas questões fez e quantas errou.
        </p>
      </div>
    </div>
    ${ids.map((id) => subjectCard(id, typed[id])).join('')}
    ${finishFooter(saved)}`;

  function paintNumbers() {
    const totals = getTotals();
    paintResult(root, totals);
    for (const card of root.querySelectorAll('[data-subject]')) {
      const { n, wrong } = typed[card.dataset.subject];
      const total = totals?.[card.dataset.subject];
      card.querySelector('[data-result]').innerHTML = total
        ? `${coloredPct(total.correct / total.n)} · ${perQuestion(total.ms / total.n)} por questão`
        : '';
      card.querySelector('.error').textContent =
        Number(wrong) > Number(n) ? 'Os erros não podem passar do total de questões.' : '';
    }
    if (timer) activeSession.save({ ...timer.state, typed });
  }

  root.addEventListener('input', ({ target }) => {
    typed[target.closest('[data-subject]').dataset.subject][target.name] = target.value;
    paintNumbers();
  });
  bindFinishFooter(root, {
    saved,
    timer,
    discardText: `O tempo registrado (${hours(time)}) será perdido.`,
    getResult: () => ({ questions: [], spent, totals: getTotals() }),
  });
  paintNumbers();
  root.querySelector('input').focus();
}
