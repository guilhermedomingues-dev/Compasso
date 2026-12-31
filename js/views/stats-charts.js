// Gráficos da tela de Estatísticas: transforma os cálculos de stats.js em linhas para charts.js.
import { subjectOf } from '../store.js';
import { MINUTE } from '../dates.js';
import {
  SMALL_SAMPLE,
  byDayPart,
  byElapsed,
  byPosition,
  bySubject,
  trend,
  weekly,
} from '../stats.js';
import { bars, columns, line } from '../charts.js';
import { dateFull, dateShort, hours, integer, pct, perQuestion, questionCount } from '../format.js';
import { hitRate, subjectName, tone } from '../ui.js';

const card = (id, title, description) => `
  <section class="card">
    <header>
      <h2>${title}</h2>
      <p class="muted">${description}</p>
    </header>
    <div id="${id}"></div>
  </section>`;

/** Com uma matéria no filtro, a comparação entre matérias não aparece. */
export const chartCards = (subject) => `
  ${card('c-time', 'Acerto ao longo da sessão', 'Por minutos de estudo desde o início')}
  ${card('c-pace', 'Ritmo ao longo da sessão', 'Tempo médio por questão, por minutos de estudo')}
  ${card('c-position', 'Acerto pela ordem da questão', 'Da primeira à última questão da sessão')}
  ${card('c-day', 'Acerto por horário do dia', 'Quando você rende mais')}
  ${card('c-trend', 'Evolução do acerto', 'Porcentagem em cada sessão')}
  ${card('c-week', 'Questões por semana', 'Semanas começando na segunda-feira')}
  ${subject ? '' : card('c-subject', 'Acerto por matéria', 'Da que mais precisa de atenção para a melhor')}
  ${subject ? '' : card('c-subject-time', 'Tempo por questão, por matéria', 'Da mais lenta para a mais rápida')}`;

export function drawCharts(root, sessions, subject) {
  const chart = (id) => root.querySelector(`#${id}`);
  const elapsed = byElapsed(sessions);

  drawAccuracy(chart('c-time'), elapsed, { heading: 'Minutos', unit: ' min' });
  drawAccuracy(chart('c-position'), byPosition(sessions), { heading: 'Questão nº' });
  drawAccuracy(chart('c-day'), byDayPart(sessions), {
    heading: 'Horário',
    note: 'Madrugada 0h–6h, manhã 6h–12h, tarde 12h–18h, noite 18h–24h.',
  });
  drawPace(chart('c-pace'), elapsed);
  drawTrend(chart('c-trend'), sessions);
  drawWeeks(chart('c-week'), sessions);
  if (subject) return;

  const subjects = Object.entries(bySubject(sessions)).map(([id, total]) => ({
    ...total,
    subject: subjectOf(id),
  }));
  drawSubjects(chart('c-subject'), subjects);
  drawSubjectTimes(chart('c-subject-time'), subjects);
}

function drawAccuracy(el, groups, { heading, unit = '', note }) {
  const rows = groups.map(({ label, rate, graded, correct }) => ({
    label,
    value: rate,
    tone: tone(rate),
    small: graded < SMALL_SAMPLE,
    cells: [label + unit, pct(rate), graded],
    tip: graded
      ? `${label}${unit}\n${pct(rate)} de acerto\n${correct} de ${questionCount(graded)}`
      : `${label}${unit}\nsem questões`,
  }));
  columns(el, rows, {
    max: 1,
    tick: pct,
    head: [heading, 'Acerto', 'Questões'],
    note,
    emptyMessage: 'Disponível para sessões ao vivo com as erradas marcadas.',
  });
}

/** 95000 -> "1:35", para caber sobre a coluna. */
function shortPace(ms) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function drawPace(el, groups) {
  const slowest = Math.max(...groups.map((g) => g.msPer ?? 0));
  // Escala em passos que deixam as três marcas do eixo em valores redondos.
  const scale = slowest > MINUTE ? 2 * MINUTE : MINUTE / 3;
  const rows = groups.map(({ label, msPer, n }) => ({
    label,
    value: msPer,
    small: n < SMALL_SAMPLE,
    short: shortPace(msPer),
    cells: [`${label} min`, perQuestion(msPer), n],
    tip: `${label} min\n${perQuestion(msPer)} por questão\n${questionCount(n)}`,
  }));
  columns(el, rows, {
    max: Math.max(1, Math.ceil(slowest / scale)) * scale,
    tick: (ms) => (ms >= MINUTE ? `${ms / MINUTE}min` : `${ms / 1000}s`),
    head: ['Minutos', 'Por questão', 'Questões'],
    emptyMessage: 'Disponível para sessões registradas ao vivo.',
  });
}

function drawTrend(el, sessions) {
  const rows = trend(sessions).map(({ at, rate, correct, n }) => ({
    label: dateShort(at),
    value: rate,
    tone: tone(rate),
    cells: [dateFull(at), pct(rate), n],
    tip: `${dateFull(at)}\n${pct(rate)} de acerto\n${correct} de ${questionCount(n)}`,
  }));
  line(el, rows, {
    max: 1,
    tick: pct,
    head: ['Sessão', 'Acerto', 'Questões'],
    emptyMessage: 'Aparece a partir da segunda sessão.',
  });
}

function drawWeeks(el, sessions) {
  const rows = weekly(sessions).map(({ at, n, ms }, i, weeks) => ({
    label: dateShort(at),
    value: n,
    color: i === weeks.length - 1 ? 'var(--primary)' : undefined, // semana atual
    cells: [dateShort(at), n, hours(ms)],
    tip: `Semana de ${dateShort(at)}\n${questionCount(n)}\n${hours(ms)}`,
  }));
  columns(el, rows, { tick: integer, head: ['Semana', 'Questões', 'Tempo'] });
}

function drawSubjects(el, subjects) {
  const items = subjects
    .toSorted((a, b) => a.rate - b.rate)
    .map((total) => `<li>${subjectName(total.subject)}${hitRate(total)}</li>`);
  el.innerHTML = `<ul class="skills">${items.join('')}</ul>`;
}

function drawSubjectTimes(el, subjects) {
  const rows = subjects
    .toSorted((a, b) => b.msPer - a.msPer)
    .map(({ subject, rate, msPer, n }) => ({
      label: subject.name,
      value: msPer,
      cells: [subject.name, perQuestion(msPer), n],
      tip: `${subject.name}\n${pct(rate)} de acerto · ${perQuestion(msPer)}\n${questionCount(n)}`,
    }));
  bars(el, rows, { tick: perQuestion, head: ['Matéria', 'Por questão', 'Questões'] });
}
