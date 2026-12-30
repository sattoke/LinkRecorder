const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { webcrypto } = require("node:crypto");
const source = (name) =>
  fs.readFileSync(__dirname + "/../src/" + name + ".js", "utf8");
const tab = { id: 1, url: "https://example.org/", title: "Home" };
function startBrowser() {
  let state,
    listener,
    changed,
    menu,
    removed,
    success = true;
  const copies = [];
  const event = { addListener() {} };
  const chrome = {
    storage: {
      onChanged: {
        addListener(fn) {
          changed = fn;
        },
      },
      session: {
        setAccessLevel: async () => {},
        remove: async () => {},
        get: async () => ({ state: structuredClone(state) }),
        set: async (data) => {
          state = structuredClone(data.state);
        },
      },
    },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    tabs: {
      onRemoved: {
        addListener(fn) {
          removed = fn;
        },
      },
      sendMessage: async () => {},
      query: async () => [tab],
    },
    contextMenus: {
      onClicked: {
        addListener(fn) {
          menu = fn;
        },
      },
      update() {},
    },
    runtime: {
      getURL: (path) => "extension/" + path,
      onInstalled: event,
      onStartup: event,
      onMessage: {
        addListener(fn) {
          listener = fn;
        },
      },
      getContexts: async () => [],
      sendMessage: async (msg) => {
        copies.push(msg.text);
        return success;
      },
    },
    offscreen: {
      createDocument: async () => {},
      closeDocument: async () => {},
    },
  };
  function restart() {
    const ctx = vm.createContext({
      chrome,
      URL,
      crypto: webcrypto,
      console,
      importScripts() {},
    });
    vm.runInContext(source("formatter") + "\n" + source("background"), ctx);
  }
  restart();
  return {
    restart,
    copies,
    get state() {
      return state;
    },
    fail() {
      success = false;
    },
    menu: (id) => menu({ menuItemId: id }, tab),
    close: () => removed(1),
    popup: (action) =>
      new Promise((resolve) =>
        listener({ action }, { url: "extension/src/popup.html" }, resolve),
      ),
    record: async (text, id = 1, token) => {
      token ??= await new Promise((resolve) =>
        listener({ action: "status" }, { tab: { id } }, resolve),
      );
      if (token)
        return changed(
          { "click:test": { newValue: { token, text, url: tab.url } } },
          "session",
        );
    },
  };
}
test("Only the selected tab can record during an active session", async () => {
  const b = startBrowser();
  await b.record("before");
  assert.equal(b.state, undefined);
  await b.menu("start");
  const old = b.state.token;
  await b.record("other", 2);
  await b.record("one");
  await b.popup("pause");
  await b.record("paused", 1, old);
  await b.popup("pause");
  await b.record("stale", 1, old);
  await b.menu("stop");
  await b.record("after", 1, old);
  assert.deepEqual(
    b.state.links.map((x) => x.text),
    ["one"],
  );
  assert.deepEqual(b.copies, ["[one](https://example.org/)"]);
});
test("Worker restart and concurrent clicks preserve order", async () => {
  const b = startBrowser();
  await b.menu("current");
  b.restart();
  await Promise.all(["one", "two", "three"].map((text) => b.record(text)));
  await b.popup("undo");
  await b.close();
  assert.deepEqual(
    b.state.links.map((x) => x.text),
    ["Home", "one", "two"],
  );
  assert.equal(b.state.tabId, undefined);
  assert.equal(b.copies.length, 0);
});
test("Empty recording leaves clipboard intact and failed copy preserves links", async () => {
  const b = startBrowser();
  await b.menu("start");
  await b.menu("stop");
  assert.equal(b.copies.length, 0);
  b.fail();
  await b.menu("current");
  await b.menu("stop");
  assert.equal(b.state.result, "ERR");
  assert.equal(b.state.links.length, 1);
  await b.popup("clear");
  assert.deepEqual(b.state.links, []);
});
test("Markdown escaping, whitespace and alternate formats", () => {
  const { linkInfo, formatLinks } = vm.runInNewContext(
    source("formatter") + "\n({linkInfo,formatLinks})",
    { URL },
  );
  const entry = linkInfo(" A  \n [B] ", "https://example.org/)");
  assert.equal(
    formatLinks([entry]),
    String.raw`[A \[B\]](<https://example.org/)>)`,
  );
  assert.equal(formatLinks([entry], "list"), "1. " + formatLinks([entry]));
  assert.equal(formatLinks([entry], "urls"), entry.url);
  assert.equal(linkInfo("", tab.url).text, tab.url);
  for (const url of ["mailto:a@example.org", "invalid", "javascript:void(0)"])
    assert.equal(linkInfo("x", url), null);
});
