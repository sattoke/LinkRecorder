let token;
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action === "probe") respond(true);
  if (message.action === "state") token = message.token;
});
async function refresh() {
  try {
    token = await chrome.runtime.sendMessage({ action: "status" });
  } catch {
    token = null;
  }
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) refresh();
});
window.addEventListener("pagehide", () => {
  token = null;
});
refresh();

document.addEventListener(
  "click",
  (event) => {
    if (!token || !event.isTrusted || event.defaultPrevented) return;
    const link = event.target.closest?.("a[href]");
    if (!link || typeof link.href !== "string") return;
    const text =
      link.textContent.trim() ||
      link.getAttribute("aria-label") ||
      link.querySelector("img")?.alt ||
      link.title;
    const key = "click:" + crypto.getRandomValues(new Uint32Array(4)).join("-");
    chrome.storage.session
      .set({
        [key]: {
          token,
          title: document.title.slice(0, 2048),
          text: text.slice(0, 2048),
          url: link.href,
        },
      })
      .catch(() => chrome.runtime.sendMessage({ action: "full", token }));
  },
  true,
);
