import { firebaseConfig } from './firebase-config.js';

const SDK_URL = 'https://www.gstatic.com/firebasejs/13.5.1';
const EMULATOR_CONFIG = { apiKey: 'demo', projectId: 'demo-compasso' };

/** O SDK só é baixado quando necessário: a demonstração não depende dele. */
const loadSdk = () =>
  Promise.all(['app', 'auth', 'firestore'].map((name) => import(`${SDK_URL}/firebase-${name}.js`)));

export async function firebaseBackend({ useEmulator }) {
  const [appSdk, authSdk, firestoreSdk] = await loadSdk();
  const { collection, deleteDoc, doc, onSnapshot, setDoc } = firestoreSdk;

  const app = appSdk.initializeApp(useEmulator ? EMULATOR_CONFIG : firebaseConfig);
  const auth = authSdk.getAuth(app);
  auth.languageCode = 'pt-BR';
  const db = firestoreSdk.initializeFirestore(app, {
    localCache: firestoreSdk.persistentLocalCache({
      tabManager: firestoreSdk.persistentMultipleTabManager(),
    }),
  });
  if (useEmulator) {
    authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    firestoreSdk.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  const userDoc = (uid) => doc(db, 'users', uid);
  const sessionDoc = (uid, id) => doc(db, 'users', uid, 'sessions', id);

  return {
    onUser: (callback) => authSdk.onAuthStateChanged(auth, callback),
    signIn: (email, password) => authSdk.signInWithEmailAndPassword(auth, email, password),
    signUp: (email, password) => authSdk.createUserWithEmailAndPassword(auth, email, password),
    signInWithGoogle: () => authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider()),
    resetPassword: (email) => authSdk.sendPasswordResetEmail(auth, email),
    signOut: () => authSdk.signOut(auth),

    watch(uid, onData, onError) {
      const stopUser = onSnapshot(
        userDoc(uid),
        (snapshot) => {
          const { subjects = [], goals = [] } = snapshot.data() ?? {};
          onData({ subjects, goals });
        },
        onError,
      );
      const stopSessions = onSnapshot(
        collection(db, 'users', uid, 'sessions'),
        ({ docs }) => onData({ sessions: docs.map((d) => ({ ...d.data(), id: d.id })) }),
        onError,
      );
      return () => {
        stopUser();
        stopSessions();
      };
    },
    saveSubjects: (uid, subjects) => setDoc(userDoc(uid), { subjects }, { merge: true }),
    saveGoals: (uid, goals) => setDoc(userDoc(uid), { goals }, { merge: true }),
    saveSession: (uid, { id, ...session }) => setDoc(sessionDoc(uid, id), session),
    deleteSession: (uid, id) => deleteDoc(sessionDoc(uid, id)),
  };
}
