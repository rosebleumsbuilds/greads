// Session photos live in a folder in the leader's own Google Drive. Members have no access to
// that folder: a Drive "Editor" can delete, so the server adds photos on members' behalf instead.
import { randomBytes } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { authorize, credentialsRef } from './calendar.js';

// Only files this app creates: it cannot see anything else in the leader's Drive.
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const base = process.env.FUNCTIONS_EMULATOR === 'true' && process.env.FAKE_GOOGLE_URL
  ? process.env.FAKE_GOOGLE_URL : 'https://www.googleapis.com';
const FILES = `${base}/drive/v3/files`;
const FOLDER = 'application/vnd.google-apps.folder';

async function call(token, url, { json, ...init } = {}) {
  const res = await fetch(url, {
    ...init,
    ...(json && { body: JSON.stringify(json) }),
    headers: { Authorization: `Bearer ${token}`, ...(json && { 'Content-Type': 'application/json' }), ...init.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error?.message || `Google Drive error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

/** Null when the file was deleted, is in the bin, or belongs to another Google account. */
async function find(token, id) {
  try {
    const file = await (await call(token, `${FILES}/${id}?fields=id,trashed`)).json();
    return file.trashed ? null : file;
  } catch (e) { if (e.status === 404) return null; throw e; }
}

/**
 * Returns the folder saved at ref[field], making it if needed. Its id is reserved in the database
 * before it is created, so two people uploading at once share one folder.
 */
async function folder(token, ref, field, name, parent) {
  const create = (id) => call(token, FILES, { method: 'POST', json: { id, name, mimeType: FOLDER, ...(parent && { parents: [parent] }) } });
  const saved = (await ref.get()).data()?.[field];
  if (saved) {
    if (await find(token, saved)) return saved;
    // Either someone else is creating it right now, or the leader deleted it.
    try { await create(saved); return saved; }
    catch (e) { if (!(e.status >= 400 && e.status < 500)) throw e; }
    if (await find(token, saved)) return saved;
  }
  const { ids: [fresh] } = await (await call(token, `${FILES}/generateIds?count=1`)).json();
  const id = await getFirestore().runTransaction(async (tx) => {
    const now = (await tx.get(ref)).data()?.[field];
    if (now && now !== saved) return now;
    tx.set(ref, { [field]: fresh }, { merge: true });
    return fresh;
  });
  try { await create(id); } catch (e) { if (e.status !== 409) throw e; }
  return id;
}

/** Saves a JPEG into the session's folder and returns its Drive id. */
export async function addPhoto({ clientId, clientSecret, sessionRef, folderName, name, jpeg }) {
  const { token } = await authorize(clientId, clientSecret);
  const root = await folder(token, credentialsRef(), 'photosFolderId', 'GReads Book Club photos');
  const parent = await folder(token, sessionRef, 'folderId', folderName, root);
  const boundary = `greads${randomBytes(12).toString('hex')}`;
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`),
    jpeg, Buffer.from(`\r\n--${boundary}--`),
  ]);
  const res = await call(token, `${base}/upload/drive/v3/files?uploadType=multipart&fields=id`, {
    method: 'POST', body, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
  });
  return (await res.json()).id;
}

/** The photo's bytes, or null if it is no longer in the folder. */
export async function readPhoto({ clientId, clientSecret, id }) {
  const { token } = await authorize(clientId, clientSecret);
  if (!await find(token, id)) return null;
  return Buffer.from(await (await call(token, `${FILES}/${id}?alt=media`)).arrayBuffer());
}

/** Moves the photo to the Drive bin, where the leader can still restore it for a while. */
export async function binPhoto({ clientId, clientSecret, id }) {
  const { token } = await authorize(clientId, clientSecret);
  try { await call(token, `${FILES}/${id}?fields=id`, { method: 'PATCH', json: { trashed: true } }); }
  catch (e) { if (e.status !== 404) throw e; }
}
