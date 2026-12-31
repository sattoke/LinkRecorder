const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");

test("Immediate navigation after worker shutdown, clipboard and popup", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const origin = "https://example.org";
  await ctx.route(origin + "/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<title>Home</title><a href="/two">Two</a>',
    }),
  );
  const p = await ctx.newPage();
  await p.goto(origin);
  // Simulate the menu action with the metadata granted by activeTab.
  await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await enqueue((state) =>
      change(state, "current", { ...tab, url, title: "Home" }),
    );
  }, origin + "/");
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.stopAllWorkers");
  await p.click("a");
  await p.waitForURL(origin + "/two");
  const ui = await ctx.newPage();
  const errors = [];
  ui.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  const expected =
    "[Home](https://example.org/) > [Two](https://example.org/two)";
  await ui.waitForFunction(
    (text) => document.querySelector("textarea").value === text,
    expected,
    { timeout: 5000 },
  );
  await ui.click("#add");
  await ui.fill("#label", "Third");
  await ui.fill("#url", "https://example.org/three");
  await ui.click("#edit .primary");
  await ui.waitForSelector("li:nth-child(3)");
  await ui.click("li:nth-child(3) .moreItem");
  await ui.click("#up");
  await ui.waitForFunction(() =>
    document.querySelector("li:nth-child(2)").textContent.includes("Third"),
  );
  await ui.click("#undo");
  await ui.waitForFunction(() =>
    document.querySelector("li:nth-child(3)").textContent.includes("Third"),
  );
  await ui.click("#undo");
  await ui.waitForSelector("#redo:enabled");
  await ui.waitForSelector("li:nth-child(3)", { state: "detached" });
  await ui.click("#redo");
  await ui.waitForSelector("li:nth-child(3)");
  await ui.click("li:nth-child(3) .moreItem");
  await ui.click("#remove");
  await ui.waitForSelector("li:nth-child(3)", { state: "detached" });
  await ui.click("#stop");
  await ui.getByText(/Copied|コピーしました/).waitFor({ timeout: 5000 });
  await ctx.grantPermissions(["clipboard-read"], { origin });
  await p.bringToFront();
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    expected,
  );
});
test("SPA, shadow links, Back, and settings", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const ui = await ctx.newPage();
  const errors = [];
  ui.on("pageerror", (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await ui.goto(worker.url().replace("background.js", "options.html"));
  await ui.waitForSelector("#keys kbd");
  assert.equal(await ui.locator("#keys kbd").count(), 4);
  assert.equal(await ui.isChecked("#autoPanel"), false);
  const separator = ui.locator("#separator");
  assert.equal(await separator.inputValue(), " > ");
  await ui.getByRole("button", { name: "→", exact: true }).click();
  assert.equal(await ui.textContent("#separatorPreview"), "A → B → C");
  await separator.fill(" :: ");
  assert.equal(await ui.textContent("#separatorPreview"), "A :: B :: C");
  await ui.check("#autoPanel");
  await ui.check('[name="path"]');
  await ui.check('[name="utm"]');
  await ui.click("#settings .primary");
  await ui.waitForSelector("#status:not(:empty)");
  await ui.reload();
  await ui.waitForFunction(() => document.querySelector("#autoPanel").checked);
  assert.equal(await separator.inputValue(), " :: ");
  await ctx.route("https://example.org/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<title>Home</title><div id="mount"></div>',
    }),
  );
  const tab = await ctx.newPage();
  await tab.goto("https://example.org/");
  await tab.evaluate(() => {
    const root = document
      .querySelector("#mount")
      .attachShadow({ mode: "open" });
    root.innerHTML = '<a href="/two?utm_a=4">Route</a>';
    root.addEventListener("click", (e) => {
      e.preventDefault();
      history.pushState({}, "", e.target.href);
    });
  });
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await enqueue((state) => change(state, "start", tab));
  });
  await tab.click("a");
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  const preview = async (expected) =>
    ui.waitForFunction(
      (text) => document.querySelector("#preview").value === text,
      expected,
      { timeout: 5000 },
    );
  await preview("[Route](https://example.org/two)");
  await tab.goBack();
  await worker.evaluate(() => pending);
  await ui.waitForSelector("#copy:disabled", { timeout: 5000 });
  await preview("");
  await ui.click("#pause");
  await ui.waitForFunction(
    () =>
      document.querySelector("#pause").textContent ===
      chrome.i18n.getMessage("resume"),
  );
  await tab.click("a");
  await ui.click("#pause");
  await ui.waitForFunction(
    () =>
      document.querySelector("#pause").textContent ===
      chrome.i18n.getMessage("pause"),
  );
  await preview("");
});
test("Menu openers precede delayed links and closing a menu adds no step", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const tab = await ctx.newPage();
  await ctx.route("https://example.org/**", (r) =>
    r.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `
 <button aria-expanded="false">資料・情報の利用</button>
 <div id="menu"></div>
 <a href="/cancel" onclick="event.preventDefault()">cancel</a>
 <span role="menuitem" onclick="history.pushState({},'', '/other')">Other</span>
 <script>
 document.querySelector('button').onclick=()=>{
 const button=document.querySelector("button");
 const opening=button.getAttribute("aria-expanded")==="false";
 button.setAttribute("aria-expanded",String(opening));
 if(!opening){document.querySelector("#menu").replaceChildren();return;}
 const menu=document.querySelector('#menu');
 menu.innerHTML='<a href="/use"><span>サービス概要</span></a>';
 menu.firstChild.onclick=e=>{
 e.preventDefault();menu.replaceChildren();
 setTimeout(()=>history.pushState({},'', '/use'),900);
 };
 };
 </script>`,
    }),
  );
  await tab.goto("https://example.org/");
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await enqueue((state) => change(state, "start", tab));
  });
  await tab.click("button");
  await tab.click("button");
  await tab.click("button");
  await tab.click("#menu span");
  await tab.waitForURL("https://example.org/use");
  await tab.click("text=cancel");
  await tab.evaluate(() => history.pushState({}, "", "/unrelated"));
  await tab.click('[role="menuitem"]');
  const ui = await ctx.newPage();
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  await ui.waitForSelector("li:nth-child(4)", { timeout: 5000 });
  assert.equal(
    await ui.inputValue("#preview"),
    "資料・情報の利用 > 資料・情報の利用 > [サービス概要](https://example.org/use) > [Other](https://example.org/other)",
  );

  await ui.click("li:first-child button:first-child");
  assert.equal(await ui.isVisible("#url"), false);
  await ui.fill("#label", "メニュー");
  await ui.click("#edit .primary");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.startsWith("メニュー > "),
  );
  await ui.selectOption("#structure", "table");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.startsWith("| No."),
  );
  await ui.selectOption("#format", "json");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.startsWith("["),
  );
  await ui.reload();
  await ui.waitForFunction(
    () => document.querySelector("#format").value === "json",
  );
  assert.equal(await ui.inputValue("#structure"), "table");
  await ui.selectOption("#structure", "trail");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.startsWith("メニュー > "),
  );
  assert.equal(await ui.inputValue("#format"), "markdown");
  assert.equal(
    await ui.locator("#format option[value=csv]").isDisabled(),
    true,
  );
  await ui.selectOption("#format", "plain");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.includes("Other (https://"),
  );
  await ui.selectOption("#structure", "urls");
  await ui.waitForFunction(
    () =>
      document.querySelector("#preview").value ===
      "https://example.org/use\nhttps://example.org/other",
  );

  await ui.selectOption("#structure", "trail");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.includes("Other (https://"),
  );
  await ui.selectOption("#format", "rich");
  await ui.waitForSelector("#richPreview a:nth-of-type(2)");
  await ui.click("#stop");
  await ui.getByText(/Copied|コピーしました/).waitFor({ timeout: 5000 });
  await tab.bringToFront();
  await tab.evaluate(() => {
    document.body.innerHTML =
      '<div contenteditable="true" id="editor"></div><textarea></textarea>';
  });
  await tab.focus("#editor");
  await tab.keyboard.press("ControlOrMeta+v");
  await tab.waitForSelector("#editor a", { timeout: 5000 });
  assert.equal(
    await tab.innerText("#editor"),
    "メニュー > 資料・情報の利用 > サービス概要 > Other",
  );
  assert.deepEqual(
    await tab
      .locator("#editor a")
      .evaluateAll((nodes) => nodes.map((a) => [a.textContent, a.href])),
    [
      ["サービス概要", "https://example.org/use"],
      ["Other", "https://example.org/other"],
    ],
  );
  await tab.focus("textarea");
  await tab.keyboard.press("ControlOrMeta+v");
  assert.equal(
    await tab.inputValue("textarea"),
    "メニュー > 資料・情報の利用 > サービス概要 (https://example.org/use) > Other (https://example.org/other)",
  );
});
test("Start preference persists in the narrow layout and controls what the button records", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    viewport: { width: 320, height: 760 },
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const ui = await ctx.newPage();
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  await ui.waitForSelector("#includeCurrent:enabled", { timeout: 5000 });
  assert.equal(await ui.isChecked("#includeCurrent"), true);
  assert.equal(await ui.isVisible("#panelTip"), false);
  assert.equal(await ui.isVisible("#panel"), false);
  assert.ok(
    await ui.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await ui.uncheck("#includeCurrent");
  await ui.reload();
  await ui.waitForSelector("#includeCurrent:enabled");
  assert.equal(await ui.isChecked("#includeCurrent"), false);
  await ctx.route("https://example.org/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<title>Example</title>" }),
  );
  const tab = await ctx.newPage();
  await tab.goto("https://example.org/");
  for (const count of [0, 1]) {
    await ui.evaluate(() => document.querySelector("#start").click());
    await ui.waitForSelector("#stop:visible", { timeout: 5000 });
    assert.equal(await ui.locator("#items li").count(), count);
    assert.equal(await ui.isVisible("#includeRow"), false);
    await ui.evaluate(() => document.querySelector("#stop").click());
    await ui.waitForSelector("#includeRow:visible", { timeout: 5000 });
    if (!count)
      await ui.evaluate(() =>
        document.querySelector("#includeCurrent").click(),
      );
  }
});
test("An ordinary target=_blank child records after its opener closes", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  await ctx.route("https://example.org/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: r.request().url().endsWith("/")
        ? '<a target="_blank" href="/child">Child</a>'
        : '<title>Destination</title><a href="/next">Next</a>',
    }),
  );
  const p = await ctx.newPage();
  await p.goto("https://example.org/");
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await enqueue((s) => change(s, "start", tab));
  });
  const [child] = await Promise.all([ctx.waitForEvent("page"), p.click("a")]);
  await child.waitForLoadState();
  await p.close();
  await child.click("a");
  await child.waitForURL("https://example.org/next");
  const ui = await ctx.newPage();
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  await ui.waitForSelector("li:nth-child(2)", { timeout: 5000 });
  assert.equal(
    await ui.inputValue("#preview"),
    "[Child](https://example.org/child) > [Next](https://example.org/next)",
  );
  const options = await ctx.newPage();
  await options.goto(worker.url().replace("background.js", "options.html"));
  await options.waitForSelector("#keys kbd");
  await options.selectOption('[name="displayMode"]', "title");
  await options.click("#settings .primary");
  await ui.waitForFunction(
    () =>
      document
        .querySelector("#preview")
        .value.includes("[Destination](https://example.org/next)"),
    null,
    { timeout: 5000 },
  );
});
test("Manual instructions, inclusion and saved presets", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
    viewport: { width: 360, height: 800 },
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const ui = await ctx.newPage();
  ui.setDefaultTimeout(6000);
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  await ui.waitForSelector("#start:enabled");
  for (const [kind, text] of [
    ["heading", "Guide"],
    ["action", "Search"],
    ["menu", "Help"],
  ]) {
    await ui.click("#add");
    await ui.selectOption("#kind", kind);
    await ui.fill("#label", text);
    await ui.click("#edit .primary");
    await ui.waitForFunction(
      (text) => document.querySelector("#items").textContent.includes(text),
      text,
    );
  }
  await ui.click("#presets summary");
  await ui.selectOption("#preset", "presetManual");
  await ui.click("#applyPreset");
  await ui.waitForSelector("#richPreview h3");
  assert.match(await ui.innerText("#richPreview"), /2\. .*Help.*[.。]/);
  await ui.uncheck("#items li:nth-child(2) input");
  await ui.waitForFunction(
    () => !document.querySelector("#richPreview").innerText.includes("Search"),
  );
  await ui.fill("#presetName", "My manual");
  await ui.click("#savePreset");
  await ui.waitForFunction(
    () => document.querySelector("#preset").options.length === 5,
  );
  await ui.reload();
  await ui.click("#presets summary");
  await ui.click("#applyPreset");
  await ui.waitForFunction(
    () => document.querySelector("#structure").value === "trail",
  );
  await ui.selectOption("#preset", { label: "My manual" });
  await ui.click("#applyPreset");
  await ui.waitForSelector("#richPreview h3");
  await ui.click("#deletePreset");
  await ui.waitForFunction(
    () => document.querySelector("#preset").options.length === 4,
  );
});
test("Save and restore an editable recording, then download the preview", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
    acceptDownloads: true,
  });
  t.after(() => ctx.close());
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const ui = await ctx.newPage();
  ui.setDefaultTimeout(7000);
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  await ui.waitForSelector("#start:enabled");
  await ui.click("#add");
  await ui.fill("#label", "資料");
  await ui.fill("#url", "https://example.org/");
  await ui.click("#edit .primary");
  await ui.click("#archives summary");
  await ui.fill("#archiveName", "Draft");
  await ui.click("#archiveSave");
  await ui.waitForSelector("#archiveLoad:enabled");
  await ui.click("#clear");
  await ui.waitForSelector("#items li", { state: "detached" });
  await ui.reload();
  await ui.click("#archives summary");
  await ui.click("#archiveLoad");
  await ui.waitForSelector("#items li");
  await ui.click("#copyOptions");
  const [download] = await Promise.all([
    ui.waitForEvent("download"),
    ui.click("#downloadFile"),
  ]);
  assert.match(download.suggestedFilename(), /\.md$/);
  assert.equal(
    require("node:fs").readFileSync(await download.path(), "utf8"),
    "[資料](https://example.org/)",
  );
  ui.once("dialog", (dialog) => dialog.accept());
  await ui.click("#archiveDelete");
  await ui.waitForSelector("#archiveLoad:disabled");
});
test("Join a tab, detect controlled menus and keyboard button clicks, then detach", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  ctx.setDefaultTimeout(7000);
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  await ctx.route("https://example.org/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<title>Test</title><button aria-controls="choices" onclick="choices.hidden=!choices.hidden">Menu</button><div id="choices" hidden>Options</div><button id="search">Search</button><button id="field"><input value="secret"></button>',
    }),
  );
  const ui = await ctx.newPage();
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  const root = await ctx.newPage();
  await root.goto("https://example.org/");
  await worker.evaluate(async () => {
    await chrome.storage.local.set({ settings: { buttons: true } });
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await enqueue((s) => change(s, "start", tab));
  });
  await ui.waitForSelector("#stop:visible");
  const p = await ctx.newPage();
  await p.goto("https://example.org/second");
  await ui.waitForSelector("#joinTab:visible");
  await ui.evaluate(() => document.querySelector("#joinTab").click());
  await ui.waitForSelector("#leaveTab:visible");
  await p.click("[aria-controls]");
  await p.click("[aria-controls]");
  await p.press("#search", "Enter");
  await p.click("#field input");
  await ui.waitForSelector("#items li:nth-child(3)");
  assert.equal(
    await ui.inputValue("#preview"),
    "[Test](https://example.org/second) > Menu > Search",
  );
  await ui.evaluate(() => document.querySelector("#leaveTab").click());
  await ui.waitForSelector("#joinTab:visible");
  await p.click("#search");
  await root.bringToFront();
  await root.click("#search");
  await ui.waitForSelector("#items li:nth-child(4)");
  assert.equal(await ui.locator("#items li").count(), 4);
});
test("Insert and duplicate items, undo, quick copy, reopen a link and continue", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  ctx.setDefaultTimeout(8000);
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  await ctx.route("https://example.org/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<title>Start</title><a href="/next">Next</a>',
    }),
  );
  const ui = await ctx.newPage();
  await ui.goto(worker.url().replace("background.js", "popup.html"));
  await ui.waitForSelector("#start:enabled");
  await ui.click("#add");
  await ui.fill("#label", "Start");
  await ui.fill("#annotation", "Use <here>");
  await ui.fill("#url", "https://example.org/");
  await ui.click("#edit .primary");
  await ui.click("#items .moreItem");
  await ui.click("#beforeItem");
  await ui.selectOption("#kind", "heading");
  await ui.fill("#label", "Guide");
  await ui.click("#edit .primary");
  await ui.click("#items li:nth-child(2) .moreItem");
  await ui.click("#duplicateItem");
  await ui.waitForSelector("#items li:nth-child(3)");
  await ui.click("#undo");
  await ui.waitForSelector("#items li:nth-child(3)", { state: "detached" });
  await ui.selectOption("#structure", "steps");
  await ui.waitForFunction(() =>
    document.querySelector("#preview").value.includes("Use"),
  );
  await ui.selectOption("#format", "rich");
  await ui.waitForSelector("#richPreview small");
  assert.equal(await ui.innerText("#richPreview small"), "※ Use <here>");
  await ui.click("#copyOptions");
  await ui.click("[data-quick=quickUrls]");
  await ui.getByText(/Copied|コピーしました/).waitFor();
  assert.equal(await ui.inputValue("#structure"), "steps");
  assert.equal(await ui.inputValue("#format"), "rich");
  await ui.click("#items li:nth-child(2) .moreItem");
  const [page] = await Promise.all([
    ctx.waitForEvent("page"),
    ui.click("#openLink"),
  ]);
  await page.waitForLoadState();
  assert.equal(page.url(), "https://example.org/");
  // A tab opened by the extension may start its first request before Playwright attaches.
  await page.goto("https://example.org/fixture");
  await page.waitForSelector("a");
  await ui.evaluate(() => document.querySelector("#continueRecording").click());
  await ui.waitForSelector("#stop:visible");
  await page.click("a");
  await ui.waitForSelector("#items li:nth-child(3)");
  assert.equal(await ui.locator("#items li").count(), 3);
});
test("Panel keeps controls visible, follows the latest item and respects a scrolled list and theme", async (t) => {
  const dir = path.resolve(__dirname, "..");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    viewport: { width: 320, height: 760 },
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  t.after(() => ctx.close());
  ctx.setDefaultTimeout(7000);
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const panel = await ctx.newPage();
  await panel.goto(worker.url().replace("background.js", "popup.html"));
  await panel.waitForSelector("#start:enabled");
  await panel.emulateMedia({ colorScheme: "dark" });
  await panel.waitForSelector("html.dark");
  const opts = await ctx.newPage();
  await opts.goto(worker.url().replace("background.js", "options.html"));
  await opts.waitForSelector("#settings:not([inert])");
  await opts.selectOption("#theme", "light");
  await opts.click("#settings .primary");
  await panel.waitForSelector('html[data-theme="light"]:not(.dark)');
  await opts.reload();
  await opts.waitForSelector("#settings:not([inert])");
  assert.equal(await opts.inputValue("#theme"), "light");
  await panel.bringToFront();
  async function append(n) {
    await panel.evaluate(async (count) => {
      const view = await chrome.runtime.sendMessage({ action: "view" });
      const links = [
        ...view.links,
        ...Array.from({ length: count }, (_, i) => ({
          text: "Link " + i,
          url: "https://example.org/long/path/" + i,
        })),
      ];
      await chrome.runtime.sendMessage({
        action: "edit",
        revision: view.revision,
        links,
      });
    }, n);
  }
  await append(24);
  await panel.waitForSelector("#items li:nth-child(24)");
  const layout = () =>
    panel.evaluate(() => {
      const list = document.querySelector("#items");
      return {
        top: list.scrollTop,
        gap: list.scrollHeight - list.clientHeight - list.scrollTop,
        copy: document.querySelector("#copy").getBoundingClientRect().bottom,
        start: document.querySelector("#start").getBoundingClientRect().top,
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      };
    });
  const first = await layout();
  assert.ok(first.top > 0 && first.gap <= 1);
  assert.ok(
    first.start >= 0 &&
      first.copy <= 760 &&
      first.width <= 320 &&
      first.height <= 760,
  );
  await panel.locator("#items").evaluate((list) => {
    list.scrollTop = 0;
  });
  await append(1);
  await panel.waitForSelector("#items li:nth-child(25)");
  assert.equal((await layout()).top, 0);
  assert.equal((await layout()).copy, first.copy);
  assert.equal(
    await panel.locator("#items li:first-child .host").innerText(),
    "example.org",
  );
  assert.match(
    await panel
      .locator("#items li:first-child button:first-child")
      .getAttribute("title"),
    /long\/path\/0/,
  );
  await panel.locator("#items").evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  await append(1);
  await panel.waitForSelector("#items li:nth-child(26)");
  assert.ok((await layout()).gap <= 1);
  await panel.click("#previewBox summary");
  assert.equal(await panel.isVisible("#preview"), false);
});
