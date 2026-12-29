import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, connectAuthEmulator, getAuth, isSignInWithEmailLink, onIdTokenChanged, sendEmailVerification,
  sendPasswordResetEmail, sendSignInLinkToEmail, signInWithEmailAndPassword, signInWithEmailLink, signInWithPopup, signOut,
} from 'firebase/auth';
import {
  Timestamp, addDoc, collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getFirestore,
  limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, type DocumentData,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { coverUrl, findBooks } from './books';
import type { Account, Backend, Book, Cafe, Comment, Profile, PublicShelf, Question, Review, Session, SessionEdit, SessionSync, Spot, Suggestion, Thread } from './types';

const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID,
});
const auth = getAuth(app);
// Firestore keeps nothing on disk by default, so members' details don't linger on a shared device.
const db = getFirestore(app);
const functions = getFunctions(app, env.VITE_REGION || 'asia-southeast1');
if (env.VITE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

const call = <T = unknown>(name: string, data?: unknown) => httpsCallable(functions, name)(data).then((r) => r.data as T);
const uid = () => auth.currentUser!.uid;
const LINK_EMAIL = 'greads.linkEmail';

// A timestamp written by this browser is null until the server confirms it.
const ms = (t: Timestamp | null | undefined) => t?.toMillis() ?? Date.now();
const asAccount = (id: string, d: DocumentData) => ({ ...d, uid: id, leftAt: d.leftAt?.toMillis(), deletionRequestedAt: d.deletionRequestedAt?.toMillis() }) as Account;
const asSession = (id: string, d: DocumentData) => ({ ...d, id, startsAt: ms(d.startsAt), endsAt: ms(d.endsAt) }) as Session;
const asThread = (id: string, d: DocumentData) => ({ ...d, id, createdAt: ms(d.createdAt), lastActivityAt: ms(d.lastActivityAt) }) as Thread;
const asComment = (id: string, d: DocumentData) => ({ ...d, id, createdAt: ms(d.createdAt) }) as Comment;

/** Verification happens in another tab, so the token has to be refreshed before the server believes it. */
async function advance() {
  const user = auth.currentUser;
  if (!user) return;
  await user.reload();
  if (!user.emailVerified) return;
  await user.getIdToken(true);
  const account = await getDoc(doc(db, 'users', user.uid));
  if (account.data()?.status === 'unverified') await call('requestMembership');
}

const backend: Backend = {
  watchMe(cb) {
    let stopAccount = () => {};
    const stopAuth = onIdTokenChanged(auth, (user) => {
      stopAccount();
      if (!user) return cb(null);
      stopAccount = onSnapshot(doc(db, 'users', user.uid), (snap) => cb({
        uid: user.uid, email: user.email ?? '', emailVerified: user.emailVerified, name: user.displayName ?? '',
        account: snap.exists() ? asAccount(user.uid, snap.data()) : null,
      }), () => void signOut(auth));
    });
    return () => { stopAccount(); stopAuth(); };
  },
  async register(p) {
    await call('register', p);
    await signInWithEmailAndPassword(auth, p.email.trim(), p.password);
    await sendEmailVerification(auth.currentUser!, { url: location.origin });
  },
  async signIn(identifier, password) {
    const id = identifier.trim();
    const email = id.includes('@') ? id : (await call<{ email: string }>('loginWithUsername', { username: id, password })).email;
    await signInWithEmailAndPassword(auth, email, password);
    await advance();
  },
  async signInWithGoogle() { await signInWithPopup(auth, new GoogleAuthProvider()); await advance(); },
  async sendSignInLink(email) {
    await sendSignInLinkToEmail(auth, email.trim(), { url: `${location.origin}/`, handleCodeInApp: true });
    localStorage.setItem(LINK_EMAIL, email.trim());
  },
  isSignInLink: () => isSignInWithEmailLink(auth, location.href),
  async finishSignInLink(typed) {
    const email = typed?.trim() || localStorage.getItem(LINK_EMAIL);
    if (!email) return false;
    await signInWithEmailLink(auth, email, location.href);
    localStorage.removeItem(LINK_EMAIL);
    await advance();
    return true;
  },
  async chooseUsername(p) { await call('chooseUsername', p); },
  async changeUsername(username) { await call('changeUsername', { username }); },
  async leaveClub(deleteData) { await call('leaveClub', { deleteData }); },
  async requestDeletion(cancel = false) { await call('requestDeletion', { cancel }); },
  async acceptTerms() { await call('acceptTerms'); },
  async resendVerification() { await sendEmailVerification(auth.currentUser!, { url: location.origin }); },
  refresh: advance,
  async resetPassword(email) { await sendPasswordResetEmail(auth, email.trim()); },
  signOut: () => signOut(auth),

  watchProfiles: (cb, onError) => onSnapshot(query(collection(db, 'profiles'), where('active', '==', true)),
    (s) => cb(s.docs.map((d) => ({ ...d.data(), uid: d.id }) as Profile)), onError),
  async saveProfile({ displayName, bio, genre, topBooks }) {
    await updateDoc(doc(db, 'profiles', uid()), { displayName, bio, genre, topBooks });
  },
  async getAvatar(id) { return (await getDoc(doc(db, 'avatars', id))).data()?.data ?? null; },
  async setAvatar(data) { await (data ? setDoc(doc(db, 'avatars', uid()), { data }) : deleteDoc(doc(db, 'avatars', uid()))); },

  watchSessions: (cb, onError) => onSnapshot(query(collection(db, 'sessions'), orderBy('startsAt', 'desc')),
    (s) => cb(s.docs.map((d) => asSession(d.id, d.data()))), onError),
  async saveSession(id, s: SessionEdit) {
    const ref = id ? doc(db, 'sessions', id) : doc(collection(db, 'sessions'));
    await setDoc(ref, { ...s, startsAt: Timestamp.fromMillis(s.startsAt), endsAt: Timestamp.fromMillis(s.endsAt) });
    return ref.id;
  },
  deleteSession: (id) => deleteDoc(doc(db, 'sessions', id)),
  watchPhotos: (id, cb, onError) => onSnapshot(query(collection(db, `sessions/${id}/photos`), orderBy('createdAt')),
    (s) => cb(s.docs.map((d) => ({ id: d.id, authorId: d.data().authorId, createdAt: ms(d.data().createdAt) }))), onError),
  async getPhoto(sessionId, photoId) { return (await call<{ jpeg: string | null }>('getPhoto', { sessionId, photoId })).jpeg; },
  async addPhoto(sessionId, jpeg) { await call('addPhoto', { sessionId, jpeg }); },
  async deletePhoto(sessionId, photoId) { await call('deletePhoto', { sessionId, photoId }); },

  publicShelf: () => call<PublicShelf>('publicShelf'),
  watchReviews: (cb, onError) => onSnapshot(collection(db, 'reviews'),
    (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id, updatedAt: ms(d.data().updatedAt) }) as Review)), onError),
  saveReview: (sessionId, stars, text) => setDoc(doc(db, 'reviews', `${sessionId}_${uid()}`), { sessionId, uid: uid(), stars, text, updatedAt: serverTimestamp() }),
  deleteReview: (id) => deleteDoc(doc(db, 'reviews', id)),

  watchSpots: (sessionId, cb, onError) => onSnapshot(query(collection(db, 'progress'), where('sessionId', '==', sessionId)),
    (s) => cb(s.docs.map((d) => ({ ...d.data(), updatedAt: ms(d.data().updatedAt) }) as Spot)), onError),
  saveSpot: (sessionId, percent) => setDoc(doc(db, 'progress', `${sessionId}_${uid()}`), { sessionId, uid: uid(), percent, updatedAt: serverTimestamp() }),
  deleteSpot: (sessionId) => deleteDoc(doc(db, 'progress', `${sessionId}_${uid()}`)),

  watchThreads: (count, cb, onError) => onSnapshot(query(collection(db, 'threads'), orderBy('lastActivityAt', 'desc'), limit(count)),
    (s) => cb(s.docs.map((d) => asThread(d.id, d.data()))), onError),
  watchThread: (id, cb, onError) => onSnapshot(doc(db, 'threads', id), (d) => cb(d.exists() ? asThread(d.id, d.data()) : null), onError),
  watchComments: (id, count, cb, onError) => onSnapshot(query(collection(db, `threads/${id}/comments`), orderBy('createdAt', 'desc'), limit(count)),
    (s) => cb(s.docs.map((d) => asComment(d.id, d.data())).reverse()), onError),
  async createThread(title, body) {
    const ref = await addDoc(collection(db, 'threads'), {
      kind: 'member', title, body, authorId: uid(), createdAt: serverTimestamp(), lastActivityAt: serverTimestamp(), commentCount: 0, reactions: {},
    });
    return ref.id;
  },
  deleteThread: (id) => deleteDoc(doc(db, 'threads', id)),
  async addComment(id, body) {
    await addDoc(collection(db, `threads/${id}/comments`), { body, authorId: uid(), createdAt: serverTimestamp(), reactions: {} });
  },
  deleteComment: (id, commentId) => deleteDoc(doc(db, `threads/${id}/comments/${commentId}`)),
  react: (id, commentId, emoji) => updateDoc(doc(db, commentId ? `threads/${id}/comments/${commentId}` : `threads/${id}`),
    { [`reactions.${uid()}`]: emoji ?? deleteField() }),

  watchSessionThread: (id, cb, onError) => onSnapshot(query(collection(db, 'threads'), where('sessionIds', 'array-contains', id), limit(1)),
    (s) => cb(s.docs[0]?.id ?? null), onError),
  // "estimate" stands in for a time the server hasn't confirmed yet, so a question just added to the guide doesn't flash in the box.
  watchQuestions: (id, cb, onError) => onSnapshot(query(collection(db, `threads/${id}/questions`), orderBy('createdAt')),
    (s) => cb(s.docs.map((d) => {
      const q = d.data({ serverTimestamps: 'estimate' });
      return { ...q, id: d.id, createdAt: ms(q.createdAt), guideAt: q.guideAt?.toMillis() ?? null } as Question;
    })), onError),
  async addQuestion(id, text, inGuide) {
    await addDoc(collection(db, `threads/${id}/questions`), { text, authorId: uid(), createdAt: serverTimestamp(), guideAt: inGuide ? serverTimestamp() : null });
  },
  editQuestion: (id, questionId, text) => updateDoc(doc(db, `threads/${id}/questions/${questionId}`), { text }),
  setInGuide: (id, questionId, inGuide) => updateDoc(doc(db, `threads/${id}/questions/${questionId}`), { guideAt: inGuide ? serverTimestamp() : null }),
  deleteQuestion: (id, questionId) => deleteDoc(doc(db, `threads/${id}/questions/${questionId}`)),

  watchChallenge: (year, cb, onError) => onSnapshot(collection(db, `challenges/${uid()}/${year}`),
    (s) => cb(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Book]))), onError),
  async setChallengeBook(year, promptId, book) {
    const ref = doc(db, `challenges/${uid()}/${year}/${promptId}`);
    await (book ? setDoc(ref, { title: book.title, author: book.author, year: book.year, cover: book.cover }) : deleteDoc(ref));
  },
  findBooks, coverUrl,

  watchSuggestions: (cb, onError) => onSnapshot(query(collection(db, 'suggestions'), orderBy('createdAt')),
    (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: ms(d.data().createdAt) }) as Suggestion)), onError),
  async suggestBook({ title, author, year, cover }, note) {
    await addDoc(collection(db, 'suggestions'), { title, author, year, cover, note, suggestedBy: uid(), createdAt: serverTimestamp(), votes: { [uid()]: true } });
  },
  deleteSuggestion: (id) => deleteDoc(doc(db, 'suggestions', id)),
  vote: (id, on) => updateDoc(doc(db, 'suggestions', id), { [`votes.${uid()}`]: on ? true : deleteField() }),
  watchNextBook: (cb, onError) => onSnapshot(doc(db, 'settings', 'nextBook'),
    (d) => cb({ pickerId: d.data()?.pickerId ?? null, pick: d.data()?.pick ?? null }), onError),
  async drawPicker(uids) { await call('drawPicker', { uids }); },
  async pickNextBook(id) { await call('pickNextBook', { id }); },

  watchCafes: (cb, onError) => onSnapshot(query(collection(db, 'cafes'), orderBy('createdAt')),
    (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: ms(d.data().createdAt) }) as Cafe)), onError),
  async suggestCafe({ venue, address, lat, lng, note }) {
    await addDoc(collection(db, 'cafes'), { venue, address, lat, lng, note, suggestedBy: uid(), createdAt: serverTimestamp(), votes: { [uid()]: true } });
  },
  deleteCafe: (id) => deleteDoc(doc(db, 'cafes', id)),
  voteCafe: (id, on) => updateDoc(doc(db, 'cafes', id), { [`votes.${uid()}`]: on ? true : deleteField() }),

  watchAccounts: (cb, onError) => onSnapshot(collection(db, 'users'),
    (s) => cb(s.docs.map((d) => asAccount(d.id, d.data()))), onError),
  async review(id, action) { await call('reviewMember', { uid: id, action }); },
  async deleteMember(id) { await call('deleteMember', { uid: id }); },
  watchCalendar: (cb, onError) => onSnapshot(doc(db, 'settings', 'calendar'),
    (d) => cb({ connected: d.data()?.connected ?? false, photos: d.data()?.photos ?? false, error: d.data()?.error ?? null }), onError),
  async connectCalendar() { location.assign((await call<{ url: string }>('calendarConnectUrl')).url); },
  async disconnectCalendar() { await call('calendarDisconnect'); },
  watchSync: (cb, onError) => onSnapshot(collection(db, 'sessionSync'),
    (s) => cb(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as SessionSync]))), onError),
  async resendInvites(id) { await call('syncSessionNow', { id }); },
};
export default backend;

export function errorText(e: unknown): string {
  const { code = '', message = '' } = e as { code?: string; message?: string };
  if (code.startsWith('functions/') && code !== 'functions/internal') return message;
  const known: Record<string, string> = {
    'auth/invalid-credential': 'That email and password don’t match.',
    'auth/wrong-password': 'That email and password don’t match.',
    'auth/user-not-found': 'That email and password don’t match.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/user-disabled': 'This account has been turned off.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
    'auth/popup-closed-by-user': 'The Google window was closed before you finished.',
    'auth/invalid-action-code': 'That link has expired or was already used. Ask for a new one.',
    'auth/expired-action-code': 'That link has expired or was already used. Ask for a new one.',
    'auth/network-request-failed': 'You seem to be offline. Check your connection and try again.',
    'permission-denied': 'You don’t have access to do that.',
    unavailable: 'You seem to be offline. Check your connection and try again.',
  };
  return known[code] ?? 'Something went wrong. Try again in a moment.';
}
