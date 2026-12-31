const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm"),
  fs = require("node:fs");
const source = ["output", "formatter"]
  .map((name) => fs.readFileSync(__dirname + "/../src/" + name + ".js", "utf8"))
  .join("\n");
const { formatLinks, combinations, selection } = vm.runInNewContext(
  source + "\n({formatLinks,combinations,selection})",
  { URL, URLSearchParams },
);
const rows = [
  { id: 1, text: "Menu", kind: "menu", url: "" },
  { id: 2, text: 'A,"b"', url: "https://example.org/a", parent: 1 },
  { id: 3, text: "B", url: "https://example.org/b", parent: 1 },
  { id: 4, text: "C", url: "https://example.org/c", parent: 2 },
];
test("All 38 supported output combinations produce content", () => {
  let n = 0;
  for (const [structure, formats] of Object.entries(combinations)) {
    for (const format of formats) {
      n++;
      const text = formatLinks(rows, format, {}, structure);
      assert.ok(text.length > 0);
      assert.doesNotMatch(text, /undefined/);
      assert.equal(selection(structure, format).format, format);
      if (structure === "urls") assert.doesNotMatch(text, /Menu/);
    }
  }
  assert.equal(n, 38);
  assert.equal(selection("list", "csv").format, "markdown");
});
test("Tree follows parent links instead of interleaved click order", () => {
  assert.equal(
    formatLinks(rows, "plain", {}, "tree"),
    '- Menu\n  - A,"b" (https://example.org/a)\n    - C (https://example.org/c)\n  - B (https://example.org/b)',
  );
  assert.match(
    formatLinks(rows, "rich", {}, "tree"),
    /<ul><li>Menu<ul><li>.*<ul><li>.*C<\/a><\/li><\/ul><\/li><li>.*B<\/a>/,
  );
});
test("CSV quotes data, JSON exports no session metadata, Markdown tables escape pipes", () => {
  assert.ok(
    formatLinks(rows, "csv", {}, "table").includes(
      '2,"A,""b""",https://example.org/a',
    ),
  );
  assert.deepEqual(JSON.parse(formatLinks(rows, "json", {}, "table"))[0], {
    index: 1,
    text: "Menu",
    url: null,
  });
  assert.equal(JSON.parse(formatLinks(rows, "json", {}, "urls")).length, 3);
  assert.ok(
    formatLinks(
      [{ text: "A|B", url: "https://example.org/" }],
      "markdown",
      {},
      "table",
    ).includes("A\\|B"),
  );
});
test("Five label choices distinguish destination titles from source titles", () => {
  const links = [
    {
      url: "https://example.org/",
      title: "Source",
      destinationTitle: "Destination",
      text: "Click",
    },
  ];
  const md = (displayMode) => formatLinks(links, "markdown", { displayMode });
  assert.equal(md("title"), "[Destination](https://example.org/)");
  assert.equal(md("link"), "[Click](https://example.org/)");
  assert.equal(md("url"), "[https://example.org/](https://example.org/)");
  assert.equal(md("text"), "Click");
  assert.equal(
    md("both"),
    "[Click (https://example.org/)](https://example.org/)",
  );
  delete links[0].destinationTitle;
  assert.equal(md("title"), md("link"));
});
test("Custom placeholders and URL lists keep their meaning across display modes", () => {
  const links = [{ text: "Click", url: "https://example.org/" }];
  assert.equal(
    formatLinks(links, "plain", { displayMode: "both" }, "custom"),
    "Click (https://example.org/)",
  );
  assert.equal(
    formatLinks(links, "plain", { displayMode: "text" }, "urls"),
    "https://example.org/",
  );
});

test("Instructions number actions and escape manual headings", () => {
  const items = [
    { text: "<Start>", kind: "heading", url: "" },
    { ...rows[2], initial: true },
    rows[0],
    { text: "Enter a term", kind: "action", url: "" },
  ];
  assert.equal(
    formatLinks(items, "rich", {}, "steps"),
    '<h3>&lt;Start&gt;</h3><div>1. Open <a href="https://example.org/b">B</a>.</div><div>2. Open the Menu menu.</div><div>3. Enter a term</div>',
  );
});
test("Annotations are escaped and only included in instructions", () => {
  const links = [{ ...rows[2], annotation: "<private>" }];
  assert.match(formatLinks(links, "html", {}, "steps"), /※ &lt;private&gt;/);
  assert.doesNotMatch(formatLinks(links, "plain", {}, "trail"), /private/);
  assert.doesNotMatch(formatLinks(links, "json", {}, "table"), /private/);
});
