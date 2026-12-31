// Sequência de dias de estudo. Tudo é calculado a partir das sessões salvas e das metas:
// nada precisa ser marcado à mão, e corrigir ou excluir uma sessão refaz a conta.
//
// Metas: [{ from: 'AAAA-MM-DD', minutes: [dom, seg, ter, qua, qui, sex, sáb] }], 0 = dia de folga.
// Mudar a meta cria um novo registro, para não alterar o resultado dos dias passados.

const MIN = 60 * 1000;
/** Tempo mínimo em dia de folga para ganhar um congelamento (ou a menor meta, se for menor). */
export const EXTRA_MIN = 30;

export function dayKey(ts) {
  const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const noon = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };

/** Antes da primeira meta vale a primeira, para o histórico já contar a favor. */
const goalOn = (goals, key) => goals.findLast((g) => g.from <= key) ?? goals[0];
const extraMs = (g) => Math.min(EXTRA_MIN, ...g.minutes.filter((m) => m > 0)) * MIN;

export function setGoal(goals, minutes, now = Date.now()) {
  const from = dayKey(now);
  return [...goals.filter((g) => g.from !== from), { from, minutes }];
}

/**
 * Situação dos dias: met (meta cumprida), extra (estudou na folga, +1 congelamento),
 * frozen (faltou, mas usou um congelamento), missed, rest, pending (hoje, em aberto), future, none.
 * A sessão conta para o dia em que começou, mesmo que passe da meia-noite.
 */
export function compute(sessions, goals, now = Date.now()) {
  const today = dayKey(now);
  if (!goals.length || !goalOn(goals, today).minutes.some((m) => m > 0)) return null;
  const done = new Map();
  for (const s of sessions) { const k = dayKey(s.startedAt); done.set(k, (done.get(k) ?? 0) + s.activeMs); }

  let current = 0, best = 0, credits = 0;
  const days = new Map();
  const start = [goals[0].from, today, ...done.keys()].sort()[0];
  for (const d = noon(start); dayKey(d) <= today; d.setDate(d.getDate() + 1)) {
    const key = dayKey(d), g = goalOn(goals, key), ms = done.get(key) ?? 0, target = g.minutes[d.getDay()] * MIN;
    let status;
    if (!g.minutes.some((m) => m > 0)) status = 'none'; // sequência desligada: não conta nem zera
    else if (!target) {
      status = ms >= extraMs(g) ? 'extra' : 'rest';
      if (status === 'extra') credits++;
    } else if (ms >= target) { status = 'met'; best = Math.max(best, ++current); }
    else if (key === today) status = 'pending';
    else if (current && credits) { status = 'frozen'; credits--; }
    else { status = key < goals[0].from ? 'none' : 'missed'; current = 0; }
    days.set(key, { key, status, ms, target, extra: extraMs(g) });
  }

  const week = [], d = noon(today);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // segunda-feira
  for (let i = 0; i < 7; i++, d.setDate(d.getDate() + 1)) {
    const key = dayKey(d), target = goalOn(goals, key).minutes[d.getDay()] * MIN;
    week.push(days.get(key) ?? { key, status: key < today ? 'none' : target ? 'future' : 'rest', ms: 0, target });
  }
  const frozen = [...days.values()].filter((x) => x.key < today && x.target).at(-1)?.status === 'frozen';
  return { current, best, credits, week, today: days.get(today), frozen };
}
