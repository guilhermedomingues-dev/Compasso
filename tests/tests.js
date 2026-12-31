import { Timer, GAP_MS } from '../js/timer.js';
import * as stats from '../js/stats.js';
import { compute, setGoal } from '../js/streak.js';
import { clock, duration, esc, hours, perQuestion } from '../js/format.js';
import { level } from '../js/ui.js';

let failed = 0;
let total = 0;
const results = document.getElementById('results');
const equal = (a, b, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b))
    throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
};
function test(name, fn) {
  total++;
  const li = document.createElement('li');
  try {
    fn();
    li.textContent = `ok: ${name}`;
  } catch (error) {
    failed++;
    li.textContent = `FALHOU: ${name}: ${error.message}`;
    li.style.color = 'red';
  }
  results.append(li);
}

const START = 1_000_000;
const seconds = (n) => n * 1000;
const minutes = (n) => n * 60000;

test('mede cada questão e a média', () => {
  const t = Timer.start(['a'], { now: START });
  t.complete(START + seconds(60));
  t.complete(START + seconds(90));
  equal(
    t.questions.map((q) => q.ms),
    [seconds(60), seconds(30)],
  );
  equal(t.average(), seconds(45));
});

test('pausa não conta e bloqueia questão', () => {
  const t = Timer.start(['a'], { now: START });
  t.pause(START + seconds(10));
  equal(t.complete(START + seconds(20)), false);
  t.resume(START + seconds(100));
  t.complete(START + seconds(105));
  equal(t.questions[0].ms, seconds(15));
  equal(t.elapsed(START + seconds(110)), seconds(20));
});

test('desfazer devolve o tempo e a matéria', () => {
  const t = Timer.start(['a', 'b'], { now: START });
  t.complete(START + seconds(10));
  t.complete(START + seconds(30));
  t.switchTo('b');
  t.undo();
  equal(t.questions.length, 1);
  equal(t.state.active, 'a');
  equal(t.current(START + seconds(40)), seconds(30));
  t.undo();
  equal(t.undo(), false);
  equal(t.current(START + seconds(40)), seconds(40));
});

test('questão pertence à matéria ativa ao concluir', () => {
  const t = Timer.start(['a', 'b'], { now: START });
  t.switchTo('b');
  t.complete(START + seconds(5));
  equal(t.switchTo('x'), false);
  equal(t.questions[0].s, 'b');
  equal(t.count('a'), 0);
});

test('restaurar: recarga rápida segue, página fechada pausa no último sinal', () => {
  const a = Timer.start(['a'], { now: START });
  a.tick(START + seconds(30));
  equal(Timer.restore(structuredClone(a.state), START + seconds(32)).running, true);
  const r = Timer.restore(structuredClone(a.state), START + minutes(600));
  equal(r.running, false);
  equal(r.elapsed(START + minutes(601)), seconds(30));
});

test('lacuna longa é detectada e descontada', () => {
  const t = Timer.start(['a'], { now: START });
  equal(t.tick(START + minutes(1)), 0);
  const now = START + minutes(1) + GAP_MS + seconds(60),
    gap = t.tick(now);
  equal(gap, GAP_MS + seconds(60));
  t.discount(gap, now);
  equal(t.elapsed(now), minutes(1));
});

const q = (sub, m, ms = minutes(1)) => ({ s: sub, ms, at: minutes(m) });
const makeSession = (id, startedAt, qs, g) => ({
  id,
  startedAt,
  endedAt: startedAt + 1,
  activeMs: 1,
  ...stats.grade(qs, g),
});
const A = makeSession('A', START, [q('a', 5), q('a', 15), q('b', 16), q('b', 31)], {
  wrong: new Set([3]),
});
const B = makeSession('B', START + 1, [q('a', 5), q('a', 6)], { correctBy: { a: 1 } });

test('gabarito por erradas e só por total', () => {
  equal(A.totals, {
    a: { n: 2, correct: 2, ms: minutes(2) },
    b: { n: 2, correct: 1, ms: minutes(2) },
  });
  equal(B.totals.a.correct, 1);
  equal(B.questions[0].ok, null);
});

test('% de acerto e média por sessão são diferentes', () => {
  const o = stats.overview([A, B]);
  equal(o.n, 6);
  equal(o.rate, 4 / 6);
  equal(o.avgRate, (0.75 + 0.5) / 2);
  equal(o.msPer, minutes(1));
});

test('por matéria', () => {
  const m = stats.bySubject([A, B]);
  equal(m.a.rate, 0.75);
  equal(m.a.sessions, 2);
  equal(m.b.rate, 0.5);
  equal(m.a.last, START + 1);
});

test('faixas de tempo: limite de 15 min e sessões só com total fora do acerto', () => {
  const r = stats.byElapsed([A, B]);
  equal(
    r.map((x) => x.n),
    [4, 1, 1],
  );
  equal(
    r.map((x) => x.graded),
    [2, 1, 1],
  );
  equal(
    r.map((x) => x.rate),
    [1, 1, 0],
  );
});

test('faixa final agrupa acima de 105 min', () =>
  equal(stats.byElapsed([makeSession('C', START, [q('a', 300)], { wrong: new Set() })]).length, 8));
test('filtro preserva a posição na sessão', () => {
  equal(
    stats.filter([B, A], { subject: 'b' })[0].questions.map((x) => x.pos),
    [3, 4],
  );
  equal(stats.filter([A, B], { since: START + 1 }).length, 1);
});

test('modo final: tempo por matéria, sem questões', () => {
  const t = Timer.start(['a', 'b'], { final: true, now: START });
  equal(t.complete(START + seconds(5)), false);
  t.switchTo('b', START + seconds(60));
  t.pause(START + seconds(90));
  t.resume(START + seconds(200));
  t.switchTo('a', START + seconds(210));
  equal(t.spent(START + seconds(215)), { a: seconds(65), b: seconds(40) });
  equal(t.elapsed(START + seconds(215)), seconds(105));
});

test('totais por quantidade: tempo medido ou proporcional', () => {
  const c = { a: { n: 3, correct: 2 }, b: { n: 1, correct: 1 } };
  equal(stats.totalsFromCounts(c, { a: seconds(60), b: seconds(20) }).a, {
    n: 3,
    correct: 2,
    ms: seconds(60),
  });
  equal(stats.totalsFromCounts(c, { a: seconds(80), b: 0 }).b.ms, seconds(20));
  equal(stats.totalsFromCounts({ a: { n: 0, correct: 0 } }, { a: 5 }), {});
});

test('sessão só com totais: entra nas médias, fora das análises por questão', () => {
  const X = {
    id: 'X',
    startedAt: START,
    questions: [],
    spent: { a: minutes(4) },
    totals: { a: { n: 4, correct: 3, ms: minutes(4) } },
  };
  const f = stats.filter([X], { subject: 'a' });
  equal(stats.overview(f).rate, 0.75);
  equal(stats.overview(f).msPer, minutes(1));
  equal(stats.byElapsed(f), []);
  equal(stats.trend(f).length, 1);
  equal(stats.rightVsWrong(f).wrong.n, 0);
});

test('sem dados não quebra', () => {
  equal(stats.overview([]).rate, null);
  equal(stats.byElapsed([]), []);
  equal(stats.weekly([]), []);
  equal(stats.fatigue([]), null);
  equal(stats.bySubject([]), {});
  equal(stats.rightVsWrong([]).right.msPer, null);
});

test('semanas vazias aparecem com zero', () => {
  const now = new Date(2026, 5, 17).getTime();
  const x = makeSession('D', new Date(2026, 5, 3).getTime(), [q('a', 1)], { wrong: new Set() });
  equal(
    stats.weekly([x], now).map((w) => w.n),
    [1, 0, 0],
  );
});
// Junho de 2026: dia 1 é segunda-feira. Meta de 5h de segunda a sexta.
const at = (d, h = 12) => new Date(2026, 5, d, h).getTime();
const studied = (d, hrs, h) => ({ startedAt: at(d, h), activeMs: hrs * minutes(60) });
const GOALS = [{ from: '2026-06-01', minutes: [0, 300, 300, 300, 300, 300, 0] }];
const streakOn = (list, today, goals = GOALS) => compute(list, goals, at(today, 22));
const fullWeek = (d) => [0, 1, 2, 3, 4].map((i) => studied(d + i, 5));

test('sequência: dias de estudo somam e a folga não zera', () => {
  equal(streakOn(fullWeek(1), 7).current, 5);
  equal(streakOn([...fullWeek(1), studied(8, 5)], 8).current, 6);
});

test('sequência: menos que a meta não conta e zera no dia seguinte', () => {
  const l = [...fullWeek(1), studied(8, 4.9)];
  const h = streakOn(l, 8);
  equal([h.current, h.today.status], [5, 'pending']);
  const d = streakOn(l, 9);
  equal([d.current, d.best, d.week[0].status], [0, 5, 'missed']);
});

test('sequência: várias sessões no dia somam; conta o dia em que começou', () => {
  equal(streakOn([studied(1, 2, 8), studied(1, 3, 23)], 1).current, 1);
});

test('sequência: folga estudada vira congelamento, usado sozinho na falta', () => {
  const l = [...fullWeek(1), studied(6, 1)];
  let r = streakOn(l, 6);
  equal([r.current, r.credits, r.today.status], [5, 1, 'extra']);
  r = streakOn([...l, studied(9, 5)], 9);
  equal([r.current, r.credits, r.week[0].status, r.frozen], [6, 0, 'frozen', true]);
  equal(streakOn(l, 10).current, 0); // duas faltas, um congelamento
});

test('sequência: folga com pouco tempo não rende; sem sequência não gasta', () => {
  equal(streakOn([...fullWeek(1), studied(6, 0.4)], 6).credits, 0);
  const r = streakOn([studied(6, 1)], 10);
  equal([r.current, r.credits], [0, 1]);
});

test('sequência: mudar a meta não altera o passado; desligar não zera', () => {
  const g = setGoal(GOALS, [0, 60, 0, 0, 0, 0, 0], at(8));
  equal(g.length, 2);
  equal(streakOn([...fullWeek(1), studied(8, 1)], 10, g).current, 6);
  equal(setGoal(g, [0, 0, 0, 0, 0, 0, 0], at(8)).length, 2);
  const off = setGoal(GOALS, Array(7).fill(0), at(8));
  equal(streakOn(fullWeek(1), 9, off), null);
  equal(
    streakOn([...fullWeek(1), studied(15, 5)], 15, setGoal(off, GOALS[0].minutes, at(15))).current,
    6,
  );
});

test('sequência: histórico anterior à primeira meta conta a favor', () => {
  const r = streakOn(fullWeek(1), 5, [{ ...GOALS[0], from: '2026-06-04' }]);
  equal(r.current, 5);
  equal(
    streakOn([studied(4, 5)], 4, [{ ...GOALS[0], from: '2026-06-04' }]).week.map((d) => d.status),
    ['none', 'none', 'none', 'met', 'future', 'rest', 'rest'],
  );
  equal(compute([], []), null);
});

test('calendário: 12 meses, alinhado à semana, com intensidade relativa', () => {
  const session = (day, m) =>
    makeSession(`Y${day}`, at(day, 9), [q('a', 1, minutes(m))], { wrong: new Set() });
  const y = stats.yearByDay([session(1, 100), session(2, 20), session(2, 10)], at(17));
  const june = y.months[11];
  equal(y.months.length, 12);
  equal(y.active, 2);
  equal([june.offset, june.days.length], [0, 30]);
  equal(
    june.days.slice(0, 3).map((x) => x.level),
    [4, 2, 0],
  );
  equal([june.days[16].future, june.days[17].future], [false, true]);
});

test('cor do acerto: verde a partir de 85%', () => {
  equal([0.5, 0.84, 0.849, 0.85, 1].map(level), ['low', 'low', 'high', 'high', 'high']); // 84,9% aparece como 85%
});

test('formatação', () => {
  equal(clock(3725000), '1:02:05');
  equal(perQuestion(95000), '1min 35s');
  equal(hours(5400000), '1h 30min');
  equal([45, 90, 300].map(duration), ['45min', '1h 30min', '5h']);
  equal(esc('<b a="1">'), '&lt;b a=&quot;1&quot;&gt;');
});

document.title = failed ? 'FALHOU' : 'OK';
document.getElementById('summary').textContent = failed
  ? `${failed} de ${total} falharam`
  : `${total} testes passaram`;
