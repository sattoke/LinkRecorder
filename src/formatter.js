function linkInfo(text, url) {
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

function formatLinks(links, format = "trail") {
  return links
    .map(({ text, url }, i) => {
      if (format === "urls") return url;
      const escaped = text.slice(0, 2048).replace(/[\\[\]*_`<>~&]/g, "\\$&");
      const dest = url.replace(/&/g, "&amp;");
      return (
        (format === "list" ? i + 1 + ". " : "") +
        "[" +
        escaped +
        "](" +
        (/[()]/.test(dest) ? "<" + dest + ">" : dest) +
        ")"
      );
    })
    .join(format === "trail" ? " > " : "\n");
}
