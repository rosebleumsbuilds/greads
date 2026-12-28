// A tiny stand-in for Google's token and Calendar endpoints that remembers what it was sent.
import { createServer } from 'node:http';

export const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
const DRIVE = 'https://www.googleapis.com/auth/drive.file';

/** Google notes when each event last changed. */
export const touched = (event) => ({ ...event, updated: new Date().toISOString() });

export function startFakeGoogle(port = 9555) {
  const events = new Map();
  const log = [];
  const state = { events, log, calendars: 0, refuseRefresh: false, channels: [], allowDrive: true, files: new Map() };
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    const raw = bytes.toString('latin1');
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(body ? JSON.stringify(body) : ''); };
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/token') {
      const p = new URLSearchParams(raw);
      if (p.get('grant_type') === 'refresh_token' && state.refuseRefresh) return send(400, { error: 'invalid_grant' });
      return send(200, { access_token: 'access', refresh_token: 'refresh', scope: state.allowDrive ? `${SCOPE} ${DRIVE}` : SCOPE });
    }
    if (url.pathname.includes('/drive/v3/files')) return driveRequest(state, { req, res, url, bytes, raw, send });
    const body = raw ? JSON.parse(bytes.toString()) : undefined;
    log.push({ method: req.method, path: url.pathname, updates: url.searchParams.get('sendUpdates'), body });
    if (url.pathname === '/calendar/v3/calendars') { state.calendars++; return send(200, { id: 'club@group.calendar.google.com' }); }
    if (url.pathname.endsWith('/channels/stop')) { state.channels = state.channels.filter((c) => c.id !== body.id); return send(204); }
    if (url.pathname.endsWith('/events/watch')) {
      state.channels.push(body);
      return send(200, { id: body.id, resourceId: 'club-events', expiration: String(Date.now() + 7 * 864e5) });
    }
    if (req.method === 'GET' && url.pathname.endsWith('/events')) {
      const from = Date.parse(url.searchParams.get('timeMin'));
      return send(200, { items: [...events.values()].filter((e) => e.status !== 'cancelled' && Date.parse(e.end.dateTime) > from) });
    }
    const id = url.pathname.split('/events/')[1];
    if (!url.pathname.includes('/events')) return send(200, { id: 'club@group.calendar.google.com' });
    if (req.method === 'POST') {
      if (events.has(body.id)) return send(409, { error: { message: 'duplicate' } });
      events.set(body.id, touched(body)); return send(200, events.get(body.id));
    }
    if (!events.has(id)) return send(404, { error: { message: 'Not Found' } });
    if (req.method === 'PATCH') events.set(id, touched({ ...events.get(id), ...body }));
    if (req.method === 'DELETE') { events.set(id, { ...events.get(id), status: 'cancelled' }); return send(204); }
    send(200, events.get(id));
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ ...state, state, stop: () => { server.closeAllConnections(); server.close(); } })));
}

let nextId = 0;
function driveRequest({ files }, { req, res, url, bytes, raw, send }) {
  if (url.pathname.endsWith('/generateIds')) return send(200, { ids: [`folder_${nextId++}`] });
  if (url.pathname.startsWith('/upload/')) {
    const boundary = /boundary=(\S+)/.exec(req.headers['content-type'])[1];
    const parts = raw.split(`--${boundary}`);
    const meta = JSON.parse(Buffer.from(parts[1].split('\r\n\r\n')[1], 'latin1').toString());
    const start = raw.indexOf('\r\n\r\n', raw.indexOf(`--${boundary}`, 5)) + 4;
    const content = bytes.subarray(start, raw.lastIndexOf(`\r\n--${boundary}--`));
    if (!files.has(meta.parents[0])) return send(404, { error: { message: 'File not found' } });
    const id = `photo_${nextId++}`;
    files.set(id, { id, ...meta, content, trashed: false });
    return send(200, { id });
  }
  if (req.method === 'POST') {
    const meta = JSON.parse(bytes.toString());
    if (files.has(meta.id)) return send(409, { error: { message: 'exists' } });
    files.set(meta.id, { ...meta, trashed: false });
    return send(200, { id: meta.id });
  }
  const file = files.get(url.pathname.split('/').pop());
  if (!file) return send(404, { error: { message: 'File not found' } });
  if (req.method === 'PATCH') Object.assign(file, JSON.parse(bytes.toString()));
  if (url.searchParams.get('alt') === 'media') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(file.content); }
  send(200, { id: file.id, trashed: file.trashed });
}
