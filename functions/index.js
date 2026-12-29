import { randomBytes, randomInt } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions, logger } from 'firebase-functions';
import { onCall, onRequest, HttpsError } from 'firebase-functions/https';
import { onDocumentWritten, onDocumentCreated, onDocumentDeleted } from 'firebase-functions/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';
import * as calendar from './calendar.js';
import * as drive from './drive.js';
import { REGION } from './region.js';
import { publicShelf as shelfFor } from './shelf.js';

initializeApp();
const db = getFirestore();

// maxInstances caps what a traffic spike or an attack can cost.
setGlobalOptions({ region: REGION, maxInstances: 10 });

const ADMIN_EMAIL = defineString('ADMIN_EMAIL');
const APP_URL = defineString('APP_URL');
const WEB_API_KEY = defineString('WEB_API_KEY');
const GOOGLE_CLIENT_ID = defineString('GOOGLE_CLIENT_ID');
const GOOGLE_CLIENT_SECRET = defineSecret('GOOGLE_CLIENT_SECRET');
const google = () => ({ clientId: GOOGLE_CLIENT_ID.value(), clientSecret: GOOGLE_CLIENT_SECRET.value() });

const user = (uid) => db.doc(`users/${uid}`);
const fail = (code, message) => { throw new HttpsError(code, message); };

// ---------------------------------------------------------------- registration

const MIN_PASSWORD = 10;

function cleanUsername(value) {
  const username = String(value ?? '').trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]{4,19}$/.test(username)) {
    fail('invalid-argument', 'Usernames are 5 to 20 letters, numbers or underscores, and can’t start with a number.');
  }
  return username;
}
/** The name members see starts out as the first and last name together. They can change it in their profile. */
function cleanNames(data) {
  const [firstName, lastName] = ['firstName', 'lastName'].map((key) => String(data?.[key] ?? '').trim().replace(/\s+/g, ' '));
  if (!firstName || !lastName) fail('invalid-argument', 'Enter your first and last name. If you don’t see both boxes, refresh this page.');
  if (firstName.length > 30 || lastName.length > 29) fail('invalid-argument', 'That name is too long. Shorten it a little.');
  return { firstName, lastName, displayName: `${firstName} ${lastName}` };
}
const ANSWERS = { genre: 60, book: 300, hope: 500 }; // the longest each can be
function cleanAnswers(data) {
  return Object.fromEntries(Object.entries(ANSWERS).map(([key, max]) => {
    const answer = String(data?.answers?.[key] ?? '').trim();
    if (!answer) fail('invalid-argument', 'Answer all three questions. If you don’t see them, refresh this page.');
    if (answer.length > max) fail('invalid-argument', `Keep that answer under ${max} characters.`);
    return [key, answer];
  }));
}
function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail('invalid-argument', 'Enter a valid email address.');
  return email;
}

function checkAccepted(data) {
  if (data?.acceptedTerms !== true) fail('failed-precondition', 'Accept the Terms and Conditions and Privacy Policy first. If you don’t see them, refresh this page.');
}

/** Reserves the username and creates the account record in one step, so two people can't take the same name. */
async function createAccount({ uid, email, username, names, answers }) {
  await db.runTransaction(async (tx) => {
    const nameRef = db.doc(`usernames/${username.toLowerCase()}`);
    const [name, account] = await Promise.all([tx.get(nameRef), tx.get(user(uid))]);
    if (account.exists) fail('already-exists', 'You already have a username.');
    if (name.exists) fail('already-exists', 'That username is taken. Try another.');
    tx.set(nameRef, { uid });
    tx.set(user(uid), {
      email, username, ...names, answers, status: 'unverified', role: 'member',
      createdAt: FieldValue.serverTimestamp(), termsAcceptedAt: FieldValue.serverTimestamp(),
    });
  });
}

export const register = onCall(async ({ data }) => {
  checkAccepted(data);
  const username = cleanUsername(data?.username);
  const names = cleanNames(data);
  const answers = cleanAnswers(data);
  const email = cleanEmail(data?.email);
  const password = String(data?.password ?? '');
  if (password.length < MIN_PASSWORD) fail('invalid-argument', `Use a password of at least ${MIN_PASSWORD} characters.`);
  if (password.length > 200) fail('invalid-argument', 'That password is too long.');
  if ((await db.doc(`usernames/${username.toLowerCase()}`).get()).exists) fail('already-exists', 'That username is taken. Try another.');

  let created;
  try { created = await getAuth().createUser({ email, password, displayName: names.displayName }); }
  catch (e) {
    if (e.code === 'auth/email-already-exists') fail('already-exists', 'That email already has an account. Sign in instead, or reset your password.');
    if (e.code === 'auth/invalid-password') fail('invalid-argument', 'Choose a stronger password.');
    throw e;
  }
  try { await createAccount({ uid: created.uid, email, username, names, answers }); }
  catch (e) { await getAuth().deleteUser(created.uid); throw e; }
  return { ok: true };
});

/** For people who arrive by Google or an emailed link and still need a username. */
export const chooseUsername = onCall(async ({ data, auth }) => {
  if (!auth?.token.email) fail('unauthenticated', 'Sign in first.');
  checkAccepted(data);
  // Someone whose account was just deleted can stay signed in for up to an hour.
  await getAuth().getUser(auth.uid).catch(() => fail('unauthenticated', 'Sign out, then sign in again.'));
  await createAccount({
    uid: auth.uid, email: auth.token.email.toLowerCase(),
    username: cleanUsername(data?.username), names: cleanNames(data), answers: cleanAnswers(data),
  });
  if (auth.token.email_verified) await advance(auth);
  return { ok: true };
});

/** Swaps the reserved name in one step, so nobody can end up with two names, or two people with one. */
export const changeUsername = onCall(async ({ data, auth }) => {
  await requireMember(auth);
  const username = cleanUsername(data?.username);
  await db.runTransaction(async (tx) => {
    const nameRef = db.doc(`usernames/${username.toLowerCase()}`);
    const [name, account] = await Promise.all([tx.get(nameRef), tx.get(user(auth.uid))]);
    if (name.exists && name.data().uid !== auth.uid) fail('already-exists', 'That username is taken. Try another.');
    const old = account.data().username.toLowerCase();
    if (old !== username.toLowerCase()) {
      tx.set(nameRef, { uid: auth.uid });
      tx.delete(db.doc(`usernames/${old}`));
      tx.delete(db.doc(`loginAttempts/${old}`));
    }
    tx.update(account.ref, { username });
    tx.update(db.doc(`profiles/${auth.uid}`), { username });
  });
  return { ok: true };
});

/** For accounts made before there were terms. The first acceptance is the one that's kept. */
export const acceptTerms = onCall(async ({ auth }) => {
  if (!auth) fail('unauthenticated', 'Sign in first.');
  await db.runTransaction(async (tx) => {
    const account = await tx.get(user(auth.uid));
    if (!account.exists) fail('not-found', 'Choose a username first.');
    if (!account.data().termsAcceptedAt) tx.update(account.ref, { termsAcceptedAt: FieldValue.serverTimestamp() });
  });
  return { ok: true };
});

/** Called once the email is verified: moves the account into the leader's approval queue. */
export const requestMembership = onCall(async ({ auth }) => {
  if (!auth) fail('unauthenticated', 'Sign in first.');
  if (!auth.token.email_verified) fail('failed-precondition', 'Verify your email first.');
  await advance(auth);
  return { ok: true };
});

async function advance(auth) {
  const isOwner = auth.token.email.toLowerCase() === ADMIN_EMAIL.value().trim().toLowerCase();
  await db.runTransaction(async (tx) => {
    const account = await tx.get(user(auth.uid));
    if (!account.exists) fail('not-found', 'Choose a username first.');
    if (account.data().status !== 'unverified') return;
    if (isOwner) approve(tx, account, 'admin');
    else tx.update(account.ref, { status: 'pending', requestedAt: FieldValue.serverTimestamp() });
  });
}

function approve(tx, account, role) {
  const { displayName, username } = account.data();
  tx.update(account.ref, {
    status: 'approved', role, approvedAt: FieldValue.serverTimestamp(),
    leftAt: FieldValue.delete(), deletionRequestedAt: FieldValue.delete(),
  });
  tx.set(db.doc(`profiles/${account.id}`), { username, active: true, joinedAt: FieldValue.serverTimestamp() }, { merge: true });
  // Only a first approval fills the profile in; a returning member keeps what they wrote.
  if (!account.data().approvedAt) {
    tx.set(db.doc(`profiles/${account.id}`), { displayName, bio: '', genre: '', topBooks: [] }, { merge: true });
  }
}

export const reviewMember = onCall(async ({ data, auth }) => {
  await requireLeader(auth);
  const { uid, action } = data ?? {};
  if (typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) fail('invalid-argument', 'Unknown member.');
  if (uid === auth.uid) fail('failed-precondition', "You can't change your own access.");
  await db.runTransaction(async (tx) => {
    const account = await tx.get(user(uid));
    if (!account.exists) fail('not-found', 'Unknown member.');
    const { status } = account.data();
    if (action === 'approve') {
      if (status === 'unverified') fail('failed-precondition', "They haven't verified their email yet.");
      if (status !== 'approved') approve(tx, account, 'member');
    } else if (action === 'reject') {
      tx.update(account.ref, { status: 'rejected', role: 'member' });
      if (status === 'approved') tx.set(db.doc(`profiles/${uid}`), { active: false }, { merge: true });
    } else if (action === 'makeLeader' || action === 'makeMember') {
      if (status !== 'approved') fail('failed-precondition', 'Approve them first.');
      tx.update(account.ref, { role: action === 'makeLeader' ? 'admin' : 'member' });
    } else fail('invalid-argument', 'Unknown action.');
  });
  if (action === 'reject') await getAuth().revokeRefreshTokens(uid);
  return { ok: true };
});

// ----------------------------------------------------------------- leaving

/** Access ends at once. Deleting their data is a separate step for a leader, so a mistake can still be undone. */
export const leaveClub = onCall(async ({ data, auth }) => {
  await requireMember(auth);
  await db.runTransaction(async (tx) => {
    const account = await tx.get(user(auth.uid));
    if (account.data().role === 'admin') fail('failed-precondition', 'Leaders can’t leave. Ask another leader to remove you as leader first.');
    tx.update(account.ref, {
      status: 'rejected', leftAt: FieldValue.serverTimestamp(),
      ...(data?.deleteData === true && { deletionRequestedAt: FieldValue.serverTimestamp() }),
    });
    tx.set(db.doc(`profiles/${auth.uid}`), { active: false }, { merge: true });
  });
  return { ok: true };
});

/** For people who are already out of the club, whether they left or were removed. */
export const requestDeletion = onCall(async ({ data, auth }) => {
  if (!auth) fail('unauthenticated', 'Sign in first.');
  await db.runTransaction(async (tx) => {
    const account = await tx.get(user(auth.uid));
    if (account.data()?.status !== 'rejected') fail('failed-precondition', 'Leave the club first.');
    if (data?.cancel === true) tx.update(account.ref, { deletionRequestedAt: FieldValue.delete() });
    else if (!account.data().deletionRequestedAt) tx.update(account.ref, { deletionRequestedAt: FieldValue.serverTimestamp() });
  });
  return { ok: true };
});

/**
 * Deletes what is only about them, and leaves what is part of the club's conversations. Nothing left behind
 * has their name on it, so the app shows it as "(Deleted member)". The account goes last: if a step fails,
 * the leader still sees the person in the list and can try again.
 */
export const deleteMember = onCall({ secrets: [GOOGLE_CLIENT_SECRET], timeoutSeconds: 300 }, async ({ data, auth }) => {
  await requireLeader(auth);
  const uid = data?.uid;
  if (typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) fail('invalid-argument', 'Unknown member.');
  const account = (await user(uid).get()).data();
  if (!account) return { ok: true };
  if (account.status !== 'rejected') fail('failed-precondition', 'Remove them from the club first.');

  const sessions = (await db.collection('sessions').get()).docs;
  for (const session of sessions) {
    const photos = await session.ref.collection('photos').where('authorId', '==', uid).get();
    for (const photo of photos.docs) {
      await drive.binPhoto({ ...google(), id: photo.id }).catch((e) => {
        if (e instanceof calendar.NotConnected || e.code === 'invalid_grant') fail('failed-precondition', 'Connect Google Drive first, so that their photos can be deleted too.');
        driveFailed(e);
      });
      await photo.ref.delete();
    }
    if (session.data().selectedById === uid) await session.ref.update({ selectedBy: '(Deleted member)', selectedById: null });
  }
  for (const name of ['suggestions', 'cafes']) {
    for (const d of (await db.collection(name).get()).docs) {
      if (uid in (d.data().votes ?? {})) await d.ref.update({ [`votes.${uid}`]: FieldValue.delete() });
    }
  }
  const spots = await db.collection('progress').where('uid', '==', uid).get();
  await Promise.all(spots.docs.map((d) => d.ref.delete()));
  await db.recursiveDelete(db.doc(`challenges/${uid}`));
  const username = account.username.toLowerCase();
  await Promise.all([`profiles/${uid}`, `avatars/${uid}`, `loginAttempts/${username}`].map((path) => db.doc(path).delete()));
  await getAuth().deleteUser(uid).catch((e) => { if (e.code !== 'auth/user-not-found') throw e; });
  await db.batch().delete(db.doc(`usernames/${username}`)).delete(user(uid)).commit();
  return { ok: true };
});

async function requireLeader(auth) {
  const account = auth?.token.email_verified && (await user(auth.uid).get()).data();
  if (!account || account.status !== 'approved' || account.role !== 'admin' || !account.termsAcceptedAt) fail('permission-denied', 'Only the book club leader can do that.');
}

// ---------------------------------------------------------- username sign-in

const SIGN_IN_FAILED = 'That username and password don’t match.';
const MAX_TRIES = 8;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Firebase signs people in by email. This checks the password against the username's
 * email on the server and only then returns the email, so usernames can't be used to
 * look up addresses.
 */
export const loginWithUsername = onCall(async ({ data }) => {
  const username = String(data?.username ?? '').trim().toLowerCase();
  const password = String(data?.password ?? '');
  // Wider than the rule for new usernames, so that people who chose theirs before it can still sign in.
  if (!/^[a-z0-9_.]{3,20}$/.test(username) || !password || password.length > 200) fail('unauthenticated', SIGN_IN_FAILED);

  const attempts = db.doc(`loginAttempts/${username}`);
  await db.runTransaction(async (tx) => {
    const seen = (await tx.get(attempts)).data();
    const fresh = !seen || seen.resetAt.toMillis() < Date.now();
    if (!fresh && seen.count >= MAX_TRIES) fail('resource-exhausted', 'Too many tries. Wait 15 minutes, or sign in with your email.');
    tx.set(attempts, fresh
      ? { count: 1, resetAt: Timestamp.fromMillis(Date.now() + WINDOW_MS) }
      : { count: seen.count + 1, resetAt: seen.resetAt });
  });

  const owner = (await db.doc(`usernames/${username}`).get()).data();
  const email = owner && (await getAuth().getUser(owner.uid).catch(() => null))?.email;
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/` : 'https://';
  // An unknown username makes the same request, so both cases take the same time.
  const res = await fetch(`${host}identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${WEB_API_KEY.value()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email || 'nobody@example.invalid', password, returnSecureToken: false }),
  });
  if (!res.ok || !email) fail('unauthenticated', SIGN_IN_FAILED);
  await attempts.delete();
  return { email };
});

// ------------------------------------------------------------------ calendar

const redirectUri = () => `${APP_URL.value()}/oauth/calendar`;

export const calendarConnectUrl = onCall(async ({ auth }) => {
  await requireLeader(auth);
  const state = randomBytes(24).toString('hex');
  await db.doc(`oauthStates/${state}`).set({ uid: auth.uid, expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000) });
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID.value(), redirect_uri: redirectUri(), response_type: 'code',
    scope: `${calendar.CALENDAR_SCOPE} ${drive.DRIVE_SCOPE}`, access_type: 'offline', prompt: 'consent', state,
  });
  return { url: url.href };
});

export const calendarCallback = onRequest({ secrets: [GOOGLE_CLIENT_SECRET] }, async (req, res) => {
  const done = (result) => res.redirect(303, `${APP_URL.value()}/admin?calendar=${result}`);
  const state = String(req.query.state ?? '');
  if (!/^[0-9a-f]{48}$/.test(state)) return done('failed');
  const ref = db.doc(`oauthStates/${state}`);
  const saved = (await ref.get()).data();
  await ref.delete();
  if (!saved || saved.expiresAt.toMillis() < Date.now()) return done('expired');
  const account = (await user(saved.uid).get()).data();
  if (account?.status !== 'approved' || account.role !== 'admin') return done('failed');
  if (!req.query.code) return done('declined');
  try {
    const { clientId, clientSecret } = google();
    const token = await calendar.tokenRequest({
      grant_type: 'authorization_code', code: String(req.query.code), redirect_uri: redirectUri(),
      client_id: clientId, client_secret: clientSecret,
    });
    const allowed = token.scope?.split(' ') ?? []; // Google lets people untick each one
    if (!allowed.includes(calendar.CALENDAR_SCOPE)) return done('declined');
    const photos = allowed.includes(drive.DRIVE_SCOPE);
    await calendar.connect({ refreshToken: token.refresh_token, accessToken: token.access_token, photos });
    await syncUpcoming();
    return done(photos ? 'connected' : 'nophotos');
  } catch (e) {
    logger.error('Calendar connection failed', e);
    return done('failed');
  }
});

export const calendarDisconnect = onCall(async ({ auth }) => {
  await requireLeader(auth);
  await calendar.disconnect();
  return { ok: true };
});

export const syncSessionNow = onCall({ secrets: [GOOGLE_CLIENT_SECRET] }, async ({ data, auth }) => {
  await requireLeader(auth);
  if (typeof data?.id !== 'string' || !/^[\w-]{1,128}$/.test(data.id)) fail('invalid-argument', 'Unknown session.');
  await syncInvites(data.id);
  return { ok: true };
});

/** Brings one session's calendar event in line with the session and the current member list. */
async function syncInvites(id) {
  const ref = db.doc(`sessionSync/${id}`);
  const session = (await db.doc(`sessions/${id}`).get()).data();
  if (!session) return;
  // Sessions logged after the fact go on the map without emailing everyone.
  if (session.endsAt.toMillis() < Date.now()) {
    if ((await ref.get()).data()?.calendar !== 'sent') await ref.set({ calendar: 'past' }, { merge: true });
    return;
  }
  try {
    const members = await db.collection('users').where('status', '==', 'approved').get();
    const emails = members.docs.map((d) => d.data().email).sort();
    await calendar.upsertEvent({ ...google(), sessionId: id, session, emails, link: `${APP_URL.value()}/sessions/${id}` });
    await ref.set({ calendar: 'sent', invited: emails.length, error: null, syncedAt: FieldValue.serverTimestamp() }, { merge: true });
  } catch (e) {
    if (e instanceof calendar.NotConnected) return void (await ref.set({ calendar: 'not_connected' }, { merge: true }));
    logger.error(`Invites for session ${id} failed`, e);
    await ref.set({ calendar: 'failed', error: String(e.message).slice(0, 300) }, { merge: true });
  }
}

async function syncUpcoming() {
  const upcoming = await db.collection('sessions').where('endsAt', '>', Timestamp.now()).get();
  for (const s of upcoming.docs) await syncInvites(s.id);
}

export const onMembershipChanged = onDocumentWritten({ document: 'users/{uid}', secrets: [GOOGLE_CLIENT_SECRET] }, async (event) => {
  const was = event.data.before.data()?.status === 'approved';
  const is = event.data.after.data()?.status === 'approved';
  if (was !== is) await syncUpcoming();
});

// -------------------------------------------------------------------- photos

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_PHOTOS_EACH = 20; // per member, per session
const photoOptions = { secrets: [GOOGLE_CLIENT_SECRET], memory: '512MiB', concurrency: 20 };

async function requireMember(auth) {
  const account = auth?.token.email_verified && (await user(auth.uid).get()).data();
  if (!account || account.status !== 'approved' || !account.termsAcceptedAt) fail('permission-denied', 'Only members can do that.');
  return account;
}
function checkId(value) {
  if (typeof value !== 'string' || !/^[\w-]{1,128}$/.test(value)) fail('invalid-argument', 'Unknown session or photo.');
  return value;
}
const driveFailed = (e) => {
  if (e instanceof calendar.NotConnected || e.code === 'invalid_grant') fail('failed-precondition', 'Photos are off until the leader connects Google Drive.');
  logger.error('Google Drive failed', e);
  fail('unavailable', 'Google Drive didn’t respond. Try again in a moment.');
};

/** Members can add photos. Nothing here, or in the rules, lets them change or delete one. */
export const addPhoto = onCall(photoOptions, async ({ data, auth }) => {
  const { displayName } = await requireMember(auth);
  const id = checkId(data?.sessionId);
  const jpeg = Buffer.from(String(data?.jpeg ?? '').replace(/^data:image\/jpeg;base64,/, ''), 'base64');
  if (jpeg.length > MAX_PHOTO_BYTES) fail('invalid-argument', 'That photo is too large.');
  if (jpeg.length < 4 || jpeg.readUIntBE(0, 3) !== 0xffd8ff) fail('invalid-argument', 'That isn’t a photo.');
  const session = (await db.doc(`sessions/${id}`).get()).data();
  if (!session) fail('not-found', 'That session was deleted.');
  if (session.startsAt.toMillis() > Date.now()) fail('failed-precondition', 'You can add photos once the session starts.');
  if (!(await calendar.settingsRef().get()).data()?.photos) fail('failed-precondition', 'Photos are off until the leader connects Google Drive.');
  const photos = db.collection(`sessions/${id}/photos`);
  const mine = (await photos.where('authorId', '==', auth.uid).count().get()).data().count;
  if (mine >= MAX_PHOTOS_EACH) fail('resource-exhausted', `You’ve added ${MAX_PHOTOS_EACH} photos to this session, which is the most allowed.`);

  const day = new Intl.DateTimeFormat('en-CA', { timeZone: session.timeZone }).format(session.startsAt.toDate());
  const fileId = await drive.addPhoto({
    ...google(), jpeg, sessionRef: db.doc(`sessionSync/${id}`),
    folderName: `${day} ${session.book}, ${session.venue}`, name: `${day} ${session.book}, by ${displayName}.jpg`,
  }).catch(driveFailed);
  await photos.doc(fileId).set({ authorId: auth.uid, createdAt: FieldValue.serverTimestamp() });
  return { id: fileId };
});

/** Drive files are private, so the server passes them on to members only. */
export const getPhoto = onCall(photoOptions, async ({ data, auth }) => {
  await requireMember(auth);
  const photo = db.doc(`sessions/${checkId(data?.sessionId)}/photos/${checkId(data?.photoId)}`);
  if (!(await photo.get()).exists) return { jpeg: null };
  const jpeg = await drive.readPhoto({ ...google(), id: photo.id }).catch(driveFailed);
  return { jpeg: jpeg && `data:image/jpeg;base64,${jpeg.toString('base64')}` };
});

export const deletePhoto = onCall(photoOptions, async ({ data, auth }) => {
  await requireLeader(auth);
  const photo = db.doc(`sessions/${checkId(data?.sessionId)}/photos/${checkId(data?.photoId)}`);
  if (!(await photo.get()).exists) return { ok: true };
  await drive.binPhoto({ ...google(), id: photo.id }).catch(driveFailed);
  await photo.delete();
  return { ok: true };
});

// ------------------------------------------------------------- public bookshelf

const SHELF_MS = 5 * 60 * 1000;
let shelf = { until: 0 };

/** The one thing people can read without signing in. Kept for a few minutes, so a busy day doesn't mean reading every review again. */
export const publicShelf = onCall(async () => {
  if (shelf.until < Date.now()) {
    const [sessions, reviews] = await Promise.all([
      db.collection('sessions').get(),
      db.collection('reviews').select('sessionId', 'uid', 'stars', 'updatedAt').get(),
    ]);
    const value = shelfFor(
      sessions.docs.map((d) => ({ ...d.data(), id: d.id, startsAt: d.data().startsAt.toMillis(), endsAt: d.data().endsAt.toMillis() })),
      reviews.docs.map((d) => ({ ...d.data(), updatedAt: d.data().updatedAt.toMillis() })),
    );
    shelf = { until: Date.now() + SHELF_MS, value };
  }
  return shelf.value;
});

// ---------------------------------------------------------------- next book

const nextBook = () => db.doc('settings/nextBook');

/** Draws on the server, so nobody can nudge the result. Clears whatever the last person chose. */
export const drawPicker = onCall(async ({ data, auth }) => {
  await requireLeader(auth);
  const uids = Array.isArray(data?.uids) ? [...new Set(data.uids)] : [];
  if (!uids.length || uids.length > 300 || !uids.every((u) => typeof u === 'string' && /^[\w-]{1,128}$/.test(u))) fail('invalid-argument', 'Choose who is in the draw.');
  const accounts = await db.getAll(...uids.map(user));
  const inDraw = accounts.filter((a) => a.data()?.status === 'approved');
  if (!inDraw.length) fail('failed-precondition', 'Nobody in the draw is a member any more.');
  await nextBook().set({ pickerId: inDraw[randomInt(inDraw.length)].id, pick: null, drawnAt: FieldValue.serverTimestamp() });
  return { ok: true };
});

/** The member who was drawn has the final say. They can change their mind until the session is added. */
export const pickNextBook = onCall(async ({ data, auth }) => {
  await requireMember(auth);
  const id = data?.id;
  if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) fail('invalid-argument', 'Unknown book.');
  await db.runTransaction(async (tx) => {
    const [round, suggestion] = await Promise.all([tx.get(nextBook()), tx.get(db.doc(`suggestions/${id}`))]);
    if (round.data()?.pickerId !== auth.uid) fail('permission-denied', 'Only the member who was drawn can choose.');
    if (!suggestion.exists) fail('not-found', 'That suggestion was removed. Choose another.');
    const { title, author, year, cover } = suggestion.data();
    tx.update(round.ref, { pick: { id, title, author, year, cover } });
  });
  return { ok: true };
});

/** Once the chosen book has a session, it leaves the list and the next draw can start. */
async function finishRound(session) {
  await db.runTransaction(async (tx) => {
    const { pick } = (await tx.get(nextBook())).data() ?? {};
    // Compares titles only, because a session can be saved without its author.
    if (!pick || bookKey({ book: pick.title, author: '' }) !== bookKey({ book: session.book, author: '' })) return;
    tx.set(nextBook(), { pickerId: null, pick: null });
    tx.delete(db.doc(`suggestions/${pick.id}`));
  });
}

// ----------------------------------------------------- sessions and threads

const bookKey = (s) => `${s.book}|${s.author}`.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}|]+/gu, '');

const samePart = (a, b) => bookKey({ book: a, author: '' }) === bookKey({ book: b, author: '' });

/** Deletes what members saved about a session. */
async function clearFor(name, sessionId) {
  const { docs } = await db.collection(name).where('sessionId', '==', sessionId).get();
  await Promise.all(docs.map((d) => d.ref.delete()));
}

/** A thread is only cleared away while nobody has written in it, in the comments or the question box. */
const isUnused = async (thread, get = (q) => q.get()) =>
  thread.data()?.commentCount === 0 && (await get(thread.ref.collection('questions').limit(1))).empty;

/** One thread per book: two sessions on the same book share it, and fixing a typo renames it. */
async function syncBookThread(id, session) {
  const syncRef = db.doc(`sessionSync/${id}`);
  await db.runTransaction(async (tx) => {
    const key = bookKey(session);
    const threadId = (await tx.get(syncRef)).data()?.threadId;
    const mine = threadId ? await tx.get(db.doc(`threads/${threadId}`)) : null;
    const sameBook = (await tx.get(db.collection('threads').where('bookKey', '==', key).limit(1))).docs[0];
    const sharedBy = threadId ? (await tx.get(db.collection('sessionSync').where('threadId', '==', threadId))).size : 0;
    const unused = mine?.exists && sharedBy <= 1 && await isUnused(mine, (q) => tx.get(q));
    const names = { title: session.book, bookAuthor: session.author, bookKey: key };

    if (sameBook) {
      if (sameBook.id === threadId) return void tx.update(sameBook.ref, names);
      tx.set(syncRef, { threadId: sameBook.id }, { merge: true });
      if (unused) tx.delete(mine.ref);
      return;
    }
    if (mine?.exists && sharedBy <= 1) return void tx.update(mine.ref, names);
    const thread = db.collection('threads').doc();
    tx.set(thread, {
      ...names, kind: 'book', body: '', authorId: null, commentCount: 0, reactions: {},
      createdAt: FieldValue.serverTimestamp(), lastActivityAt: FieldValue.serverTimestamp(),
    });
    tx.set(syncRef, { threadId: thread.id }, { merge: true });
  });
}

/** Records which sessions a book thread belongs to, and who picked the book, because they run its meeting guide. */
async function linkSessions(threadId) {
  await db.runTransaction(async (tx) => {
    const thread = await tx.get(db.doc(`threads/${threadId}`));
    const synced = (await tx.get(db.collection('sessionSync').where('threadId', '==', threadId))).docs;
    const sessions = synced.length ? await tx.getAll(...synced.map((d) => db.doc(`sessions/${d.id}`))) : [];
    if (!thread.exists) return;
    const current = sessions.filter((s) => s.exists);
    const pickerIds = [...new Set(current.map((s) => s.data().selectedById).filter(Boolean))];
    tx.update(thread.ref, { sessionIds: current.map((s) => s.id), pickerIds });
  });
}

export const onSessionWritten = onDocumentWritten({ document: 'sessions/{id}', secrets: [GOOGLE_CLIENT_SECRET] }, async (event) => {
  const { id } = event.params;
  // Events can arrive late or out of order, so work from the session as it is now.
  const session = (await db.doc(`sessions/${id}`).get()).data();
  if (session) {
    if (!event.data.before.exists) await finishRound(session);
    // A new title and author mean a different book, so everyone starts again. Fixing a typo in one of them doesn't.
    const [before, after] = [event.data.before.data(), event.data.after.data()];
    if (before && after && !samePart(before.book, after.book) && !samePart(before.author, after.author)) await clearFor('progress', id);
    const threadOf = async () => (await db.doc(`sessionSync/${id}`).get()).data()?.threadId;
    const was = await threadOf();
    await syncBookThread(id, session);
    for (const threadId of new Set([was, await threadOf()])) if (threadId) await linkSessions(threadId);
    await syncInvites(id);
    return;
  }
  const syncRef = db.doc(`sessionSync/${id}`);
  const sync = (await syncRef.get()).data();
  const old = event.data.before.data();
  if (sync?.calendar === 'sent' && old?.endsAt.toMillis() > Date.now()) {
    try { await calendar.cancelEvent({ ...google(), sessionId: id }); }
    catch (e) { logger.error(`Cancelling invites for session ${id} failed`, e); }
  }
  await syncRef.delete();
  // The app forgets the photos, but the files stay in the leader's Drive.
  const photos = await db.collection(`sessions/${id}/photos`).listDocuments();
  await Promise.all(photos.map((p) => p.delete()));
  await Promise.all(['reviews', 'progress'].map((c) => clearFor(c, id)));
  // The book thread stays if anyone has written in it or another session uses it.
  if (sync?.threadId) {
    const shared = await db.collection('sessionSync').where('threadId', '==', sync.threadId).limit(1).get();
    const thread = await db.doc(`threads/${sync.threadId}`).get();
    if (shared.empty && await isUnused(thread)) await thread.ref.delete();
    else await linkSessions(sync.threadId);
  }
});

async function recount(threadId, activity) {
  const thread = db.doc(`threads/${threadId}`);
  const total = (await thread.collection('comments').count().get()).data().count;
  const update = { commentCount: total };
  if (activity) update.lastActivityAt = FieldValue.serverTimestamp();
  // The thread may have just been deleted along with its comments.
  await thread.update(update).catch((e) => { if (e.code !== 5) throw e; });
}
export const onCommentCreated = onDocumentCreated('threads/{id}/comments/{commentId}', (e) => recount(e.params.id, true));
export const onCommentDeleted = onDocumentDeleted('threads/{id}/comments/{commentId}', (e) => recount(e.params.id, false));
export const onThreadDeleted = onDocumentDeleted('threads/{id}', (e) =>
  Promise.all(['comments', 'questions'].map((c) => db.recursiveDelete(db.collection(`threads/${e.params.id}/${c}`)))));
