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

- Photos are shrunk in the browser and stored in the database, so the same access rules protect them
  and there are no public photo links. Location data in photos is dropped.
- The leader is whoever verifies the `ADMIN_EMAIL` address given to the setup script.
- Calendar events live in a separate "GReads Book Club" calendar the app creates. It can't read any other calendar.
