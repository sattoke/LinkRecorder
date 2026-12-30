importScripts("formatter.js");
const menus = {
  start: "Start recording",
  current: "Start recording with current page",
  stop: "Stop recording",
};
const popup = chrome.runtime.getURL("src/popup.html");
const page = chrome.runtime.getURL("src/copy.html");

// Serialize read-modify-write operations across tabs and rapid clicks.
let pending = Promise.resolve();
function enqueue(task) {
  const result = pending.then(async () => {
    const { state = { links: [], format: "trail" } } =
      await chrome.storage.session.get("state");
    return task(state);
  });
  pending = result.catch(console.error);
  return result;
}

async function display(state) {
  const active = state.tabId != null;
  for (const id of Object.keys(menus)) {
    await chrome.contextMenus.update(id, {
      enabled: id === "stop" ? active : !active,
    });
  }
  const text = active
    ? state.paused
      ? "Ⅱ"
      : String(state.links.length || "REC")
    : state.result || "";
  await chrome.action.setBadgeBackgroundColor({
    color: text === "OK" ? "#16834a" : "#ba3131",
  });
  await chrome.action.setBadgeText({ text });
}
chrome.runtime.onInstalled.addListener(() =>
  enqueue(async (state) => {
    await chrome.contextMenus.removeAll();
    for (const [id, title] of Object.entries(menus))
      chrome.contextMenus.create({ id, title, contexts: ["all"] });
    await display(state);
  }),
);
chrome.runtime.onStartup.addListener(() => enqueue(display));

async function copy(state) {
  try {
    if (!(await chrome.runtime.getContexts({ documentUrls: [page] })).length) {
      await chrome.offscreen.createDocument({
        url: page,
        reasons: ["CLIPBOARD"],
        justification: "Copy the recorded links when recording stops",
      });
    }
    return await chrome.runtime.sendMessage({
      action: "clipboard",
      text: formatLinks(state.links, state.format),
    });
  } catch (error) {
    console.error(error);
    return false;
  } finally {
    await chrome.offscreen.closeDocument().catch(console.error);
  }
}

async function change(state, action, tab, format) {
  const active = state.tabId != null;
  const target = active ? state.tabId : tab?.id;
  let notify = false;
  let shouldCopy = false;
  switch (action) {
    case "start":
    case "current": {
      if (active || target == null || !linkInfo("", tab.url))
        throw Error("Open an HTTP or HTTPS page first.");
      state = {
        tabId: target,
        token: crypto.randomUUID(),
        links: [],
        format: state.format,
      };
      if (action === "current") state.links.push(linkInfo(tab.title, tab.url));
      notify = true;
      break;
    }
    case "pause":
      if (!active) return;
      state.paused = !state.paused;
      state.token = state.paused ? null : crypto.randomUUID();
      notify = true;
      break;
    case "stop":
    case "closed":
      if (!active) return;
      state = { links: state.links, format: state.format };
      notify = action === "stop";
      shouldCopy = notify;
      break;
    case "copy":
      shouldCopy = true;
      break;
    case "undo":
      state.links.pop();
      break;
    case "clear":
      if (active) return;
      state.links = [];
      break;
    case "format":
      if (!["trail", "list", "urls"].includes(format)) return;
      state.format = format;
      break;
    default:
      return;
  }
  if (notify || action === "closed") {
    await chrome.storage.session.setAccessLevel({
      accessLevel: state.token
        ? "TRUSTED_AND_UNTRUSTED_CONTEXTS"
        : "TRUSTED_CONTEXTS",
    });
  }
  delete state.result;
  await chrome.storage.session.set({ state });
  if (notify)
    await chrome.tabs
      .sendMessage(target, { action: "state", token: state.token ?? null })
      .catch(() => {});
  if (shouldCopy && state.links.length) {
    state.result = (await copy(state)) ? "OK" : "ERR";
    await chrome.storage.session.set({ state });
  }
  await display(state);
}
chrome.contextMenus.onClicked.addListener((info, tab) =>
  enqueue((state) =>
    change(state, info.menuItemId, { ...tab, url: tab.url || info.pageUrl }),
  ),
);
chrome.tabs.onRemoved.addListener((id) =>
  enqueue((state) =>
    id === state.tabId ? change(state, "closed") : undefined,
  ),
);

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.action !== "status" && sender.url !== popup) return;
  enqueue(async (state) => {
    if (sender.url === popup) {
      if (msg.action !== "view") {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        await change(state, msg.action, tab, msg.format);
      }
      const saved = (await chrome.storage.session.get("state")).state || state;
      return { ...saved, preview: formatLinks(saved.links, saved.format) };
    }
    if (sender.tab?.id == null || sender.tab.id !== state.tabId || !state.token)
      return null;
    if (msg.action === "status") return state.token;
    return null;
  }).then(respond, (error) =>
    respond(sender.url === popup ? { error: error.message } : null),
  );
  return true;
});

// Only frames of the selected tab receive the current recording token.
// A pause or a new recording invalidates delayed events from earlier pages.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "session") return;
  const clicks = Object.entries(changes).filter(
    ([key, change]) => key.startsWith("click:") && change.newValue,
  );
  if (!clicks.length) return;
  return enqueue(async (state) => {
    try {
      if (!state.token) return;
      const previous = state.links.length;
      for (const [, { newValue: click }] of clicks) {
        if (click.token !== state.token) continue;
        const entry = linkInfo(click.text, click.url);
        if (entry) state.links.push(entry);
      }
      if (state.links.length === previous) return;
      delete state.result;
      await chrome.storage.session.set({ state });
      await chrome.action.setBadgeText({ text: String(state.links.length) });
    } finally {
      await chrome.storage.session.remove(clicks.map(([key]) => key));
    }
  });
});
