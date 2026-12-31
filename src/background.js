importScripts(
  "output.js",
  "formatter.js",
  "storage.js",
  "branches.js",
  "menus.js",
  "clipboard.js",
  "recorder.js",
);
const popup = chrome.runtime.getURL("src/popup.html");
const page = chrome.runtime.getURL("src/copy.html");
async function report(error) {
  const message = [
    "archiveFull",
    "reload",
    "capacity",
    "invalid",
    "stale",
  ].includes(error.message)
    ? error.message
    : "unexpected";
  await chrome.action.setBadgeText({ text: "ERR" });
  await session.set({ notice: message });
  return { error: message };
}
// Open only on a start gesture. Waiting for the queue and Web Crypto first
// can consume Chrome's user activation. A failed panel must not block recording.
async function maybeOpenPanel(tab) {
  try {
    const [{ autoPanel }, { recording }] = await Promise.all([
      chrome.storage.local.get("autoPanel"),
      session.get("recording"),
    ]);
    if (autoPanel && !recording)
      await chrome.sidePanel.open({ windowId: tab.windowId });
  } catch (error) {
    console.warn("Side panel unavailable", error);
  }
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (["start", "current"].includes(info.menuItemId)) maybeOpenPanel(tab);
  return enqueue(async (state) => {
    await session.remove("notice");
    await change(
      state,
      info.menuItemId,
      {
        ...tab,
        url: tab.url || info.pageUrl,
      },
      info,
    );
  }).catch(report);
});
chrome.tabs.onRemoved.addListener((id) =>
  enqueue((state) => removeTarget(state, id)),
);
chrome.tabs.onActivated.addListener(({ tabId }) =>
  enqueue((state) => setTarget(state, tabId)),
);
chrome.webNavigation.onCreatedNavigationTarget.addListener((details) =>
  enqueue((state) => followTarget(state, details)).catch(report),
);
async function control(state, msg) {
  if (msg.action !== "view") {
    await session.remove("notice");
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (["archiveSave", "archiveLoad", "archiveDelete"].includes(msg.action))
      await archiveAction(state, msg);
    else if (msg.action === "edit") {
      if (msg.revision !== state.revision) throw Error("stale");
      const links = msg.links.map((l) => {
        const item = linkInfo(l.text, l.url, l.kind);
        if (!item) throw Error("invalid");
        return {
          ...item,
          annotation: l.annotation?.trim().slice(0, 2048) || undefined,
          excluded: l.excluded,
          initial: l.initial,
          title: l.title,
          destinationTitle: l.destinationTitle,
          from: l.from,
          id: l.id || crypto.randomUUID(),
          parent: l.parent,
        };
      });
      const previous = await readLinks(state);
      const old = new Map(previous.map((l) => [l.id, l.parent]));
      const kept = new Set(links.map((l) => l.id));
      function nearest(id) {
        while (id && !kept.has(id)) id = old.get(id);
        return id;
      }
      for (const l of links) l.parent = nearest(l.parent);
      for (const target of Object.values(state.tabs || {}))
        target.head = nearest(target.head);
      state.finalHead = nearest(state.finalHead);
      const added = links.at(-1);
      if (msg.heads) {
        for (const [id, target] of Object.entries(state.tabs || {}))
          target.head = nearest(msg.heads[id]);
        state.finalHead = nearest(msg.heads.final);
      } else if (added && !old.has(added.id) && !added.parent) {
        const target = state.tabs?.[state.tabId];
        added.parent = target?.head ?? state.finalHead;
        if (target) target.head = added.id;
        else state.finalHead = added.id;
      }
      delete state.result;
      await replaceLinks(state, links);
      await display(state);
    } else await change(state, msg.action, tab, msg);
  }
  const saved = await session.get("notice");
  state = await loadState();
  const links = await readLinks(state);
  let preview = "";
  const { settings = {}, presets = [] } = await chrome.storage.local.get([
    "settings",
    "presets",
  ]);
  try {
    preview = formatLinks(
      outputRows(state, links),
      state.format,
      settings,
      state.structure,
    );
  } catch {
    saved.notice = "capacity";
  }
  const [currentTab] =
    state.tabId == null
      ? []
      : await chrome.tabs.query({ active: true, currentWindow: true });
  return {
    ...state,
    currentId: currentTab?.id,
    token: undefined,
    tabs: Object.entries(state.tabs || {}).map(([id, t]) => ({
      id: Number(id),
      head: t.head,
      name: t.name,
    })),
    source: state.tabs?.[state.tabId]?.name,
    notice: saved.notice || state.error,
    links,
    sensitive: sensitive(outputRows(state, links), settings),
    allSensitive: sensitive(links, settings),
    archives: await savedRecordings(),
    presets: presets.map(({ id, name }) => ({ id, name })),
    preview,
  };
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.action === "clipboard") return;
  enqueue((state) => {
    if (sender.url === popup) return control(state, msg);
    if (msg.action === "pageTitle" && sender.frameId === 0)
      return updateTitle(state, sender.tab?.id, msg);
    if (msg.action === "full" && state.tabs?.[sender.tab?.id])
      return record(state, {
        ...msg,
        full: true,
      });
    if (msg.action === "captureStatus")
      return {
        token: state.tabs?.[sender.tab?.id]?.token ?? null,
        buttons: !!state.buttons,
      };
  }).then(respond, async (error) => respond(await report(error)));
  return true;
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "session") return;
  const clicks = Object.entries(changes).filter(
    ([id, c]) => id.startsWith("click:") && c.newValue,
  );
  if (!clicks.length) return;
  return enqueue(async (state) => {
    for (const [id, { newValue: msg }] of clicks) {
      await record(state, msg);
      await session.remove(id);
    }
  }).catch(report);
});
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "toggle") maybeOpenPanel(tab);
  return enqueue(async (state) => {
    const { includeCurrent = true } =
      await chrome.storage.local.get("includeCurrent");
    const actions = {
      toggle:
        state.tabId == null ? (includeCurrent ? "current" : "start") : "stop",
      togglePause: "pause",
      copy: "copy",
      last: "undo",
    };
    if (!actions[command]) return;
    await session.remove("notice");
    await change(state, actions[command], tab);
  }).catch(report);
});
