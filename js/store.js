// Estado e acesso aos dados. O Firebase e a demonstração (?demo) oferecem a mesma interface.
import { firebaseConfig } from './firebase-config.js';
import { firebaseBackend } from './firebase.js';
import { demoBackend } from './demo.js';

const params = new URLSearchParams(location.search);
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const useEmulator = isLocal && params.has('emulator');

export const isDemo = params.has('demo');
export const isConfigured = isDemo || useEmulator || Boolean(firebaseConfig.apiKey);

const EMPTY = { ready: false, subjects: [], goals: [], sessions: [] };

/** Estado em memória, lido pelas telas. */
export const data = { user: null, ...EMPTY };

let backend;
let listeners;

function onError(error) {
  console.error(error);
  listeners.onSyncError(error);
}

/** `callbacks`: { onUserChange, onDataChange, onSyncError } */
export async function init(callbacks) {
  listeners = callbacks;
  if (!isConfigured) {
    listeners.onUserChange();
    return;
  }
  backend = isDemo ? demoBackend() : await firebaseBackend({ useEmulator });

  let stopWatching = () => {};
  backend.onUser((user) => {
    stopWatching();
    Object.assign(data, EMPTY, { user });
    if (user) stopWatching = watch(user.uid);
    listeners.onUserChange();
  });
}

/** Matérias e sessões chegam separadas; as telas só abrem quando as duas estiverem prontas. */
function watch(uid) {
  const received = {};
  return backend.watch(
    uid,
    (part) => {
      Object.assign(received, part);
      Object.assign(data, part);
      data.ready = Boolean(received.subjects && received.sessions);
      if (data.ready) listeners.onDataChange();
    },
    onError,
  );
}

export const auth = {
  signIn: (email, password) => backend.signIn(email, password),
  signUp: (email, password) => backend.signUp(email, password),
  signInWithGoogle: () => backend.signInWithGoogle(),
  resetPassword: (email) => backend.resetPassword(email),
  signOut: () => backend.signOut(),
};

// As gravações não são aguardadas: offline, o Firestore só confirma ao reconectar,
// mas o dado já está no cache local e é enviado depois.
export function saveSubjects(subjects) {
  data.subjects = subjects;
  backend.saveSubjects(data.user.uid, subjects).catch(onError);
}

export function saveGoals(goals) {
  data.goals = goals;
  backend.saveGoals(data.user.uid, goals).catch(onError);
}

export function saveSession(session) {
  data.sessions = [...data.sessions.filter((s) => s.id !== session.id), session];
  backend.saveSession(data.user.uid, session).catch(onError);
}

export function deleteSession(id) {
  data.sessions = data.sessions.filter((s) => s.id !== id);
  backend.deleteSession(data.user.uid, id).catch(onError);
}

export const subjectOf = (id) =>
  data.subjects.find((s) => s.id === id) ?? { id, name: 'Matéria removida', color: '#8e8e93' };

const activeKey = () => `compasso:ativa:${data.user.uid}`;

/** Sessão em andamento: fica só neste navegador até ser encerrada. */
export const activeSession = {
  load: () => JSON.parse(localStorage.getItem(activeKey())),
  save: (state) => localStorage.setItem(activeKey(), JSON.stringify(state)),
  clear: () => localStorage.removeItem(activeKey()),
};
