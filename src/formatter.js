function linkInfo(text, url, kind) {
  if (kind === "divider") return { kind, text: "———", url: "" };
  if (["menu", "button", "action", "heading", "note"].includes(kind)) {
    const label =
      typeof text === "string" &&
      text.slice(0, 2048).replace(/\s+/g, " ").trim();
    return label ? { kind, text: label, url: "" } : null;
  }
  if (typeof url !== "string") return null;
  let dest;
  try {
    dest = new URL(url);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(dest.protocol)) return null;
  return {
    text:
      (typeof text === "string" &&
        text.slice(0, 2048).replace(/\s+/g, " ").trim()) ||
      dest.href,
    url: dest.href,
  };
}

function cleanUrl(url, settings) {
  const dest = new URL(url);
  const names =
    settings.params
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean) || [];
  if (settings.fragment) dest.hash = "";
  if (settings.utm || settings.ads || names.length) {
    // Leave the encoding and order of all retained query fields unchanged.
    const keep = dest.search
      .slice(1)
      .split("&")
      .filter((field) => {
        const key = new URLSearchParams(field).keys().next().value || "";
        return !(
          (settings.utm && /^utm_/i.test(key)) ||
          (settings.ads && /^(gclid|fbclid)$/i.test(key)) ||
          names.includes(key)
        );
      });
    dest.search = keep.join("&");
  }
  return dest.href;
}
function sensitive(links, settings) {
  return links.some((link) => {
    if (!link.url || link.excluded) return false;
    const dest = new URL(cleanUrl(link.url, settings));
    return (
      dest.username ||
      dest.password ||
      /(?:^|[?&#])(?:access_token|token|code|api[_-]?key|auth|password|secret|session(?:id)?|signature)=/i.test(
        dest.search + dest.hash,
      )
    );
  });
}
function escapeHTML(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function escapeMarkdown(text) {
  return text.replace(/[\\[\]*_`<>~&|]/g, "\\$&");
}
function markdownLink(label, url) {
  const dest = url.replace(/&/g, "&amp;").replace(/\|/g, "%7C");
  return (
    "[" +
    escapeMarkdown(label) +
    "](" +
    (/[()]/.test(dest) ? "<" + dest + ">" : dest) +
    ")"
  );
}
function spreadsheetCell(text, format) {
  let value = String(text).replace(/[\t\r\n]+/g, " ");
  if (/^\s*[=+@-]/.test(value)) value = "'" + value;
  if (format === "csv" && /[",]/.test(value))
    return '"' + value.replace(/"/g, '""') + '"';
  return value;
}
function renderData(rows, format, urls, headers) {
  if (format === "json")
    return JSON.stringify(
      rows.map(({ index, text, url }) =>
        urls ? url : { index, text, url: url || null },
      ),
      null,
      2,
    );
  const separator = format === "csv" ? "," : "\t";
  const data = rows.map((r) => (urls ? [r.url] : [r.index, r.text, r.url]));
  if (!urls) data.unshift(headers);
  return data
    .map((row) =>
      row.map((cell) => spreadsheetCell(cell, format)).join(separator),
    )
    .join(format === "csv" ? "\r\n" : "\n");
}
// Depth-first traversal keeps sibling order even if clicks alternated between tabs.
function orderedTree(rows) {
  const ids = new Set(rows.map((r) => r.id).filter(Boolean)),
    children = new Map();
  for (const row of rows) {
    const key = ids.has(row.parent) ? row.parent : null;
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(row);
  }
  const result = [],
    stack = (children.get(null) || [])
      .map((row) => ({ row, depth: 0 }))
      .reverse();
  while (stack.length) {
    const { row, depth } = stack.pop();
    result.push({ ...row, depth });
    const descendants = row.id && children.get(row.id);
    if (descendants)
      for (let i = descendants.length - 1; i >= 0; i--)
        stack.push({ row: descendants[i], depth: depth + 1 });
  }
  return result;
}
function renderTree(rows, html, render, bounded) {
  let previous = -1;
  return (
    rows
      .map((row) => {
        const level = row.depth;
        if (!html)
          return bounded("  ".repeat(level) + "- " + render(row) + "\n");
        const start =
          level > previous
            ? "<ul><li>"
            : "</li>" + "</ul></li>".repeat(previous - level) + "<li>";
        previous = level;
        return bounded(start + render(row));
      })
      .join("")
      .trimEnd() + (html ? "</li></ul>".repeat(previous + 1) : "")
  );
}
function formatLinks(
  links,
  format = "markdown",
  settings = {},
  structure = "trail",
) {
  const html = format === "html" || format === "rich";
  const markdown = format === "markdown";
  const urls = structure === "urls";
  const escape = html ? escapeHTML : markdown ? escapeMarkdown : (s) => s;
  const headers = [
    "No.",
    globalThis.chrome?.i18n?.getMessage("operation") || "Name",
    "URL",
  ];
  const rows = links
    .filter((l) => !urls || l.url)
    .map((link, i) => {
      const url = link.url ? cleanUrl(link.url, settings) : "";
      const mode = structure === "custom" ? "link" : settings.displayMode;
      let text = link.text === link.url ? url : link.text;
      if (url) {
        if (urls || mode === "url") text = url;
        else if (mode === "title") text = link.destinationTitle || text;
        else if (mode === "both" && text !== url) text += " (" + url + ")";
      }
      return { ...link, text, url, index: i + 1 };
    });
  if (!rows.length) return "";
  if (["csv", "tsv", "json"].includes(format))
    return renderData(rows, format, urls, headers);
  let length = 0;
  function bounded(text) {
    length += text.length;
    if (length > 8 * 1024 * 1024) throw Error("capacity");
    return text;
  }
  function render(row) {
    const { text, url } = row;
    if (!url || (!urls && settings.displayMode === "text")) return escape(text);
    if (html)
      return '<a href="' + escapeHTML(url) + '">' + escapeHTML(text) + "</a>";
    if (markdown) return markdownLink(text, url);
    return text === url ||
      structure === "table" ||
      settings.displayMode === "both"
      ? text
      : text + " (" + url + ")";
  }
  if (structure === "steps") {
    let number = 0;
    return rows
      .map((row) => {
        const value = render(row);
        if (row.kind === "heading")
          return html
            ? "<h3>" + value + "</h3>"
            : markdown
              ? "### " + value
              : value;
        if (row.kind === "divider")
          return html ? "<hr>" : markdown ? "---" : value;
        if (row.kind === "note") return html ? "<p>" + value + "</p>" : value;
        const key =
          row.kind === "menu"
            ? "menuInstruction"
            : row.initial
              ? "openStep"
              : "clickStep";
        const instruction =
          row.kind === "action"
            ? value
            : globalThis.chrome?.i18n?.getMessage(key, [value]) ||
              {
                menuInstruction: "Open the " + value + " menu.",
                openStep: "Open " + value + ".",
                clickStep: "Click " + value + ".",
              }[key];
        const note = row.annotation
          ? html
            ? "<br><small>※ " + escape(row.annotation) + "</small>"
            : (markdown ? "  " : "") + "\n   ※ " + escape(row.annotation)
          : "";
        const line = ++number + ". " + instruction + note;
        return bounded(html ? "<div>" + line + "</div>" : line);
      })
      .join(html ? "" : markdown ? "\n\n" : "\n");
  }
  if (structure === "tree")
    return renderTree(orderedTree(rows), html, render, bounded);
  if (structure === "table") {
    if (html)
      return (
        "<table><thead><tr>" +
        headers.map((h) => "<th>" + escape(h) + "</th>").join("") +
        "</tr></thead><tbody>" +
        rows
          .map(
            (r) =>
              "<tr><td>" +
              r.index +
              "</td><td>" +
              render(r) +
              "</td><td>" +
              escape(r.url) +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table>"
      );
    const line = (cells) =>
      markdown ? "| " + cells.join(" | ") + " |" : cells.join("\t");
    return [
      line(headers),
      ...(markdown ? ["| ---: | --- | --- |"] : []),
      ...rows.map((r) => line([r.index, render(r), escape(r.url)])),
    ].join("\n");
  }
  const tag =
    structure === "list" ? "ol" : structure === "bullets" ? "ul" : null;
  if (html && tag)
    return (
      "<" +
      tag +
      ">" +
      rows.map((r) => "<li>" + render(r) + "</li>").join("") +
      "</" +
      tag +
      ">"
    );
  const separator =
    structure === "trail" || structure === "custom"
      ? (settings.separator ?? " > ")
      : html
        ? "<br>"
        : "\n";
  return rows
    .map((row) => {
      if (structure === "custom") {
        const values = {
          ...row,
          title: row.title || row.text,
          domain: row.url ? new URL(row.url).hostname : "",
        };
        const template = settings.template || "{text} ({url})";
        return bounded(
          template
            .split(/(\{(?:text|url|title|index|domain)\})/g)
            .map((part, i) => {
              if (i % 2 === 0)
                return html ? escapeHTML(part).replace(/\n/g, "<br>") : part;
              const name = part.slice(1, -1);
              return escape(String(values[name]));
            })
            .join(""),
        );
      }
      const prefix =
        structure === "list"
          ? row.index + ". "
          : structure === "bullets"
            ? "- "
            : "";
      return bounded(prefix + render(row));
    })
    .join(html && structure !== "urls" ? escapeHTML(separator) : separator);
}
