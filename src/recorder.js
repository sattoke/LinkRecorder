async function signal(tabId, token, buttons = false) {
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
      buttons,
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
  if (!msg.token || !state.token || (msg.kind === "button" && !state.buttons))
    return;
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
    case "leaveTab": {
      if (
        !state.tabs?.[tab.id] ||
        options.currentId !== tab.id ||
        Object.keys(state.tabs).length < 2
      )
        throw Error("stale");
      await removeTarget(state, tab.id);
      await chrome.tabs
        .sendMessage(tab.id, { action: "state", token: null })
        .catch(() => {});
      break;
    }
    case "joinTab": {
      if (
        !active ||
        !state.follow ||
        options.currentId !== tab.id ||
        state.tabs[tab.id]
      )
        throw Error("stale");
      const info = await chrome.tabs
        .sendMessage(tab.id, { action: "probe" }, { frameId: 0 })
        .catch(() => null);
      if (!info) throw Error("reload");
      const entry = linkInfo(info.title || tab.title, info.url || tab.url);
      if (!entry) throw Error("reload");
      if (entry.url.length > 32768) throw Error("capacity");
      entry.initial = true;
      entry.id = crypto.randomUUID();
      entry.parent = state.tabs[state.tabId].head;
      entry.destinationTitle = entry.title = entry.text;
      const token = state.paused ? null : crypto.randomUUID();

      state.tabs[tab.id] = {
        name: entry.text,
        head: entry.id,
        index: state.count,
        token,
      };
      state.tabId = tab.id;
      const confirmed = await chrome.tabs
        .sendMessage(tab.id, { action: "state", token, buttons: state.buttons })
        .catch(() => false);
      if (!confirmed) throw Error("reload");
      try {
        await replaceLinks(state, [...(await readLinks(state)), entry]);
      } catch (error) {
        await chrome.tabs
          .sendMessage(tab.id, { action: "state", token: null })
          .catch(() => {});
        throw error;
      }
      break;
    }
    case "appendLink":
    case "appendPage": {
      const page = action === "appendPage";
      const response = await chrome.tabs
        .sendMessage(
          tab.id,
          page
            ? { action: "probe" }
            : { action: "linkLabel", url: options.linkUrl },
          { frameId: page ? 0 : (options.frameId ?? 0) },
        )
        .catch(() => null);
      const entry = page
        ? linkInfo(tab.title || response?.title, tab.url || response?.url)
        : linkInfo(response, options.linkUrl);
      if (!entry) throw Error(page ? "reload" : "invalid");
      if (entry.url.length > 32768) throw Error("capacity");
      if (page) {
        entry.destinationTitle = entry.title = entry.text;
        entry.initial = true;
      } else entry.title = tab.title?.slice(0, 2048);
      const branch = state.tabs?.[state.tabId];
      entry.id = crypto.randomUUID();
      entry.parent = branch ? branch.head : state.finalHead;
      if (branch) {
        branch.head = entry.id;
        branch.index = state.count;
        delete branch.recent;
      } else state.finalHead = entry.id;
      await replaceLinks(state, [...(await readLinks(state)), entry]);
      break;
    }
    case "continueRecording":
    case "start":
    case "current": {
      if (active) return;
      const continuing = action === "continueRecording";
      if (continuing && (!state.count || state.revision !== options.revision))
        throw Error("stale");
      const token = crypto.randomUUID();
      const { settings = {} } = await chrome.storage.local.get("settings");
      const pageInfo = await signal(tab.id, token, !!settings.buttons);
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
            head: continuing
              ? state.finalHead
              : action === "current"
                ? info.id
                : null,
          },
        },
        count: state.count,
        path: continuing ? !!state.path : !!settings.path,
        ...(continuing ? { bytes: state.bytes, unsaved: state.unsaved } : {}),
        buttons: !!settings.buttons,
        middle: !!settings.middle,
        anchors: !!settings.anchors,
        tabId: tab.id,
        source: info?.text || String(tab.id),
        token,
        format: state.format,
        structure: state.structure,
      };
      try {
        if (continuing) await save(state);
        else await replaceLinks(state, action === "current" ? [info] : []);
      } catch (error) {
        await signal(tab.id, null);
        throw error;
      }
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
      if (options?.confirmed && options.revision !== state.revision)
        throw Error("stale");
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
        const copied = options?.skipCopy ? "CHECK" : await copy(state, options);
        state.result =
          copied === "CHECK"
            ? "CHECK"
            : copied === null
              ? options?.quick
                ? "EMPTY"
                : null
              : copied
                ? "OK"
                : "ERR";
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
    case "savePreset":
    case "deletePreset":
    case "applyPreset": {
      const { presets = [], settings = {} } = await chrome.storage.local.get([
        "presets",
        "settings",
      ]);
      const {
        displayMode = "link",
        separator = " > ",
        template = "{text} ({url})",
      } = settings;
      const defaults = {
        displayMode: "link",
        separator: " > ",
        template: "{text} ({url})",
      };
      const builtins = {
        presetShare: ["trail", "rich"],
        presetManual: ["steps", "rich"],
        presetSheet: ["table", "tsv"],
        presetUrls: ["urls", "plain"],
      };
      const id = options.presetId;
      if (action === "savePreset") {
        const name = options.name.trim().slice(0, 64);
        if (!name || presets.some((p) => p.name === name))
          throw Error("invalid");
        presets.push({
          name,
          id: crypto.randomUUID(),
          output: selection(state.structure, state.format),
          style: { displayMode, separator, template },
        });
        await chrome.storage.local.set({ presets });
      } else if (action === "deletePreset") {
        await chrome.storage.local.set({
          presets: presets.filter((p) => p.id !== id),
        });
      } else {
        const preset = Object.hasOwn(builtins, id)
          ? { output: selection(...builtins[id]), style: defaults }
          : presets.find((p) => p.id === id);
        if (!preset) throw Error("stale");
        Object.assign(state, preset.output);
        await chrome.storage.local.set({
          output: preset.output,
          settings: { ...settings, ...preset.style },
        });
        await save(state);
      }
      break;
    }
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
