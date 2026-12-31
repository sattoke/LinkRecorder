const menus = {
  appendLink: "Add link to recording",
  start: "Start recording",
  current: "Start recording with current page",
  stop: "Stop recording",
};
async function display(state) {
  const active = state.tabId != null;
  for (const id of Object.keys(menus)) {
    await chrome.contextMenus.update(id, {
      enabled: id === "appendLink" || (id === "stop" ? active : !active),
    });
  }
  const text = state.error
    ? "ERR"
    : active
      ? state.paused
        ? "Ⅱ"
        : String(state.count || "REC")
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
      chrome.contextMenus.create({
        id,
        title: chrome.i18n.getMessage(id) || title,
        contexts: id === "appendLink" ? ["link"] : ["all"],
        ...(id === "appendLink"
          ? { targetUrlPatterns: ["http://*/*", "https://*/*"] }
          : {}),
      });
    await display(state);
  }),
);
chrome.runtime.onStartup.addListener(() => enqueue(display));
