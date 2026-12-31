// Dados fictícios do modo ?demo, guardados só neste navegador.
import { MINUTE, dayKey } from './dates.js';
import { grade } from './stats.js';
import { SUBJECT_COLORS } from './ui.js';

const STORAGE_KEY = 'compasso:demo';
const HISTORY_DAYS = 45;
const STREAK_DAYS = 14;
const START_HOURS = [8, 9, 14, 15, 19, 20];

/** `accuracy`: chance inicial de acerto; `pace`: segundos por questão. */
const PROFILES = [
  { name: 'Português', accuracy: 0.86, pace: 95 },
  { name: 'Direito Constitucional', accuracy: 0.78, pace: 120 },
  { name: 'Raciocínio Lógico', accuracy: 0.68, pace: 165 },
  { name: 'Informática', accuracy: 0.9, pace: 70 },
].map((profile, i) => ({ ...profile, id: `m${i}` }));

/** Gerador com semente fixa: a demonstração traz sempre os mesmos números. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}

/** Últimas duas semanas regulares, com um sábado extra e uma falta, para mostrar a sequência. */
function skipsDay(weekday, age, random) {
  if (age > STREAK_DAYS) return random() < 0.45;
  const lastWeek = age <= 7;
  return weekday === 0 || (lastWeek && (weekday === 3 || weekday === 6));
}

function createSession(date, age, random) {
  date.setHours(START_HOURS[Math.floor(random() * 6)], Math.floor(random() * 60), 0, 0);
  const first = Math.floor(random() * 4);
  const second = (first + 1 + Math.floor(random() * 3)) % 4;
  const count = (age <= STREAK_DAYS ? 28 : 15) + Math.floor(random() * 35);

  const questions = [];
  const wrong = new Set();
  let at = 0;
  for (let i = 0; i < count; i++) {
    const { id, accuracy, pace } = PROFILES[i < count * 0.6 ? first : second];
    // Com o cansaço, o ritmo e o acerto pioram; com o passar dos dias, o acerto melhora.
    const hours = at / (60 * MINUTE);
    const ms = Math.round(pace * 1000 * (0.5 + random()) * (1 + 0.18 * hours));
    at += ms;
    questions.push({ s: id, ms, at });
    const chance = accuracy + (HISTORY_DAYS - age) * 0.002 - 0.16 * hours;
    if (random() > chance) wrong.add(i);
  }
  const startedAt = date.getTime();
  return {
    id: crypto.randomUUID(),
    startedAt,
    endedAt: startedAt + at,
    activeMs: at,
    ...grade(questions, { wrong }),
  };
}

function createData() {
  const random = seededRandom(7);
  const sessions = [];
  for (let age = HISTORY_DAYS; age > 0; age--) {
    const date = daysAgo(age);
    if (!skipsDay(date.getDay(), age, random)) sessions.push(createSession(date, age, random));
  }
  return {
    subjects: PROFILES.map(({ id, name }, i) => ({
      id,
      name,
      color: SUBJECT_COLORS[i].hex,
      archived: false,
    })),
    goals: [{ from: dayKey(daysAgo(STREAK_DAYS)), minutes: [0, 30, 30, 30, 30, 30, 0] }],
    sessions,
  };
}

export function demoBackend() {
  const db = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? createData();
  const save = async (changes) => {
    Object.assign(db, changes);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  };
  const without = (id) => db.sessions.filter((s) => s.id !== id);
  save();

  return {
    onUser: (callback) => callback({ uid: 'demo', email: 'Demonstração' }),
    watch(uid, onData) {
      queueMicrotask(() => onData({ goals: [], ...db }));
      return () => {};
    },
    saveSubjects: (uid, subjects) => save({ subjects }),
    saveGoals: (uid, goals) => save({ goals }),
    saveSession: (uid, session) => save({ sessions: [...without(session.id), session] }),
    deleteSession: (uid, id) => save({ sessions: without(id) }),
    async signOut() {
      localStorage.removeItem(STORAGE_KEY);
      location.href = location.pathname;
    },
  };
}
