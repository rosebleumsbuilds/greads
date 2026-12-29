# Set up GReads on Firebase

This guide puts your own copy of GReads online with Firebase Hosting. `scripts/setup.sh` does most of
the work. You create the project, turn on sign-in, and create a Google sign-in client.

- [Before you start](#before-you-start)
- [1. Create the Firebase project](#1-create-the-firebase-project)
- [2. Turn on sign-in](#2-turn-on-sign-in)
- [3. Allow the calendar and photos](#3-allow-the-calendar-and-photos)
- [4. Publish the app](#4-publish-the-app)
- [5. Become the leader](#5-become-the-leader)
- [6. Connect Google Calendar and Drive](#6-connect-google-calendar-and-drive)
- [7. Try it with one friend](#7-try-it-with-one-friend)
- [Publish a new version](#publish-a-new-version)
- [If something goes wrong](#if-something-goes-wrong)
- [Keep it safe](#keep-it-safe)

## Before you start

- **Use a computer if you can.** The Google pages are cramped on a phone.
- **Choose the right Google account.** It sends the calendar invites and stores the club's photos, which
  count toward its Drive storage.
- **Have a payment card ready.** The app runs code on a server, so Firebase requires its pay-as-you-go
  plan, called Blaze. A small club will likely stay within the free amounts. Check the current ones for
  [Firebase](https://firebase.google.com/pricing) and
  [Google Maps](https://developers.google.com/maps/billing-and-pricing/pricing).
- **Choose where the data lives.** The default is Singapore (`asia-southeast1`), and **it can't be changed
  after step 4**. To use another
  [location](https://firebase.google.com/docs/functions/locations), change `asia-southeast1` in both
  `functions/region.js` and `firebase.json` before you run the script.

## 1. Create the Firebase project

1. Open the [Firebase console](https://console.firebase.google.com) and create a project called GReads.
2. Note its **project ID**, such as `greads-1a2b3`. You need it in steps 3 and 4.
3. Choose **Upgrade** and pick the **Blaze** plan.
4. Set a budget alert, such as $5, when it offers one. An alert emails you. It doesn't stop charges.

## 2. Turn on sign-in

1. In the Firebase console, open **Authentication** and choose **Get started**.
2. Under **Sign-in method**, turn on **Email/Password**, and turn on **Email link** beside it.
3. Add **Google** as a second sign-in method.

## 3. Allow the calendar and photos

This lets the app send invites and save photos from your Google account.

1. Open the [Google Cloud clients page](https://console.cloud.google.com/auth/clients) with the same
   project selected. If it asks for app details first, fill those in and choose **External** as the
   audience.
2. Create a client of type **Web application**.
3. Under **Authorized redirect URIs**, add this address with your own project ID:

   ```text
   https://YOUR-PROJECT-ID.web.app/oauth/calendar
   ```

4. Copy the **client ID** and **client secret** somewhere safe for step 4. Never put the secret in a chat,
   an issue or this repository.
5. Open **Audience** and choose **Publish app**. If you leave it in testing mode, Google
   [ends the connection after 7 days](https://support.google.com/cloud/answer/15549945).

## 4. Publish the app

1. Open [Google Cloud Shell](https://shell.cloud.google.com), signed in with the same Google account. It is
   a terminal in your browser with Google's tools already installed.
2. Paste these lines:

   ```bash
   git clone https://github.com/rosebleumsbuilds/greads.git
   cd greads
   bash scripts/setup.sh
   ```

3. Answer the script's questions:

   | It asks for | Enter |
   | --- | --- |
   | Firebase project ID | The ID from step 1 |
   | Your email | The address you will join with. **This account becomes the leader** |
   | Google OAuth client ID | The client ID from step 3 |
   | Google OAuth client secret | The secret from step 3. Nothing shows as you paste it |
   | Name to show | Who runs the club, such as your first name. **Anyone can see it** on the Privacy Policy and Terms pages |
   | Contact email | Where people can send privacy questions. **Anyone can see it**, so you may want a separate address for the club |

The script turns on the Google services, creates the database and the Maps key, builds the app and
publishes it. The first time takes several minutes. It finishes by printing your app's address:
`https://YOUR-PROJECT-ID.web.app`.

4. Read the pages at `/privacy` and `/terms` on your new address, and check that you agree with them. They are
   written in `src/pages/Legal.tsx`, and they promise things on your behalf, such as deleting someone's
   information within 30 days of being asked. Requests appear on the **Leader** page.
5. Give Google the same pages. Open [Branding](https://console.cloud.google.com/auth/branding) and fill in:

   | Google asks for | Enter |
   | --- | --- |
   | Application home page | `https://YOUR-PROJECT-ID.web.app` |
   | Application privacy policy link | `https://YOUR-PROJECT-ID.web.app/privacy` |
   | Application terms of service link | `https://YOUR-PROJECT-ID.web.app/terms` |

## 5. Become the leader

1. Open the address the script printed.
2. Choose **Ask to join** and use the same email you gave the script.
3. Click the link in the verification email. Check your spam folder if you don't see it.

You are let in as the leader automatically.

## 6. Connect Google Calendar and Drive

1. In the app, open **Leader**, then choose **Connect Google**.
2. Google may warn that the app isn't verified. That is expected for a private app you own. Choose
   **Advanced**, then continue.
3. Tick **both** boxes, one for the calendar and one for Drive files.

## 7. Try it with one friend

The automated tests use a stand-in for Google, so check the real thing before you invite everyone:

1. Have your friend ask to join, then approve them from **Leader**.
2. Add an upcoming session with a cafe. The invite should reach their calendar.
3. Add a past session and have them add a photo. It should appear in the app, and in the
   **GReads Book Club photos** folder in your Drive.
4. Open the map and check that the past session's pin is there.

Then share the address with the club.

## Publish a new version

In Cloud Shell:

```bash
cd ~/greads
git pull
bash scripts/setup.sh
```

Enter the project ID again if it isn't already filled in. The script remembers your other answers, so press
Enter to keep each one, including the secret. Members' data isn't touched.

If your app was online before it had terms, the script asks two new questions, and each member is asked to
accept the terms once, the next time they open the app.

If the `greads` folder is gone, because Google clears Cloud Shell files after long inactivity, repeat step 4.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `This project is not on the Blaze plan yet` | Finish upgrading in step 1, then run the script again |
| `Can't open project …` | Check the project ID, and that Cloud Shell uses the account that created the project |
| Publishing fails the first time | The script waits 90 seconds and tries again. If that fails too, wait a few minutes and rerun it |
| Google says `redirect_uri_mismatch` | The address in step 3 must match exactly, including `/oauth/calendar` |
| Google sign-in or the emailed link doesn't work | Check that all the sign-in methods in step 2 are on |
| Invites stop after a week | Choose **Publish app** in step 3, then connect Google again from **Leader** |
| Members can't add photos | Connect Google again from **Leader** and tick the Drive box |
| The map doesn't load | Check that billing is active. The Maps key works only on your `web.app` and `firebaseapp.com` addresses |

It is safe to run the setup script again at any time.

## Keep it safe

- Turn on 2-Step Verification for the Google account that owns the project. It controls everything.
- Approve only people you recognize. Removing someone cuts off their access and withdraws their upcoming
  invites.
- Keep the **GReads Book Club photos** folder private. Anyone you make an Editor of it can delete photos.
- Don't commit the `.env` files the script creates. Git already ignores them. The client secret is kept in
  Google's Secret Manager, not in a file.
