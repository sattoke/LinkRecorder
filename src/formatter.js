function linkInfo(text, url, kind) {
  if (kind === "menu") {
    const label =
      typeof text === "string" &&
      text.slice(0, 2048).replace(/\s+/g, " ").trim();
    return label ? { kind: "menu", text: label, url: "" } : null;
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

const formats = ["trail", "rich", "list", "urls", "html", "tsv", "custom"];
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
    if (link.kind === "menu") return false;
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
function formatLinks(links, format = "trail", settings = {}) {
  let length = 0;
  const delimiter = settings.separator ?? " > ";
  const separator =
    format === "rich"
      ? escapeHTML(delimiter)
      : ["trail", "custom", "plain"].includes(format)
        ? delimiter
        : "\n";
  function line(link, i) {
    const menu = link.kind === "menu";
    const url = menu ? "" : cleanUrl(link.url, settings);
    const text = link.text === link.url ? url : link.text;
    if (format === "urls") return url;
    if (format === "plain")
      return menu || text === url ? text : text + " (" + url + ")";
    if (format === "html" || format === "rich") {
      if (menu) return escapeHTML(text);
      return '<a href="' + escapeHTML(url) + '">' + escapeHTML(text) + "</a>";
    }
    if (format === "tsv")
      return [i + 1, /^[=+@-]/.test(text) ? "'" + text : text, url].join("\t");
    if (format === "custom") {
      const values = {
        text,
        url,
        title: link.title || text,
        index: i + 1,
        domain: menu ? "" : new URL(url).hostname,
      };
      return (settings.template || "{text} ({url})").replace(
        /\{(text|url|title|index|domain)\}/g,
        (_, name) => values[name],
      );
    }
    const escaped = text.replace(/[\\[\]*_`<>~&]/g, "\\$&");
    if (menu) return (format === "list" ? i + 1 + ". " : "") + escaped;
    const dest = url.replace(/&/g, "&amp;");
    return (
      (format === "list" ? i + 1 + ". " : "") +
      "[" +
      escaped +
      "](" +
      (/[()]/.test(dest) ? "<" + dest + ">" : dest) +
      ")"
    );
  }
  return links
    .filter((link) => format !== "urls" || link.kind !== "menu")
    .map((link, i) => {
      const output = line(link, i);
      length += output.length + separator.length;
      if (length > 8 * 1024 * 1024) throw Error("capacity");
      return output;
    })
    .join(separator);
}
