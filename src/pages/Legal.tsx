import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export const REPO = 'https://github.com/rosebleumsbuilds/greads';
const MAKER = 'https://github.com/rosebleumsbuilds';
/** Change this whenever the wording below changes. */
const UPDATED = 'December 29, 2026';

// Whoever publishes the app gives these to scripts/setup.sh, so they never sit in the code.
const env = import.meta.env;
const LEADER: string = env.VITE_LEADER_NAME || 'the book club leader';
const EMAIL: string | undefined = env.VITE_CONTACT_EMAIL;

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>;
const Contact = () => (EMAIL ? <a href={`mailto:${EMAIL}`}>{EMAIL}</a> : <>the person who invited you</>);

export function Footer() {
  return (
    <footer className="foot">
      <nav aria-label="About GReads">
        <Out to={REPO}>Contribute on GitHub</Out>
        <Out to={MAKER}>@rosebleumsbuilds</Out>
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/terms">Terms and Conditions</Link>
      </nav>
      <p>Made with Claude and a lot of love</p>
    </footer>
  );
}

function Legal({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return (
    <article className="page narrow legal">
      <Link to="/" className="back">Back to GReads</Link>
      <h1>{title}</h1>
      <p className="muted">Last updated {UPDATED}</p>
      {children}
    </article>
  );
}

export function PrivacyPage() {
  return (
    <Legal title="Privacy Policy">
      <p>GReads is a private app for the members of one book club. It is run by {LEADER}, called “we” here. This page says what the app knows about you, who can see it, and how to have it removed.</p>
      <p>We don’t sell your information, show ads, or use tracking or analytics tools.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your first and last name, username and email address, whether you’ve been approved, and when you joined and accepted these terms.</li>
        <li><strong>Your answers when you ask to join:</strong> your favorite genre, a book that influenced you, and what you hope to gain. Leaders use them to decide whether to approve you.</li>
        <li><strong>Your password, if you set one:</strong> Google’s Firebase Authentication handles it. We can’t see it, and it isn’t in the app’s database.</li>
        <li><strong>If you continue with Google:</strong> your name, email address and a link to your Google profile picture. We use the name and email to create your account. The app doesn’t display your Google picture, and signing in gives it no access to your Gmail, calendar, files or contacts.</li>
        <li><strong>Your profile:</strong> your bio, favorite genre, top books, and the photo or character you choose.</li>
        <li><strong>What you add:</strong> discussions, comments, reactions, questions, book ratings and reviews, reading progress, suggestions, votes, your reading challenge, and session photos. Photos are shrunk on your device first, which also removes the location saved in them.</li>
        <li><strong>Technical records:</strong> Google’s servers log details such as your IP address and browser to run the app and keep it secure. We also count failed username sign-ins to block password guessing.</li>
      </ul>

      <h2>How we use it</h2>
      <p>We use your information only to run the book club: to sign you in, approve members, send calendar invites, show what members share, and keep the app working and safe.</p>

      <h2>Who can see it</h2>
      <ul>
        <li><strong>Approved members</strong> can see your name, username, profile, photos, and what you post, rate, suggest and vote for.</li>
        <li><strong>Anyone who visits the app</strong>, without signing in, can see which books the club has read, the month we met about each one, and its average rating. They can also see which book we’re reading now, and the month we’ll meet about it, but not the date or place. After a session, they can see the name and city of the cafe, unless a leader keeps it private, but not its street address or when we were there. The average appears only once at least three members have rated the book. Visitors can’t see who rated it, how many did, or anyone’s own rating or review.</li>
        <li><strong>Leaders</strong> can also see your email address and the answers you gave when you asked to join. Calendar invites hide the guest list from other members.</li>
        <li><strong>Your reading challenge</strong> isn’t shown to anyone else in the app, including leaders.</li>
        <li><strong>Whoever manages the app’s Google project</strong> can reach everything stored in the database, but not your password. They look only when it’s needed to fix a problem or answer a request from you.</li>
      </ul>
      <p>We may also share information if the law requires it.</p>

      <h2>Services the app relies on</h2>
      <ul>
        <li><strong>Google Firebase and Google Cloud</strong> run the app and store its data, which may be outside your country.</li>
        <li><strong>Google Calendar</strong> receives members’ email addresses and session details, to send the invites.</li>
        <li><strong>Google Drive</strong> stores session photos in a private folder in the leader’s account. Each file name includes the name of the member who added it.</li>
        <li><strong>Google Maps</strong> shows the session map and finds cafes. It receives your cafe searches and technical details such as your IP address.</li>
        <li><strong>Open Library and Google Books</strong> supply book details and covers. They receive your book searches and your IP address.</li>
      </ul>
      <p>Google handles what it receives under the <Out to="https://policies.google.com/privacy">Google Privacy Policy</Out>. Open Library is part of the Internet Archive, which has <Out to="https://archive.org/about/terms">its own terms and privacy policy</Out>.</p>

      <h2>Information from Google accounts</h2>
      <p>A leader can connect their own Google account so that the app can send invites and store photos. The app can then reach only the calendar and Drive files it created. The permission is kept on the server, where members can’t reach it, and the leader can disconnect at any time.</p>
      <p>GReads’ use and transfer to any other app of information received from Google APIs will adhere to the <Out to="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</Out>, including the Limited Use requirements. We don’t use information from Google accounts for advertising, and we don’t use it to develop, improve or train AI models.</p>

      <h2>What stays on your device</h2>
      <p>Your browser remembers that you’re signed in, and keeps a copy of the app’s own files so it opens faster. If you ask for a sign-in link, it also remembers your email address until you use the link. Google Maps may store its own data when you open a map.</p>

      <h2>How long we keep it</h2>
      <p>We keep your information while you have an account. If a leader removes you from the club, you lose access straight away and your profile is hidden, but your information stays until you ask us to delete it. The same goes if you leave without asking. If a session is deleted from the app, its photos stay in the leader’s Google Drive.</p>

      <h2>Leaving and deleting your data</h2>
      <p>To leave, open your profile and choose <strong>Leave the club</strong>. You can ask for your data to be deleted at the same time, or sign in later and ask then. You can also write to us. We’ll do it within 30 days of your request, and you can cancel until it’s done.</p>
      <ul>
        <li><strong>What we delete:</strong> your account, including your name, username, email address and the answers you gave when you asked to join, your profile and profile picture, your reading challenge, reading progress and votes, and the session photos you added.</li>
        <li><strong>What stays:</strong> threads you started, your comments, reactions, meeting questions and reviews, and the books and cafes you suggested. These are part of the club’s conversations, so they stay, with “(Deleted member)” in place of your name. Your ratings still count in each book’s average.</li>
      </ul>
      <p>If you’d like any of your threads, comments or reviews removed too, delete them before you leave, or ask us. We don’t edit what other people wrote, so your name may still appear in their posts.</p>
      <p>Deleted photos can stay in the Google Drive bin for up to 30 more days. Past events on the club’s Google Calendar may still list your email address as a guest. If you want that removed too, ask us. We can’t remove copies that other people have already saved.</p>

      <h2>Your choices</h2>
      <ul>
        <li>You can edit your profile and username, and delete your own discussions, comments, reviews and suggestions in the app.</li>
        <li>To remove a session photo, ask a leader. Members can’t delete photos themselves.</li>
        <li>You can ask us for a copy of your information, or ask us to correct or delete it.</li>
        <li>You can also complain to the data protection authority where you live.</li>
      </ul>

      <h2>Keeping it safe</h2>
      <p>Information is encrypted on its way to and from the app, and in Google’s storage. The server checks that you’re an approved member before it shows you anything else from the club. No system is perfectly secure, so if something goes wrong that affects your information, we’ll tell you.</p>

      <h2>Children</h2>
      <p>GReads isn’t for children under 13. If you’re under 18, ask a parent or guardian before you join. If we learn that a child under 13 has an account, we’ll delete it.</p>

      <h2>Changes to this policy</h2>
      <p>If we change how the app uses your information, we’ll update this page and tell members before the change takes effect.</p>

      <h2>Contact us</h2>
      <p>For questions or requests about your information, contact {LEADER}: <Contact />.</p>
    </Legal>
  );
}

export function TermsPage() {
  return (
    <Legal title="Terms and Conditions">
      <p>These terms are between you and {LEADER}, who runs GReads (“we” here). You need to accept them once to use the app. The <Link to="/privacy">Privacy Policy</Link> explains how we handle your information.</p>

      <h2>Joining</h2>
      <ul>
        <li>You must be at least 13. If you’re under 18, you need a parent or guardian’s permission.</li>
        <li>A leader approves each member, and can decline a request.</li>
        <li>Use your real email address, keep your password to yourself, and don’t share your account.</li>
      </ul>

      <h2>Being a good member</h2>
      <ul>
        <li>Be kind. No harassment, hate, threats or spam.</li>
        <li>What members share here stays here. Don’t repost their profiles, photos or messages without asking them.</li>
        <li>Don’t post anything illegal, or copies of books and other work you don’t have the right to share.</li>
        <li>Don’t try to break into the app, get around its limits, or collect members’ details.</li>
      </ul>

      <h2>What you post</h2>
      <p>What you write and upload stays yours. You give us permission to store it and show it to the club’s members, only to run GReads. Your ratings also count in the averages that visitors can see. That permission ends when it’s deleted.</p>
      <p>Before you add a photo, check that the people in it are happy for the club to see it. If someone asks for a photo of them to come down, tell a leader and they’ll remove it.</p>

      <h2>Meeting in person</h2>
      <p>Sessions happen at cafes and other places we don’t run. You’re responsible for your own travel, spending and safety, and for deciding whether to come.</p>

      <h2>Google Maps and other services</h2>
      <p>The app includes Google Maps. By using the map, you agree to the <Out to="https://maps.google.com/help/terms_maps.html">Google Maps terms</Out> and the <Out to="https://policies.google.com/privacy">Google Privacy Policy</Out>. Book details come from Open Library and Google Books, and may contain mistakes.</p>

      <h2>Leaving</h2>
      <p>You can leave at any time from your profile, and ask for your data to be deleted. Your threads, comments and reviews stay, marked “(Deleted member)”, as the <Link to="/privacy">Privacy Policy</Link> explains. Your permission for us to show them continues after you leave, until they’re deleted. A leader can remove posts or members that break these terms.</p>

      <h2>No guarantees</h2>
      <p>GReads is a free app run by volunteers. We provide it as it is, and it may have errors, be unavailable or close down. As far as the law allows, we aren’t liable for losses that come from using it. Nothing here takes away rights the law gives you.</p>

      <h2>The app’s code</h2>
      <p>The code is open source under the MIT License, on <Out to={REPO}>GitHub</Out>. That license covers the code only. It doesn’t cover what members post.</p>

      <h2>Changes to these terms</h2>
      <p>If we make an important change, we’ll update this page and tell members before it takes effect. If you don’t agree with it, you can leave the club.</p>

      <h2>Contact us</h2>
      <p>Questions about these terms? Contact {LEADER}: <Contact />.</p>
    </Legal>
  );
}
