// Sequência de dias de estudo. Tudo é calculado a partir das sessões salvas e das metas:
// nada precisa ser marcado à mão, e corrigir ou excluir uma sessão refaz a conta.
//
// Metas: [{ from: 'AAAA-MM-DD', minutes: [dom, seg, ter, qua, qui, sex, sáb] }], 0 = dia de folga.
// Mudar a meta cria um novo registro, para não alterar o resultado dos dias passados.
import { MINUTE, dayKey, noonOf, weekdayIndex } from './dates.js';

/** Minutos em dia de folga para ganhar um congelamento (ou a menor meta, se for menor). */
const EXTRA_MINUTES = 30;

const hasStudyDays = (minutes) => minutes.some((m) => m > 0);

export const extraMinutes = (minutes) => Math.min(EXTRA_MINUTES, ...minutes.filter((m) => m > 0));

/** Antes da primeira meta vale a primeira, para o histórico já contar a favor. */
const minutesOn = (goals, key) => (goals.findLast((g) => g.from <= key) ?? goals[0]).minutes;

export function setGoal(goals, minutes, now = Date.now()) {
  const from = dayKey(now);
  return [...goals.filter((g) => g.from !== from), { from, minutes }];
}

/** A sessão conta para o dia em que começou, mesmo que passe da meia-noite. */
function studiedByDay(sessions) {
  const studied = new Map();
  for (const { startedAt, activeMs } of sessions) {
    const key = dayKey(startedAt);
    studied.set(key, (studied.get(key) ?? 0) + activeMs);
  }
  return studied;
}

/**
 * Situação dos dias: met (meta cumprida), extra (estudou na folga, +1 congelamento),
 * frozen (faltou, mas usou um congelamento), missed, rest, pending (hoje, em aberto), future, none.
 */
export function compute(sessions, goals, now = Date.now()) {
  const today = dayKey(now);
  if (!goals.length || !hasStudyDays(minutesOn(goals, today))) return null;

  const studied = studiedByDay(sessions);
  const firstGoal = goals[0].from;
  const [firstDay] = [firstGoal, today, ...studied.keys()].sort();
  const days = new Map();
  let current = 0;
  let best = 0;
  let credits = 0;

  for (const date = noonOf(firstDay); dayKey(date) <= today; date.setDate(date.getDate() + 1)) {
    const key = dayKey(date);
    const minutes = minutesOn(goals, key);
    const ms = studied.get(key) ?? 0;
    const target = minutes[date.getDay()] * MINUTE;
    const extra = extraMinutes(minutes) * MINUTE;
    let status;

    if (!hasStudyDays(minutes)) {
      status = 'none'; // sequência desligada: não conta nem zera
    } else if (!target) {
      status = ms >= extra ? 'extra' : 'rest';
      if (status === 'extra') credits++;
    } else if (ms >= target) {
      status = 'met';
      current++;
      best = Math.max(best, current);
    } else if (key === today) {
      status = 'pending';
    } else if (current && credits) {
      status = 'frozen';
      credits--;
    } else {
      status = key < firstGoal ? 'none' : 'missed';
      current = 0;
    }
    days.set(key, { key, status, ms, target, extra });
  }

  const lastStudyDay = [...days.values()].findLast((day) => day.key < today && day.target);
  return {
    current,
    best,
    credits,
    today: days.get(today),
    week: weekOf(today, days, goals),
    frozen: lastStudyDay?.status === 'frozen',
  };
}

function weekOf(today, days, goals) {
  const date = noonOf(today);
  date.setDate(date.getDate() - weekdayIndex(date));
  return Array.from({ length: 7 }, () => {
    const key = dayKey(date);
    const target = minutesOn(goals, key)[date.getDay()] * MINUTE;
    date.setDate(date.getDate() + 1);
    if (days.has(key)) return days.get(key);
    if (key < today) return { key, status: 'none', ms: 0, target };
    return { key, status: target ? 'future' : 'rest', ms: 0, target };
  });
}
