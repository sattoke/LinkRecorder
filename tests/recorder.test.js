const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { webcrypto } = require("node:crypto");
const source = (name) =>
  fs.readFileSync(__dirname + "/../src/" + name + ".js", "utf8");
const tab = { id: 1, url: "https://example.org/", title: "Home" };
function startBrowser() {
  let activeTab = tab;
  const data = {},
    local = {};
  let state,
    context,
    listener,
    changed,
    command,
    menu,
    removed,
    created,
    activated,
    success = true;
  const copies = [],
    panels = [];
  const event = { addListener() {} };
  const chrome = {
    storage: {
      onChanged: {
        addListener(fn) {
          changed = fn;
        },
      },
      local: {
        setAccessLevel: async () => {},
        get: async () => local,
        remove: async (id) => {
          delete local[id];
        },
        set: async (d) => Object.assign(local, d),
      },
      session: {
        setAccessLevel: async () => {},
        remove: async (ids) => {
          for (const id of [ids].flat()) delete data[id];
        },
        get: async () => structuredClone(data),
        set: async (d) => Object.assign(data, structuredClone(d)),
      },
    },
    sidePanel: { open: async (opt) => panels.push(opt) },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    webNavigation: {
      onCreatedNavigationTarget: {
        addListener(fn) {
          created = fn;
        },
      },
    },
    tabs: {
      get: async (id) => ({ id, active: true }),
      onActivated: {
        addListener(fn) {
          activated = fn;
        },
      },
      onRemoved: {
        addListener(fn) {
          removed = fn;
        },
      },
      sendMessage: async () => true,
      query: async () => [activeTab],
    },
    contextMenus: {
      onClicked: {
        addListener(fn) {
          menu = fn;
        },
      },
      update() {},
    },
    commands: {
      onCommand: {
        addListener(fn) {
          command = fn;
        },
      },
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
    const ctx = (context = vm.createContext({
      TextEncoder,
      TextDecoder,
      btoa,
      atob,
      chrome,
      URL,
      URLSearchParams,
      crypto: webcrypto,
      console,
      importScripts() {},
    }));
    vm.runInContext(
      [
        "output",
        "formatter",
        "storage",
        "branches",
        "menus",
        "recorder",
        "clipboard",
        "background",
      ]
        .map(source)
        .join("\n"),
      ctx,
    );
  }
  restart();
  return {
    focus: (id) => {
      activeTab = { ...tab, id };
    },
    restart,
    copies,
    panels,
    command: (id) => command(id, tab),
    local,
    emit: async (event) =>
      changed(
        {
          "click:x": {
            newValue: { ...event, token: (await context.loadState()).token },
          },
        },
        "session",
      ),
    data,
    disconnect() {
      chrome.tabs.sendMessage = async () => false;
    },
    async inspect() {
      state = await context.loadState();
      return structuredClone({
        ...state,
        links: await context.readLinks(state),
      });
    },
    fail() {
      success = false;
    },
    menu: (id, extra = {}) => menu({ menuItemId: id, ...extra }, tab),
    close: (id = 1) => removed(id),
    child: (sourceTabId, tabId, url) => created({ sourceTabId, tabId, url }),
    activate: (tabId) => activated({ tabId }),
    popup: (action, extra = {}) =>
      new Promise((resolve) =>
        listener(
          { action, ...extra },
          { url: "extension/src/popup.html" },
          resolve,
        ),
      ),
    record: async (text, id = 1, token) => {
      token ??= await new Promise((resolve) =>
        listener({ action: "captureStatus" }, { tab: { id } }, (result) =>
          resolve(result.token),
        ),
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
  assert.equal((await b.inspect()).count, 0);
  await b.menu("start");
  const old = (await b.inspect()).token;
  await b.record("other", 2);
  await b.record("one");
  await b.popup("pause");
  await b.record("paused", 1, old);
  await b.popup("pause");
  await b.record("stale", 1, old);
  await b.menu("stop");
  await b.record("after", 1, old);
  assert.deepEqual(
    (await b.inspect()).links.map((x) => x.text),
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
    (await b.inspect()).links.map((x) => x.text),
    ["Home", "one", "two"],
  );
  assert.equal((await b.inspect()).tabId, undefined);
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
  assert.equal((await b.inspect()).result, "ERR");
  assert.equal((await b.inspect()).links.length, 1);
  await b.popup("clear");
  assert.deepEqual((await b.inspect()).links, []);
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
  assert.equal(
    formatLinks([entry], "markdown", {}, "list"),
    "1. " + formatLinks([entry]),
  );
  assert.equal(formatLinks([entry], "plain", {}, "urls"), entry.url);
  assert.equal(linkInfo("", tab.url).text, tab.url);
  for (const url of ["mailto:a@example.org", "invalid", "javascript:void(0)"])
    assert.equal(linkInfo("x", url), null);
});
test("A missing content script leaves the previous recording intact", async () => {
  const b = startBrowser();
  await b.menu("current");
  await b.menu("stop");
  b.disconnect();
  assert.equal((await b.popup("start")).error, "reload");
  assert.equal((await b.inspect()).links[0].text, "Home");
});
test("Session rows contain no plaintext history or session token", async () => {
  const b = startBrowser();
  await b.menu("current");
  await b.record("Sensitive");
  const saved = JSON.stringify(b.data);
  assert.ok(
    !saved.includes("Sensitive") &&
      !saved.includes("example.org") &&
      !saved.includes((await b.inspect()).token),
  );
});
test("Export filtering preserves other fields, escapes HTML and flags secrets", () => {
  const { formatLinks, sensitive } = vm.runInNewContext(
    source("formatter") + "\n({formatLinks,sensitive})",
    { URL, URLSearchParams },
  );
  const links = [
    {
      text: "=a<b",
      url: "https://example.org/?utm_a=3&q=a%20b&token=abc&gclid=x#t",
      title: "Page",
    },
  ];
  const opts = {
    utm: true,
    ads: true,
    params: "token",
    fragment: true,
    template: "{index} {domain} {title} {url}",
  };
  assert.equal(sensitive(links, {}), true);
  assert.equal(sensitive(links, opts), false);
  assert.equal(
    formatLinks(links, "plain", opts, "custom"),
    "1 example.org Page https://example.org/?q=a%20b",
  );
  assert.equal(
    formatLinks(links, "html", opts),
    '<a href="https://example.org/?q=a%20b">=a&lt;b</a>',
  );
  assert.ok(
    formatLinks(links, "tsv", opts, "table")
      .split("\n")[1]
      .startsWith("1\t'=a<b\t"),
  );
});
test("Back trims only path mode and respects click options", async () => {
  const b = startBrowser();
  b.local.settings = { path: true, anchors: true, middle: true };
  await b.menu("current");
  const item = { url: tab.url, text: "first", from: "home" };
  await b.emit({ ...item, anchor: true });
  await b.emit(item);
  await b.emit({ ...item, from: "first", text: "second", middle: true });
  assert.equal((await b.inspect()).count, 3);
  await b.emit({ backTo: "first" });
  assert.equal((await b.inspect()).count, 2);
  await b.emit({ backTo: "home" });
  assert.equal((await b.inspect()).count, 1);
});
test("Failed storage writes pause recording and leave earlier rows available", async () => {
  const b = startBrowser();
  await b.menu("current");
  await b.emit({
    url: "https://example.org/" + "a".repeat(33000),
    text: "oversized",
  });
  const snapshot = await b.popup("view");
  assert.equal(snapshot.paused, true);
  assert.equal(snapshot.notice, "capacity");
  assert.equal(snapshot.links.length, 1);
  assert.equal(snapshot.unsaved.text, "oversized");
  await b.menu("stop");
  assert.equal(b.copies.length, 1);
});
test("Keyboard commands start, pause, resume, remove, copy and stop", async () => {
  const b = startBrowser();
  b.local.includeCurrent = false;
  await b.command("toggle");
  await b.record("one");
  await b.command("togglePause");
  await b.record("ignored");
  await b.command("togglePause");
  await b.record("two");
  await b.command("last");
  await b.command("copy");
  await b.command("toggle");
  assert.deepEqual(b.copies, Array(2).fill("[one](https://example.org/)"));
  assert.equal((await b.inspect()).tabId, undefined);
});
test("A menu step is plain text in a manual and excluded from URL exports", async () => {
  const b = startBrowser();
  await b.menu("start");
  await b.emit({ kind: "menu", text: " 資料・情報の利用 " });
  await b.emit({ text: "サービス概要", url: "https://example.org/use" });
  await b.menu("stop");
  assert.equal(
    b.copies[0],
    "資料・情報の利用 > [サービス概要](https://example.org/use)",
  );
  const { formatLinks, sensitive } = vm.runInNewContext(
    source("formatter") + "\n({formatLinks,sensitive})",
    { URL },
  );
  const links = (await b.inspect()).links;
  assert.equal(sensitive(links, {}), false);
  assert.equal(
    formatLinks(links, "plain", {}, "urls"),
    "https://example.org/use",
  );
  assert.equal(
    formatLinks(links, "markdown", {}, "list"),
    "1. 資料・情報の利用\n2. [サービス概要](https://example.org/use)",
  );
  assert.equal(formatLinks(links.slice(0, 1), "html"), "資料・情報の利用");
  assert.equal(
    formatLinks(
      links.slice(0, 1),
      "plain",
      {
        template: "{text}{domain}{url}",
      },
      "custom",
    ),
    "資料・情報の利用",
  );
});
test("Rich text escapes labels and separators, respects cleanup and has a plain alternative", () => {
  const { formatLinks } = vm.runInNewContext(
    source("formatter") + "\n({formatLinks})",
    { URL, URLSearchParams },
  );
  const links = [
    { kind: "menu", text: "A & B", url: "" },
    { text: '<img src="x">', url: "https://example.org/?a=2&utm_source=3&c=4" },
  ];
  const opts = { separator: " < > ", utm: true };
  assert.equal(
    formatLinks(links, "rich", opts),
    'A &amp; B &lt; &gt; <a href="https://example.org/?a=2&amp;c=4">&lt;img src=&quot;x&quot;&gt;</a>',
  );
  assert.equal(
    formatLinks(links, "plain", opts),
    'A & B < > <img src="x"> (https://example.org/?a=2&c=4)',
  );
});
test("Keyboard start includes the page by default; explicit menu commands ignore the preference", async () => {
  const b = startBrowser();
  await b.command("toggle");
  assert.equal((await b.inspect()).links[0].text, "Home");
  await b.command("toggle");
  await b.menu("start");
  assert.equal((await b.inspect()).count, 0);
  await b.menu("stop");
  b.local.includeCurrent = false;
  await b.menu("current");
  assert.equal((await b.inspect()).count, 1);
});

test("Side panel auto-open is opt-in and only applies to starts", async () => {
  const b = startBrowser();
  await b.menu("start");
  await b.menu("stop");
  assert.equal(b.panels.length, 0);
  b.local.autoPanel = true;
  await b.command("toggle");
  await b.command("toggle");
  assert.equal(b.panels.length, 1);
  await b.menu("current");
  await b.menu("stop");
  assert.equal(b.panels.length, 2);
});
test("Child and grandchild paths stay separate across pauses and tab closes", async () => {
  const b = startBrowser();
  b.local.settings = { path: true };
  await b.menu("current");
  await b.emit({ url: "https://example.org/a", text: "A" });
  await b.child(1, 2, "https://example.org/a");
  await b.child(2, 3, "https://example.org/b");
  await b.record("leaf", 3);
  await b.record("ignored", 99);
  assert.equal((await b.inspect()).count, 4);
  await b.activate(1);
  assert.equal((await b.popup("view")).preview, "[Home](https://example.org/)");
  await b.popup("pause");
  await b.record("paused", 3);
  await b.child(1, 4, tab.url);
  await b.popup("pause");
  await b.record("ignored", 4);
  await b.close();
  await b.close(2);
  await b.record("end", 3);
  assert.equal((await b.inspect()).count, 5);
  assert.match((await b.popup("view")).preview, /Home.*A.*leaf.*end/);
  await b.close(3);
  assert.equal((await b.inspect()).tabId, undefined);
});
test("Single-tab setting ignores children; an early tab event merges its matching click", async () => {
  const b = startBrowser();
  b.local.settings = { singleTab: true };
  await b.menu("start");
  await b.child(1, 2, tab.url);
  await b.record("other", 2);
  assert.equal((await b.inspect()).count, 0);
  await b.menu("stop");
  b.local.settings = {};
  await b.menu("start");
  await b.child(1, 3, tab.url);
  await b.record("label", 1);
  assert.deepEqual(
    (await b.inspect()).links.map((l) => l.text),
    ["label"],
  );
});
test("Excluded records remain editable and tree output reconnects their children", async () => {
  const b = startBrowser();
  await b.popup("current");
  await b.record("Hidden");
  await b.record("Leaf");
  const { links, revision } = await b.popup("view");
  links[1].excluded = true;
  const view = await b.popup("edit", { links, revision });
  assert.equal(view.links.length, 3);
  assert.doesNotMatch(view.preview, /Hidden/);
  const tree = await b.popup("output", { structure: "tree", format: "plain" });
  assert.match(tree.preview, /Home.*\n {2}- Leaf/);
  await b.popup("copy");
  assert.doesNotMatch(JSON.stringify(b.copies), /Hidden/);
});
test("Applying a preset leaves cleanup and tracking preferences intact", async () => {
  const b = startBrowser();
  b.local.settings = {
    displayMode: "title",
    separator: " / ",
    template: "{text}",
  };
  await b.popup("output", { structure: "steps", format: "rich" });
  const saved = await b.popup("savePreset", { name: "Guide" });
  b.local.settings = { utm: true, singleTab: true };
  await b.popup("applyPreset", { presetId: "presetUrls" });
  const view = await b.popup("applyPreset", { presetId: saved.presets[0].id });
  assert.equal(view.structure, "steps");
  assert.equal(view.format, "rich");
  assert.equal(b.local.settings.utm, true);
  assert.equal(b.local.settings.singleTab, true);
  assert.equal(b.local.settings.separator, " / ");
  assert.equal(b.local.settings.displayMode, "title");
});
test("Manual text does not require URLs during sensitive data checks", async () => {
  const b = startBrowser();
  const { revision } = await b.popup("view");
  const view = await b.popup("edit", {
    revision,
    links: [
      { kind: "heading", text: "Guide" },
      { kind: "note", text: "Note" },
      { kind: "divider" },
    ],
  });
  assert.equal(view.sensitive, false);
  assert.equal(view.links.length, 3);
});

test("Explicit page and context link additions do not start or resume tracking", async () => {
  const b = startBrowser();
  const first = await b.popup("appendPage");
  assert.equal(first.links[0].text, "Home");
  assert.equal(first.tabId, undefined);
  await b.popup("current");
  await b.popup("pause");
  await b.menu("appendLink", { linkUrl: "https://example.org/next" });
  const view = await b.popup("view");
  assert.equal(view.links[1].parent, view.links[0].id);
  assert.equal(view.links[1].url, "https://example.org/next");
  assert.ok(view.paused);
});

test("Explicit snapshots survive session reset; stale restores cannot overwrite edits", async () => {
  const b = startBrowser();
  const view = await b.popup("current");
  const saved = await b.popup("archiveSave", {
    name: "Private draft",
    revision: view.revision,
  });
  const archiveId = saved.archives[0].id;
  assert.doesNotMatch(JSON.stringify(b.local), /Private draft|example.org/);
  for (const key of Object.keys(b.data)) delete b.data[key];
  b.restart();
  const loaded = await b.popup("archiveLoad", { archiveId });
  assert.equal(loaded.links[0].text, "Home");
  assert.equal(loaded.tabId, undefined);
  assert.equal((await b.popup("archiveLoad", { archiveId })).error, "stale");
  const after = await b.popup("archiveDelete", { archiveId });
  assert.equal(after.archives.length, 0);
  assert.equal(b.local[archiveId], undefined);
  assert.equal(after.count, 1);
});

test("Explicit tab membership respects pauses, stale tab switches and removal", async () => {
  const b = startBrowser();
  await b.popup("current");
  await b.popup("pause");
  b.focus(3);
  assert.equal((await b.popup("joinTab", { currentId: 2 })).error, "stale");
  const joined = await b.popup("joinTab", { currentId: 3 });
  assert.equal(joined.tabs.length, 2);
  assert.equal(joined.links[1].parent, joined.links[0].id);
  await b.record("paused", 3);
  await b.popup("pause");
  await b.record("tracked", 3);
  const removed = await b.popup("leaveTab", { currentId: 3 });
  assert.equal(removed.tabs.length, 1);
  await b.record("ignored", 3);
  await b.record("root", 1);
  assert.deepEqual(
    (await b.inspect()).links.map((l) => l.text),
    ["Home", "Home", "tracked", "root"],
  );
});
test("Button recording is opt-in and single-tab mode blocks manual joins", async () => {
  const b = startBrowser();
  b.local.settings = { singleTab: true };
  await b.popup("start");
  await b.emit({ kind: "button", text: "Send" });
  assert.equal((await b.inspect()).count, 0);
  b.focus(2);
  assert.equal((await b.popup("joinTab", { currentId: 2 })).error, "stale");
  assert.equal((await b.inspect()).tabId, 1);
});

test("Quick copies use temporary settings and credential checks protect automatic copies", async () => {
  const b = startBrowser();
  await b.popup("current");
  const before = await b.popup("output", {
    structure: "list",
    format: "markdown",
  });
  const after = await b.popup("copy", { quick: "quickUrls" });
  assert.equal(after.preview, before.preview);
  assert.equal(b.copies.at(-1), tab.url);
  await b.emit({ url: "https://example.org/?token=123", text: "Sensitive" });
  const stopped = await b.popup("stop");
  assert.equal(stopped.result, "CHECK");
  assert.equal(stopped.tabId, undefined);
  assert.equal(b.copies.length, 1);
  assert.equal(
    (await b.popup("copy", { confirmed: true, revision: before.revision }))
      .error,
    "stale",
  );
  await b.popup("copy", { confirmed: true, revision: stopped.revision });
  assert.equal(b.copies.length, 2);
});

test("Continue keeps saved paths and adds only subsequent clicks", async () => {
  const b = startBrowser();
  b.local.settings = { path: true };
  const first = await b.popup("current");
  const archiveId = (
    await b.popup("archiveSave", { name: "Guide", revision: first.revision })
  ).archives[0].id;
  await b.popup("stop");
  const empty = await b.popup("clear");
  const loaded = await b.popup("archiveLoad", {
    archiveId,
    revision: empty.revision,
  });
  b.focus(4);
  const resumed = await b.popup("continueRecording", {
    revision: loaded.revision,
  });
  assert.equal(resumed.tabId, 4);
  assert.equal(resumed.count, 1);
  await b.record("Next", 4);
  const stopped = await b.popup("stop");
  assert.equal(stopped.links[1].parent, first.links[0].id);
  assert.match(stopped.preview, /Home.*Next/);
});
test("Quick copy honors saved styles without overwriting the active preset or URL cleanup", async () => {
  const b = startBrowser();
  b.local.settings = { displayMode: "text", separator: " / " };
  await b.popup("current");
  await b.record("Next");
  const saved = await b.popup("savePreset", { name: "Short" });
  b.local.settings = { displayMode: "link", separator: " > ", utm: true };
  const view = await b.popup("output", { structure: "table", format: "json" });
  const quick = await b.popup("copy", { quick: saved.presets[0].id });
  assert.equal(b.copies.at(-1), "Home / Next");
  assert.equal(quick.preview, view.preview);
  assert.equal(b.local.settings.separator, " > ");
  assert.equal(b.local.output.format, "json");
});

test("All breadcrumb formats preserve custom separators, spaces and empty strings", () => {
  const formatLinks = vm.runInNewContext(
    source("formatter") + "\nformatLinks",
    {
      URL,
      URLSearchParams,
    },
  );
  const links = ["A", "B"].map((text) => ({ kind: "menu", text, url: "" }));
  for (const format of ["plain", "markdown", "html", "rich"]) {
    for (const separator of [" → ", "", "::"]) {
      assert.equal(
        formatLinks(links, format, { separator }),
        "A" + separator + "B",
      );
    }
  }
});
