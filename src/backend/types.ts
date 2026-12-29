export type Status = 'unverified' | 'pending' | 'approved' | 'rejected';

/** What someone told the leader when they asked to join. Only they and leaders can read it. */
export interface Answers { genre: string; book: string; hope: string }
export interface NewMember { username: string; firstName: string; lastName: string; answers: Answers; acceptedTerms: true }
export interface Account { uid: string; email: string; username: string; displayName: string;
  /** Missing for accounts made before these were asked. */ firstName?: string; lastName?: string; answers?: Answers;
  status: Status; role: 'member' | 'admin'; /** Missing until they accept the terms. */ termsAcceptedAt?: unknown;
  /** Set when they left by themselves. */ leftAt?: number;
  /** Set when they asked for their data to be deleted. */ deletionRequestedAt?: number }
/** Signed-in person. `account` is null until they choose a username. */
export interface Me { uid: string; email: string; emailVerified: boolean; name: string; account: Account | null }

export interface ProfileEdit { displayName: string; bio: string; genre: string; topBooks: string[] }
export interface Profile extends ProfileEdit { uid: string; username: string }

export interface SessionEdit {
  book: string; author: string; selectedBy: string;
  /** The member behind `selectedBy`, who runs the book's meeting guide. Null when the name isn't a member's. */
  selectedById?: string | null;
  startsAt: number; endsAt: number; timeZone: string;
  venue: string; address: string; lat: number | null; lng: number | null; details: string;
  /** Once the session ends, visitors see the venue's name under this city. Without a city, only members see it. */
  city?: string;
  /** As in `Book`. Null is a drawn cover someone chose; missing means nobody has chosen one, so it's looked up. */
  cover?: string | null;
}
export interface Session extends SessionEdit { id: string }
export interface SessionSync {
  calendar?: 'sent' | 'not_connected' | 'failed' | 'past'; invited?: number; error?: string | null;
}

export type Reactions = Record<string, string>;
export interface Thread {
  id: string; kind: 'book' | 'member'; title: string; body: string; bookAuthor?: string; authorId: string | null;
  createdAt: number; lastActivityAt: number; commentCount: number; reactions: Reactions;
  /** Book threads only: whoever picked the book, who runs its meeting guide. */
  pickerIds?: string[];
}
export interface Comment { id: string; body: string; authorId: string; createdAt: number; reactions: Reactions }
/** A discussion question for a book. `guideAt` is when it joined the meeting guide, or null while it waits in the question box. */
export interface Question { id: string; text: string; authorId: string; createdAt: number; guideAt: number | null }

/** What a member thought of a club book. `stars` is 1 to 5, or null when they didn't finish it. */
export interface Review { id: string; sessionId: string; uid: string; stars: number | null; text: string; updatedAt: number }

/** A book as people who aren't members see it. `month` is like 2026-09. */
export interface PublicBook { title: string; author: string; cover: string | null; findCover: boolean; month: string }
/** `next` is the coming session's book. `average` is null until enough members have rated it. `places` has the most visited first. */
export interface PublicShelf { next: PublicBook | null; books: (PublicBook & { average: number | null })[]; places: { city: string; cafes: string[] }[] }

/** How far a member is through a session's book, from 0 to 100. */
export interface Spot { sessionId: string; uid: string; percent: number; updatedAt: number }

export interface Photo { id: string; authorId: string; createdAt: number }
/** `photos` is whether Google Drive is connected too. */
export interface CalendarSettings { connected: boolean; photos: boolean; error: string | null }
/** `cover` is `ol:` and an Open Library cover number, or `gb:` and a Google Books id. */
export interface Book { title: string; author: string; year: number | null; cover: string | null }
/** A member's reading challenge, by prompt id. */
export type ChallengeBooks = Record<string, Book>;
/** A book put forward for the next read. `votes` holds the uid of everyone who would read it. */
export interface Suggestion extends Book { id: string; note: string; suggestedBy: string; createdAt: number; votes: Record<string, true> }
/** A cafe someone would like the club to try. `votes` holds the uid of everyone who'd go. */
export interface Cafe { id: string; venue: string; address: string; lat: number; lng: number; note: string; suggestedBy: string; createdAt: number; votes: Record<string, true> }
/** Who was drawn to choose the next book, and what they chose. */
export interface NextBook { pickerId: string | null; pick: (Book & { id: string }) | null }
export type ReviewAction = 'approve' | 'reject' | 'makeLeader' | 'makeMember';

type Stop = () => void;
type OnError = (e: Error) => void;

export interface Backend {
  watchMe(cb: (me: Me | null) => void): Stop;
  register(p: NewMember & { email: string; password: string }): Promise<void>;
  signIn(identifier: string, password: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  sendSignInLink(email: string): Promise<void>;
  isSignInLink(): boolean;
  /** Finishes an emailed link. Returns false when the email address is needed because the link was opened on another device. */
  finishSignInLink(email?: string): Promise<boolean>;
  chooseUsername(p: NewMember): Promise<void>;
  /** Your own. Fails if another member has it. */
  changeUsername(username: string): Promise<void>;
  /** Ends your membership at once. Leaders can't. `deleteData` also asks a leader to delete what is about you. */
  leaveClub(deleteData: boolean): Promise<void>;
  /** For someone who is already out. */
  requestDeletion(cancel?: boolean): Promise<void>;
  /** Saved once, for good. */
  acceptTerms(): Promise<void>;
  resendVerification(): Promise<void>;
  /** Re-checks whether the email has been verified yet. */
  refresh(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;

  watchProfiles(cb: (p: Profile[]) => void, onError: OnError): Stop;
  saveProfile(p: ProfileEdit): Promise<void>;
  getAvatar(uid: string): Promise<string | null>;
  setAvatar(jpeg: string | null): Promise<void>;

  watchSessions(cb: (s: Session[]) => void, onError: OnError): Stop;
  saveSession(id: string | null, s: SessionEdit): Promise<string>;
  deleteSession(id: string): Promise<void>;
  /** Oldest first. */
  watchPhotos(sessionId: string, cb: (p: Photo[]) => void, onError: OnError): Stop;
  /** Null when the photo is no longer in the Drive folder. */
  getPhoto(sessionId: string, photoId: string): Promise<string | null>;
  addPhoto(sessionId: string, jpeg: string): Promise<void>;
  deletePhoto(sessionId: string, photoId: string): Promise<void>;

  /** Works without signing in. Finished books are oldest first. */
  publicShelf(): Promise<PublicShelf>;
  watchReviews(cb: (r: Review[]) => void, onError: OnError): Stop;
  /** Your own, replacing any earlier one. Only once the session has ended. */
  saveReview(sessionId: string, stars: number | null, text: string): Promise<void>;
  /** Your own, or anyone's for leaders. */
  deleteReview(id: string): Promise<void>;

  watchSpots(sessionId: string, cb: (s: Spot[]) => void, onError: OnError): Stop;
  /** Your own. Works until the session ends. */
  saveSpot(sessionId: string, percent: number): Promise<void>;
  deleteSpot(sessionId: string): Promise<void>;

  watchThreads(count: number, cb: (t: Thread[]) => void, onError: OnError): Stop;
  watchThread(id: string, cb: (t: Thread | null) => void, onError: OnError): Stop;
  watchComments(id: string, count: number, cb: (c: Comment[]) => void, onError: OnError): Stop;
  createThread(title: string, body: string): Promise<string>;
  deleteThread(id: string): Promise<void>;
  addComment(threadId: string, body: string): Promise<void>;
  deleteComment(threadId: string, commentId: string): Promise<void>;
  react(threadId: string, commentId: string | null, emoji: string | null): Promise<void>;

  /** The book thread that belongs to a session, or null while it is still being made. */
  watchSessionThread(sessionId: string, cb: (threadId: string | null) => void, onError: OnError): Stop;
  /** Oldest first. */
  watchQuestions(threadId: string, cb: (q: Question[]) => void, onError: OnError): Stop;
  /** Any member can add to the question box. Only leaders and whoever picked the book can add to the guide. */
  addQuestion(threadId: string, text: string, inGuide: boolean): Promise<void>;
  editQuestion(threadId: string, questionId: string, text: string): Promise<void>;
  /** Moves a question between the question box and the guide. */
  setInGuide(threadId: string, questionId: string, inGuide: boolean): Promise<void>;
  deleteQuestion(threadId: string, questionId: string): Promise<void>;

  /** Members see only their own. */
  watchChallenge(year: number, cb: (b: ChallengeBooks) => void, onError: OnError): Stop;
  setChallengeBook(year: number, promptId: string, book: Book | null): Promise<void>;
  findBooks(title: string, author: string): Promise<Book[]>;
  coverUrl(cover: string): string;

  watchSuggestions(cb: (s: Suggestion[]) => void, onError: OnError): Stop;
  /** Adds a book along with your own vote for it. */
  suggestBook(book: Book, note: string): Promise<void>;
  deleteSuggestion(id: string): Promise<void>;
  vote(suggestionId: string, on: boolean): Promise<void>;
  watchNextBook(cb: (n: NextBook) => void, onError: OnError): Stop;
  /** Leaders only. Draws one of these members at random and clears any earlier choice. */
  drawPicker(uids: string[]): Promise<void>;
  /** Only for the member who was drawn. */
  pickNextBook(suggestionId: string): Promise<void>;

  watchCafes(cb: (c: Cafe[]) => void, onError: OnError): Stop;
  /** Adds a cafe to the wishlist along with your own vote for it. */
  suggestCafe(c: Pick<Cafe, 'venue' | 'address' | 'lat' | 'lng' | 'note'>): Promise<void>;
  deleteCafe(id: string): Promise<void>;
  voteCafe(id: string, on: boolean): Promise<void>;

  watchAccounts(cb: (a: Account[]) => void, onError: OnError): Stop;
  review(uid: string, action: ReviewAction): Promise<void>;
  /** Deletes a removed person's data, for good. Their posts and reviews stay without a name. */
  deleteMember(uid: string): Promise<void>;
  watchCalendar(cb: (c: CalendarSettings) => void, onError: OnError): Stop;
  connectCalendar(): Promise<void>;
  disconnectCalendar(): Promise<void>;
  watchSync(cb: (s: Record<string, SessionSync>) => void, onError: OnError): Stop;
  resendInvites(sessionId: string): Promise<void>;
}
