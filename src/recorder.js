async function signal(tabId, token) {
  let ready;
  if (!token) await session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  if (token) {
    ready = await chrome.tabs
      .sendMessage(tabId, { action: "probe" }, { frameId: 0 })
      .catch(() => false);
    if (!ready) throw Error("reload");
    await chrome.storage.local.setAccessLevel({
      accessLevel: "TRUSTED_CONTEXTS",
    });
    await session.setAccessLevel({
      accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
    });
  }
  try {
    const confirmed = await chrome.tabs.sendMessage(tabId, {
      action: "state",
      token,
    });
    if (token && !confirmed) throw Error("reload");
  } catch {
    if (token) {
      await session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
      throw Error("reload");
    }
  }
  return ready;
}
async function record(state, msg) {
  if (!state.token || state.token !== msg.token) return;
  if (msg.backTo) {
    if (!state.path) return;
    const links = await readLinks(state);
    const index = links.findIndex((l) => l.from === msg.backTo);
    if (index >= 0) {
      delete state.result;
      await replaceLinks(state, links.slice(0, index));
      await display(state);
    }
    return;
  }
  if ((msg.middle && !state.middle) || (msg.anchor && state.anchors)) return;
  const entry = msg.full ? null : linkInfo(msg.text, msg.url, msg.kind);
  if (entry && msg.title)
    entry.title = msg.title.slice(0, 2048).replace(/\s+/g, " ").trim();
  if (!entry && !msg.full) return;
  if (entry && state.path && msg.from) entry.from = msg.from;
  try {
    const bytes = state.bytes + (entry ? sizeOf(entry) : 0);
    if (msg.full || bytes > MAX_BYTES || entry.url.length > 32768)
      throw Error("capacity");
    const next = {
      ...state,
      count: state.count + 1,
      bytes,
      result: null,
      error: null,
    };
    await save(next, { [slot(state.count)]: entry });
    Object.assign(state, next);
    await chrome.action.setBadgeText({ text: String(next.count) });
  } catch {
    state.paused = true;
    state.token = null;
    state.error = "capacity";
    if (!msg.full) state.unsaved = { ...entry, url: entry.url.slice(0, 65536) };
    await session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    await signal(state.tabId, null);
    await save(state);
    await display(state);
  }
}
async function change(state, action, tab, format) {
  const active = state.tabId != null;
  delete state.result;
  delete state.error;
  switch (action) {
    case "start":
    case "current": {
      if (active) return;
      const token = crypto.randomUUID();
      const { settings = {} } = await chrome.storage.local.get("settings");
      const pageInfo = await signal(tab.id, token);
      const info = linkInfo(
        tab.title || pageInfo.title,
        tab.url || pageInfo.url,
      );
      if (info) info.title = info.text;
      if (action === "current" && !info) {
        await signal(tab.id, null);
        throw Error("reload");
      }
      state = {
        count: state.count,
        path: !!settings.path,
        middle: !!settings.middle,
        anchors: !!settings.anchors,
        tabId: tab.id,
        source: info?.text || String(tab.id),
        token,
        format: state.format,
      };
      await replaceLinks(state, action === "current" ? [info] : []);
      break;
    }
    case "pause":
      if (!active) return;
      state.paused = !state.paused;
      state.token = state.paused ? null : crypto.randomUUID();
      await signal(state.tabId, state.token);
      await save(state);
      break;
    case "stop":
    case "closed":
    case "copy":
      if (action !== "copy") {
        if (!active) return;
        if (action === "stop") await signal(state.tabId, null);
        await session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
        delete state.tabId;
        delete state.source;
        delete state.token;
        delete state.paused;
        await save(state);
      }
      if (action !== "closed" && state.count) {
        const copied = await copy(state);
        state.result = copied === null ? null : copied ? "OK" : "ERR";
        await save(state);
      }
      break;
    case "undo":
      await replaceLinks(state, (await readLinks(state)).slice(0, -1));
      break;
    case "clear":
      if (!active) {
        delete state.unsaved;
        await replaceLinks(state, []);
      }
      break;
    case "format":
      if (formats.includes(format)) {
        state.format = format;
        await chrome.storage.local.set({ format });
        await save(state);
      }
      break;
    default:
      return;
  }
  await display(state);
}
