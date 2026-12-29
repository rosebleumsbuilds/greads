<p align="center">
  <img src="src/assets/logo-full.webp" alt="GReads" width="300">
</p>

# GReads

GReads is a members-only web app for a book club. It keeps the club's sessions, calendar invites,
cafe map, photos, discussions, member profiles and yearly reading challenge in one place. It can be
installed on a phone like an app.

It runs on Firebase. To put your own copy online, follow [SETUP.md](SETUP.md).

<p align="center">
  <img src="src/assets/characters/fantasy-girl.webp" alt="Elf" width="110">
  <img src="src/assets/characters/scifi-alien.webp" alt="Alien" width="110">
  <img src="src/assets/characters/mystery-guy.webp" alt="Detective" width="110">
  <img src="src/assets/characters/classics-rabbit.webp" alt="White rabbit" width="110">
  <img src="src/assets/characters/romance-girl.webp" alt="Sweetheart" width="110">
  <img src="src/assets/characters/literary-cat.webp" alt="Bookish cat" width="110">
</p>

## Features

- **Joining and approval.** People sign up with a username and password, an emailed link, or Google.
  They give their first and last name and answer three short questions, verify their email, then wait for a leader to
  read the answers and approve them. Usernames are unique, and members can change theirs.
- **Sessions and calendar invites.** A leader adds the book, date, venue and details. Every approved
  member gets a Google Calendar invite, which updates or cancels when the session does.
- **Next book.** Members suggest books and vote for the ones they'd read. The leader draws a member at
  random, and that member sees the votes and makes the final choice.
- **Club bookshelf.** Every book the club has read stands on a shelf for its year, from January to December.
  Once a session ends, members rate the book from 1 to 5 stars, or admit they didn't finish it, and can add a
  one-line review. Ribbons mark the highest rated book and the most debated one.
- **A look inside for visitors.** Under the sign-in form, anyone can see the book the club is reading now and
  the books it has read, each with its average rating once three members have rated it, see the cafes it has met at by city, and ask to join. A place
  shows only after its session, and only if the leader gave it a city. The same page
  is at `/shelf`, to share as a link. Reviews, individual ratings, members, session dates and
  street addresses stay private.
- **Reading progress.** On the home page, members save how far they are through the next book, and their pictures
  stand along a shelf from page one to the end. Nobody appears until they save a spot.
- **Session map.** Google Maps pins show where the club has met. A pin opens the month, book, date,
  venue and photos.
- **Cafe wishlist.** Members suggest cafes to try next and say which ones they'd go to. These have their own pin on
  the map, and a cafe leaves the wishlist once the club has met there.
- **Session photos.** Members add photos through the app, and they are stored in the leader's Google
  Drive. Members can't change or delete photos. Leaders can remove them.
- **Discussions.** Each book gets its own thread automatically, and members can start others. Members can
  comment, react to posts and comments with emoji, and hide spoilers until they're tapped.
- **Meeting guide.** Each book's thread starts with its discussion questions: four for every book, and more
  chosen by the member who picked it. Anyone can leave ideas in the question box for that member to add.
- **Member profiles.** A bio, favorite genre, top three books, and either a photo or one of 42 clay
  characters: a girl, a guy and a creature for each of 14 genres. Only approved members can see them.
- **2027 reading challenge.** Twelve prompts, each with guide questions and suggested books. Members fill
  a slot with a club book or their own, and only they can see their challenge.
- **Privacy policy and terms.** Anyone can read them from the bottom of every page. Members accept them once,
  when they join.
- **Leaving.** Members can leave from their profile and ask for their data to be deleted. A leader confirms it,
  and what stays, such as comments and reviews, is marked "(Deleted member)".
- **Leader's desk.** Leaders approve or remove members, delete the data of those who ask, name other leaders,
  and connect Google.

## Built with

| Part | Technology |
| --- | --- |
| Web app | React, TypeScript, Vite |
| Sign-in | Firebase Authentication |
| Database | Cloud Firestore, with access rules that are closed by default |
| Server | Cloud Functions for Firebase (Node.js 22) |
| Hosting | Firebase Hosting |
| Google services | Calendar, Drive, Maps, Places |
| Book covers | [Open Library](https://openlibrary.org) first, then [Google Books](https://books.google.com) |

## Try it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. The preview uses made-up members, so it needs no
Firebase project, and nothing you do in it is saved.

```bash
git clone https://github.com/rosebleumsbuilds/greads.git
cd greads
npm ci
VITE_DEMO=1 npm run dev
```

Open the address it prints. Use **View as** at the top to switch between a leader, a member and a new
visitor. On Windows, run these commands in Git Bash or WSL.

## File structure

```text
greads/
├── README.md               This file
├── SETUP.md                How to put the app online with Firebase
├── TODO.md                 Planned features, who is on them, and their status
├── LICENSE                 MIT License
├── index.html              The page the web app loads into
├── package.json            Web app dependencies and commands
├── package-lock.json       Exact dependency versions
├── vite.config.ts          Build settings, phone install details, and the live/preview switch
├── tsconfig.json           TypeScript settings
├── firebase.json           Hosting, functions, security headers and local emulator settings
├── firestore.rules         Who can read and write each part of the database
├── firestore.indexes.json  Database indexes
├── .env.example            Settings the web app needs (setup.sh fills them in)
├── src/                    The web app
├── functions/              The server
├── public/                 App icons
├── scripts/                Setup and test scripts
├── tests/                  Automated tests
└── art/                    Source for the artwork
```

### `src/`: the web app

| File | What it does |
| --- | --- |
| `main.tsx` | Starts the app, and holds the menu and the list of pages |
| `ui.tsx` | Shared pieces: avatars, book covers, form fields, dates, photo shrinking |
| `style.css` | All the styling, including dark mode |
| `tabs.ts` | The menu's tabs and their names |
| `join.ts` | The questions people answer when they ask to join, and the rule for usernames |
| `challenge.ts` | The reading challenge's year, prompts, guide questions and suggested books |
| `shelf.ts` | Works out each book's average rating and which books win the ribbons |
| `guide.ts` | The questions asked at every meeting |
| `spoilers.tsx` | Covers spoilers until they're tapped, and the text box that marks them |
| `characters.ts` | The 42 profile characters, with their names and genres |
| `maps.ts` | Loads Google Maps and draws the pins |
| `pages/SignIn.tsx` | Signing in, joining, verifying an email, and waiting for approval |
| `pages/Welcome.tsx` | What visitors see under the sign-in form and at `/shelf`: the books, what's inside, and an invitation to join |
| `pages/Sessions.tsx` | Home page, session pages, the session form, and photos |
| `pages/MemberPicker.tsx` | The "Selected by" box on the session form, which finds members by name or @username |
| `pages/Progress.tsx` | How far members are through the next book, on the home page |
| `pages/Bookshelf.tsx` | The bookshelf, and the ratings and reviews on a book's session page |
| `pages/Challenge.tsx` | The reading challenge, and a page for each prompt |
| `pages/NextBook.tsx` | Book suggestions, votes, and the randomizer that draws who chooses |
| `pages/MapPage.tsx` | The session map, the cafe wishlist, and the cafe search used when adding a session |
| `pages/Talk.tsx` | Discussion threads, comments and reactions |
| `pages/Guide.tsx` | The meeting guide and question box at the top of a book's thread |
| `pages/Members.tsx` | Member list, profiles and profile editing |
| `pages/Admin.tsx` | The leader's desk |
| `pages/Leave.tsx` | Leaving the club, and asking for your data to be deleted |
| `pages/Legal.tsx` | The Privacy Policy, the Terms and Conditions, and the links at the bottom of every page |
| `backend/types.ts` | The data types, and the list of everything a backend must do |
| `backend/firebase.ts` | The live backend, which talks to Firebase |
| `backend/demo.ts` | The preview backend, with sample data held in memory |
| `backend/books.ts` | Finds books and covers in Open Library and Google Books |
| `assets/` | Scenery, textures, the GReads logo, and the 42 characters |

### `functions/`: the server

| File | What it does |
| --- | --- |
| `index.js` | Registration, approvals, username sign-in, invites, photos, the next book draw and book threads |
| `calendar.js` | Connects the leader's Google account, and creates and updates calendar events |
| `drive.js` | Saves, reads and removes session photos in the leader's Google Drive |
| `shelf.js`, `shelf.d.ts` | Works out the bookshelf that visitors can see, and its types |
| `region.js` | The Google Cloud location the server and database use |
| `package.json`, `package-lock.json` | Server dependencies and their exact versions |

### `scripts/`, `tests/` and `art/`

| File | What it does |
| --- | --- |
| `scripts/setup.sh` | Sets up the Firebase project and publishes the app. Safe to run again |
| `scripts/test.sh` | Runs the tests on local Firebase emulators |
| `tests/backend.test.js` | Tests for the server and the database rules |
| `tests/shelf.test.js` | Tests that the visitors' bookshelf gives nothing private away |
| `tests/fake-google.js` | A stand-in for Google Calendar and Drive, so tests never contact the real ones |
| `tests/helpers.js` | Shared test helpers |
| `art/cafe.cjs` | Draws the cafe counter, tables and sofa from cut-out pictures of the characters (needs Playwright and Pillow) |
| `art/genres.py` | Sculpts and renders the 42 genre characters (needs `pip install bpy pillow`) |
| `art/characters.py` | The clay shapes, faces and lighting that `genres.py` builds on |
| `art/chewy.ttf` | The font on the POW! character |

## Commands

| Command | What it does |
| --- | --- |
| `VITE_DEMO=1 npm run dev` | Runs the preview locally and reloads as you edit |
| `npm run build:demo` | Builds the preview into `dist-demo/` |
| `npm run typecheck` | Checks the TypeScript code |
| `npm test` | Runs the server and database rule tests. Needs Java 25 or newer |
| `bash scripts/setup.sh` | Sets up or publishes the live app. See [SETUP.md](SETUP.md) |

Before the first `npm test`, install the server's dependencies with `npm ci --prefix functions`.

## How to contribute

Bug reports, ideas and pull requests are welcome.

1. For anything bigger than a small fix, [open an issue](https://github.com/rosebleumsbuilds/greads/issues)
   first so we can agree on the approach.
2. Fork the repository and create a branch, such as `fix-map-pins`.
3. Make your change and look at it in the preview, on a narrow screen as well as a wide one.
4. Run `npm run typecheck` and `npm test`. If you change the server or `firestore.rules`, add a test.
5. Open a pull request that says what changed and why. Include a screenshot if it changes how
   something looks.

A few things to know before you edit:

- **New backend features go in three places:** `types.ts`, `firebase.ts` and `demo.ts` in `src/backend/`,
  so the preview keeps working.
- **Access is enforced on the server.** Hiding a button isn't enough. Protect data in `firestore.rules`
  or in `functions/`.
- **Changing the challenge year** means updating `YEAR` in `src/challenge.ts` and the year in
  `firestore.rules`. Prompt labels can change, but their ids can't, because members' books are saved
  under them.
- **Collecting or sharing something new?** Update the Privacy Policy in `src/pages/Legal.tsx`, and its date, in
  the same pull request.
- **Never commit secrets or members' details.** Git already ignores the `.env` files that setup creates.

If you find a security problem, please don't post the details in a public issue. Contact
[@rosebleumsbuilds](https://github.com/rosebleumsbuilds) privately instead.

## Privacy

The app's Privacy Policy is in [`src/pages/Legal.tsx`](src/pages/Legal.tsx). In short:

- Profiles, sessions, photos, discussions, ratings, reviews, reading progress, meeting questions, book and cafe suggestions, and votes are visible only to approved members.
- Members' email addresses are visible only to leaders, and calendar invites hide the guest list.
- Firebase Authentication handles passwords. The app's database never stores them.
- The app can reach only the calendar and Drive files it creates in the leader's Google account.
- Photos are shrunk in the browser before upload, which also removes their location data.

## License

[MIT](LICENSE)
