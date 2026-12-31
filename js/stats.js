// Cálculos puros sobre as sessões salvas:
// { id, startedAt, endedAt, activeMs, questions: [{ s, ms, at, ok }], totals: { [s]: { n, correct, ms } } }
// `s` é a matéria; `at`, o tempo ativo ao concluir; `ok` é null se só o total de acertos é conhecido.
// Sessões informadas só no final têm `questions` vazio e `spent: { [s]: ms }`.
import { MINUTE, dayKey, startOfWeek, weekdayIndex } from './dates.js';

/** Com menos questões que isso, a porcentagem diz pouco. */
export const SMALL_SAMPLE = 10;

export const sum = (values) => values.reduce((total, value) => total + value, 0);
const ratio = (part, whole) => (whole ? part / whole : null);

/** Aplica o gabarito: `wrong` (Set de índices) OU `correctBy` ({ matéria: acertos }). */
export function grade(questions, { wrong, correctBy }) {
  const graded = questions.map(({ s, ms, at }, i) => ({
    s,
    ms,
    at,
    ok: correctBy ? null : !wrong.has(i),
  }));
  const totals = {};
  for (const { s, ms, ok } of graded) {
    totals[s] ??= { n: 0, correct: correctBy?.[s] ?? 0, ms: 0 };
    totals[s].n++;
    totals[s].ms += ms;
    if (ok) totals[s].correct++;
  }
  return { questions: graded, totals };
}

/**
 * Totais quando só as quantidades são conhecidas. `counts`: { s: { n, correct } }, `spent`: { s: ms }.
 * Se alguma matéria com questões ficou sem tempo (não houve troca durante a sessão),
 * o tempo total é dividido na proporção das questões.
 */
export function totalsFromCounts(counts, spent) {
  const used = Object.entries(counts).filter(([, { n }]) => n);
  const measured = used.every(([s]) => spent[s] > 0);
  const time = sum(Object.values(spent));
  const questions = sum(used.map(([, { n }]) => n));
  return Object.fromEntries(
    used.map(([s, { n, correct }]) => [
      s,
      { n, correct, ms: measured ? spent[s] : Math.round((time * n) / questions) },
    ]),
  );
}

/** Recorta por matéria e período, em ordem de data. `pos` é a posição na sessão inteira. */
export function filter(sessions, { subject = '', since = 0 } = {}) {
  return sessions
    .filter((x) => x.startedAt >= since && (!subject || x.totals[subject]))
    .map((x) => ({
      ...x,
      questions: x.questions
        .map((q, i) => ({ ...q, pos: i + 1 }))
        .filter((q) => !subject || q.s === subject),
      totals: subject ? { [subject]: x.totals[subject] } : x.totals,
    }))
    .sort((a, b) => a.startedAt - b.startedAt);
}

/** Soma de vários { n, correct, ms }. */
function addTotals(parts) {
  const n = sum(parts.map((p) => p.n));
  const correct = sum(parts.map((p) => p.correct));
  const ms = sum(parts.map((p) => p.ms));
  return { n, correct, ms, rate: ratio(correct, n), msPer: ratio(ms, n) };
}

export const sessionTotal = (session) => addTotals(Object.values(session.totals));

/** `rate` é o acerto sobre todas as questões; `avgRate`, a média das porcentagens das sessões. */
function summarize(totals) {
  const rates = totals.filter((t) => t.n).map((t) => t.correct / t.n);
  return {
    ...addTotals(totals),
    sessions: rates.length,
    avgRate: ratio(sum(rates), rates.length),
  };
}

export const overview = (sessions) => summarize(sessions.map(sessionTotal));

export function bySubject(sessions) {
  const ids = new Set(sessions.flatMap((x) => Object.keys(x.totals)));
  return Object.fromEntries(
    [...ids].map((id) => {
      const studied = sessions.filter((x) => x.totals[id]);
      const last = Math.max(...studied.map((x) => x.startedAt));
      return [id, { ...summarize(studied.map((x) => x.totals[id])), last }];
    }),
  );
}

/** Distribui as questões em faixas; as que passam da última ficam nela. */
function group(sessions, labels, indexOf) {
  const rows = labels.map((label) => ({ label, n: 0, ms: 0, graded: 0, correct: 0 }));
  for (const session of sessions) {
    for (const question of session.questions) {
      const row = rows[Math.min(indexOf(question, session), rows.length - 1)];
      row.n++;
      row.ms += question.ms;
      if (question.ok != null) row.graded++;
      if (question.ok) row.correct++;
    }
  }
  return rows.map((row) => ({
    ...row,
    rate: ratio(row.correct, row.graded),
    msPer: ratio(row.ms, row.n),
  }));
}

const trimEnd = (rows) => rows.slice(0, rows.findLastIndex((row) => row.n) + 1);

/** Faixas de 15 min de tempo ativo desde o início da sessão. */
export function byElapsed(sessions) {
  const labels = ['0–15', '15–30', '30–45', '45–60', '60–75', '75–90', '90–105', '105+'];
  // Uma questão concluída no minuto 15 exato ainda pertence à primeira faixa.
  const indexOf = (q) => Math.floor(Math.max(0, q.at - 1) / (15 * MINUTE));
  return trimEnd(group(sessions, labels, indexOf));
}

/** Faixas de 10 questões, pela posição na sessão. */
export function byPosition(sessions) {
  const labels = ['1–10', '11–20', '21–30', '31–40', '41–50', '51–60', '61–70', '71–80', '81+'];
  return trimEnd(group(sessions, labels, (q) => Math.floor((q.pos - 1) / 10)));
}

export function byDayPart(sessions) {
  const labels = ['Madrugada', 'Manhã', 'Tarde', 'Noite'];
  const hourOf = (q, session) => new Date(session.startedAt + q.at).getHours();
  return group(sessions, labels, (q, session) => Math.floor(hourOf(q, session) / 6));
}

export function rightVsWrong(sessions) {
  const questions = sessions.flatMap((x) => x.questions);
  const average = (ok) => {
    const times = questions.filter((q) => q.ok === ok).map((q) => q.ms);
    return { n: times.length, msPer: ratio(sum(times), times.length) };
  };
  return { right: average(true), wrong: average(false) };
}

export const trend = (sessions) =>
  sessions.map((x) => ({ at: x.startedAt, ...sessionTotal(x) })).filter((point) => point.n);

/** Questões por semana, incluindo semanas vazias, até a semana atual. */
export function weekly(sessions, now = Date.now(), max = 12) {
  const weeks = new Map();
  for (const session of sessions) {
    const at = startOfWeek(session.startedAt);
    weeks.set(at, [...(weeks.get(at) ?? []), sessionTotal(session)]);
  }
  const first = Math.min(...weeks.keys());
  const rows = [];
  const date = new Date(startOfWeek(now));
  while (date.getTime() >= first && rows.length < max) {
    const at = date.getTime();
    const { n, ms } = addTotals(weeks.get(at) ?? []);
    rows.unshift({ at, n, ms });
    date.setDate(date.getDate() - 7);
  }
  return rows;
}

/** Tempo por dia nos últimos 12 meses. `level` vai de 0 a 4, relativo ao dia de mais estudo. */
export function yearByDay(sessions, now = Date.now()) {
  const studied = new Map();
  for (const session of sessions) {
    const key = dayKey(session.startedAt);
    studied.set(key, (studied.get(key) ?? 0) + sessionTotal(session).ms);
  }

  const today = new Date(now);
  const months = Array.from({ length: 12 }, (_, i) => {
    const first = new Date(today.getFullYear(), today.getMonth() - 11 + i, 1);
    const days = [];
    for (const d = new Date(first); d.getMonth() === first.getMonth(); d.setDate(d.getDate() + 1)) {
      days.push({ at: d.getTime(), ms: studied.get(dayKey(d)) ?? 0, future: d > today });
    }
    return { at: first.getTime(), offset: weekdayIndex(first), days };
  });

  const days = months.flatMap((month) => month.days);
  const longest = Math.max(1, ...days.map((day) => day.ms));
  for (const day of days) day.level = Math.ceil((day.ms / longest) * 4);
  return { months, active: days.filter((day) => day.ms).length };
}

/** Compara a primeira faixa com a última que tenha amostra suficiente. */
export function fatigue(rows) {
  const reliable = rows.filter((row) => row.graded >= SMALL_SAMPLE);
  if (reliable.length < 2 || reliable[0] !== rows[0]) return null;
  const from = reliable[0];
  const to = reliable.at(-1);
  return { from, to, delta: to.rate - from.rate };
}
