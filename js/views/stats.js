import { go } from '../router.js';
import { data, deleteSession, subjectOf } from '../store.js';
import { DAY } from '../dates.js';
import {
  byElapsed,
  fatigue,
  filter,
  overview,
  rightVsWrong,
  sessionTotal,
  sum,
  yearByDay,
} from '../stats.js';
import { chartCards, drawCharts } from './stats-charts.js';
import { enter, countUp } from '../motion.js';
import {
  dateFull,
  dateShort,
  esc,
  hours,
  integer,
  pct,
  perQuestion,
  plural,
  questionCount,
} from '../format.js';
import { coloredPct, confirmBox, metricItems, subjectName, toast } from '../ui.js';

const PERIODS = [
  { days: 0, label: 'Tudo', title: 'Todo o período' },
  { days: 7, label: '7 dias', title: 'Últimos 7 dias' },
  { days: 30, label: '30 dias', title: 'Últimos 30 dias' },
  { days: 90, label: '90 dias', title: 'Últimos 90 dias' },
];
const HISTORY_PAGE = 15;
const STABLE_POINTS = 3; // variação, em pontos percentuais, abaixo da qual o acerto é estável
const RESIZE_DELAY_MS = 150;

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

// Filtros mantidos ao trocar de tela.
let subject = '';
let days = 0;

const noSessions = `
  <div class="head"><h1>Estatísticas</h1></div>
  <div class="card empty">
    <h2>Ainda não há sessões</h2>
    <p class="muted">Conclua a primeira sessão para ver seu desempenho aqui.</p>
    <a class="btn primary" href="#/">Ir para o Início</a>
  </div>`;

const noResults = `
  <div class="card empty">
    <h2>Nada neste filtro</h2>
    <p class="muted">Escolha outra matéria ou período.</p>
  </div>`;

function metricsOf(sessions) {
  const total = overview(sessions);
  const { right, wrong } = rightVsWrong(sessions);
  return [
    {
      label: '% de acerto',
      value: total.rate,
      format: pct,
      hint: 'Total de acertos ÷ total de questões',
    },
    {
      label: 'Média por sessão',
      value: total.avgRate,
      format: pct,
      hint: 'Média das porcentagens de cada sessão',
    },
    { label: 'Tempo por questão', value: total.msPer, format: perQuestion },
    { label: 'Questões', value: total.n, format: integer },
    { label: 'Tempo nas certas', value: right.msPer, format: perQuestion },
    { label: 'Tempo nas erradas', value: wrong.msPer, format: perQuestion },
    { label: 'Sessões', value: total.sessions, format: integer },
    { label: 'Tempo em questões', value: total.ms, format: hours },
  ];
}

const header = (subjects) => `
  <div class="head stats-head">
    <h1>Estatísticas</h1>
    <div class="filters">
      <select id="subject" aria-label="Matéria">
        <option value="">Todas as matérias</option>
        ${subjects
          .map(
            ({ id, name }) =>
              `<option value="${esc(id)}" ${id === subject ? 'selected' : ''}>${esc(name)}</option>`,
          )
          .join('')}
      </select>
      <div class="segmented" role="group" aria-label="Período">
        ${PERIODS.map(
          (period) =>
            `<button data-days="${period.days}" aria-pressed="${period.days === days}" title="${period.title}">${period.label}</button>`,
        ).join('')}
      </div>
    </div>
  </div>`;

function insight(sessions) {
  const change = fatigue(byElapsed(sessions));
  if (!change) return '';
  const { from, to, delta } = change;
  const verb = delta < 0 ? 'cai' : 'sobe';
  const result =
    Math.round(Math.abs(delta) * 100) < STABLE_POINTS
      ? `se mantém estável, em torno de <b>${coloredPct(to.rate)}</b>`
      : `${verb} de <b>${coloredPct(from.rate)}</b> para <b>${coloredPct(to.rate)}</b>`;
  return `
    <section class="card insight">
      Do início (${from.label} min) até ${to.label} min de sessão, seu acerto ${result}.
    </section>`;
}

function calendarMonth({ at, offset, days: monthDays }) {
  const name = monthName.format(at);
  const active = monthDays.filter((day) => day.ms);
  const total = hours(sum(active.map((day) => day.ms)));
  const cells = monthDays.map(({ at: day, ms, future, level }, i) => {
    const position = i === 0 ? `style="grid-column:${offset + 1}"` : '';
    const title = `${dateShort(day)}: ${ms ? hours(ms) : 'sem estudo'}`;
    return `<i class="${future ? 'future' : `level-${level}`}" ${position} title="${title}"></i>`;
  });
  return `
    <div>
      <h3>${name}</h3>
      <div class="month" role="img" aria-label="${name}: ${plural(active.length, 'dia', 'dias')}, ${total}">
        ${cells.join('')}
      </div>
    </div>`;
}

/** Segue o filtro de matéria, mas não o de período: mostra sempre 12 meses. */
function calendar() {
  const { months, active } = yearByDay(filter(data.sessions, { subject }));
  return `
    <section class="card span-12">
      <header>
        <h2>Calendário de estudos</h2>
        <p class="muted">Últimos 12 meses: ${plural(active, 'dia com estudo', 'dias com estudo')}</p>
      </header>
      <div class="year">${months.map(calendarMonth).join('')}</div>
      <div class="scale small muted" aria-hidden="true">
        <span>Menos</span>
        ${[0, 1, 2, 3, 4].map((level) => `<i class="level-${level}"></i>`).join('')}
        <span>Mais</span>
      </div>
    </section>`;
}

const historySection = `
  <section class="card">
    <header><h2>Histórico</h2></header>
    <table class="stack">
      <thead>
        <tr>
          <th>Data</th>
          <th>Matérias</th>
          <th class="right">Questões</th>
          <th class="right">Acerto</th>
          <th class="right">Por questão</th>
          <th></th>
        </tr>
      </thead>
      <tbody id="hist"></tbody>
    </table>
    <div class="row"><button class="btn" id="more">Mostrar mais</button></div>
  </section>`;

function historyRow(session) {
  const total = sessionTotal(session);
  const subjects = Object.keys(session.totals).map((id) => subjectName(subjectOf(id)));
  return `
    <tr>
      <td class="wide num">${dateFull(session.startedAt)}</td>
      <td class="wide">${subjects.join('')}</td>
      <td class="right" data-label="Questões">${total.n}</td>
      <td class="right" data-label="Acerto"><b>${coloredPct(total.rate)}</b></td>
      <td class="right" data-label="Por questão">${perQuestion(total.msPer)}</td>
      <td class="right wide session-actions">
        <button class="link" data-edit="${esc(session.id)}">Corrigir</button>
        <button class="link quiet" data-delete="${esc(session.id)}">Excluir</button>
      </td>
    </tr>`;
}

/** Devolve true se a sessão foi excluída. */
async function confirmDelete(id) {
  const session = data.sessions.find((s) => s.id === id);
  const confirmed = await confirmBox({
    title: 'Excluir esta sessão?',
    text: `Sessão de ${dateFull(session.startedAt)}, com ${questionCount(sessionTotal(session).n)}. Não dá para desfazer.`,
    ok: 'Excluir',
    danger: true,
  });
  if (!confirmed) return false;
  deleteSession(id);
  toast('Sessão excluída.');
  return true;
}

export default function stats(root) {
  if (!data.sessions.length) {
    root.innerHTML = noSessions;
    return;
  }
  const studied = data.subjects.filter((s) => data.sessions.some((x) => x.totals[s.id]));
  if (!studied.some((s) => s.id === subject)) subject = '';
  const $ = (selector) => root.querySelector(selector);
  let sessions = [];
  let shown = HISTORY_PAGE;
  let stopCountUp = () => {};

  function paintHistory() {
    $('#hist').innerHTML = sessions.toReversed().slice(0, shown).map(historyRow).join('');
    $('#more').hidden = sessions.length <= shown;
  }

  function paint() {
    stopCountUp();
    sessions = filter(data.sessions, { subject, since: days ? Date.now() - days * DAY : 0 });
    const metrics = metricsOf(sessions);
    root.innerHTML =
      header(studied) +
      (sessions.length
        ? `<dl class="strip rows">${metricItems(metrics)}</dl>
          ${insight(sessions)}
          <div class="cols">${chartCards(subject)}${calendar()}</div>
          ${historySection}`
        : noResults);

    const entering = enter(root);
    if (!sessions.length) return;
    drawCharts(root, sessions, subject);
    paintHistory();
    if (entering) stopCountUp = countUp(root, metrics);
  }

  root.addEventListener('change', ({ target }) => {
    if (target.id !== 'subject') return;
    subject = target.value;
    shown = HISTORY_PAGE;
    paint();
  });
  root.addEventListener('click', async ({ target }) => {
    const { days: period, edit, delete: deleted } = target.dataset;
    if (period) {
      days = Number(period);
      shown = HISTORY_PAGE;
      paint();
      $(`[data-days="${period}"]`).focus();
    } else if (target.id === 'more') {
      shown += HISTORY_PAGE;
      paintHistory();
    } else if (edit) {
      go(`corrigir/${edit}`);
    } else if (deleted && (await confirmDelete(deleted))) {
      if (data.sessions.length) paint();
      else go('estatisticas');
    }
  });

  // Os gráficos são desenhados na largura do card: refaz quando ela muda.
  let width = root.clientWidth;
  let resizeTimer;
  function redrawCharts() {
    if (root.clientWidth === width || !sessions.length) return;
    width = root.clientWidth;
    root.classList.remove('enter');
    drawCharts(root, sessions, subject);
  }
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redrawCharts, RESIZE_DELAY_MS);
  }
  window.addEventListener('resize', onResize);

  paint();
  return () => {
    window.removeEventListener('resize', onResize);
    clearTimeout(resizeTimer);
    stopCountUp();
  };
}
