// Acesso aos dados. Dois modos com a mesma interface: Firebase e demonstração (?demo).
import { firebaseConfig } from './firebase-config.js';
import { demoBackend } from './demo.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const params = new URLSearchParams(location.search);
const local = ['localhost', '127.0.0.1'].includes(location.hostname);

export const isDemo = params.has('demo');
const emulator = local && params.has('emulator'); // só para desenvolvimento
export const isConfigured = isDemo || emulator || !!firebaseConfig.apiKey;

/** Estado em memória, lido pelas telas. */
export const data = { user: null, ready: false, subjects: [], goals: [], sessions: [] };

let backend, notify = () => {}, stop = () => {};
const onError = (e) => { console.error(e); notify('error', e); };

/** `cb(evento)`: 'user', 'data' ou 'error'. */
export async function init(cb) {
  notify = cb;
  if (!isConfigured) return notify('user');
  backend = isDemo ? demoBackend() : await firebaseBackend();
  backend.onUser((user) => {
    stop();
    Object.assign(data, { user, ready: false, subjects: [], goals: [], sessions: [] });
    if (user) {
      const got = {};
      stop = backend.watch(user.uid, (part) => {
        Object.assign(got, part);
        Object.assign(data, part);
        data.ready = !!(got.subjects && got.sessions);
        if (data.ready) notify('data');
      }, onError);
    }
    notify('user');
  });
}

export const auth = {
  signIn: (email, pass) => backend.signIn(email, pass),
  signUp: (email, pass) => backend.signUp(email, pass),
  google: () => backend.google(),
  reset: (email) => backend.reset(email),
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
  data.subjects.find((s) => s.id === id) ?? { id, name: 'Matéria removida', color: '#8e8e93', archived: true };

// Sessão em andamento: fica só neste navegador até ser encerrada.
const key = () => `compasso:ativa:${data.user.uid}`;
export const active = {
  load() { try { return JSON.parse(localStorage.getItem(key())); } catch { return null; } },
  save(state) { localStorage.setItem(key(), JSON.stringify(state)); },
  clear() { localStorage.removeItem(key()); },
};

async function firebaseBackend() {
  const [A, U, F] = await Promise.all(['app', 'auth', 'firestore'].map((m) => import(`${SDK}${m}.js`)));
  const app = A.initializeApp(emulator ? { apiKey: 'demo', projectId: 'demo-compasso' } : firebaseConfig);
  const au = U.getAuth(app);
  au.languageCode = 'pt-BR';
  const db = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
  });
  if (emulator) {
    U.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const userDoc = (uid) => F.doc(db, 'users', uid);
  const sessionDoc = (uid, id) => F.doc(db, 'users', uid, 'sessions', id);
  return {
    onUser: (cb) => U.onAuthStateChanged(au, cb),
    signIn: (e, p) => U.signInWithEmailAndPassword(au, e, p),
    signUp: (e, p) => U.createUserWithEmailAndPassword(au, e, p),
    google: () => U.signInWithPopup(au, new U.GoogleAuthProvider()),
    reset: (e) => U.sendPasswordResetEmail(au, e),
    signOut: () => U.signOut(au),
    watch(uid, cb, err) {
      const a = F.onSnapshot(userDoc(uid), (d) => cb({ subjects: d.data()?.subjects ?? [], goals: d.data()?.goals ?? [] }), err);
      const b = F.onSnapshot(F.collection(db, 'users', uid, 'sessions'),
        (q) => cb({ sessions: q.docs.map((d) => ({ ...d.data(), id: d.id })) }), err);
      return () => { a(); b(); };
    },
    saveSubjects: (uid, subjects) => F.setDoc(userDoc(uid), { subjects }, { merge: true }),
    saveGoals: (uid, goals) => F.setDoc(userDoc(uid), { goals }, { merge: true }),
    saveSession: (uid, { id, ...rest }) => F.setDoc(sessionDoc(uid, id), rest),
    deleteSession: (uid, id) => F.deleteDoc(sessionDoc(uid, id)),
  };
}
