import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, deleteField, collection, query, where, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { startFakeGoogle, touched } from './fake-google.js';
import { signUp, visitor, until, denied, closeAll, verify, PASSWORD } from './helpers.js';

let google, leader, ana, outsider;
const jpeg = 'data:image/jpeg;base64,/9j/4AAQ';
const session = (over = {}) => ({
  book: 'Piranesi', author: 'Susanna Clarke', selectedBy: 'Ana', venue: 'Corner Cafe', address: '1 Sample St',
  lat: 14.5, lng: 121, details: 'Bring a favourite quote', timeZone: 'Asia/Manila',
  startsAt: Timestamp.fromMillis(Date.now() + 7 * 864e5), endsAt: Timestamp.fromMillis(Date.now() + 7 * 864e5 + 72e5), ...over,
});
const thread = (uid, over = {}) => ({
  kind: 'member', title: 'Favourite cafes', body: 'Where next?', authorId: uid, createdAt: serverTimestamp(),
  lastActivityAt: serverTimestamp(), commentCount: 0, reactions: {}, ...over,
});
const comment = (uid, body = 'Hello') => ({ body, authorId: uid, createdAt: serverTimestamp(), reactions: {} });
const events = () => [...google.events.values()];
const guests = (book) => events().find((e) => e.summary === `GReads: ${book}`)?.attendees.map((a) => a.email).sort() ?? [];
const status = async (v, uid) => (await getDoc(doc(v.db, 'users', uid))).data()?.status;

before(async () => { google = await startFakeGoogle(); });
after(async () => { google.stop(); await closeAll(); });

test('the leader is approved after verifying the configured email, and not before', async () => {
  leader = await signUp('leader', { verified: false });
  assert.equal(await status(leader, leader.uid), 'unverified');
  await assert.rejects(leader.call('requestMembership'), /Verify your email/);
  await verify(leader);
  await leader.call('requestMembership');
  const me = (await getDoc(doc(leader.db, 'users', leader.uid))).data();
  assert.equal(me.status, 'approved');
  assert.equal(me.role, 'admin');
});

test('usernames are unique whatever the capitals, and bad input is refused', async () => {
  const v = visitor();
  const good = { username: 'someone', displayName: 'S', email: 's@example.com', password: PASSWORD };
  await assert.rejects(v.call('register', { ...good, username: 'LEADER' }), /taken/);
  await assert.rejects(v.call('register', { ...good, email: 'leader@example.com' }), /already has an account/);
  await assert.rejects(v.call('register', { ...good, password: 'short' }), /at least 10/);
  await assert.rejects(v.call('register', { ...good, username: '../x' }), /Usernames are/);
});

test('a verified newcomer waits for approval and can see nothing meanwhile', async () => {
  ana = await signUp('ana');
  assert.equal(await status(ana, ana.uid), 'pending');
  await denied(getDocs(query(collection(ana.db, 'profiles'), where('active', '==', true))));
  await denied(getDocs(collection(ana.db, 'sessions')));
  await denied(getDocs(collection(ana.db, 'threads')));
  await denied(getDoc(doc(ana.db, 'users', leader.uid)));
  await denied(updateDoc(doc(ana.db, 'users', ana.uid), { status: 'approved' }));
  await denied(ana.call('reviewMember', { uid: ana.uid, action: 'approve' }));
  const nobody = visitor();
  await denied(getDocs(query(collection(nobody.db, 'profiles'), where('active', '==', true))));
});

test('the leader approves, and an unverified person cannot be approved', async () => {
  await leader.call('reviewMember', { uid: ana.uid, action: 'approve' });
  assert.equal(await status(ana, ana.uid), 'approved');
  const { docs } = await getDocs(query(collection(ana.db, 'profiles'), where('active', '==', true)));
  assert.deepEqual(docs.map((d) => d.data().username).sort(), ['ana', 'leader']);
  assert.ok(!JSON.stringify(docs.map((d) => d.data())).includes('@'), 'profiles must not contain emails');
  outsider = await signUp('outsider', { verified: false });
  await assert.rejects(leader.call('reviewMember', { uid: outsider.uid, action: 'approve' }), /verified/);
});

test('signing in by username works, hides emails, and locks after repeated failures', async () => {
  const v = visitor();
  const { email } = await v.call('loginWithUsername', { username: 'Ana', password: PASSWORD });
  await signInWithEmailAndPassword(v.auth, email, PASSWORD);
  await assert.rejects(v.call('loginWithUsername', { username: 'nobody', password: 'x' }), /don’t match/);
  for (let i = 0; i < 8; i++) await assert.rejects(v.call('loginWithUsername', { username: 'outsider', password: 'wrong' }), /don’t match/);
  await assert.rejects(v.call('loginWithUsername', { username: 'outsider', password: PASSWORD }), /Too many tries/);
});

test('members edit only their own profile and photo, within limits', async () => {
  const mine = doc(ana.db, 'profiles', ana.uid);
  await updateDoc(mine, { bio: 'Hi', genre: 'Fantasy', topBooks: ['Piranesi', 'Emma', 'Dune'] });
  await denied(updateDoc(mine, { topBooks: ['1', '2', '3', '4'] }));
  await denied(updateDoc(mine, { active: false }));
  await denied(updateDoc(mine, { username: 'leader' }));
  await denied(updateDoc(doc(ana.db, 'profiles', leader.uid), { bio: 'hacked' }));
  await setDoc(doc(ana.db, 'avatars', ana.uid), { data: jpeg });
  await denied(setDoc(doc(ana.db, 'avatars', ana.uid), { data: 'data:image/svg+xml;base64,AAAA' }));
  await denied(setDoc(doc(ana.db, 'avatars', leader.uid), { data: jpeg }));
  await denied(getDoc(doc(outsider.db, 'avatars', ana.uid)));
});

test('a member’s reading challenge is theirs alone, and only takes real slots and covers', async () => {
  const slot = (v, uid, id = 'future', year = '2027') => doc(v.db, `challenges/${uid}/${year}/${id}`);
  const book = { title: 'Station Eleven', author: 'Emily St. John Mandel', year: 2014, cover: 'ol:123' };
  await setDoc(slot(ana, ana.uid), book);
  await setDoc(slot(ana, ana.uid), { ...book, year: null, cover: null });
  await setDoc(slot(ana, ana.uid), { ...book, cover: 'gb:a_B-9' });
  assert.equal((await getDocs(collection(ana.db, `challenges/${ana.uid}/2027`))).size, 1);
  await denied(setDoc(slot(ana, ana.uid, 'other'), book));
  await denied(setDoc(slot(ana, ana.uid, 'future', '2099'), book));
  await denied(setDoc(slot(ana, ana.uid), { ...book, cover: 'https://example.com/x.jpg' }));
  await denied(setDoc(slot(ana, ana.uid), { ...book, title: '' }));
  await denied(setDoc(slot(ana, leader.uid), book));
  await denied(getDoc(slot(leader, ana.uid)));
  await denied(setDoc(slot(outsider, outsider.uid), book));
  await deleteDoc(slot(ana, ana.uid));
});

test('a session made before connecting the calendar gets invites once it is connected', async () => {
  await denied(setDoc(doc(ana.db, 'sessions', 'x'), session()));
  await denied(setDoc(doc(leader.db, 'sessions', 'x'), session({ endsAt: Timestamp.fromMillis(0) })));
  await setDoc(doc(leader.db, 'sessions', 'jan'), session());
  await until(async () => (await getDoc(doc(leader.db, 'sessionSync', 'jan'))).data()?.calendar === 'not_connected', 'sync state');
  await denied(ana.call('calendarConnectUrl'));

  const { url } = await leader.call('calendarConnectUrl');
  const state = new URL(url).searchParams.get('state');
  const callback = (s) => fetch(`http://127.0.0.1:5001/demo-greads/asia-southeast1/calendarCallback?code=c&state=${s}`, { redirect: 'manual' });
  assert.match((await callback('0'.repeat(48))).headers.get('location'), /calendar=expired/);
  google.state.allowDrive = false;
  const { url: other } = await leader.call('calendarConnectUrl');
  assert.match((await callback(new URL(other).searchParams.get('state'))).headers.get('location'), /calendar=nophotos/);
  google.state.allowDrive = true;
  assert.match((await callback(state)).headers.get('location'), /calendar=connected/);
  assert.equal(google.log.filter((l) => l.method === 'POST' && l.path.endsWith('/calendars')).length, 1, 'reconnecting reuses the calendar');
  assert.match((await callback(state)).headers.get('location'), /calendar=expired/, 'a link works once');

  assert.deepEqual(guests('Piranesi'), ['ana@example.com', 'leader@example.com']);
  const event = events()[0];
  assert.equal(event.location, 'Corner Cafe, 1 Sample St');
  assert.match(event.description, /Book: Piranesi by Susanna Clarke\nSelected by: Ana/);
  assert.equal(event.start.timeZone, 'Asia/Manila');
  assert.equal(event.guestsCanSeeOtherGuests, false);
  assert.equal(google.log.find((l) => l.method === 'POST' && l.path.endsWith('/events')).updates, 'all');
  await denied(getDoc(doc(leader.db, 'private', 'calendar')));
});

test('someone approved later is invited, replies survive, and removal withdraws the invite and access', async () => {
  const event = events()[0];
  event.attendees.find((a) => a.email.startsWith('ana')).responseStatus = 'accepted';
  const ben = await signUp('ben');
  await leader.call('reviewMember', { uid: ben.uid, action: 'approve' });
  await until(() => guests('Piranesi').includes('ben@example.com'), 'Ben to be invited');
  assert.equal(events()[0].attendees.find((a) => a.email.startsWith('ana')).responseStatus, 'accepted');
  await leader.call('reviewMember', { uid: ben.uid, action: 'reject' });
  await until(() => !guests('Piranesi').includes('ben@example.com'), 'Ben to be uninvited');
  await denied(getDocs(collection(ben.db, 'sessions')));
  await denied(getDoc(doc(ana.db, 'profiles', ben.uid)));
});

const replies = async (v, id) => (await getDoc(doc(v.db, 'replies', id))).data()?.byMember;
/** Google's alert that something in the club calendar changed. */
const alert = (over = {}) => {
  const { id, token } = google.state.channels.at(-1);
  return fetch('http://127.0.0.1:5001/demo-greads/asia-southeast1/calendarChanged', {
    method: 'POST', headers: { 'X-Goog-Channel-ID': id, 'X-Goog-Channel-Token': token, 'X-Goog-Resource-State': 'exists', ...over },
  });
};
const answer = (name, responseStatus) => {
  const [id, event] = [...google.events].find(([, e]) => e.summary === 'GReads: Piranesi');
  google.events.set(id, touched({ ...event, attendees: event.attendees.map((a) => (a.email.startsWith(name) ? { ...a, responseStatus } : a)) }));
};

test('replies in Google Calendar show up for members, by member and never by email', async () => {
  assert.equal(google.state.channels.length, 1, 'connecting twice asks for alerts once');
  assert.equal(google.state.channels[0].address, 'http://127.0.0.1:5000/hooks/calendar');
  await until(async () => (await replies(ana, 'jan'))?.[ana.uid] === 'yes', 'the reply given earlier');
  assert.deepEqual(await replies(ana, 'jan'), { [ana.uid]: 'yes', [leader.uid]: 'none' });

  answer('leader', 'declined'); answer('ana', 'tentative');
  assert.equal((await alert({ 'X-Goog-Channel-Token': 'forged' })).status, 204);
  assert.equal((await replies(ana, 'jan'))[ana.uid], 'yes', 'a forged alert does nothing');
  assert.equal((await alert()).status, 204);
  assert.deepEqual(await replies(ana, 'jan'), { [ana.uid]: 'maybe', [leader.uid]: 'no' });

  assert.ok(!JSON.stringify((await getDoc(doc(ana.db, 'replies', 'jan'))).data()).includes('@'));
  await denied(getDoc(doc(outsider.db, 'replies', 'jan')));
  await denied(setDoc(doc(ana.db, 'replies', 'jan'), { byMember: { [ana.uid]: 'yes' } }));
  await denied(setDoc(doc(leader.db, 'replies', 'jan'), { byMember: {} }));
});

test('the regular check catches replies Google sent no alert for, and renews the alerts before they run out', async () => {
  Object.assign(process.env, { FUNCTIONS_EMULATOR: 'true', FAKE_GOOGLE_URL: 'http://127.0.0.1:9555', APP_URL: 'http://127.0.0.1:5000', GOOGLE_CLIENT_ID: 'demo', GOOGLE_CLIENT_SECRET: 'demo' });
  const { checkReplies } = await import('../functions/index.js');
  const { credentialsRef } = await import('../functions/calendar.js');
  const [first] = google.state.channels;
  answer('leader', 'accepted');
  await checkReplies.run({});
  assert.equal((await replies(ana, 'jan'))[leader.uid], 'yes');
  assert.deepEqual(google.state.channels, [first], 'alerts with days left are kept');

  await credentialsRef().update({ 'channel.expiresAt': Date.now() + 864e5 });
  await checkReplies.run({});
  assert.equal(google.state.channels.length, 1, 'the old alerts are stopped');
  assert.notEqual(google.state.channels[0].id, first.id);
  answer('leader', 'declined');
  assert.equal((await alert()).status, 204);
  assert.equal((await replies(ana, 'jan'))[leader.uid], 'no', 'the new alerts work');
});

const bookThreads = async () => (await getDocs(query(collection(ana.db, 'threads'), where('kind', '==', 'book')))).docs;

test('each book gets exactly one thread, shared between its sessions', async () => {
  assert.deepEqual((await bookThreads()).map((d) => d.data().title), ['Piranesi']);
  await setDoc(doc(leader.db, 'sessions', 'jan2'), session({ book: 'PIRANESI ' }));
  await until(async () => (await getDoc(doc(leader.db, 'sessionSync', 'jan2'))).data()?.threadId, 'second session');
  assert.equal((await bookThreads()).length, 1);
  await setDoc(doc(leader.db, 'sessions', 'feb'), session({ book: 'Ema', author: 'Jane Austen' }));
  await until(async () => (await bookThreads()).length === 2, 'the February thread');
  await updateDoc(doc(leader.db, 'sessions', 'feb'), { book: 'Emma' });
  await until(async () => (await bookThreads()).some((d) => d.data().title === 'Emma'), 'the rename');
  assert.equal((await bookThreads()).length, 2);
});

test('a past session is recorded without inviting anyone', async () => {
  const past = Date.now() - 30 * 864e5;
  await setDoc(doc(leader.db, 'sessions', 'nov'), session({ book: 'Kindred', startsAt: Timestamp.fromMillis(past), endsAt: Timestamp.fromMillis(past + 72e5) }));
  await until(async () => (await getDoc(doc(leader.db, 'sessionSync', 'nov'))).data()?.calendar === 'past', 'past state');
  assert.deepEqual(guests('Kindred'), []);
});

test('a leader records who came once the session has started, and members can see it', async () => {
  const sheet = (v, id = 'nov') => doc(v.db, 'attendance', id);
  const came = (...present) => ({ present, savedAt: serverTimestamp() });
  await setDoc(sheet(leader), came(ana.uid));
  await setDoc(sheet(leader), came(ana.uid, leader.uid));
  assert.deepEqual((await getDoc(sheet(ana))).data().present, [ana.uid, leader.uid]);
  await denied(setDoc(sheet(ana), came(ana.uid)));
  await denied(setDoc(sheet(leader, 'jan'), came(ana.uid)));
  await denied(setDoc(sheet(leader, 'missing'), came(ana.uid)));
  await denied(setDoc(sheet(leader), { ...came(), extra: 1 }));
  await denied(getDoc(sheet(outsider)));
});

const driveFiles = () => [...google.state.files.values()];
const photosOf = async (v, id) => (await getDocs(collection(v.db, `sessions/${id}/photos`))).docs;

test('members add photos to the leader’s Drive, all in one folder per session', async () => {
  await Promise.all([ana.call('addPhoto', { sessionId: 'nov', jpeg }), leader.call('addPhoto', { sessionId: 'nov', jpeg })]);
  const folders = driveFiles().filter((f) => f.mimeType);
  assert.equal(folders.length, 2, 'one club folder and one session folder, even when two people upload at once');
  assert.match(folders[1].name, /^\d{4}-\d\d-\d\d Kindred, Corner Cafe$/);
  assert.deepEqual(folders[1].parents, [folders[0].id]);
  const saved = driveFiles().filter((f) => f.content);
  assert.ok(saved.every((f) => f.parents[0] === folders[1].id));
  assert.ok(saved.some((f) => f.name.endsWith('Kindred, by ana.jpg')));
  const [first] = await photosOf(ana, 'nov');
  assert.equal((await ana.call('getPhoto', { sessionId: 'nov', photoId: first.id })).jpeg, jpeg);
});

test('members can’t change, delete or plant photos, not even their own', async () => {
  const own = (await photosOf(ana, 'nov')).find((d) => d.data().authorId === ana.uid);
  const count = driveFiles().length;
  await denied(ana.call('deletePhoto', { sessionId: 'nov', photoId: own.id }));
  await denied(deleteDoc(own.ref));
  await denied(updateDoc(own.ref, { authorId: leader.uid }));
  await denied(setDoc(doc(ana.db, 'sessions/nov/photos/other-file'), { authorId: ana.uid }));
  await denied(outsider.call('addPhoto', { sessionId: 'nov', jpeg }));
  await denied(outsider.call('getPhoto', { sessionId: 'nov', photoId: own.id }));
  await denied(visitor().call('getPhoto', { sessionId: 'nov', photoId: own.id }));
  assert.equal((await ana.call('getPhoto', { sessionId: 'nov', photoId: 'other-file' })).jpeg, null);
  await assert.rejects(ana.call('addPhoto', { sessionId: 'jan', jpeg }), /once the session starts/);
  await assert.rejects(ana.call('addPhoto', { sessionId: 'nov', jpeg: 'data:image/jpeg;base64,PHN2Zz4=' }), /isn’t a photo/);
  assert.equal(driveFiles().length, count);
  assert.ok(driveFiles().every((f) => !f.trashed));
});

test('the leader can remove a photo, and deleting one in Drive hides it in the app', async () => {
  const [a, b] = await photosOf(leader, 'nov');
  await leader.call('deletePhoto', { sessionId: 'nov', photoId: a.id });
  assert.equal(google.state.files.get(a.id).trashed, true);
  assert.equal((await photosOf(ana, 'nov')).length, 1);
  google.state.files.get(b.id).trashed = true;
  assert.equal((await ana.call('getPhoto', { sessionId: 'nov', photoId: b.id })).jpeg, null);
  google.state.files.get(b.id).trashed = false;
  assert.equal((await ana.call('getPhoto', { sessionId: 'nov', photoId: b.id })).jpeg, jpeg);
  for (const f of driveFiles()) f.trashed = true; // the leader bins the whole folder
  const { id } = await ana.call('addPhoto', { sessionId: 'nov', jpeg });
  const parent = google.state.files.get(google.state.files.get(id).parents[0]);
  assert.equal(parent.trashed, false, 'a new folder is made');
});

test('cancelling a session cancels the event and removes its unused thread', async () => {
  await deleteDoc(doc(leader.db, 'sessions', 'feb'));
  await until(() => events().find((e) => e.summary === 'GReads: Emma')?.status === 'cancelled', 'the cancellation');
  await until(async () => !(await bookThreads()).some((d) => d.data().title === 'Emma'), 'thread removal');
  assert.equal(await replies(ana, 'feb'), undefined);
});

test('members post, comment and react, but only as themselves', async () => {
  const ref = await addDoc(collection(ana.db, 'threads'), thread(ana.uid));
  await denied(addDoc(collection(ana.db, 'threads'), thread(leader.uid)));
  await denied(addDoc(collection(ana.db, 'threads'), thread(ana.uid, { kind: 'book' })));
  await denied(addDoc(collection(outsider.db, 'threads'), thread(outsider.uid)));

  const asLeader = doc(leader.db, 'threads', ref.id);
  const c = await addDoc(collection(asLeader, 'comments'), comment(leader.uid));
  await until(async () => (await getDoc(ref)).data().commentCount === 1, 'comment count');
  await denied(addDoc(collection(asLeader, 'comments'), comment(ana.uid)));

  const asAna = doc(ana.db, c.path);
  await updateDoc(asAna, { [`reactions.${ana.uid}`]: '❤️' });
  await updateDoc(asAna, { [`reactions.${ana.uid}`]: '📚' });
  await denied(updateDoc(asAna, { [`reactions.${ana.uid}`]: 'rude' }));
  await denied(updateDoc(asAna, { [`reactions.${leader.uid}`]: '👍' }));
  await denied(updateDoc(asAna, { body: 'changed' }));
  await updateDoc(asAna, { [`reactions.${ana.uid}`]: deleteField() });
  await denied(deleteDoc(asAna));
  await denied(deleteDoc(doc(ana.db, 'threads', (await bookThreads())[0].id)));

  await deleteDoc(ref);
  await until(async () => (await getDocs(collection(ana.db, `threads/${ref.id}/comments`))).empty, 'comment cleanup');
});

test('a lost Google connection is reported to the leader', async () => {
  google.state.refuseRefresh = true;
  await updateDoc(doc(leader.db, 'sessions', 'jan'), { details: 'New plan' });
  await until(async () => (await getDoc(doc(leader.db, 'sessionSync', 'jan'))).data()?.calendar === 'failed', 'failed state');
  const settings = (await getDoc(doc(leader.db, 'settings', 'calendar'))).data();
  assert.equal(settings.connected, false);
  assert.match(settings.error, /Connect it again/);
});

const suggestion = (uid, over = {}) => ({
  title: 'Mexican Gothic', author: 'Silvia Moreno-Garcia', year: 2020, cover: null, note: 'Spooky', suggestedBy: uid,
  createdAt: serverTimestamp(), votes: { [uid]: true }, ...over,
});
const round = async (v) => (await getDoc(doc(v.db, 'settings', 'nextBook'))).data();

test('members suggest books and vote once each, only as themselves', async () => {
  const list = collection(ana.db, 'suggestions');
  await denied(addDoc(list, suggestion(leader.uid)));
  await denied(addDoc(list, suggestion(ana.uid, { votes: { [ana.uid]: true, [leader.uid]: true } })));
  await denied(addDoc(list, suggestion(ana.uid, { title: '' })));
  await denied(addDoc(list, suggestion(ana.uid, { cover: 'https://example.com/x.jpg' })));
  await denied(addDoc(collection(outsider.db, 'suggestions'), suggestion(outsider.uid)));
  await denied(getDocs(collection(outsider.db, 'suggestions')));

  await setDoc(doc(list, 'gothic'), suggestion(ana.uid));
  await setDoc(doc(leader.db, 'suggestions', 'ove'), suggestion(leader.uid, { title: 'A Man Called Ove', author: 'Fredrik Backman' }));
  const ove = doc(ana.db, 'suggestions', 'ove');
  await updateDoc(ove, { [`votes.${ana.uid}`]: true });
  assert.equal(Object.keys((await getDoc(ove)).data().votes).length, 2);
  await denied(updateDoc(ove, { [`votes.${ana.uid}`]: 5 }));
  await denied(updateDoc(ove, { [`votes.${leader.uid}`]: deleteField() }));
  await denied(updateDoc(ove, { title: 'Changed' }));
  await denied(updateDoc(doc(outsider.db, 'suggestions', 'ove'), { [`votes.${outsider.uid}`]: true }));
  await updateDoc(ove, { [`votes.${ana.uid}`]: deleteField() });
  await denied(deleteDoc(ove));
});

test('the leader draws a current member, and only that member chooses the book', async () => {
  await denied(ana.call('drawPicker', { uids: [ana.uid] }));
  await denied(setDoc(doc(leader.db, 'settings', 'nextBook'), { pickerId: leader.uid, pick: null }));
  await assert.rejects(leader.call('drawPicker', { uids: [] }), /who is in the draw/);
  await assert.rejects(leader.call('drawPicker', { uids: [outsider.uid] }), /Nobody in the draw/);
  await denied(ana.call('pickNextBook', { id: 'gothic' }));

  await leader.call('drawPicker', { uids: [ana.uid, outsider.uid] });
  assert.equal((await round(ana)).pickerId, ana.uid, 'people who aren’t members can’t be drawn');
  await denied(leader.call('pickNextBook', { id: 'gothic' }));
  await assert.rejects(ana.call('pickNextBook', { id: 'missing' }), /was removed/);
  await ana.call('pickNextBook', { id: 'ove' });
  await ana.call('pickNextBook', { id: 'gothic' });
  assert.equal((await round(ana)).pick.title, 'Mexican Gothic');

  await leader.call('drawPicker', { uids: [leader.uid] });
  assert.equal((await round(ana)).pick, null, 'drawing again clears the choice');
  await denied(ana.call('pickNextBook', { id: 'gothic' }));
});

test('adding the chosen book’s session finishes the round and keeps the other suggestions', async () => {
  await leader.call('pickNextBook', { id: 'gothic' });
  await setDoc(doc(leader.db, 'sessions', 'other'), session({ book: 'Beloved' }));
  await until(async () => (await getDoc(doc(leader.db, 'sessionSync', 'other'))).data()?.threadId, 'the unrelated session');
  assert.equal((await round(ana)).pick.title, 'Mexican Gothic', 'another book leaves the round alone');
  await setDoc(doc(leader.db, 'sessions', 'next'), session({ book: 'Mexican gothic', author: '' }));
  await until(async () => (await round(ana)).pickerId === null, 'the round to finish');
  const left = (await getDocs(collection(ana.db, 'suggestions'))).docs.map((d) => d.id);
  assert.deepEqual(left, ['ove']);
});

const question = (uid, over = {}) => ({ text: 'Would you leave the House?', authorId: uid, createdAt: serverTimestamp(), guideAt: null, ...over });
const threadFor = async (v, id) => (await getDocs(query(collection(v.db, 'threads'), where('sessionIds', 'array-contains', id)))).docs[0];

test('whoever picked the book runs its meeting guide, and other members fill the question box', async () => {
  const ben = await signUp('guide_ben');
  await leader.call('reviewMember', { uid: ben.uid, action: 'approve' });
  await setDoc(doc(leader.db, 'sessions', 'guide'), session({ book: 'Circe', author: 'Madeline Miller', selectedById: ana.uid }));
  const { id } = await until(() => threadFor(ana, 'guide'), 'the thread to be linked to its session');
  const box = (v) => collection(v.db, `threads/${id}/questions`);
  const at = (v, q) => doc(v.db, `threads/${id}/questions/${q}`);
  assert.deepEqual((await getDoc(doc(ana.db, 'threads', id))).data().pickerIds, [ana.uid]);

  await setDoc(at(ben, 'ben1'), question(ben.uid));
  await setDoc(at(ana, 'ana1'), question(ana.uid, { guideAt: serverTimestamp() }));
  await denied(addDoc(box(ben), question(ben.uid, { guideAt: serverTimestamp() })));
  await denied(addDoc(box(ben), question(ana.uid)));
  await denied(addDoc(box(ben), question(ben.uid, { text: '' })));
  await denied(addDoc(box(outsider), question(outsider.uid)));
  await denied(getDocs(box(outsider)));
  await denied(updateDoc(doc(ben.db, 'threads', id), { pickerIds: [ben.uid] }));

  await updateDoc(at(ben, 'ben1'), { text: 'Reworded' });
  await denied(updateDoc(at(ben, 'ben1'), { guideAt: serverTimestamp() }));
  await denied(updateDoc(at(ana, 'ben1'), { text: 'Not my words' }));
  await updateDoc(at(ana, 'ben1'), { guideAt: serverTimestamp() });
  await denied(updateDoc(at(ben, 'ben1'), { text: 'Changed once chosen' }));
  await denied(deleteDoc(at(ben, 'ben1')));
  await denied(deleteDoc(at(ben, 'ana1')));
  await updateDoc(at(ana, 'ana1'), { text: 'The picker can still edit their own' });
  await updateDoc(at(leader, 'ben1'), { guideAt: null });
  await deleteDoc(at(ben, 'ben1'));

  const chat = await addDoc(collection(ben.db, 'threads'), thread(ben.uid));
  await denied(addDoc(collection(chat, 'questions'), question(ben.uid)));

  // Handing the book to someone else hands over the guide.
  await updateDoc(doc(leader.db, 'sessions', 'guide'), { selectedById: ben.uid });
  await until(async () => (await getDoc(doc(ana.db, 'threads', id))).data().pickerIds[0] === ben.uid, 'the new picker');
  await denied(updateDoc(at(ana, 'ana1'), { guideAt: null }));
  await updateDoc(at(ben, 'ana1'), { guideAt: null });

  // A thread with questions outlives its session, even without comments. Deleting it clears them.
  await deleteDoc(doc(leader.db, 'sessions', 'guide'));
  await until(async () => (await getDoc(doc(ana.db, 'threads', id))).data()?.pickerIds.length === 0, 'the session to be unlinked');
  await deleteDoc(doc(leader.db, 'threads', id));
  await until(async () => (await getDocs(box(ana))).empty, 'question cleanup');
});
