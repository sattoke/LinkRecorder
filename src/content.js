let token;
let generation = 0;
function activate(value) {
  generation++;
  token = value;
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action === "probe")
    respond({ title: document.title, url: location.href });
  if (message.action === "state") {
    activate(message.token);
    respond(true);
  }
});
function historyKey() {
  return window.navigation?.currentEntry?.key || location.href;
}
function submit(data) {
  if (!token) return;
  if (data.url?.length > 32768) {
    chrome.runtime.sendMessage({ action: "full", token });
    return;
  }
  const key = "click:" + crypto.getRandomValues(new Uint32Array(4)).join("-");
  chrome.storage.session
    .set({ [key]: { ...data, token } })
    .catch(() => chrome.runtime.sendMessage({ action: "full", token }));
}
function traverse() {
  if (window === window.top) submit({ backTo: historyKey() });
}
async function refresh(back) {
  const version = ++generation;
  try {
    const next = await chrome.runtime.sendMessage({ action: "status" });
    if (version !== generation) return;
    token = next;
    if (back) traverse();
  } catch {
    if (version === generation) token = null;
  }
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) refresh(true);
});
window.addEventListener("pagehide", () => activate(null));
window.navigation?.addEventListener("currententrychange", (event) => {
  if (event.navigationType === "traverse") traverse();
});
refresh(performance.getEntriesByType("navigation")[0]?.type === "back_forward");

// Capture the original label before a router replaces the clicked element.
function capture(event) {
  if (!token || !event.isTrusted) return;
  const middle = event.type === "auxclick";
  if (middle && event.button !== 1) return;
  const link = event.composedPath().find((node) => node.matches?.("a[href]"));
  if (!link || typeof link.href !== "string" || !/^https?:/i.test(link.href))
    return;
  const text =
    link.textContent.trim() ||
    link.getAttribute("aria-label") ||
    link.querySelector("img")?.alt ||
    link.title;
  const before = location.href;
  const data = {
    url: link.href,
    text: text.slice(0, 2048),
    title: document.title.slice(0, 2048),
    middle,
    anchor:
      link.href.includes("#") &&
      link.href.split("#")[0] === before.split("#")[0],
    from: window === window.top ? historyKey() : undefined,
  };
  const version = generation;
  let done = false;
  function finish() {
    if (done || version !== generation) return;
    done = true;
    window.removeEventListener(event.type, finish);
    if (!event.defaultPrevented || location.href !== before) {
      submit(data);
      return;
    }
    // A router can call preventDefault and push a history entry asynchronously.
    let attempts = 0;
    const wait = setInterval(() => {
      if (
        version !== generation ||
        ++attempts >= 20 ||
        location.href !== before
      ) {
        clearInterval(wait);
        if (version === generation && location.href !== before) submit(data);
      }
    }, 25);
  }
  window.addEventListener(event.type, finish, { once: true });
  setTimeout(finish, 0);
}
document.addEventListener("click", capture, true);
document.addEventListener("auxclick", capture, true);
