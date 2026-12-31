import { Timer, GAP_MS } from '../js/timer.js';
import * as S from '../js/stats.js';
import { compute, setGoal, dayKey } from '../js/streak.js';
import { clock, perQuestion, hours, esc, level } from '../js/util.js';

let fail = 0, total = 0;
const out = document.getElementById('out');
const eq = (a, b, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
};
function test(name, fn) {
  total++;
  const li = document.createElement('li');
  try { fn(); li.textContent = `ok: ${name}`; }
  catch (e) { fail++; li.textContent = `FALHOU: ${name}: ${e.message}`; li.style.color = 'red'; }
  out.append(li);
}
const T0 = 1_000_000, s = (n) => n * 1000, min = (n) => n * 60000;

test('mede cada questão e a média', () => {
  const t = Timer.start(['a'], { now: T0 });
  t.complete(T0 + s(60)); t.complete(T0 + s(90));
  eq(t.questions.map((q) => q.ms), [s(60), s(30)]); eq(t.average(), s(45));
});
test('pausa não conta e bloqueia questão', () => {
  const t = Timer.start(['a'], { now: T0 });
  t.pause(T0 + s(10)); eq(t.complete(T0 + s(20)), false);
  t.resume(T0 + s(100)); t.complete(T0 + s(105));
  eq(t.questions[0].ms, s(15)); eq(t.elapsed(T0 + s(110)), s(20));
});
test('desfazer devolve o tempo e a matéria', () => {
  const t = Timer.start(['a', 'b'], { now: T0 });
  t.complete(T0 + s(10)); t.complete(T0 + s(30)); t.switchTo('b'); t.undo();
  eq(t.questions.length, 1); eq(t.state.active, 'a'); eq(t.current(T0 + s(40)), s(30));
  t.undo(); eq(t.undo(), false); eq(t.current(T0 + s(40)), s(40));
});
test('questão pertence à matéria ativa ao concluir', () => {
  const t = Timer.start(['a', 'b'], { now: T0 });
  t.switchTo('b'); t.complete(T0 + s(5)); eq(t.switchTo('x'), false);
  eq(t.questions[0].s, 'b'); eq(t.count('a'), 0);
});
test('restaurar: recarga rápida segue, página fechada pausa no último sinal', () => {
  const a = Timer.start(['a'], { now: T0 }); a.tick(T0 + s(30));
  eq(Timer.restore(structuredClone(a.state), T0 + s(32)).running, true);
  const r = Timer.restore(structuredClone(a.state), T0 + min(600));
  eq(r.running, false); eq(r.elapsed(T0 + min(601)), s(30));
});
test('lacuna longa é detectada e descontada', () => {
  const t = Timer.start(['a'], { now: T0 }); eq(t.tick(T0 + min(1)), 0);
  const now = T0 + min(1) + GAP_MS + s(60), gap = t.tick(now);
  eq(gap, GAP_MS + s(60)); t.discount(gap, now); eq(t.elapsed(now), min(1));
});
test('contar a última mesmo pausado', () => {
  const t = Timer.start(['a'], { now: T0 }); t.pause(T0 + s(20)); t.countLast(T0 + s(99)); eq(t.questions[0].ms, s(20));
});

const q = (sub, m, ms = min(1)) => ({ s: sub, ms, at: min(m) });
const mk = (id, startedAt, qs, g) => ({ id, startedAt, endedAt: startedAt + 1, activeMs: 1, ...S.grade(qs, g) });
const A = mk('A', T0, [q('a', 5), q('a', 15), q('b', 16), q('b', 31)], { wrong: new Set([3]) });
const B = mk('B', T0 + 1, [q('a', 5), q('a', 6)], { correctBy: { a: 1 } });

test('gabarito por erradas e só por total', () => {
  eq(A.totals, { a: { n: 2, correct: 2, ms: min(2) }, b: { n: 2, correct: 1, ms: min(2) } });
  eq(B.totals.a.correct, 1); eq(B.questions[0].ok, null);
});
test('% de acerto e média por sessão são diferentes', () => {
  const o = S.overview([A, B]);
  eq(o.n, 6); eq(o.rate, 4 / 6); eq(o.avgRate, (0.75 + 0.5) / 2); eq(o.msPer, min(1));
});
test('por matéria', () => {
  const m = S.bySubject([A, B]); eq(m.a.rate, 0.75); eq(m.a.sessions, 2); eq(m.b.rate, 0.5); eq(m.a.last, T0 + 1);
});
test('faixas de tempo: limite de 15 min e sessões só com total fora do acerto', () => {
  const r = S.byElapsed([A, B]);
  eq(r.map((x) => x.n), [4, 1, 1]); eq(r.map((x) => x.graded), [2, 1, 1]); eq(r.map((x) => x.rate), [1, 1, 0]);
});
test('faixa final agrupa acima de 105 min', () => eq(S.byElapsed([mk('C', T0, [q('a', 300)], { wrong: new Set() })]).length, 8));
test('filtro preserva a posição na sessão', () => {
  eq(S.filter([B, A], { subject: 'b' })[0].questions.map((x) => x.pos), [3, 4]);
  eq(S.filter([A, B], { since: T0 + 1 }).length, 1);
});
test('modo final: tempo por matéria, sem questões', () => {
  const t = Timer.start(['a', 'b'], { final: true, now: T0 });
  eq(t.complete(T0 + s(5)), false);
  t.switchTo('b', T0 + s(60)); t.pause(T0 + s(90)); t.resume(T0 + s(200)); t.switchTo('a', T0 + s(210));
  eq(t.spent(T0 + s(215)), { a: s(65), b: s(40) }); eq(t.elapsed(T0 + s(215)), s(105));
});
test('totais por quantidade: tempo medido ou proporcional', () => {
  const c = { a: { n: 3, correct: 2 }, b: { n: 1, correct: 1 } };
  eq(S.totalsFromCounts(c, { a: s(60), b: s(20) }).a, { n: 3, correct: 2, ms: s(60) });
  eq(S.totalsFromCounts(c, { a: s(80), b: 0 }).b.ms, s(20));
  eq(S.totalsFromCounts({ a: { n: 0, correct: 0 } }, { a: 5 }), {});
});
test('sessão só com totais: entra nas médias, fora das análises por questão', () => {
  const X = { id: 'X', startedAt: T0, questions: [], spent: { a: min(4) }, totals: { a: { n: 4, correct: 3, ms: min(4) } } };
  const f = S.filter([X], { subject: 'a' });
  eq(S.overview(f).rate, 0.75); eq(S.overview(f).msPer, min(1)); eq(S.byElapsed(f), []); eq(S.trend(f).length, 1);
  eq(S.rightVsWrong(f).wrong.n, 0);
});
test('sem dados não quebra', () => {
  eq(S.overview([]).rate, null); eq(S.byElapsed([]), []); eq(S.weekly([]), []); eq(S.fatigue([]), null); eq(S.bySubject([]), {});
  eq(S.rightVsWrong([]).right.msPer, null);
});
test('semanas vazias aparecem com zero', () => {
  const now = new Date(2026, 5, 17).getTime();
  const x = mk('D', new Date(2026, 5, 3).getTime(), [q('a', 1)], { wrong: new Set() });
  eq(S.weekly([x], now).map((w) => w.n), [1, 0, 0]);
});
// Junho de 2026: dia 1 é segunda-feira. Meta de 5h de segunda a sexta.
const at = (d, h = 12) => new Date(2026, 5, d, h).getTime();
const st = (d, hrs, h) => ({ startedAt: at(d, h), activeMs: hrs * min(60) });
const G = [{ from: '2026-06-01', minutes: [0, 300, 300, 300, 300, 300, 0] }];
const run = (list, today, goals = G) => compute(list, goals, at(today, 22));
const wk = (d) => [0, 1, 2, 3, 4].map((i) => st(d + i, 5));

test('sequência: dias de estudo somam e a folga não zera', () => {
  eq(run(wk(1), 7).current, 5); eq(run([...wk(1), st(8, 5)], 8).current, 6);
});
test('sequência: menos que a meta não conta e zera no dia seguinte', () => {
  const l = [...wk(1), st(8, 4.9)];
  const h = run(l, 8); eq([h.current, h.today.status], [5, 'pending']);
  const d = run(l, 9); eq([d.current, d.best, d.week[0].status], [0, 5, 'missed']);
});
test('sequência: várias sessões no dia somam; conta o dia em que começou', () => {
  eq(run([st(1, 2, 8), st(1, 3, 23)], 1).current, 1);
});
test('sequência: folga estudada vira congelamento, usado sozinho na falta', () => {
  const l = [...wk(1), st(6, 1)];
  let r = run(l, 6); eq([r.current, r.credits, r.today.status], [5, 1, 'extra']);
  r = run([...l, st(9, 5)], 9); eq([r.current, r.credits, r.week[0].status, r.frozen], [6, 0, 'frozen', true]);
  eq(run(l, 10).current, 0); // duas faltas, um congelamento
});
test('sequência: folga com pouco tempo não rende; sem sequência não gasta', () => {
  eq(run([...wk(1), st(6, 0.4)], 6).credits, 0);
  const r = run([st(6, 1)], 10); eq([r.current, r.credits], [0, 1]);
});
test('sequência: mudar a meta não altera o passado; desligar não zera', () => {
  const g = setGoal(G, [0, 60, 0, 0, 0, 0, 0], at(8)); eq(g.length, 2);
  eq(run([...wk(1), st(8, 1)], 10, g).current, 6);
  eq(setGoal(g, [0, 0, 0, 0, 0, 0, 0], at(8)).length, 2);
  const off = setGoal(G, Array(7).fill(0), at(8)); eq(run(wk(1), 9, off), null);
  eq(run([...wk(1), st(15, 5)], 15, setGoal(off, G[0].minutes, at(15))).current, 6);
});
test('sequência: histórico anterior à primeira meta conta a favor', () => {
  const r = run(wk(1), 5, [{ ...G[0], from: '2026-06-04' }]); eq(r.current, 5);
  eq(run([st(4, 5)], 4, [{ ...G[0], from: '2026-06-04' }]).week.map((d) => d.status), ['none', 'none', 'none', 'met', 'future', 'rest', 'rest']);
  eq(compute([], []), null);
});
test('calendário: 12 meses, alinhado à semana, com intensidade relativa', () => {
  const now = new Date(2026, 5, 17, 12).getTime(), d = (day, m) => mk('Y' + day, new Date(2026, 5, day, 9).getTime(), [q('a', 1, min(m))], { wrong: new Set() });
  const y = S.yearByDay([d(1, 100), d(2, 20), d(2, 10)], now), june = y.months[11];
  eq(y.months.length, 12); eq(y.active, 2); eq([june.offset, june.days.length], [0, 30]);
  eq(june.days.slice(0, 3).map((x) => x.level), [4, 2, 0]); eq([june.days[16].future, june.days[17].future], [false, true]);
});
test('cor do acerto: verde a partir de 85%', () => {
  eq([0.5, 0.84, 0.849, 0.85, 1].map(level), ['low', 'low', 'high', 'high', 'high']); // 84,9% aparece como 85%
});
test('formatação', () => {
  eq(clock(3725000), '1:02:05'); eq(perQuestion(95000), '1min 35s'); eq(hours(5400000), '1h 30min');
  eq(esc('<b a="1">'), '&lt;b a=&quot;1&quot;&gt;');
});

document.title = fail ? `FALHAS: ${fail}` : 'OK';
document.getElementById('sum').textContent = fail ? `${fail} de ${total} falharam` : `${total} testes passaram`;
