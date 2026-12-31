// Cálculos puros sobre as sessões salvas.
// Sessão: { id, startedAt, endedAt, activeMs, questions: [{ s, ms, at, ok }], totals: { [s]: { n, correct, ms } } }
// Informada só no final: `questions` vazio e `spent: { [s]: ms }`.

export const SMALL_SAMPLE = 10;
const MIN = 60 * 1000;

/** Totais por matéria. `correctBy` traz os acertos digitados quando não há marcação individual. */
export function totalsOf(questions, correctBy) {
  const t = {};
  for (const q of questions) {
    const x = (t[q.s] ??= { n: 0, correct: 0, ms: 0 });
    x.n++; x.ms += q.ms;
    if (q.ok) x.correct++;
  }
  if (correctBy) for (const s in t) t[s].correct = correctBy[s] ?? 0;
  return t;
}

/** Aplica o gabarito: `wrong` (Set de índices) OU `correctBy` ({ matéria: acertos }). */
export function grade(questions, { wrong, correctBy }) {
  const qs = questions.map((q, i) => ({ s: q.s, ms: q.ms, at: q.at, ok: correctBy ? null : !wrong.has(i) }));
  return { questions: qs, totals: totalsOf(qs, correctBy) };
}

/**
 * Totais quando só as quantidades são conhecidas. `counts`: { s: { n, correct } }, `spent`: { s: ms }.
 * Se alguma matéria com questões ficou sem tempo (não houve troca durante a sessão),
 * o tempo total é dividido na proporção das questões.
 */
export function totalsFromCounts(counts, spent) {
  const used = Object.entries(counts).filter(([, c]) => c.n);
  const measured = used.every(([s]) => spent[s] > 0);
  const time = Object.values(spent).reduce((a, b) => a + b, 0), n = used.reduce((a, [, c]) => a + c.n, 0);
  return Object.fromEntries(used.map(([s, c]) => [s, { ...c, ms: measured ? spent[s] : Math.round((time * c.n) / n) }]));
}

/** Recorta por matéria e período. `at` e `pos` seguem relativos à sessão inteira. */
export function filter(sessions, { subject = null, since = 0 } = {}) {
  const out = [];
  for (const x of sessions) {
    if (x.startedAt < since) continue;
    const questions = x.questions.map((q, i) => ({ ...q, pos: i + 1 })).filter((q) => !subject || q.s === subject);
    const totals = subject ? (x.totals[subject] ? { [subject]: x.totals[subject] } : {}) : x.totals;
    if (Object.keys(totals).length) out.push({ ...x, questions, totals });
  }
  return out.sort((a, b) => a.startedAt - b.startedAt);
}

export function sessionTotal(session) {
  const t = { n: 0, correct: 0, ms: 0 };
  for (const x of Object.values(session.totals)) { t.n += x.n; t.correct += x.correct; t.ms += x.ms; }
  return { ...t, rate: t.n ? t.correct / t.n : null };
}

const summarize = (parts) => {
  const t = { n: 0, correct: 0, ms: 0 }, rates = [];
  for (const p of parts) { t.n += p.n; t.correct += p.correct; t.ms += p.ms; if (p.n) rates.push(p.correct / p.n); }
  return {
    ...t, sessions: rates.length,
    rate: t.n ? t.correct / t.n : null,                                         // % de acerto
    avgRate: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null, // média por sessão
    msPer: t.n ? t.ms / t.n : null,
  };
};

export const overview = (sessions) => summarize(sessions.map(sessionTotal));

export function bySubject(sessions) {
  const parts = {}, last = {};
  for (const x of sessions) for (const [s, t] of Object.entries(x.totals)) {
    (parts[s] ??= []).push(t);
    last[s] = Math.max(last[s] ?? 0, x.startedAt);
  }
  return Object.fromEntries(Object.entries(parts).map(([s, p]) => [s, { ...summarize(p), last: last[s] }]));
}

function group(sessions, labels, indexOf) {
  const rows = labels.map((label) => ({ label, n: 0, ms: 0, graded: 0, correct: 0 }));
  for (const x of sessions) for (const q of x.questions) {
    const r = rows[Math.min(indexOf(q, x), rows.length - 1)];
    r.n++; r.ms += q.ms;
    if (q.ok != null) { r.graded++; if (q.ok) r.correct++; }
  }
  return rows.map((r) => ({
    ...r, rate: r.graded ? r.correct / r.graded : null, msPer: r.n ? r.ms / r.n : null,
  }));
}

const trimEnd = (rows) => { let i = rows.length; while (i && !rows[i - 1].n) i--; return rows.slice(0, i); };

/** Faixas de 15 min de tempo ativo desde o início da sessão. */
export function byElapsed(sessions) {
  const labels = [0, 15, 30, 45, 60, 75, 90].map((m) => `${m}–${m + 15}`).concat('105+');
  return trimEnd(group(sessions, labels, (q) => Math.floor(Math.max(0, q.at - 1) / (15 * MIN))));
}

/** Faixas de 10 questões, pela posição na sessão. */
export function byPosition(sessions) {
  const labels = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `${i * 10 + 1}–${i * 10 + 10}`).concat('81+');
  return trimEnd(group(sessions, labels, (q) => Math.floor((q.pos - 1) / 10)));
}

export function byDayPart(sessions) {
  return group(sessions, ['Madrugada', 'Manhã', 'Tarde', 'Noite'],
    (q, x) => Math.floor(new Date(x.startedAt + q.at).getHours() / 6));
}

export function rightVsWrong(sessions) {
  const avg = (ok) => {
    const l = sessions.flatMap((x) => x.questions).filter((q) => q.ok === ok);
    return { n: l.length, msPer: l.length ? l.reduce((a, q) => a + q.ms, 0) / l.length : null };
  };
  return { right: avg(true), wrong: avg(false) };
}

export const trend = (sessions) =>
  sessions.map((x) => ({ id: x.id, at: x.startedAt, ...sessionTotal(x) })).filter((p) => p.n);

export function weekStart(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // segunda-feira
  return d.getTime();
}

/** Questões por semana, incluindo semanas vazias, até a semana atual. */
export function weekly(sessions, now = Date.now(), max = 12) {
  if (!sessions.length) return [];
  const sum = new Map();
  for (const x of sessions) {
    const k = weekStart(x.startedAt), t = sessionTotal(x), r = sum.get(k) ?? { n: 0, ms: 0 };
    sum.set(k, { n: r.n + t.n, ms: r.ms + t.ms });
  }
  const first = Math.min(...sum.keys()), out = [];
  for (let d = new Date(weekStart(now)); d.getTime() >= first && out.length < max; d.setDate(d.getDate() - 7)) {
    out.unshift({ at: d.getTime(), ...(sum.get(d.getTime()) ?? { n: 0, ms: 0 }) });
  }
  return out;
}

/** Tempo de estudo por dia nos últimos 12 meses, agrupado por mês. `level` vai de 0 a 4, relativo ao maior dia. */
export function yearByDay(sessions, now = Date.now()) {
  const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, sum = new Map(), today = new Date(now);
  for (const x of sessions) { const k = key(new Date(x.startedAt)); sum.set(k, (sum.get(k) ?? 0) + sessionTotal(x).ms); }
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const first = new Date(today.getFullYear(), today.getMonth() - i, 1), days = [];
    for (const d = new Date(first); d.getMonth() === first.getMonth(); d.setDate(d.getDate() + 1)) {
      days.push({ at: d.getTime(), ms: sum.get(key(d)) ?? 0, future: d > today });
    }
    months.push({ at: first.getTime(), offset: (first.getDay() + 6) % 7, days });
  }
  const all = months.flatMap((m) => m.days), top = Math.max(1, ...all.map((d) => d.ms));
  for (const d of all) d.level = Math.ceil((d.ms / top) * 4);
  return { months, active: all.filter((d) => d.ms).length };
}

/** Compara a primeira faixa com a última que tenha amostra suficiente. */
export function fatigue(rows) {
  const ok = rows.filter((r) => r.graded >= SMALL_SAMPLE);
  if (ok.length < 2 || ok[0] !== rows[0]) return null;
  const from = ok[0], to = ok[ok.length - 1];
  return { from, to, delta: to.rate - from.rate };
}
