// Encerramento das sessões ao vivo: marcar as questões erradas ou informar só o total de erros.
import { activeSession, subjectOf } from '../store.js';
import { grade, sum } from '../stats.js';
import { bindFinishFooter, finishFooter, finishTitle, paintResult } from './finish-actions.js';
import { clock, esc, perQuestion, questionCount } from '../format.js';
import { score, subjectName } from '../ui.js';

const MIN_PENDING_MS = 1000;

const noQuestions = `
  <div class="card empty">
    <h2>Nenhuma questão registrada</h2>
    <p class="muted">Volte à sessão ou descarte.</p>
  </div>`;

const totalModeNote = `
  <p class="muted small chart-note">
    Sem saber quais foram erradas, esta sessão não entra no gráfico de acerto ao longo do tempo.
  </p>`;

const pendingOption = (ms) => `
  <label class="pick lone">
    Contar a questão em andamento (${clock(ms)}) como feita<input type="checkbox" id="last">
  </label>`;

export default function finishQuestions(root, { saved, timer }) {
  const recorded = saved ? saved.questions : timer.questions;
  const pendingMs = timer ? timer.current() : 0;
  const pending = timer && { s: timer.state.active, ms: pendingMs, at: timer.elapsed() };

  const wrong = new Set(timer?.state.wrong); // índices das questões erradas
  const typed = {}; // erros digitados por matéria, no modo "Só o total"
  let mode = 'marks';
  let countPending = false;

  if (saved) {
    saved.questions.forEach(({ ok }, i) => {
      if (ok === false) wrong.add(i);
    });
    if (saved.questions.some(({ ok }) => ok == null)) {
      mode = 'total';
      for (const [id, { n, correct }] of Object.entries(saved.totals))
        typed[id] = String(n - correct);
    }
  }

  const questions = () => (countPending ? [...recorded, pending] : recorded);

  /** [matéria, índices das questões dela], na ordem em que apareceram. */
  function groups() {
    const indexes = new Map();
    questions().forEach(({ s }, i) => indexes.set(s, [...(indexes.get(s) ?? []), i]));
    return [...indexes];
  }

  /** Devolve null enquanto os totais digitados não forem válidos. */
  function getResult() {
    if (mode === 'marks') return grade(questions(), { wrong });
    const correctBy = {};
    for (const [id, { length }] of groups()) {
      const errors = typed[id] ?? '';
      if (!/^\d+$/.test(errors) || Number(errors) > length) return null;
      correctBy[id] = length - Number(errors);
    }
    return grade(questions(), { correctBy });
  }

  root.innerHTML = `
    <div class="head">
      <div>
        <h1>${finishTitle(saved)}</h1>
        <p class="muted" id="info"></p>
      </div>
      <div class="segmented">
        <button data-mode="marks">Marcar as erradas</button>
        <button data-mode="total">Só o total</button>
      </div>
    </div>
    ${pendingMs >= MIN_PENDING_MS ? pendingOption(pendingMs) : ''}
    <div id="groups"></div>
    ${finishFooter(saved)}`;
  const $ = (selector) => root.querySelector(selector);
  const modeButtons = root.querySelectorAll('[data-mode]');

  const questionGrid = (indexes) => `
    <p class="muted small">Clique nas questões que você errou.</p>
    <div class="questions">
      ${indexes
        .map(
          (index, i) =>
            `<button class="question" data-index="${index}" aria-pressed="${wrong.has(index)}"
              title="${perQuestion(questions()[index].ms)}">${i + 1}</button>`,
        )
        .join('')}
    </div>`;

  const totalField = (id, count) => `
    <label class="total">
      Errei
      <input type="number" min="0" max="${count}" step="1" inputmode="numeric"
        data-errors="${esc(id)}" value="${esc(typed[id])}">
      de ${count}
    </label>`;

  const groupCard = ([id, indexes]) => `
    <section class="card">
      <div class="subject-head">
        ${subjectName(subjectOf(id))}
        <span class="num muted" data-result="${esc(id)}"></span>
      </div>
      ${mode === 'marks' ? questionGrid(indexes) : totalField(id, indexes.length)}
    </section>`;

  /** Atualiza só os números, para não perder o foco do campo ou botão em uso. */
  function paintNumbers() {
    const totals = getResult()?.totals;
    paintResult(root, totals);
    for (const [id, { length }] of groups()) {
      const output = $(`[data-result="${CSS.escape(id)}"]`);
      output.innerHTML = totals ? score(totals[id]) : questionCount(length);
    }
    if (!timer) return;
    const marked = [...wrong].filter((i) => i < recorded.length);
    activeSession.save({ ...timer.state, wrong: marked });
  }

  function paint() {
    const list = questions();
    const average = list.length && sum(list.map((q) => q.ms)) / list.length;
    $('#info').textContent = list.length
      ? `${questionCount(list.length)} · ${perQuestion(average)} por questão`
      : questionCount(0);
    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', button.dataset.mode === mode);
    }
    $('#groups').innerHTML =
      (list.length ? groups().map(groupCard).join('') : noQuestions) +
      (mode === 'total' ? totalModeNote : '');
    paintNumbers();
  }

  $('#groups').addEventListener('click', ({ target }) => {
    if (!target.dataset.index) return;
    const index = Number(target.dataset.index);
    if (!wrong.delete(index)) wrong.add(index);
    target.setAttribute('aria-pressed', wrong.has(index));
    paintNumbers();
  });
  $('#groups').addEventListener('input', ({ target }) => {
    typed[target.dataset.errors] = target.value;
    paintNumbers();
  });
  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      paint();
    });
  }
  $('#last')?.addEventListener('change', ({ target }) => {
    countPending = target.checked;
    if (!countPending) wrong.delete(recorded.length);
    paint();
  });
  bindFinishFooter(root, {
    saved,
    timer,
    discardText: 'As questões registradas serão perdidas.',
    getResult,
  });
  paint();
}
