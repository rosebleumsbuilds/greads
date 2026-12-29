import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, deleteField, collection, query, where, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { startFakeGoogle } from './fake-google.js';
import { signUp, joining, visitor, until, denied, closeAll, verify, PASSWORD, PROJECT } from './helpers.js';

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
  const good = { ...joining('someone'), email: 's@example.com', password: PASSWORD };
  await assert.rejects(v.call('register', { ...good, username: 'LEADER' }), /taken/);
  await assert.rejects(v.call('register', { ...good, email: 'leader@example.com' }), /already has an account/);
  await assert.rejects(v.call('register', { ...good, password: 'short' }), /at least 10/);
  for (const username of ['../x', 'four', '1reader', 'dot.name', 'dash-name', 'a'.repeat(21)]) await assert.rejects(v.call('register', { ...good, username }), /Usernames are/, username);
  for (const lastName of ['', '  ', undefined]) await assert.rejects(v.call('register', { ...good, lastName }), /first and last name/);
  await assert.rejects(v.call('register', { ...good, answers: { ...good.answers, hope: ' ' } }), /all three questions/);
  await assert.rejects(v.call('register', { ...good, answers: { ...good.answers, book: 'x'.repeat(301) } }), /under 300/);
  await assert.rejects(v.call('register', { ...good, acceptedTerms: undefined }), /Accept the Terms/);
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
  assert.deepEqual(docs.map((d) => d.data().username).sort(), ['ana_reads', 'leader']);
  assert.ok(!JSON.stringify(docs.map((d) => d.data())).includes('Friends'), 'other members must not see anyone’s answers');
  const account = (await getDoc(doc(leader.db, 'users', ana.uid))).data();
  assert.deepEqual([account.firstName, account.lastName, account.displayName, account.answers.hope], ['ana', 'Reader', 'ana Reader', 'Friends']);
  await denied(getDoc(doc(ana.db, 'users', leader.uid)));
  assert.ok(!JSON.stringify(docs.map((d) => d.data())).includes('@'), 'profiles must not contain emails');
  outsider = await signUp('outsider', { verified: false });
  await assert.rejects(leader.call('reviewMember', { uid: outsider.uid, action: 'approve' }), /verified/);
});

test('a member from before there were terms accepts them once before seeing anything', async () => {
  const saved = async () => (await getDoc(doc(ana.db, 'users', ana.uid))).data().termsAcceptedAt;
  // The emulator lets its owner past the rules, which is how an older account is made here.
  const url = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/users/${ana.uid}?updateMask.fieldPaths=termsAcceptedAt`;
  const res = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{"fields":{}}' });
  assert.equal(res.status, 200);
  assert.equal(await saved(), undefined);
  await denied(getDocs(collection(ana.db, 'sessions')));
  await denied(ana.call('getPhoto', { sessionId: 'x', photoId: 'x' }));
  await denied(updateDoc(doc(ana.db, 'users', ana.uid), { termsAcceptedAt: serverTimestamp() }));
  await denied(visitor().call('acceptTerms'));

  await ana.call('acceptTerms');
  const first = await saved();
  await getDocs(collection(ana.db, 'sessions'));
  await ana.call('acceptTerms');
  assert.ok(first.isEqual(await saved()), 'the first acceptance is kept');
});

test('signing in by username works, hides emails, and locks after repeated failures', async () => {
  const v = visitor();
  const { email } = await v.call('loginWithUsername', { username: 'Ana_Reads', password: PASSWORD });
  await signInWithEmailAndPassword(v.auth, email, PASSWORD);
  await assert.rejects(v.call('loginWithUsername', { username: 'nobody', password: 'x' }), /don’t match/);
  for (let i = 0; i < 8; i++) await assert.rejects(v.call('loginWithUsername', { username: 'outsider', password: 'wrong' }), /don’t match/);
  await assert.rejects(v.call('loginWithUsername', { username: 'outsider', password: PASSWORD }), /Too many tries/);
});

test('members change their own username, as long as it’s free and follows the rules', async () => {
  const named = async (db = ana.db) => [(await getDoc(doc(db, 'profiles', ana.uid))).data().username, (await getDoc(doc(db, 'users', ana.uid))).data().username];
  const signIn = (username) => visitor().call('loginWithUsername', { username, password: PASSWORD });
  await assert.rejects(ana.call('changeUsername', { username: 'LEADER' }), /taken/);
  await assert.rejects(ana.call('changeUsername', { username: '2fast' }), /Usernames are/);
  await denied(outsider.call('changeUsername', { username: 'sneaky' }));
  await ana.call('changeUsername', { username: 'ANA_reads' }); // only the capitals
  assert.deepEqual(await named(), ['ANA_reads', 'ANA_reads']);
  await ana.call('changeUsername', { username: 'ana_2027' });
  assert.deepEqual(await named(), ['ana_2027', 'ana_2027']);
  assert.equal((await signIn('ana_2027')).email, ana.email);
  await assert.rejects(signIn('ana_reads'), /don’t match/);
  // Two people after the same free name: exactly one gets it. The old name is free again too.
  const tries = await Promise.allSettled([ana.call('changeUsername', { username: 'ana_reads' }), leader.call('changeUsername', { username: 'ana_reads' })]);
  assert.equal(tries.filter((t) => t.status === 'fulfilled').length, 1);
  await Promise.all([[ana, 'ana_final'], [leader, 'the_leader']].map(([v, username]) => v.call('changeUsername', { username })));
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
  assert.ok(saved.some((f) => f.name.endsWith('Kindred, by ana Reader.jpg')));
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

test('a member can leave and ask for their data to be deleted, and their posts stay without a name', async () => {
  const cara = await signUp('cara');
  await leader.call('reviewMember', { uid: cara.uid, action: 'approve' });
  await until(() => guests('Piranesi').includes('cara@example.com'), 'Cara to be invited');
  await setDoc(doc(cara.db, 'avatars', cara.uid), { data: jpeg });
  await setDoc(doc(cara.db, `challenges/${cara.uid}/2027/future`), { title: 'Emma', author: 'Jane Austen', year: 1815, cover: null });
  await setDoc(doc(cara.db, 'progress', `jan_${cara.uid}`), { sessionId: 'jan', uid: cara.uid, percent: 10, updatedAt: serverTimestamp() });
  await setDoc(doc(cara.db, 'reviews', `nov_${cara.uid}`), { sessionId: 'nov', uid: cara.uid, stars: 5, text: 'Loved it', updatedAt: serverTimestamp() });
  const post = await addDoc(collection(cara.db, 'threads'), thread(cara.uid));
  await addDoc(collection(cara.db, `threads/${post.id}/comments`), comment(cara.uid));
  const cafe = await addDoc(collection(cara.db, 'cafes'), {
    venue: 'Page & Pour', address: '', lat: 14.5, lng: 121, note: '', suggestedBy: cara.uid, createdAt: serverTimestamp(), votes: { [cara.uid]: true },
  });
  await cara.call('addPhoto', { sessionId: 'nov', jpeg });
  const photo = (await photosOf(ana, 'nov')).find((d) => d.data().authorId === cara.uid);
  await updateDoc(doc(leader.db, 'sessions', 'nov'), { selectedBy: 'cara', selectedById: cara.uid });

  await assert.rejects(leader.call('leaveClub'), /Leaders can’t leave/);
  await assert.rejects(leader.call('deleteMember', { uid: cara.uid }), /Remove them/);
  await assert.rejects(cara.call('requestDeletion'), /Leave the club first/);
  await cara.call('leaveClub', { deleteData: true });
  const account = async () => (await getDoc(doc(leader.db, 'users', cara.uid))).data();
  assert.equal((await account()).status, 'rejected');
  assert.ok((await account()).deletionRequestedAt);
  await denied(getDocs(collection(cara.db, 'sessions')));
  await until(() => !guests('Piranesi').includes('cara@example.com'), 'Cara to be uninvited');
  await cara.call('requestDeletion', { cancel: true });
  assert.equal((await account()).deletionRequestedAt, undefined);
  await cara.call('requestDeletion');
  assert.ok((await account()).deletionRequestedAt);

  await denied(cara.call('deleteMember', { uid: cara.uid }));
  await denied(ana.call('deleteMember', { uid: cara.uid }));
  google.state.files.delete(photo.id); // already gone from Drive, which must not get in the way
  await leader.call('deleteMember', { uid: cara.uid });

  assert.equal(await account(), undefined);
  // Reads past the rules, to be sure nothing is left behind.
  const left = async (path) => (await fetch(`http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } })).status;
  for (const path of [`users/${cara.uid}`, `profiles/${cara.uid}`, `avatars/${cara.uid}`, 'usernames/cara_reads', `challenges/${cara.uid}/2027/future`, `progress/jan_${cara.uid}`, `sessions/nov/photos/${photo.id}`]) {
    assert.equal(await left(path), 404, path);
  }
  assert.equal(await left(`reviews/nov_${cara.uid}`), 200);
  assert.equal(await left(`threads/${post.id}`), 200);
  assert.equal((await getDocs(collection(ana.db, `threads/${post.id}/comments`))).size, 1);
  assert.deepEqual((await getDoc(doc(ana.db, 'cafes', cafe.id))).data().votes, {});
  const nov = (await getDoc(doc(ana.db, 'sessions', 'nov'))).data();
  assert.deepEqual([nov.selectedBy, nov.selectedById], ['(Deleted member)', null]);
  await assert.rejects(signInWithEmailAndPassword(visitor().auth, cara.email, PASSWORD));
  await assert.rejects(cara.call('chooseUsername', joining('cara')), /Sign out, then sign in/);
  // The name is free again, and coming back starts afresh.
  const again = await signUp('cara');
  assert.equal(await status(again, again.uid), 'pending');

  // Later tests start without any of this.
  for (const ref of [doc(leader.db, 'reviews', `nov_${cara.uid}`), doc(leader.db, 'threads', post.id), doc(leader.db, 'cafes', cafe.id)]) await deleteDoc(ref);
});

test('cancelling a session cancels the event and removes its unused thread', async () => {
  await deleteDoc(doc(leader.db, 'sessions', 'feb'));
  await until(() => events().find((e) => e.summary === 'GReads: Emma')?.status === 'cancelled', 'the cancellation');
  await until(async () => !(await bookThreads()).some((d) => d.data().title === 'Emma'), 'thread removal');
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

const review = (uid, sessionId, over = {}) => ({ sessionId, uid, stars: 4, text: 'Loved the statues', updatedAt: serverTimestamp(), ...over });

test('members rate a book once its session has ended, once each and only as themselves', async () => {
  const at = (v, sessionId, uid = v.uid) => doc(v.db, 'reviews', `${sessionId}_${uid}`);
  const past = Date.now() - 864e5;
  const ended = { startsAt: Timestamp.fromMillis(past), endsAt: Timestamp.fromMillis(past + 72e5) };
  await setDoc(doc(leader.db, 'sessions', 'rated'), session({ book: 'Babel', author: 'R. F. Kuang', cover: 'ol:123', ...ended }));
  await denied(updateDoc(doc(leader.db, 'sessions', 'rated'), { cover: 'https://example.com/x.jpg' }));

  await setDoc(at(ana, 'rated'), review(ana.uid, 'rated'));
  await setDoc(at(ana, 'rated'), review(ana.uid, 'rated', { stars: null, text: '' }));
  await setDoc(at(leader, 'rated'), review(leader.uid, 'rated'));
  assert.equal((await getDocs(collection(ana.db, 'reviews'))).size, 2);

  await denied(setDoc(at(ana, 'jan'), review(ana.uid, 'jan')));
  await denied(setDoc(at(ana, 'missing'), review(ana.uid, 'missing')));
  await denied(setDoc(doc(ana.db, 'reviews', 'second'), review(ana.uid, 'rated')));
  await denied(setDoc(at(ana, 'rated', leader.uid), review(leader.uid, 'rated')));
  for (const over of [{ stars: 0 }, { stars: 6 }, { stars: 3.5 }, { text: 'x'.repeat(141) }, { extra: true }]) await denied(setDoc(at(ana, 'rated'), review(ana.uid, 'rated', over)));
  await denied(getDocs(collection(outsider.db, 'reviews')));
  await denied(setDoc(at(outsider, 'rated'), review(outsider.uid, 'rated')));

  await denied(deleteDoc(at(ana, 'rated', leader.uid)));
  await deleteDoc(at(ana, 'rated'));
  await setDoc(at(ana, 'rated'), review(ana.uid, 'rated'));
  await deleteDoc(at(leader, 'rated', ana.uid));
  await setDoc(at(ana, 'rated'), review(ana.uid, 'rated'));

  await deleteDoc(doc(leader.db, 'sessions', 'rated'));
  await until(async () => (await getDocs(query(collection(ana.db, 'reviews'), where('sessionId', '==', 'rated')))).empty, 'review cleanup');
});

test('members suggest cafes and say they’d go, only as themselves', async () => {
  const cafe = (uid, over = {}) => ({ venue: 'Page & Pour', address: '2 Sample St', lat: 14.55, lng: 121.03, note: '', suggestedBy: uid, createdAt: serverTimestamp(), votes: { [uid]: true }, ...over });
  const at = (v, id) => doc(v.db, 'cafes', id);
  await setDoc(at(ana, 'pour'), cafe(ana.uid));
  await setDoc(at(leader, 'kettle'), cafe(leader.uid));
  for (const over of [{ suggestedBy: leader.uid }, { votes: { [leader.uid]: true } }, { venue: '' }, { lat: null, lng: null }, { lat: 91 }, { note: 'x'.repeat(301) }, { extra: 1 }]) await denied(setDoc(at(ana, 'bad'), cafe(ana.uid, over)));
  await denied(setDoc(at(outsider, 'bad'), cafe(outsider.uid)));
  await denied(getDocs(collection(outsider.db, 'cafes')));

  await updateDoc(at(ana, 'kettle'), { [`votes.${ana.uid}`]: true });
  await denied(updateDoc(at(ana, 'kettle'), { [`votes.${leader.uid}`]: deleteField() }));
  await denied(updateDoc(at(ana, 'kettle'), { venue: 'Changed' }));
  await updateDoc(at(ana, 'kettle'), { [`votes.${ana.uid}`]: deleteField() });
  await denied(deleteDoc(at(ana, 'kettle')));
  await deleteDoc(at(leader, 'pour'));
  await deleteDoc(at(leader, 'kettle'));
});

test('members save their own reading spot until the session ends, and a new book clears them', async () => {
  const at = (v, sessionId, uid = v.uid) => doc(v.db, 'progress', `${sessionId}_${uid}`);
  const spot = (uid, sessionId, percent = 40, over = {}) => ({ sessionId, uid, percent, updatedAt: serverTimestamp(), ...over });
  const spots = async (id) => (await getDocs(query(collection(ana.db, 'progress'), where('sessionId', '==', id)))).size;
  await setDoc(doc(leader.db, 'sessions', 'reading'), session({ book: 'Middlmarch', author: 'George Eliot' }));
  await setDoc(at(ana, 'reading'), spot(ana.uid, 'reading'));
  await setDoc(at(ana, 'reading'), spot(ana.uid, 'reading', 100));
  await setDoc(at(leader, 'reading'), spot(leader.uid, 'reading', 0));
  for (const bad of [-1, 101, 5.5, '50', null]) await denied(setDoc(at(ana, 'reading'), spot(ana.uid, 'reading', bad)));
  await denied(setDoc(at(ana, 'reading'), spot(ana.uid, 'reading', 40, { extra: 1 })));
  await denied(setDoc(at(ana, 'reading', leader.uid), spot(leader.uid, 'reading')));
  await denied(setDoc(doc(ana.db, 'progress', 'second'), spot(ana.uid, 'reading')));
  await denied(setDoc(at(ana, 'nov'), spot(ana.uid, 'nov')));
  await denied(setDoc(at(outsider, 'reading'), spot(outsider.uid, 'reading')));
  await denied(getDocs(collection(outsider.db, 'progress')));
  await denied(deleteDoc(at(leader, 'reading', ana.uid)));

  const threadTitle = (title) => until(async () => (await bookThreads()).some((d) => d.data().title === title), `the ${title} thread`);
  await updateDoc(doc(leader.db, 'sessions', 'reading'), { book: 'Middlemarch' });
  await threadTitle('Middlemarch');
  assert.equal(await spots('reading'), 2, 'fixing a typo keeps everyone’s spot');
  await updateDoc(doc(leader.db, 'sessions', 'reading'), { book: 'Dracula', author: 'Bram Stoker' });
  await until(async () => (await spots('reading')) === 0, 'the spots to clear');
  await setDoc(at(ana, 'reading'), spot(ana.uid, 'reading'));
  await deleteDoc(at(ana, 'reading'));
  await setDoc(at(ana, 'reading'), spot(ana.uid, 'reading'));
  await deleteDoc(doc(leader.db, 'sessions', 'reading'));
  await until(async () => (await spots('reading')) === 0, 'progress cleanup');
});

test('a visitor sees which books were read, and nothing else about the club', async () => {
  await setDoc(doc(leader.db, 'sessions', 'public'), session({ book: 'Beloved', author: 'Toni Morrison', city: 'Makati', startsAt: Timestamp.fromMillis(Date.now() - 9e6), endsAt: Timestamp.fromMillis(Date.now() - 1e6) }));
  await setDoc(doc(leader.db, 'sessions', 'soon'), session({ book: 'Emma', author: 'Jane Austen' }));
  await setDoc(doc(ana.db, 'reviews', `public_${ana.uid}`), review(ana.uid, 'public'));
  const stranger = visitor();
  const { books, next, places } = await stranger.call('publicShelf');
  assert.deepEqual(Object.keys(next).sort(), ['author', 'cover', 'findCover', 'month', 'title']);
  const book = books.find((b) => b.title === 'Beloved');
  assert.deepEqual(Object.keys(book).sort(), ['author', 'average', 'cover', 'findCover', 'month', 'title']);
  assert.equal(book.average, null, 'one rating is not an average');
  assert.ok(!books.some((b) => b.title === 'Emma'));
  assert.deepEqual(places, [{ city: 'Makati', cafes: ['Corner Cafe'] }]);
  await denied(setDoc(doc(leader.db, 'sessions', 'soon'), session({ city: 'x'.repeat(101) })));
  for (const name of ['sessions', 'reviews', 'profiles', 'users', 'threads', 'avatars', 'progress', 'suggestions', 'cafes', 'settings']) await denied(getDocs(collection(stranger.db, name)));
  await denied(getDoc(doc(stranger.db, 'reviews', `public_${ana.uid}`)));
});
