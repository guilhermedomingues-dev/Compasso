import { go } from '../router.js';
import { data, activeSession, subjectOf } from '../store.js';
import { overview, bySubject } from '../stats.js';
import { Timer } from '../timer.js';
import { currentStreak, streakCards } from './streak.js';
import { enter, countUp } from '../motion.js';
import {
  ago,
  clock,
  esc,
  hours,
  integer,
  pct,
  perQuestion,
  plural,
  questionCount,
} from '../format.js';
import { coloredPct, confirmBox, dot, hitRate, metricItems, subjectName } from '../ui.js';

const MODE_KEY = 'compasso:modo';

function metricsOf(total) {
  const streak = currentStreak();
  return [
    {
      label: 'Acerto',
      value: total.rate,
      format: pct,
      note: plural(total.correct, 'certa', 'certas'),
    },
    {
      label: 'Tempo em questões',
      value: total.ms,
      format: hours,
      note: plural(total.sessions, 'sessão', 'sessões'),
    },
    streak && {
      label: 'Sequência',
      value: streak.current,
      format: integer,
      note: streak.current === 1 ? 'dia seguido' : 'dias seguidos',
    },
    { label: 'Questões feitas', value: total.n, format: integer, note: 'em todo o período' },
    { label: 'Tempo por questão', value: total.msPer, format: perQuestion, note: 'em média' },
  ].filter(Boolean);
}

const openSessionBanner = (progress) => `
  <div class="banner">
    <span><b>Sessão em andamento</b> <span class="muted">· ${progress}</span></span>
    <span>
      <button class="link quiet" id="drop">Descartar</button>
      <button class="btn primary" id="back">Retomar</button>
    </span>
  </div>`;

const startButton = (blocked) => `
  <button class="btn primary big" id="start"
    ${blocked ? 'disabled title="Encerre ou descarte a sessão em andamento"' : ''}>
    Iniciar sessão de estudos
  </button>`;

const noSubjects = `
  <div class="card empty">
    <h2>Cadastre suas matérias</h2>
    <p class="muted">Antes da primeira sessão, diga o que você estuda.</p>
    <a class="btn primary" href="#/ajustes">Ir para Ajustes</a>
  </div>`;

// No celular a tabela vira blocos (display: block), o que apaga a semântica: daí os `role`.
function subjectRow(subject, total) {
  return `
    <tr role="row">
      <td role="cell" class="wide">${subjectName(subject)}</td>
      <td role="cell" class="wide">
        ${total ? hitRate(total) : '<span class="muted">Nenhuma questão ainda</span>'}
      </td>
      <td role="cell" class="right" data-label="Média por sessão">${coloredPct(total?.avgRate)}</td>
      <td role="cell" class="right" data-label="Tempo por questão">${perQuestion(total?.msPer)}</td>
      <td role="cell" class="right muted" data-label="Último estudo">${total ? ago(total.last) : '–'}</td>
    </tr>`;
}

const subjectTable = (subjects, totals) => `
  <section class="card">
    <header class="card-title"><h2>Por matéria</h2></header>
    <table class="stack" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader">Matéria</th>
          <th role="columnheader" title="Total de acertos ÷ total de questões">Acerto</th>
          <th role="columnheader" class="right" title="Média das porcentagens de cada sessão">Média por sessão</th>
          <th role="columnheader" class="right">Tempo por questão</th>
          <th role="columnheader" class="right">Último estudo</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        ${subjects.map((subject) => subjectRow(subject, totals[subject.id])).join('')}
      </tbody>
    </table>
  </section>`;

const subjectOption = (subject) => `
  <label class="pick">
    ${dot(subject)}${esc(subject.name)}
    <input type="checkbox" name="subject" value="${esc(subject.id)}">
  </label>`;

const newSessionDialog = (subjects) => `
  <dialog id="new">
    <form method="dialog">
      <h2>O que você vai estudar?</h2>
      <p class="muted">Escolha uma ou mais matérias. O cronômetro começa em seguida.</p>
      <div class="picks">${subjects.map(subjectOption).join('')}</div>
      <h3>Como quer registrar as questões?</h3>
      <div class="picks modes">
        <label class="pick">
          <span>Ao vivo<small class="muted">Aperte espaço a cada questão. Gera todas as estatísticas.</small></span>
          <input type="radio" name="mode" value="live">
        </label>
        <label class="pick">
          <span>Só no final<small class="muted">O cronômetro corre e, ao encerrar, você informa quantas fez e quantas errou.</small></span>
          <input type="radio" name="mode" value="final">
        </label>
      </div>
      <div class="actions">
        <button class="btn" value="no">Cancelar</button>
        <button class="btn primary" value="yes" id="ok" disabled>Começar</button>
      </div>
    </form>
  </dialog>`;

function bindNewSession(root) {
  const dialog = root.querySelector('#new');
  const { mode } = dialog.querySelector('form').elements;
  const picked = []; // na ordem do clique: a primeira escolhida começa ativa
  mode.value = localStorage.getItem(MODE_KEY) ?? 'live';

  dialog.addEventListener('change', ({ target }) => {
    if (target.name !== 'subject') return;
    if (target.checked) picked.push(target.value);
    else picked.splice(picked.indexOf(target.value), 1);
    root.querySelector('#ok').disabled = !picked.length;
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'yes') return;
    localStorage.setItem(MODE_KEY, mode.value);
    activeSession.save(Timer.start(picked, { final: mode.value === 'final' }).state);
    go('sessao');
  });
  root.querySelector('#start').addEventListener('click', () => {
    dialog.returnValue = '';
    dialog.showModal();
  });
}

function bindOpenSession(root, state, progress) {
  root.querySelector('#back').addEventListener('click', () => {
    go(state.finishing ? 'encerrar' : 'sessao');
  });
  root.querySelector('#drop').addEventListener('click', async () => {
    const names = state.subjects.map((id) => subjectOf(id).name).join(', ');
    const confirmed = await confirmBox({
      title: 'Descartar esta sessão?',
      text: `Você perde o que foi registrado (${progress}) em ${names}.`,
      ok: 'Descartar',
      danger: true,
    });
    if (!confirmed) return;
    activeSession.clear();
    go('');
  });
}

export default function home(root) {
  const subjects = data.subjects.filter((s) => !s.archived);
  const hasSessions = data.sessions.length > 0;
  const metrics = metricsOf(overview(data.sessions));
  const totals = bySubject(data.sessions);
  const listed = data.subjects.filter((s) => !s.archived || totals[s.id]);

  const open = activeSession.load();
  const progress =
    open &&
    (open.final
      ? `${clock(Timer.restore(open).elapsed())} de estudo`
      : questionCount(open.questions.length));

  root.innerHTML = `
    ${open ? openSessionBanner(progress) : ''}
    <div class="head">
      <div>
        <h1>Início</h1>
        <p class="muted">${hasSessions ? 'Seu desempenho em todas as sessões.' : 'Vamos começar?'}</p>
      </div>
      ${subjects.length ? startButton(open) : ''}
    </div>
    ${subjects.length ? '' : noSubjects}
    ${hasSessions ? `<dl class="strip" tabindex="0" aria-label="Resumo">${metricItems(metrics)}</dl>` : ''}
    ${subjects.length ? streakCards() : ''}
    ${listed.length ? subjectTable(listed, totals) : ''}
    ${subjects.length ? newSessionDialog(subjects) : ''}`;

  if (subjects.length) bindNewSession(root);
  if (open) bindOpenSession(root, open, progress);

  const entering = enter(root);
  return entering && hasSessions ? countUp(root, metrics) : undefined;
}
