// Run with Node 22 and the same Chromium installation as the browser tests.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
async function capture(lang) {
  const ja = lang === "ja",
    pick = (j, e) => (ja ? j : e);
  const dir = path.join(root, "docs", "screenshots", lang);
  fs.mkdirSync(dir, { recursive: true });
  const locale = pick("ja_JP", "en_US");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    locale: lang,
    timezoneId: "UTC",
    colorScheme: "light",
    reducedMotion: "reduce",
    viewport: { width: 440, height: 860 },
    env: {
      ...process.env,
      LANGUAGE: locale,
      LANG: locale + ".UTF-8",
      LC_ALL: locale + ".UTF-8",
    },
    args: [
      "--disable-extensions-except=" + root,
      "--load-extension=" + root,
      "--lang=" + lang,
    ],
  });
  const file = (name) => path.join(dir, name + ".png");
  try {
    ctx.setDefaultTimeout(8000);
    const worker =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
    const ui = await ctx.newPage();
    const base = new URL(".", worker.url()).href;
    // Use the extension page in a popup-sized viewport before switching to panel mode.
    const popup = await ctx.newPage();
    await popup.setViewportSize({ width: 480, height: 596 });
    await popup.addInitScript(() => {
      if (location.protocol === "chrome-extension:")
        chrome.extension.getViews = () => [window];
    });
    await popup.goto(base + "popup.html");
    await popup.waitForSelector("#panel:enabled");
    await popup.waitForSelector("#start:enabled");
    await popup.screenshot({
      path: file("start"),
      clip: {
        x: 0,
        y: 0,
        width: 480,
        height: (await popup.locator("#panelTip").boundingBox()).y - 1,
      },
    });
    await popup.close();
    await ui.goto(base + "popup.html");
    await ui.waitForSelector("#start:enabled");
    assert.equal(
      await ui.innerText("#start"),
      pick("記録開始", "Start recording"),
    );
    const snap = async (name, selector) => {
      await ui.mouse.move(0, 0);
      await ui.locator(selector).screenshot({ path: file(name) });
    };
    const home = pick("市立図書館", "City Library");
    const menu = pick("資料を探す", "Find a book");
    const link = pick("詳細検索", "Advanced search");
    const note = pick("書名を入力します。", "Enter a book title.");
    const saved = pick("図書館の検索手順", "Library search");
    await ctx.route("https://example.org/**", (r) =>
      r.fulfill({
        contentType: "text/html",
        body:
          '<meta charset="utf-8"><title>' +
          home +
          "</title><button aria-expanded=\"false\" onclick=\"this.setAttribute('aria-expanded','true')\">" +
          menu +
          '</button><a href="/search">' +
          link +
          "</a>",
      }),
    );
    const tab = await ctx.newPage();
    await tab.goto("https://example.org/");
    await ui.evaluate(() => document.querySelector("#start").click());
    await ui.waitForSelector("#stop:visible");
    await tab.click("button");
    await ui.waitForSelector("#items li:nth-child(2)");
    await tab.click("a");
    await ui.waitForSelector("#items li:nth-child(3)");
    await ui.bringToFront();
    await ui.click("#items li:nth-child(3) .moreItem");
    await snap("actions", "#itemActions");
    await ui.click("#closeItem");
    await ui.click("#items li:nth-child(3) button:first-child");
    await ui.fill("#annotation", note);
    await ui.locator("#annotation").blur();
    await snap("edit", "#editor");
    await ui.click("#edit .primary");
    await ui.waitForSelector("#items .annotated");
    await ui.selectOption("#format", "rich");
    await ui.waitForSelector("#richPreview a");
    await ui.mouse.move(0, 0);
    await ui.evaluate(() => document.activeElement.blur());
    await tab.bringToFront();
    await ui.waitForSelector("#tracking", { state: "hidden" });
    await ui.screenshot({ path: file("panel") });
    await ui.bringToFront();
    await ui.selectOption("#structure", "steps");
    await ui.waitForSelector("#richPreview small");
    await ui.evaluate(
      () => (document.querySelector("#richPreview").style.height = "130px"),
    );
    const outputs = async (name) => {
      const top = await ui.locator(".output").boundingBox(),
        end = await ui.locator("#richPreview").boundingBox();
      await ui.screenshot({
        path: file(name),
        clip: {
          x: 0,
          y: top.y,
          width: 440,
          height: end.y + end.height - top.y + 1,
        },
      });
    };
    await outputs("instructions");
    await ui.click("#copyOptions");
    await snap("copy", "#copyMenu");
    await ui.click("#closeCopy");
    await ui.evaluate(
      () => (document.querySelector("#richPreview").style.height = ""),
    );
    await ui.selectOption("#structure", "trail");
    await ui.waitForSelector("#richPreview small", { state: "detached" });
    await outputs("rich");
    await worker.evaluate(() => enqueue((s) => change(s, "closed")));
    await ui.waitForSelector("#continueRecording:visible");
    await snap("continue", ".controls");
    await ui.setViewportSize({ width: 490, height: 1650 });
    await ui.click("#previewBox summary");
    await ui.click("#archives summary");
    await ui.clock.setFixedTime(new Date("2026-11-12T10:30:00Z"));
    await ui.fill("#archiveName", saved);
    await ui.click("#archiveSave");
    await ui.waitForSelector("#archiveLoad:enabled");
    await snap("archive", "#archives");
    await ui.click("#archives summary");
    await ui.click("#presets summary");
    await ui.fill("#presetName", pick("社内共有用", "Team handoff"));
    await ui.locator("#presetName").blur();
    await snap("presets", "#presets");
    await ui.goto(base + "options.html");
    await ui.waitForSelector("#settings:not([inert])");
    await ui.waitForSelector("#keys kbd");
    await snap("recording", "#settings fieldset:nth-of-type(2)");
    await ui.getByRole("button", { name: "→", exact: true }).click();
    await ui.getByRole("button", { name: "→", exact: true }).blur();
    await snap("separator", "#settings fieldset:nth-of-type(3)");
    await snap("cleanup", "#settings fieldset:nth-of-type(4)");
    await ui.selectOption("#theme", "dark");
    await snap("theme", "#settings fieldset:first-child");
  } finally {
    await ctx.close();
  }
}
(async () => {
  for (const lang of ["ja", "en"]) await capture(lang);
})();
