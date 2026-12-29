// Sample data held in memory, for the preview build only. Nothing is sent or saved.
import { publicShelf } from '../../functions/shelf.js';
import { PROMPTS } from '../challenge';
import type { Account, Backend, Book, Cafe, ChallengeBooks, CalendarSettings, Comment, Me, NextBook, Photo, Profile, Question, Review, Session, SessionSync, Spot, Suggestion, Thread } from './types';

const DAY = 864e5;
const at = (days: number, hour: number) => { const d = new Date(Date.now() + days * DAY); d.setHours(hour, 0, 0, 0); return d.getTime(); };
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const id = () => Math.random().toString(36).slice(2, 10);

const NAMES: Record<string, string> = { rose: 'rose_reads', mika: 'mika_tan', 'jo.reads': 'jo_reads', theo: 'theo_lim', sam: 'sam_ortega', lena: 'lena_park' };
const person = (uid: string, displayName: string, status: Account['status'] = 'approved', role: Account['role'] = 'member'): Account =>
  ({ uid, displayName, firstName: displayName.split(' ')[0], lastName: displayName.split(' ')[1] ?? '', username: NAMES[uid] ?? uid, email: `${uid}@example.com`, status, role, termsAcceptedAt: uid === 'mika' ? null : 1 }); // Mika shows what earlier members see

const s = {
  me: 'rose',
  accounts: [
    person('rose', 'Rose', 'approved', 'admin'), person('mika', 'Mika Tan'), person('jo.reads', 'Jo Alvarez'),
    person('theo', 'Theo Lim'), person('paperback_pia', 'Pia Cruz'), { ...person('nadia', 'Nadia Khan', 'pending'), answers: { genre: 'Historical fiction', book: 'The Book Thief. It made me notice who gets to tell a story.', hope: 'A reason to finish the books I start, and people to argue with about the endings.' } },
    { ...person('sam', 'Sam Ortega', 'pending'), answers: { genre: 'Science fiction', book: 'Kindred by Octavia E. Butler.', hope: 'New friends who read, and books I wouldn’t pick for myself.' } },
    { ...person('lena', 'Lena Park', 'rejected'), leftAt: Date.now() - 2 * DAY, deletionRequestedAt: Date.now() - 2 * DAY },
  ],
  profiles: [
    { uid: 'rose', username: 'rose_reads', displayName: 'Rose', bio: '', genre: '', topBooks: [] },
    { uid: 'mika', username: 'mika_tan', displayName: 'Mika Tan', bio: 'Reads on the train, cries on the train. Always up for a book with a map in the front.', genre: 'Fantasy', topBooks: ['Piranesi', 'The Fifth Season', 'Howl’s Moving Castle'] },
    { uid: 'jo.reads', username: 'jo_reads', displayName: 'Jo Alvarez', bio: 'Here for the arguments and the carrot cake.', genre: 'Literary fiction', topBooks: ['Beloved', 'The Remains of the Day', 'Pachinko'] },
    { uid: 'theo', username: 'theo_lim', displayName: 'Theo Lim', bio: 'Slow reader, strong opinions.', genre: 'Science fiction', topBooks: ['Kindred', 'The Left Hand of Darkness', 'Station Eleven'] },
    { uid: 'paperback_pia', username: 'paperback_pia', displayName: 'Pia Cruz', bio: 'I will lend you anything except my copy of Rebecca.', genre: 'Mystery', topBooks: ['Rebecca', 'And Then There Were None', 'The Secret History'] },
  ] as Profile[],
  sessions: [
    ['s1', 'Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', 'Theo Lim', 16, 'Lantern Coffee', 14.5636, 121.0297, 'Read up to the end. Bring one game you loved as a kid.'],
    ['s2', 'Piranesi', 'Susanna Clarke', 'Mika Tan', -13, 'Second Shelf Cafe', 14.5531, 121.0506, 'Mika brought a hand-drawn map of the House.'],
    ['s3', 'Pachinko', 'Min Jin Lee', 'Jo Alvarez', -41, 'Corner Table', 14.5764, 121.0341, 'Our longest session yet. Nobody agreed about Hansu.'],
    ['s4', 'Rebecca', 'Daphne du Maurier', 'Pia Cruz', -76, 'Second Shelf Cafe', 14.5531, 121.0506, 'Everyone wore black.'],
    ['s5', 'Kindred', 'Octavia E. Butler', 'Theo Lim', -104, 'Kettle & Spine', 14.5842, 121.0563, 'A quiet, serious one.'],
  ].map(([sid, book, author, selectedBy, days, venue, lat, lng, details]) => ({
    id: sid, book, author, selectedBy, selectedById: { 'Theo Lim': 'theo', 'Mika Tan': 'mika', 'Jo Alvarez': 'jo.reads', 'Pia Cruz': 'paperback_pia' }[selectedBy as string], startsAt: at(days as number, 15), endsAt: at(days as number, 17), timeZone, venue, address: 'Sample address', city: { 'Second Shelf Cafe': 'Taguig', 'Corner Table': 'Mandaluyong', 'Kettle & Spine': 'Pasig', 'Lantern Coffee': 'Makati' }[venue as string], lat, lng, details,
  })) as Session[],
  reviews: [] as Review[],
  spots: ([['paperback_pia', 12], ['theo', 63], ['jo.reads', 80], ['mika', 100]] as const).map(([uid, percent], i): Spot => ({ sessionId: 's1', uid, percent, updatedAt: Date.now() - (i + 1) * 36e5 })),
  threads: [] as Thread[],
  comments: {} as Record<string, Comment[]>,
  questions: {} as Record<string, Question[]>,
  challenge: {} as Record<string, ChallengeBooks>,
  avatars: {} as Record<string, string>,
  photos: {} as Record<string, (Photo & { jpeg: string })[]>,
  calendar: { connected: true, photos: true, error: null } as CalendarSettings,
  cafes: ([
    ['Moonbeam Roasters', 14.5702, 121.0452, 'mika', 'Window seats, good light, and they don’t rush you.', ['mika', 'jo.reads', 'theo', 'paperback_pia']],
    ['Page & Pour', 14.5497, 121.0318, 'paperback_pia', 'There’s a shelf of old paperbacks you can borrow.', ['paperback_pia', 'mika']],
    ['The Quiet Kettle', 14.5795, 121.0247, 'theo', '', ['theo']],
  ] as [string, number, number, string, string, string[]][]).map(([venue, lat, lng, suggestedBy, note, votes], i) =>
    ({ id: `c${i}`, venue, address: 'Sample address', lat, lng, suggestedBy, note, createdAt: Date.now() - (9 - i) * DAY, votes: Object.fromEntries(votes.map((v) => [v, true as const])) })) as Cafe[],
  suggestions: [] as Suggestion[],
  nextBook: { pickerId: null, pick: null } as NextBook,
  sync: { s1: { calendar: 'sent', invited: 5 } } as Record<string, SessionSync>,
};
for (const x of s.sessions) {
  s.threads.push({ id: `t-${x.id}`, kind: 'book', title: x.book, bookAuthor: x.author, body: '', authorId: null, createdAt: x.startsAt - 25 * DAY, lastActivityAt: x.startsAt - 20 * DAY, commentCount: 0, reactions: {} });
}
const say = (thread: string, authorId: string, body: string, hoursAgo: number, reactions = {}) => {
  const t = s.threads.find((x) => x.id === thread)!;
  (s.comments[thread] ??= []).push({ id: id(), authorId, body, createdAt: Date.now() - hoursAgo * 36e5, reactions });
  t.commentCount++; t.lastActivityAt = Math.max(t.lastActivityAt, Date.now() - hoursAgo * 36e5);
};
s.threads.push({ id: 't-cafe', kind: 'member', title: 'Cafes with big tables?', body: 'We were nine last time and it got tight. Where should we try next?', authorId: 'jo.reads', createdAt: Date.now() - 50 * 36e5, lastActivityAt: 0, commentCount: 0, reactions: { mika: '👍' } });
say('t-s1', 'theo', 'I picked this one. It’s about making games, but really it’s about friendship.', 30, { mika: '❤️', rose: '📚' });
say('t-s1', 'mika', 'Chapter seven. ||I had to put the book down when Marx was shot.|| That’s all I’ll say.', 9, { theo: '😮', 'jo.reads': '😢', paperback_pia: '😮' });
say('t-s1', 'paperback_pia', 'No spoilers please, I’m on page 40!', 3, { mika: '😂' });
say('t-s2', 'jo.reads', 'I still think the House was kind to him.', 200, { mika: '❤️' });
say('t-cafe', 'lena', 'Second Shelf lets you push two tables together.', 72);
say('t-cafe', 'theo', 'Lantern Coffee has a long table upstairs if you call ahead.', 26, { 'jo.reads': '👍' });
const ask = (thread: string, authorId: string, text: string, inGuide: boolean) => {
  const list = (s.questions[thread] ??= []); const at = Date.now() - (40 - list.length) * 36e5;
  list.push({ id: id(), text, authorId, createdAt: at, guideAt: inGuide ? at : null });
};
ask('t-s1', 'theo', 'Are Sam and Sadie better as friends or as rivals?', true);
ask('t-s1', 'theo', 'Which of their games would you most want to play?', true);
ask('t-s1', 'mika', '||Was the Pioneers chapter a kindness or a trick?|| I can’t decide.', false);
ask('t-s1', 'paperback_pia', 'Did you need to like games to like this book?', false);
ask('t-s2', 'mika', 'Would you leave the House?', true);
ask('t-s2', 'jo.reads', 'What do the statues mean to Piranesi?', false);
ask('t-s2', 'theo', '||When did you work out who the Other was?||', false);

const rate = (sessionId: string, given: [string, number | null, string][]) => given.forEach(([uid, stars, text], i) =>
  s.reviews.push({ id: `${sessionId}_${uid}`, sessionId, uid, stars, text, updatedAt: s.sessions.find((x) => x.id === sessionId)!.endsAt + (i + 1) * 36e5 }));
rate('s2', [['mika', 5, 'I would live in the House and never ask for a map.'], ['jo.reads', 4, 'Strange, gentle, and over too soon.'], ['theo', 5, 'I didn’t trust it until ||the Other lied about the date||. Then I couldn’t stop.'], ['paperback_pia', 4, '']]);
rate('s3', [['jo.reads', 5, 'Four generations and I cried for every one.'], ['theo', 2, 'Great first half. Then it kept going.'], ['mika', 5, 'Sunja forever.'], ['paperback_pia', null, 'Got to page 210. I’m sorry, Jo.'], ['rose', 3, '']]);
rate('s4', [['paperback_pia', 5, 'Still perfect. Still not lending you my copy.'], ['mika', 4, 'Mrs Danvers needs a hobby.'], ['jo.reads', 4, ''], ['theo', null, 'Too many curtains.']]);
rate('s5', [['theo', 5, 'Hard to read and harder to put down.'], ['rose', 4, 'I think about the ending every week.']]);

/** Little drawn cafe scenes standing in for real photos. */
function scene(wall: string, table: string, book: string) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d')!;
  const box = (fill: string, x: number, y: number, w: number, h: number) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
  const dot = (fill: string, x: number, y: number, rx: number, ry: number) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
  box(wall, 0, 0, 640, 480); box('#ffffff55', 60, 50, 220, 170); box(wall, 166, 50, 8, 170);
  box('#2c1338', 470, 0, 4, 90); dot('#ffcf33', 472, 110, 56, 34); box(wall, 410, 112, 130, 40);
  box(table, 0, 310, 640, 170); box('#00000022', 0, 310, 640, 10);
  box(book, 120, 350, 190, 34); box('#fff', 126, 384, 180, 8); box('#2c1338', 104, 392, 210, 30); box('#fff', 110, 422, 200, 8);
  dot('#00000022', 456, 432, 96, 20); dot('#fff', 450, 420, 90, 22); box('#fff', 404, 340, 92, 66); dot('#fff', 450, 404, 46, 16); dot('#6b3a1f', 450, 342, 46, 13);
  g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.arc(500, 372, 20, -1.4, 1.4); g.stroke();
  return c.toDataURL('image/jpeg', 0.8);
}
const looks = [['#f2a7a0', '#8a4b2d', '#d6215b'], ['#8fc7c0', '#a86b3c', '#ffcf33'], ['#c9b4e2', '#70402a', '#2f8f83']];
s.sessions.filter((x) => x.startsAt < Date.now()).forEach((x, i) => {
  s.photos[x.id] = looks.slice(i % 2).map((_, k) => ({ id: id(), authorId: ['mika', 'theo', 'paperback_pia'][k], createdAt: x.endsAt + k, jpeg: scene(...(looks[(i + k) % 3] as [string, string, string])) }));
});

// Books the preview can find. A preview can't reach the cover libraries, so it carries small copies of these.
const suggested = (title: string) => PROMPTS.flatMap((p) => p.books).find((b) => b.title === title)!;
const LIBRARY: Book[] = [...PROMPTS.flatMap((p) => p.books),
  ...['K5IyEAAAQBAJ', '49YzEAAAQBAJ'].map((c) => ({ title: 'Piranesi', author: 'Susanna Clarke', year: 2020, cover: `gb:${c}` })),
  ...['AV6HtAEACAAJ', '3osCkAEACAAJ'].map((c) => ({ title: 'Pachinko', author: 'Min Jin Lee', year: 2017, cover: `gb:${c}` })),
  ...['5iH7zwEACAAJ', 'IB0UbBGiSdsC'].map((c) => ({ title: 'Rebecca', author: 'Daphne du Maurier', year: 1938, cover: `gb:${c}` })),
  ...['89-2ZXYsuAQC', 'nvE5PgAACAAJ'].map((c) => ({ title: 'Kindred', author: 'Octavia E. Butler', year: 1979, cover: `gb:${c}` }))];
s.challenge = { rose: { creativity: suggested('Bird by Bird'), feelings: suggested('Crying in H Mart'), future: suggested('Station Eleven') }, mika: { humanity: suggested('The House in the Cerulean Sea') } };
s.suggestions = ([
  ['Before the Coffee Gets Cold', 'jo.reads', 'Short, and we could hold the session in an actual cafe.', ['jo.reads', 'mika', 'paperback_pia']],
  ['Mexican Gothic', 'paperback_pia', 'If you liked Rebecca, trust me.', ['paperback_pia', 'theo']],
  ['Klara and the Sun', 'theo', '', ['theo']],
] as [string, string, string, string[]][]).map(([title, suggestedBy, note, votes], i) =>
  ({ ...suggested(title), id: `n${i}`, suggestedBy, note, createdAt: Date.now() - (9 - i) * DAY, votes: Object.fromEntries(votes.map((v) => [v, true as const])) }));
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
const watch = <T,>(read: () => T, cb: (v: T) => void) => {
  const run = () => cb(read()); listeners.add(run); queueMicrotask(run); return () => { listeners.delete(run); };
};
const sessionsOf = (t: Thread) => (t.kind === 'book' ? s.sessions.filter((x) => plain(x.book) === plain(t.title)) : []);
const find = (uid: string) => s.accounts.find((a) => a.uid === uid);
const taken = (name: string) => s.accounts.some((a) => a.uid !== s.me && a.username.toLowerCase() === name.toLowerCase());
const active = () => s.profiles.filter((p) => find(p.uid)?.status === 'approved').map((p) => ({ ...p }));

/** The preview's "View as" control. */
export function viewAs(who: 'leader' | 'member' | 'visitor') { s.me = who === 'leader' ? 'rose' : who === 'member' ? 'mika' : ''; changed(); }

const backend: Backend = {
  watchMe: (cb) => watch<Me | null>(() => {
    const a = find(s.me);
    return a ? { uid: a.uid, email: a.email, emailVerified: a.status !== 'unverified', name: a.displayName, account: { ...a } } : null;
  }, cb),
  async register(p) {
    if (taken(p.username)) throw new Error('That username is taken. Try another.');
    s.accounts.push({ ...person(p.username.toLowerCase(), `${p.firstName} ${p.lastName}`, 'unverified'), firstName: p.firstName, lastName: p.lastName, username: p.username, answers: p.answers, email: p.email }); s.me = p.username.toLowerCase(); changed();
  },
  async signIn(who) {
    const a = s.accounts.find((x) => x.uid === who.toLowerCase() || x.username.toLowerCase() === who.toLowerCase() || x.email === who); if (!a) throw new Error('In this preview, sign in as “mika_tan” with any password, or register.');
    s.me = a.uid; changed();
  },
  async signInWithGoogle() { s.me = 'mika'; changed(); },
  async sendSignInLink() {}, isSignInLink: () => false, async finishSignInLink() { return true; },
  async chooseUsername() {},
  async changeUsername(username) {
    if (taken(username)) throw new Error('That username is taken. Try another.');
    find(s.me)!.username = username; s.profiles.find((p) => p.uid === s.me)!.username = username; changed();
  },
  async leaveClub(deleteData) { const a = find(s.me)!; a.status = 'rejected'; a.leftAt = Date.now(); if (deleteData) a.deletionRequestedAt = Date.now(); changed(); },
  async requestDeletion(cancel) { find(s.me)!.deletionRequestedAt = cancel ? undefined : Date.now(); changed(); },
  async deleteMember(uid) {
    s.accounts = s.accounts.filter((a) => a.uid !== uid); s.profiles = s.profiles.filter((p) => p.uid !== uid); s.spots = s.spots.filter((x) => x.uid !== uid);
    for (const key of Object.keys(s.photos)) s.photos[key] = s.photos[key].filter((p) => p.authorId !== uid);
    for (const x of s.sessions) if (x.selectedById === uid) { x.selectedBy = '(Deleted member)'; x.selectedById = null; }
    delete s.challenge[uid]; delete s.avatars[uid]; changed();
  },
  async acceptTerms() { find(s.me)!.termsAcceptedAt = 1; changed(); }, async resendVerification() {},
  async refresh() {}, async resetPassword() {},
  async signOut() { s.me = ''; changed(); },
  watchProfiles: (cb) => watch(active, cb),
  async saveProfile(p) { Object.assign(s.profiles.find((x) => x.uid === s.me)!, p); changed(); },
  async getAvatar(uid) { return s.avatars[uid] ?? null; },
  async setAvatar(j) { if (j) s.avatars[s.me] = j; else delete s.avatars[s.me]; },
  watchSessions: (cb) => watch(() => [...s.sessions].sort((a, b) => b.startsAt - a.startsAt), cb),
  async saveSession(sid, e) {
    const saved = { ...e, id: sid ?? id() };
    const old = s.sessions.find((x) => x.id === sid);
    if (old && plain(old.book) !== plain(e.book) && plain(old.author) !== plain(e.author)) s.spots = s.spots.filter((x) => x.sessionId !== sid);
    s.sessions = [...s.sessions.filter((x) => x.id !== sid), saved];
    if (!s.threads.some((t) => t.kind === 'book' && t.title === e.book)) s.threads.push({ id: `t-${saved.id}-${id()}`, kind: 'book', title: e.book, bookAuthor: e.author, body: '', authorId: null, createdAt: Date.now(), lastActivityAt: Date.now(), commentCount: 0, reactions: {} });
    s.sync[saved.id] = e.endsAt < Date.now() ? { calendar: 'past' } : { calendar: 'sent', invited: active().length };
    if (!sid && s.nextBook.pick && plain(s.nextBook.pick.title) === plain(e.book)) {
      s.suggestions = s.suggestions.filter((x) => x.id !== s.nextBook.pick!.id); s.nextBook = { pickerId: null, pick: null };
    }
    changed(); return saved.id;
  },
  async deleteSession(sid) { s.sessions = s.sessions.filter((x) => x.id !== sid); s.reviews = s.reviews.filter((r) => r.sessionId !== sid); changed(); },
  watchPhotos: (sid, cb) => watch(() => [...(s.photos[sid] ?? [])], cb),
  async getPhoto(sid, pid) { return s.photos[sid]?.find((p) => p.id === pid)?.jpeg ?? null; },
  async addPhoto(sid, jpeg) { (s.photos[sid] ??= []).push({ id: id(), authorId: s.me, createdAt: Date.now(), jpeg }); changed(); },
  async deletePhoto(sid, pid) { s.photos[sid] = s.photos[sid].filter((p) => p.id !== pid); changed(); },
  publicShelf: async () => publicShelf(s.sessions, s.reviews),
  watchReviews: (cb) => watch(() => s.reviews.map((r) => ({ ...r })), cb),
  async saveReview(sessionId, stars, text) {
    const rid = `${sessionId}_${s.me}`;
    s.reviews = [...s.reviews.filter((r) => r.id !== rid), { id: rid, sessionId, uid: s.me, stars, text, updatedAt: Date.now() }]; changed();
  },
  async deleteReview(rid) { s.reviews = s.reviews.filter((r) => r.id !== rid); changed(); },
  watchSpots: (sid, cb) => watch(() => s.spots.filter((x) => x.sessionId === sid), cb),
  async saveSpot(sessionId, percent) { s.spots = [...s.spots.filter((x) => x.sessionId !== sessionId || x.uid !== s.me), { sessionId, uid: s.me, percent, updatedAt: Date.now() }]; changed(); },
  async deleteSpot(sessionId) { s.spots = s.spots.filter((x) => x.sessionId !== sessionId || x.uid !== s.me); changed(); },
  watchThreads: (n, cb) => watch(() => [...s.threads].sort((a, b) => b.lastActivityAt - a.lastActivityAt).slice(0, n), cb),
  watchThread: (tid, cb) => watch(() => { const t = s.threads.find((x) => x.id === tid); return t ? { ...t, pickerIds: sessionsOf(t).flatMap((x) => x.selectedById ?? []) } : null; }, cb),
  watchComments: (tid, n, cb) => watch(() => (s.comments[tid] ?? []).slice(-n), cb),
  async createThread(title, body) {
    const t = id(); s.threads.push({ id: t, kind: 'member', title, body, authorId: s.me, createdAt: Date.now(), lastActivityAt: Date.now(), commentCount: 0, reactions: {} }); changed(); return t;
  },
  async deleteThread(tid) { s.threads = s.threads.filter((t) => t.id !== tid); changed(); },
  async addComment(tid, body) { say(tid, s.me, body, 0); changed(); },
  async deleteComment(tid, cid) { s.comments[tid] = s.comments[tid].filter((c) => c.id !== cid); s.threads.find((t) => t.id === tid)!.commentCount--; changed(); },
  async react(tid, cid, emoji) {
    const item = cid ? s.comments[tid].find((c) => c.id === cid)! : s.threads.find((t) => t.id === tid)!;
    const next = { ...item.reactions }; if (emoji) next[s.me] = emoji; else delete next[s.me]; item.reactions = next; changed();
  },
  watchSessionThread: (sid, cb) => watch(() => s.threads.find((t) => sessionsOf(t).some((x) => x.id === sid))?.id ?? null, cb),
  watchQuestions: (tid, cb) => watch(() => (s.questions[tid] ?? []).map((q) => ({ ...q })), cb),
  async addQuestion(tid, text, inGuide) { (s.questions[tid] ??= []).push({ id: id(), text, authorId: s.me, createdAt: Date.now(), guideAt: inGuide ? Date.now() : null }); changed(); },
  async editQuestion(tid, qid, text) { s.questions[tid].find((q) => q.id === qid)!.text = text; changed(); },
  async setInGuide(tid, qid, inGuide) { s.questions[tid].find((q) => q.id === qid)!.guideAt = inGuide ? Date.now() : null; changed(); },
  async deleteQuestion(tid, qid) { s.questions[tid] = s.questions[tid].filter((q) => q.id !== qid); changed(); },
  watchChallenge: (_year, cb) => watch(() => ({ ...s.challenge[s.me] }), cb),
  async setChallengeBook(_year, pid, book) { const mine = (s.challenge[s.me] ??= {}); if (book) mine[pid] = book; else delete mine[pid]; changed(); },
  async findBooks(title) { return LIBRARY.filter((b) => b.cover && plain(b.title).startsWith(plain(title))).slice(0, 6); },
  coverUrl: (c) => `./covers/${c.replace(':', '-')}.jpg`,
  watchSuggestions: (cb) => watch(() => s.suggestions.map((x) => ({ ...x })), cb),
  async suggestBook(book, note) { s.suggestions.push({ ...book, note, id: id(), suggestedBy: s.me, createdAt: Date.now(), votes: { [s.me]: true } }); changed(); },
  async deleteSuggestion(sid) { s.suggestions = s.suggestions.filter((x) => x.id !== sid); changed(); },
  async vote(sid, on) {
    const x = s.suggestions.find((y) => y.id === sid)!; const votes = { ...x.votes }; if (on) votes[s.me] = true; else delete votes[s.me]; x.votes = votes; changed();
  },
  watchNextBook: (cb) => watch(() => ({ ...s.nextBook }), cb),
  async drawPicker(uids) { s.nextBook = { pickerId: uids[Math.floor(Math.random() * uids.length)], pick: null }; changed(); },
  async pickNextBook(sid) {
    const { id: pid, title, author, year, cover } = s.suggestions.find((x) => x.id === sid)!;
    s.nextBook = { ...s.nextBook, pick: { id: pid, title, author, year, cover } }; changed();
  },
  watchCafes: (cb) => watch(() => s.cafes.map((x) => ({ ...x })), cb),
  async suggestCafe(c) { s.cafes.push({ ...c, id: id(), suggestedBy: s.me, createdAt: Date.now(), votes: { [s.me]: true } }); changed(); },
  async deleteCafe(cid) { s.cafes = s.cafes.filter((x) => x.id !== cid); changed(); },
  async voteCafe(cid, on) {
    const x = s.cafes.find((y) => y.id === cid)!; const votes = { ...x.votes }; if (on) votes[s.me] = true; else delete votes[s.me]; x.votes = votes; changed();
  },
  watchAccounts: (cb) => watch(() => s.accounts.map((a) => ({ ...a })), cb),
  async review(uid, action) {
    const a = find(uid)!;
    if (action === 'approve') { a.status = 'approved'; a.leftAt = a.deletionRequestedAt = undefined; if (!s.profiles.some((p) => p.uid === uid)) s.profiles.push({ uid, username: a.username, displayName: a.displayName, bio: '', genre: '', topBooks: [] }); }
    if (action === 'reject') { a.status = 'rejected'; a.role = 'member'; }
    if (action === 'makeLeader') a.role = 'admin'; if (action === 'makeMember') a.role = 'member';
    for (const x of Object.values(s.sync)) if (x.calendar === 'sent') x.invited = active().length;
    changed();
  },
  watchCalendar: (cb) => watch(() => ({ ...s.calendar }), cb),
  async connectCalendar() { s.calendar = { connected: true, photos: true, error: null }; changed(); },
  async disconnectCalendar() { s.calendar = { connected: false, photos: false, error: null }; changed(); },
  watchSync: (cb) => watch(() => ({ ...s.sync }), cb),
  async resendInvites() {},
};
export default backend;
export const errorText = (e: unknown) => (e as Error).message;
