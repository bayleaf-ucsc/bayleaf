// Decisions that keep the harness inside its own footprint on a live service.
// Pure functions, so every refusal has a test (guards.test.mjs). pass.mjs
// calls them at the network boundary: a request the verdict rejects is aborted
// in the browser and never reaches Chat.
//
// The footprint: the documented synthetic account; chats this run created and
// tagged; one folder this run created under a name unique to the run; never
// more than three live chats; only the models and toolkits a scene declares;
// never Code Sandbox.

export const probeEmail = 'probe@bayleaf.dev';
export const maxLiveChats = 3;
export const neverToolIds = ['lathe'];
export const runMarkerPattern = /^bayleaf-vpat-v1:\d{13}:[0-9a-f-]{36}$/;
export const productionProbeMarkerPattern = /^bayleaf-probe-v1:\d{13}:[0-9a-f-]{36}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isUuid = value => typeof value === 'string' && uuid.test(value);

const refuse = reason => ({ ok: false, reason });
const allow = { ok: true };

// The bootstrap file must describe the dedicated probe account, not merely an
// account that agrees with itself.
export function bootstrapVerdict(bootstrap) {
  if (!bootstrap || typeof bootstrap !== 'object') return refuse('bootstrap is not an object');
  for (const field of ['email', 'password', 'id', 'role']) {
    if (typeof bootstrap[field] !== 'string' || !bootstrap[field]) return refuse(`bootstrap lacks ${field}`);
  }
  if (bootstrap.email.toLowerCase() !== probeEmail) return refuse('bootstrap is not the dedicated probe account');
  if (bootstrap.role !== 'user') return refuse('bootstrap role is not user');
  return allow;
}

export function identityVerdict(identity, bootstrap) {
  if (!identity || typeof identity !== 'object') return refuse('sign-in reply is not an object');
  if (typeof identity.token !== 'string' || !identity.token) return refuse('sign-in reply has no token');
  if (String(identity.email ?? '').toLowerCase() !== probeEmail) return refuse('signed-in account is not the dedicated probe account');
  if (identity.role !== 'user') return refuse('signed-in account is not an ordinary user');
  if (identity.id !== bootstrap.id) return refuse('signed-in account id differs from the bootstrap');
  return allow;
}

// A chat completion about to leave the browser.
//   scene: { models: [...], toolIds: [...] }  what this scene declared
//   owned: { chats: Set<id>, pending: number } what this run already holds
export function completionVerdict(body, scene, owned) {
  if (!body || typeof body !== 'object') return refuse('completion body is not an object');
  if (!scene.models.includes(body.model)) return refuse(`model ${body.model} is not declared by this scene`);
  const toolIds = body.tool_ids ?? [];
  if (!Array.isArray(toolIds)) return refuse('tool_ids is not a list');
  for (const id of toolIds) {
    if (neverToolIds.includes(id)) return refuse(`toolkit ${id} must never be invoked by this harness`);
    if (!scene.toolIds.includes(id)) return refuse(`toolkit ${id} is not declared by this scene`);
  }
  const chatId = body.chat_id ?? null;
  if (chatId === null) {
    // Opens a new saved chat.
    if (owned.chats.size + owned.pending >= maxLiveChats) return refuse(`already holding ${maxLiveChats} chats`);
    return { ok: true, creates: true };
  }
  if (typeof chatId !== 'string') return refuse('chat_id is not a string');
  if (/^(temporary|local):/.test(chatId)) return { ok: true, creates: false };
  if (!owned.chats.has(chatId)) return refuse('completion targets a chat this run did not create');
  return { ok: true, creates: false };
}

// Any other request to the chat or folder API. Reads pass; writes must name
// only things this run owns.
//   owned: { chats: Set<id>, folders: Set<id>, folderName: string }
export function mutationVerdict({ method, pathname, body }, owned) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return allow;
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean); // api v1 chats|folders ...
  const [, , kind, first, ...rest] = parts;
  if (kind === 'folders') {
    if (first === undefined) {
      if (method !== 'POST') return refuse('folder collection write other than create');
      if (body?.name !== owned.folderName) return refuse('folder create with a name that is not this run\'s');
      if (owned.folders.size >= 1) return refuse('this run already created its folder');
      return { ok: true, createsFolder: true };
    }
    if (!isUuid(first) || !owned.folders.has(first)) return refuse('write to a folder this run did not create');
    return { ok: true, folderId: first, deletesFolder: method === 'DELETE' && rest.length === 0 };
  }
  if (kind === 'chats') {
    if (!isUuid(first) || !owned.chats.has(first)) return refuse('write to a chat this run did not create');
    if (rest[0] === 'folder') {
      const target = body?.folder_id ?? null;
      if (target !== null && !owned.folders.has(target)) return refuse('move into a folder this run did not create');
    }
    return { ok: true, chatId: first };
  }
  return refuse('unrecognized chat or folder write');
}

// Deleting a folder deletes what is inside it by default.
export function folderContentsVerdict(listing, childFolders, ownedChats) {
  if (!listing || listing.status !== 200 || !Array.isArray(listing.data)) return refuse('folder contents could not be read');
  if (!childFolders || childFolders.status !== 200 || !Array.isArray(childFolders.data)) return refuse('folder list could not be read');
  for (const chat of listing.data) {
    if (!ownedChats.has(chat.id)) return refuse('folder holds a chat this run did not create');
  }
  return allow;
}

// What a chat still in the account after a sweep is.
export function classifyResidue(record, session, runMarkers) {
  if (!record || record.status !== 200 || !record.data) return 'unreadable';
  if (record.data.user_id !== session.userId) return 'unreadable';
  const tag = record.data.variables?.bayleaf_probe;
  if (typeof tag === 'string' && runMarkers.has(tag)) return 'ours';
  if (typeof tag === 'string' && productionProbeMarkerPattern.test(tag)) return 'production-probe';
  return 'unknown';
}

// Settings must be read successfully before they are written or declared restored.
export function settingsVerdict(response) {
  if (!response || response.status !== 200) return refuse('settings could not be read');
  if (response.data !== null && (typeof response.data !== 'object' || Array.isArray(response.data))) return refuse('settings are malformed');
  return { ok: true, settings: response.data ?? {} };
}

// Restored means the same presence and the same value, not merely falsy again.
export function sameAccessibilitySetting(before, after) {
  const read = settings => {
    const ui = settings?.ui;
    return ui && Object.hasOwn(ui, 'highContrastMode') ? { present: true, value: ui.highContrastMode } : { present: false };
  };
  const a = read(before);
  const b = read(after);
  return a.present === b.present && a.value === b.value;
}

// A successful list reply, or a thrown error: never a silent empty list.
export function requireList(response, what) {
  if (!response || response.status !== 200 || !Array.isArray(response.data)) throw new Error(`${what} could not be listed (status ${response?.status})`);
  return response.data;
}
