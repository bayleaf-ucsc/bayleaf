// A stand-in for the parts of the Chat API the harness touches, for
// boundary.test.mjs. In memory, on loopback, with no connection to anything.
// It is deliberately permissive where the real service might be: it accepts
// trailing slashes, doubled slashes and query strings, honors a bulk delete,
// and cascades folder deletion onto contents and subfolders. Whatever the
// boundary lets through here does damage that the tests can see.
import http from 'node:http';

export async function startFakeChat({ userId = 'probe-user' } = {}) {
  const state = { chats: new Map(), folders: new Map(), received: [], timers: [] };
  const uuid = () => crypto.randomUUID();
  const send = (response, status, data) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(data)); };
  const deleteFolder = id => {
    state.folders.delete(id);
    for (const [chatId, chat] of state.chats) if (chat.folder_id === id) state.chats.delete(chatId);
    for (const [childId, folder] of state.folders) if (folder.parent_id === id) deleteFolder(childId);
  };

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://fake');
    const path = url.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
    let raw = '';
    for await (const chunk of request) raw += chunk;
    let body = null;
    try { body = JSON.parse(raw); } catch { /* none */ }
    if (request.method !== 'GET') state.received.push({ method: request.method, path, rawUrl: request.url, body });
    const parts = path.split('/').filter(Boolean);

    if (request.method === 'GET' && path === '/') { response.writeHead(200, { 'Content-Type': 'text/html' }); return response.end('<!doctype html><title>fake</title>'); }
    if (path === '/api/chat/completions' && request.method === 'POST') {
      const text = JSON.stringify(body?.messages ?? '');
      const save = () => { const id = uuid(); state.chats.set(id, { id, user_id: userId, variables: body?.chat_variables ?? {}, folder_id: null, tool_ids: body?.tool_ids ?? [], model: body?.model }); return id; };
      if (text.includes('DROP_REPLY')) { save(); return request.socket.destroy(); }
      if (text.includes('SAVE_LATE')) { state.timers.push(setTimeout(save, 1500)); return request.socket.destroy(); }
      if (text.includes('NEVER_SAVED')) return request.socket.destroy();
      if (body?.chat_id) return send(response, 200, { chat_id: body.chat_id });
      return send(response, 200, { chat_id: save() });
    }
    if (parts[0] === 'api' && parts[1] === 'v1' && parts[2] === 'chats') {
      const id = parts[3];
      if (request.method === 'GET' && id === 'list') return send(response, 200, [...state.chats.values()].map(chat => ({ id: chat.id })));
      if (request.method === 'GET' && id === 'folder') return send(response, 200, [...state.chats.values()].filter(chat => chat.folder_id === parts[4]).map(chat => ({ id: chat.id })));
      if (request.method === 'DELETE' && id === undefined) { state.chats.clear(); return send(response, 200, true); } // bulk delete
      const chat = state.chats.get(id);
      if (!chat) return send(response, 401, { detail: 'not found' });
      if (request.method === 'GET') return send(response, 200, chat);
      if (request.method === 'DELETE') { state.chats.delete(id); return send(response, 200, true); }
      if (request.method === 'POST' && parts[4] === 'folder') { chat.folder_id = body?.folder_id ?? null; return send(response, 200, chat); }
      return send(response, 200, chat);
    }
    if (parts[0] === 'api' && parts[1] === 'v1' && parts[2] === 'folders') {
      const id = parts[3];
      if (request.method === 'GET' && id === undefined) return send(response, 200, [...state.folders.values()]);
      if (request.method === 'POST' && id === undefined) { const folder = { id: uuid(), name: body?.name, user_id: userId, parent_id: body?.parent_id ?? null }; state.folders.set(folder.id, folder); return send(response, 200, folder); }
      if (request.method === 'DELETE' && id === undefined) { state.folders.clear(); return send(response, 200, true); }
      if (!state.folders.has(id)) return send(response, 404, { detail: 'not found' });
      if (request.method === 'DELETE') { deleteFolder(id); return send(response, 200, true); }
      return send(response, 200, state.folders.get(id));
    }
    // Anything else that reaches the server is recorded above and acknowledged.
    return send(response, 200, { ok: true });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const api = async (path, options = {}) => {
    const response = await fetch(`${origin}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
    const data = await response.json().catch(() => null);
    return response.status === 200 ? { status: 200, data } : { status: response.status };
  };
  // Seed records directly, as if someone else had put them there.
  const seedChat = ({ marker, folder_id = null, user = userId }) => { const id = uuid(); state.chats.set(id, { id, user_id: user, variables: marker ? { bayleaf_probe: marker } : {}, folder_id }); return id; };
  const seedFolder = ({ name, parent_id = null }) => { const id = uuid(); state.folders.set(id, { id, name, user_id: userId, parent_id }); return id; };
  const close = async () => { for (const timer of state.timers) clearTimeout(timer); server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); };
  return { origin, api, state, session: { userId }, seedChat, seedFolder, close };
}
