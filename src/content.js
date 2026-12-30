let token;
chrome.runtime.onMessage.addListener((message) => {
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

document.addEventListener("click", (event) => {
  if (!token || !event.isTrusted || event.defaultPrevented) return;
  const link = event.target.closest?.("a[href]");
  if (!link || typeof link.href !== "string") return;
  const text =
    link.textContent.trim() ||
    link.getAttribute("aria-label") ||
    link.querySelector("img")?.alt ||
    link.title;
  // A navigation can close the message channel before a sleeping worker starts.
  // A distinct session key keeps each click available across that transition.
  const key = "click:" + crypto.getRandomValues(new Uint32Array(4)).join("-");
  chrome.storage.session
    .set({ [key]: { token, text, url: link.href } })
    .catch(console.error);
});
