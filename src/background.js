importScripts(
  "formatter.js",
  "storage.js",
  "menus.js",
  "clipboard.js",
  "recorder.js",
);
const popup = chrome.runtime.getURL("src/popup.html");
const page = chrome.runtime.getURL("src/copy.html");
async function report(error) {
  const message = ["reload", "capacity", "invalid", "stale"].includes(
    error.message,
  )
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
    await change(state, info.menuItemId, {
      ...tab,
      url: tab.url || info.pageUrl,
    });
  }).catch(report);
});
chrome.tabs.onRemoved.addListener((id) => {
  return enqueue((state) =>
    id === state.tabId ? change(state, "closed") : undefined,
  );
});
async function control(state, msg) {
  if (msg.action !== "view") {
    await session.remove("notice");
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (msg.action === "edit") {
      if (msg.revision !== state.revision) throw Error("stale");
      const links = msg.links.map((l) => {
        const item = linkInfo(l.text, l.url, l.kind);
        if (!item) throw Error("invalid");
        return { ...item, title: l.title, from: l.from };
      });
      delete state.result;
      await replaceLinks(state, links);
      await display(state);
    } else await change(state, msg.action, tab, msg.format);
  }
  const saved = await session.get("notice");
  state = await loadState();
  const links = await readLinks(state);
  let preview = "";
  const { settings = {} } = await chrome.storage.local.get("settings");
  try {
    preview = formatLinks(links, state.format, settings);
  } catch {
    saved.notice = "capacity";
  }
  return {
    ...state,
    token: undefined,
    notice: saved.notice || state.error,
    links,
    sensitive: sensitive(links, settings),
    preview,
  };
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.action === "clipboard") return;
  enqueue((state) => {
    if (sender.url === popup) return control(state, msg);
    if (msg.action === "full" && sender.tab?.id === state.tabId)
      return record(state, {
        ...msg,
        full: true,
      });
    if (msg.action === "status")
      return sender.tab?.id === state.tabId ? (state.token ?? null) : null;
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
