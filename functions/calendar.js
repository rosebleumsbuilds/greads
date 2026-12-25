// Google Calendar over plain REST. The leader connects their account once; the app
// then keeps its own "GReads Book Club" calendar and invites approved members to it.
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

// Only calendars this app creates: it cannot see the leader's personal calendar.
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
const emulated = process.env.FUNCTIONS_EMULATOR === 'true' && process.env.FAKE_GOOGLE_URL;
const TOKEN_URL = emulated ? `${process.env.FAKE_GOOGLE_URL}/token` : 'https://oauth2.googleapis.com/token';
const API = emulated ? `${process.env.FAKE_GOOGLE_URL}/calendar/v3` : 'https://www.googleapis.com/calendar/v3';

export const credentialsRef = () => getFirestore().doc('private/calendar');
export const settingsRef = () => getFirestore().doc('settings/calendar');

export class NotConnected extends Error {}

export async function tokenRequest(params) {
  const res = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams(params) });
  const json = await res.json();
  if (!res.ok) {
    const err = new Error(json.error_description || json.error || `Google sign-in failed (${res.status})`);
    err.code = json.error;
    throw err;
  }
  return json;
}

async function call(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (res.status === 204) return {};
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error?.message || `Google Calendar error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/** Saves the leader's Google authorisation, creating the club calendar the first time. `photos` is whether Drive was allowed too. */
export async function connect({ refreshToken, accessToken, photos }) {
  const saved = (await credentialsRef().get()).data();
  let calendarId = saved?.calendarId;
  if (calendarId) {
    // A different Google account can't see the old calendar, so start a new one there.
    try { await call(accessToken, 'GET', `/calendars/${encodeURIComponent(calendarId)}`); }
    catch (e) { if (e.status === 404 || e.status === 403) calendarId = null; else throw e; }
  }
  if (!calendarId) {
    const created = await call(accessToken, 'POST', '/calendars', {
      summary: 'GReads Book Club',
      description: 'Book club sessions, managed by the GReads app.',
    });
    calendarId = created.id;
  }
  await credentialsRef().set({ refreshToken, calendarId }, { merge: true });
  await settingsRef().set({ connected: true, photos, error: null, connectedAt: FieldValue.serverTimestamp() });
}

export async function disconnect() {
  const saved = (await credentialsRef().get()).data();
  // Keep the calendar and folder ids so that reconnecting reuses them.
  if (saved) await credentialsRef().update({ refreshToken: FieldValue.delete() });
  await settingsRef().set({ connected: false, photos: false, error: null });
}

/** A short-lived Google token for the leader's account, plus what is saved about it. */
export async function authorize(clientId, clientSecret) {
  const saved = (await credentialsRef().get()).data();
  if (!saved?.refreshToken) throw new NotConnected();
  try {
    const { access_token } = await tokenRequest({
      grant_type: 'refresh_token', refresh_token: saved.refreshToken, client_id: clientId, client_secret: clientSecret,
    });
    return { token: access_token, saved };
  } catch (e) {
    if (e.code === 'invalid_grant') {
      await settingsRef().set({ connected: false, photos: false, error: 'Google was disconnected. Connect it again to keep sending invites and showing photos.' });
    }
    throw e;
  }
}

async function open(clientId, clientSecret) {
  const { token, saved } = await authorize(clientId, clientSecret);
  return { token, events: `/calendars/${encodeURIComponent(saved.calendarId)}/events` };
}

/** Calendar ids allow only 0-9 and a-v, so the session id is hex-encoded. Reusing it means a retry never makes a second event. */
export const eventIdFor = (sessionId) => `greads${Buffer.from(sessionId).toString('hex')}`;

export function eventBody(session, link) {
  const at = (ts) => ({ dateTime: ts.toDate().toISOString(), timeZone: session.timeZone });
  const lines = [
    `Book: ${session.book}${session.author ? ` by ${session.author}` : ''}`,
    session.selectedBy && `Selected by: ${session.selectedBy}`,
    session.details && `\n${session.details}`,
    link && `\n${link}`,
  ].filter(Boolean);
  return {
    summary: `GReads: ${session.book}`,
    location: [session.venue, session.address].filter(Boolean).join(', '),
    description: lines.join('\n'),
    start: at(session.startsAt),
    end: at(session.endsAt),
    status: 'confirmed',
    guestsCanSeeOtherGuests: false, // members' email addresses stay private
    guestsCanInviteOthers: false,
    guestsCanModify: false,
  };
}

/** Creates or updates the event so its guests are exactly `emails`, keeping any replies already given. */
export async function upsertEvent({ clientId, clientSecret, sessionId, session, emails, link }) {
  const { token, events } = await open(clientId, clientSecret);
  const id = eventIdFor(sessionId);
  const path = `${events}/${id}`;
  let existing = null;
  try { existing = await call(token, 'GET', path); } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }

  const before = new Map((existing?.status === 'cancelled' ? [] : existing?.attendees ?? []).map((a) => [a.email.toLowerCase(), a]));
  const attendees = emails.map((email) => before.get(email.toLowerCase()) ?? { email });
  const body = { ...eventBody(session, link), attendees };
  if (existing) await call(token, 'PATCH', `${path}?sendUpdates=all`, body);
  else {
    try { await call(token, 'POST', `${events}?sendUpdates=all`, { ...body, id }); }
    catch (e) { if (e.status !== 409) throw e; await call(token, 'PATCH', `${path}?sendUpdates=all`, body); }
  }
  return id;
}

export async function cancelEvent({ clientId, clientSecret, sessionId }) {
  const { token, events } = await open(clientId, clientSecret);
  try { await call(token, 'DELETE', `${events}/${eventIdFor(sessionId)}?sendUpdates=all`); }
  catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }
}
