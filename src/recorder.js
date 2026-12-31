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
  if (!msg.token || !state.token) return;
  const branch = Object.values(state.tabs).find((t) => t.token === msg.token);
  if (!branch) return;
  if (msg.backTo) {
    if (state.path) await trimBranch(state, branch, msg.backTo);
    return;
  }
  if ((msg.middle && !state.middle) || (msg.anchor && state.anchors)) return;
  const entry = msg.full ? null : linkInfo(msg.text, msg.url, msg.kind);
  if (entry && msg.title)
    entry.title = msg.title.slice(0, 2048).replace(/\s+/g, " ").trim();
  if (!entry && !msg.full) return;
  if (entry) {
    const pending = branch.pendingChild;
    delete branch.pendingChild;
    if (
      pending &&
      pending.url === entry.url &&
      Date.now() - pending.time < 2500
    ) {
      const rows = await readLinks(state);
      const destination = rows.find((l) => l.id === pending.id);
      if (destination) {
        Object.assign(destination, entry);
        await replaceLinks(state, rows);
        return;
      }
    }
    entry.id = crypto.randomUUID();
    entry.parent = branch.head;
  }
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
    branch.head = entry.id;
    branch.index = state.count;
    branch.recent = msg.synthetic
      ? null
      : {
          time: Date.now(),
          id: entry.id,
          parent: entry.parent,
          url: entry.url,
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
    await broadcast(state, false);
    await save(state);
    await display(state);
  }
}
async function change(state, action, tab, options) {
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
      if (info) info.destinationTitle = info.title = info.text;
      if (action === "current" && !info) {
        await signal(tab.id, null);
        throw Error("reload");
      }
      if (info) {
        info.id = crypto.randomUUID();
        info.initial = true;
      }
      state = {
        follow: !settings.singleTab,
        tabs: {
          [tab.id]: {
            token,
            name: info?.text || String(tab.id),
            index: 0,
            head: action === "current" ? info.id : null,
          },
        },
        count: state.count,
        path: !!settings.path,
        middle: !!settings.middle,
        anchors: !!settings.anchors,
        tabId: tab.id,
        source: info?.text || String(tab.id),
        token,
        format: state.format,
        structure: state.structure,
      };
      await replaceLinks(state, action === "current" ? [info] : []);
      break;
    }
    case "pause":
      if (!active) return;
      state.paused = !state.paused;
      await broadcast(state, !state.paused);
      await save(state);
      break;
    case "stop":
    case "closed":
    case "copy":
      if (action !== "copy") {
        if (!active) return;
        state.finalHead = state.tabs[state.tabId].head;
        await broadcast(state, false);
        delete state.tabs;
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
      {
        const rows = await readLinks(state);
        const last = rows.pop();
        if (last) {
          for (const target of Object.values(state.tabs || {}))
            if (target.head === last.id) target.head = last.parent;
          if (state.finalHead === last.id) state.finalHead = last.parent;
        }
        await replaceLinks(state, rows);
      }
      break;
    case "clear":
      if (!active) {
        delete state.unsaved;
        delete state.finalHead;
        await replaceLinks(state, []);
      }
      break;
    case "output": {
      const output = selection(options.structure, options.format);
      Object.assign(state, output);
      await chrome.storage.local.set({ output });
      await save(state);
      break;
    }
    default:
      return;
  }
  await display(state);
}
