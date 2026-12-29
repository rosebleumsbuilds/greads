import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, sendEmailVerification } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';

export const PROJECT = 'demo-greads';
let n = 0;
const apps = [];

/** A separate signed-out browser. */
export function visitor() {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo-key' }, `visitor-${n++}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const fns = getFunctions(app, 'asia-southeast1');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  return { auth, db, call: async (name, data) => (await httpsCallable(fns, name)(data)).data };
}

/** Clicks the link in the newest verification email. */
export async function verify(v) {
  await sendEmailVerification(v.auth.currentUser);
  const { oobCodes } = await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`)).json();
  const mail = oobCodes.filter((c) => c.email === v.auth.currentUser.email && c.requestType === 'VERIFY_EMAIL').at(-1);
  await fetch(mail.oobLink);
  await v.auth.currentUser.reload();
  await v.auth.currentUser.getIdToken(true);
}

export const PASSWORD = 'a-long-password';

/** The names in the tests are short, so some need padding to make a valid username. */
export const usernameOf = (name) => (name.length < 5 ? `${name}_reads` : name);
export const joining = (name) => ({ username: usernameOf(name), firstName: name, lastName: 'Reader', answers: { genre: 'Fantasy', book: 'Emma', hope: 'Friends' }, acceptedTerms: true });

export async function signUp(name, { verified = true } = {}) {
  const v = visitor();
  const email = `${name}@example.com`;
  await v.call('register', { ...joining(name), email, password: PASSWORD });
  await signInWithEmailAndPassword(v.auth, email, PASSWORD);
  if (verified) { await verify(v); await v.call('requestMembership'); }
  v.uid = v.auth.currentUser.uid;
  v.email = email;
  return v;
}

export async function until(check, what, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 150));
  }
}
export const denied = async (promise) => {
  try { await promise; } catch (e) {
    if (/permission-denied|unauthenticated/.test(e.code)) return;
    throw e;
  }
  throw new Error('Expected this to be refused, but it was allowed');
};
export const closeAll = () => Promise.all(apps.map(deleteApp));
