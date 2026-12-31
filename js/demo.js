// Dados fictícios do modo ?demo, guardados só neste navegador.
import { grade } from './stats.js';
import { dayKey } from './streak.js';
import { COLORS, uid } from './util.js';

const KEY = 'compasso:demo';

function seed() {
  const names = ['Português', 'Direito Constitucional', 'Raciocínio Lógico', 'Informática'];
  const subjects = names.map((name, i) => ({ id: `m${i}`, name, color: COLORS[i], archived: false }));
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const base = [0.86, 0.78, 0.68, 0.9], pace = [95, 120, 165, 70];
  const sessions = [];
  for (let d = 45; d > 0; d--) {
    const day = new Date();
    day.setDate(day.getDate() - d);
    // Últimas duas semanas regulares, com um sábado extra e uma falta, para mostrar a sequência.
    const recent = d <= 14, dow = day.getDay();
    if (recent ? dow === 0 || (dow === 6 && d <= 7) || (dow === 3 && d <= 7) : rnd() < 0.45) continue;
    day.setHours([8, 9, 14, 15, 19, 20][Math.floor(rnd() * 6)], Math.floor(rnd() * 60), 0, 0);
    const a = Math.floor(rnd() * 4), b = (a + 1 + Math.floor(rnd() * 3)) % 4;
    const n = (recent ? 28 : 15) + Math.floor(rnd() * 35), qs = [], wrong = new Set();
    let at = 0;
    for (let i = 0; i < n; i++) {
      const s = i < n * 0.6 ? a : b;
      const ms = Math.round(pace[s] * 1000 * (0.5 + rnd()) * (1 + at / 2e7));
      at += ms;
      qs.push({ s: `m${s}`, ms, at });
      if (rnd() > base[s] + (45 - d) * 0.002 - at / 2.2e7) wrong.add(i);
    }
    sessions.push({ id: uid(), startedAt: day.getTime(), endedAt: day.getTime() + at, activeMs: at, ...grade(qs, { wrong }) });
  }
  const first = new Date();
  first.setDate(first.getDate() - 14);
  return { subjects, sessions, goals: [{ from: dayKey(first), minutes: [0, 30, 30, 30, 30, 30, 0] }] };
}

export function demoBackend() {
  let db, emit = () => {};
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* recria abaixo */ }
  const write = async () => { localStorage.setItem(KEY, JSON.stringify(db)); };
  if (!db) { db = seed(); write(); }
  return {
    onUser: (cb) => cb({ uid: 'demo', email: 'Demonstração' }),
    watch: (_, cb) => { emit = () => cb({ goals: [], ...db }); queueMicrotask(emit); return () => {}; },
    saveSubjects: (_, subjects) => { db.subjects = subjects; return write(); },
    saveGoals: (_, goals) => { db.goals = goals; return write(); },
    saveSession: (_, s) => { db.sessions = [...db.sessions.filter((x) => x.id !== s.id), s]; return write(); },
    deleteSession: (_, id) => { db.sessions = db.sessions.filter((x) => x.id !== id); return write(); },
    signOut: async () => { localStorage.removeItem(KEY); location.href = location.pathname; },
  };
}
