let token;
let generation = 0;
let pendingLink;
function activate(value) {
  generation++;
  discardPending();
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
refresh(performance.getEntriesByType("navigation")[0]?.type === "back_forward");

// A router may remove the menu immediately, then wait for data before
// changing history. Keep only the latest click, never its DOM or event.
function discardPending() {
  clearTimeout(pendingLink?.timer);
  pendingLink = null;
}
function confirmNavigation(url) {
  if (!pendingLink || url === pendingLink.before) return;
  const { data, before } = pendingLink;
  discardPending();
  if (!/^https?:/i.test(url)) return;
  if (data.url) {
    const expected = new URL(data.url),
      actual = new URL(url);
    if (
      expected.origin !== actual.origin ||
      expected.pathname.replace(/\/$/, "") !==
        actual.pathname.replace(/\/$/, "")
    )
      return;
    if (
      expected.pathname === new URL(before).pathname &&
      expected.href !== actual.href
    )
      return;
  } else {
    data.url = url;
    data.anchor =
      url.includes("#") && url.split("#")[0] === before.split("#")[0];
  }
  submit(data);
}
window.navigation?.addEventListener("currententrychange", (event) => {
  if (event.navigationType === "traverse") {
    discardPending();
    traverse();
  } else confirmNavigation(location.href);
});
window.navigation?.addEventListener("navigate", (event) => {
  if (
    !event.destination.sameDocument &&
    event.navigationType !== "traverse" &&
    !event.downloadRequest
  )
    confirmNavigation(event.destination.url);
});
window.addEventListener("hashchange", () => confirmNavigation(location.href));

function capture(event) {
  if (!token || !event.isTrusted) return;
  discardPending();
  const middle = event.type === "auxclick";
  if (middle && event.button !== 1) return;
  const path = event.composedPath();
  const anchor = path.find((node) => node.matches?.("a[href]"));
  const link =
    anchor ||
    path.find((node) => node.matches?.('[role="link"],[role="menuitem"]'));
  if (!link) return;
  const url = anchor?.href;
  if (anchor && (typeof url !== "string" || !/^https?:/i.test(url))) return;
  const text =
    link.textContent.trim() ||
    link.getAttribute("aria-label") ||
    link.querySelector("img")?.alt ||
    link.title ||
    "";
  const before = location.href;
  const data = {
    url,
    text: text.slice(0, 2048),
    title: document.title.slice(0, 2048),
    middle,
    anchor:
      !!url && url.includes("#") && url.split("#")[0] === before.split("#")[0],
    from: window === window.top ? historyKey() : undefined,
  };
  pendingLink = {
    data,
    before,
    timer: setTimeout(discardPending, url ? 30000 : 3000),
  };
  function finish() {
    window.removeEventListener(event.type, finish);
    if (pendingLink?.data !== data) return;
    if (url && !event.defaultPrevented) {
      discardPending();
      submit(data);
    } else if (location.href !== before) {
      confirmNavigation(location.href);
    }
  }
  window.addEventListener(event.type, finish, { once: true });
  setTimeout(finish, 0);
}
window.addEventListener("click", capture, true);
window.addEventListener("auxclick", capture, true);
