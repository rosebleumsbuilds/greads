# GReads

The members' app for the GReads book club: sessions with Google Calendar invites, a map of past
sessions, discussion threads and members-only profiles.

- **Web app** (`src/`): React, built with Vite. Installable on a phone.
- **Access rules** (`firestore.rules`): who can read and write what. Everything is closed by default.
- **Server** (`functions/`): registration, approvals, username sign-in, calendar invites, book threads.
- **Database, sign-in, hosting**: Firebase.

## Set up or publish

In Google Cloud Shell, from this folder: `bash scripts/setup.sh`. Run it again to publish changes.
Before the first run, change `asia-southeast1` in `functions/region.js` and `firebase.json` together
if the data should live elsewhere. The location can't be changed afterwards.

## Work on it

- `npm test` runs the server and access-rule tests on local emulators (needs Java 25).
- `npm run build:demo` builds the preview with sample data into `dist-demo/`.
- `npm run typecheck`

## Good to know

- Session photos live in a "GReads Book Club photos" folder in the leader's Google Drive, one subfolder
  per session. Members add them through the app and have no access to the folder itself, because Drive's
  Editor role would also let them delete. The app can only see files it created.
- Profile photos are stored in the database. Photos are shrunk in the browser, which drops location data.
- The leader is whoever verifies the `ADMIN_EMAIL` address given to the setup script.
- The reading challenge's prompts and suggested books are in `src/challenge.ts`. For another year, change `YEAR`
  there and the year in `firestore.rules`. Covers are shown straight from Open Library, then Google Books;
  the app saves only a reference to each one.
- Calendar events live in a separate "GReads Book Club" calendar the app creates. It can't read any other calendar.
- The look is "Indiecraft": felt, yarn, cut paper and stitches. The scene, wordmark, textures and icons
  are drawn in `art/scene.html`; `node art/render.mjs` (needs Chrome and playwright-core) redraws them.
  The ten default profile characters are sculpted and rendered by `art/characters.py` (needs `pip install bpy pillow`).
