let token,
  recordButtons = false;
let generation = 0;
let pendingLink;
let titleTimer;
function reportTitle() {
  clearTimeout(titleTimer);
  if (!token || window !== window.top || !document.title) return;
  chrome.runtime
    .sendMessage({
      action: "pageTitle",
      token,
      title: document.title.slice(0, 2048),
      url: location.href,
    })
    .catch(() => {});
}
function scheduleTitle() {
  clearTimeout(titleTimer);
  if (token && window === window.top) titleTimer = setTimeout(reportTitle, 120);
}
if (document.head && window === window.top) {
  new MutationObserver(scheduleTitle).observe(document.head, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}

function activate(value) {
  generation++;
  discardPending();
  token = value;
  scheduleTitle();
}
function linkLabel(link) {
  return (
    link.textContent.trim() ||
    link.getAttribute("aria-label") ||
    link.querySelector("img")?.alt ||
    link.title ||
    ""
  ).slice(0, 2048);
}
let contextAnchor;
document.addEventListener(
  "contextmenu",
  (e) => {
    if (e.isTrusted)
      contextAnchor = e
        .composedPath()
        .find((node) => node.matches?.("a[href]"));
  },
  true,
);
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action === "linkLabel")
    respond(
      contextAnchor?.href === message.url ? linkLabel(contextAnchor) : "",
    );
  if (message.action === "probe")
    respond({ title: document.title, url: location.href });
  if (message.action === "state") {
    recordButtons = !!message.buttons;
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
    const next = await chrome.runtime.sendMessage({ action: "captureStatus" });
    if (version !== generation) return;
    recordButtons = !!next.buttons;
    token = next.token;
    if (back) traverse();
    else reportTitle();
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
  } else {
    confirmNavigation(location.href);
    scheduleTitle();
  }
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

// Observe only the clicked control. A close or a click with no expansion
// must not add a step, and a delayed expansion must not cross sessions.
function buttonName(button) {
  if (
    button.isContentEditable ||
    button.querySelector("input,textarea,[contenteditable]")
  )
    return "";
  return (
    button.innerText?.trim() ||
    button.getAttribute("aria-label") ||
    button.title ||
    ""
  ).slice(0, 2048);
}
function observeMenu(button, panel) {
  const details = button.matches("summary") ? button.closest("details") : null;
  const target = panel || details || button;
  const attribute = details ? "open" : "aria-expanded";
  const expanded = () =>
    panel
      ? !panel.hidden &&
        panel.getAttribute("aria-hidden") !== "true" &&
        panel.getClientRects().length > 0 &&
        getComputedStyle(panel).visibility !== "hidden"
      : details
        ? details.open
        : button.getAttribute(attribute) === "true";
  if (expanded()) return;
  const text = buttonName(button);
  if (!text) return;
  const version = generation;
  const data = {
    kind: "menu",
    text,
    title: document.title.slice(0, 2048),
    from: window === window.top ? historyKey() : undefined,
  };
  const observer = new MutationObserver(() => {
    if (!expanded()) return;
    observer.disconnect();
    clearTimeout(timer);
    if (version === generation && token) submit(data);
  });
  const timer = setTimeout(() => observer.disconnect(), 2000);
  observer.observe(target, {
    attributes: true,
    attributeFilter: panel
      ? ["hidden", "aria-hidden", "class", "style"]
      : [attribute],
  });
}

function capture(event) {
  if (!token || !event.isTrusted) return;
  discardPending();
  const middle = event.type === "auxclick";
  if (middle && event.button !== 1) return;
  const path = event.composedPath();
  const control = path.find((node) =>
    node.matches?.('button,[role="button"],[role="menuitem"],summary,a[href]'),
  );
  if (
    !middle &&
    control?.matches('button[aria-controls],[role="button"][aria-controls]') &&
    !control.hasAttribute("aria-expanded")
  ) {
    const panel = control
      .getRootNode()
      .getElementById(control.getAttribute("aria-controls"));
    if (panel) {
      observeMenu(control, panel);
      return;
    }
  }
  if (
    !middle &&
    control?.matches(
      'summary,button[aria-expanded],[role="button"][aria-expanded],[role="menuitem"][aria-expanded],button[aria-haspopup="menu"],[role="button"][aria-haspopup="menu"]',
    )
  ) {
    observeMenu(control);
    return;
  }
  const anchor = path.find((node) => node.matches?.("a[href]"));
  const link =
    anchor ||
    path.find((node) => node.matches?.('[role="link"],[role="menuitem"]'));
  if (!link) {
    if (
      !middle &&
      recordButtons &&
      control?.matches('button,[role="button"]')
    ) {
      const text = buttonName(control);
      if (text)
        submit({
          kind: "button",
          text,
          title: document.title.slice(0, 2048),
          from: window === window.top ? historyKey() : undefined,
        });
    }
    return;
  }
  const url = anchor?.href;
  if (anchor && (typeof url !== "string" || !/^https?:/i.test(url))) return;
  const text = linkLabel(link);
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
