const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (path) => fs.readFileSync(__dirname + "/../" + path, "utf8");
test("Manifest, version, localization and packaged entry points agree", () => {
  const version = read("VERSION").trim();
  assert.match(version, /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/);
  assert.ok(version.split(".").every((n) => Number(n) <= 65535));
  assert.notEqual(version, "0.0.0");
  assert.equal(
    read("manifest.json"),
    read("manifest.json.tmpl").replace("__VERSION__", version),
  );
  const m = JSON.parse(read("manifest.json"));
  for (const file of [
    m.action.default_popup,
    m.side_panel.default_path,
    m.background.service_worker,
    m.options_page,
    ...m.content_scripts.flatMap((c) => c.js),
    ...Object.values(m.icons),
  ])
    assert.ok(read(file).length);
  const en = JSON.parse(read("_locales/en/messages.json"));
  const ja = JSON.parse(read("_locales/ja/messages.json"));
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const file of ["src/options.html", "src/popup.html", "manifest.json"]) {
    for (const match of read(file).matchAll(
      /(?:data-(?:msg|label)="|__MSG_)([A-Za-z]+)/g,
    )) {
      assert.ok(en[match[1]]?.message && ja[match[1]]?.message, match[1]);
    }
  }
});
