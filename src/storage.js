const session = chrome.storage.session;
const slot = (i) => "link:" + i;
const keys = (count) => Array.from({ length: count }, (_, i) => slot(i));
const MAX_BYTES = 2 * 1024 * 1024;
function sizeOf(link) {
  return JSON.stringify(link).length * 2 + 128;
}
async function readLinks(state) {
  const ids = keys(state.count);
  const rows = await session.get(ids);
  return Promise.all(ids.map((id) => openRow(rows[id], id)));
}
async function save(state, changes = {}) {
  state.revision = crypto.randomUUID();
  const values = Object.entries({ ...changes, state });
  // The shortcut handler needs the recording flag before decrypting the history.
  await session.set({
    recording: state.tabId != null,
    ...Object.fromEntries(
      await Promise.all(
        values.map(async ([id, value]) => [id, await seal(value, id)]),
      ),
    ),
  });
}
// Metadata and the changed rows are published together. Appends are constant-size.
async function replaceLinks(state, links) {
  const bytes = links.reduce((total, l) => total + sizeOf(l), 0);
  if (bytes > MAX_BYTES) throw Error("capacity");
  const previous = state.count;
  Object.assign(state, { count: links.length, bytes });
  await save(
    state,
    Object.fromEntries(links.map((link, i) => [slot(i), link])),
  );
  if (previous > links.length)
    await session.remove(keys(previous).slice(links.length));
}
let pending = Promise.resolve();
function enqueue(task) {
  const result = pending.then(async () => {
    const state = await loadState();
    return task(state);
  });
  pending = result.catch(() => {});
  return result;
}

// Content scripts use session storage only as a short-lived click inbox.
// Keep the wrapping key in extension-only storage; no browsing data goes to disk.
let keyPromise;
async function historyKey() {
  await chrome.storage.local.setAccessLevel({
    accessLevel: "TRUSTED_CONTEXTS",
  });
  let { historyKey } = await chrome.storage.local.get("historyKey");
  if (!historyKey) {
    historyKey = Array.from(crypto.getRandomValues(new Uint8Array(32)));
    await chrome.storage.local.set({ historyKey });
  }
  return crypto.subtle.importKey(
    "raw",
    new Uint8Array(historyKey),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
function encode(bytes) {
  const data = new Uint8Array(bytes);
  let str = "";
  for (let i = 0; i < data.length; i += 8192)
    str += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(str);
}
const decode = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
async function seal(value, id) {
  const key = await (keyPromise ??= historyKey());
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(id) },
    key,
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return { iv: encode(iv), data: encode(data) };
}
async function openRow(row, id) {
  const key = await (keyPromise ??= historyKey());
  const data = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: decode(row.iv),
      additionalData: new TextEncoder().encode(id),
    },
    key,
    decode(row.data),
  );
  return JSON.parse(new TextDecoder().decode(data));
}
async function loadState() {
  const { state } = await session.get("state");
  return state
    ? openRow(state, "state")
    : {
        count: 0,
        bytes: 0,
        ...(await readOutput()),
      };
}
async function readOutput() {
  const { output = {} } = await chrome.storage.local.get("output");
  return selection(output.structure, output.format);
}
