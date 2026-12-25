// A tiny stand-in for Google's token and Calendar endpoints that remembers what it was sent.
import { createServer } from 'node:http';

export const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';

export function startFakeGoogle(port = 9555) {
  const events = new Map();
  const log = [];
  const state = { events, log, calendars: 0, refuseRefresh: false };
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(body ? JSON.stringify(body) : ''); };
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/token') {
      const p = new URLSearchParams(raw);
      if (p.get('grant_type') === 'refresh_token' && state.refuseRefresh) return send(400, { error: 'invalid_grant' });
      return send(200, { access_token: 'access', refresh_token: 'refresh', scope: SCOPE });
    }
    const body = raw ? JSON.parse(raw) : undefined;
    log.push({ method: req.method, path: url.pathname, updates: url.searchParams.get('sendUpdates'), body });
    if (url.pathname === '/calendar/v3/calendars') { state.calendars++; return send(200, { id: 'club@group.calendar.google.com' }); }
    const id = url.pathname.split('/events/')[1];
    if (!url.pathname.includes('/events')) return send(200, { id: 'club@group.calendar.google.com' });
    if (req.method === 'POST') {
      if (events.has(body.id)) return send(409, { error: { message: 'duplicate' } });
      events.set(body.id, body); return send(200, body);
    }
    if (!events.has(id)) return send(404, { error: { message: 'Not Found' } });
    if (req.method === 'PATCH') events.set(id, { ...events.get(id), ...body });
    if (req.method === 'DELETE') { events.set(id, { ...events.get(id), status: 'cancelled' }); return send(204); }
    send(200, events.get(id));
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ ...state, state, stop: () => { server.closeAllConnections(); server.close(); } })));
}
