// Shared 24-unit line icons. Text labels remain available to assistive technology.
const iconPaths = {
  settings: "M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6h4V3zM13 15v6h4v-6z",
  panel: "M3 4h18v16H3zM14 4v16",
  jump: "M14 3h7v7m0-7L10 14m0-9H4v15h15v-6",
  start:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  continueRecording: "M5 4l12 8-12 8zM20 4v16",
  newRecording: "M5 12h14M12 5v14",
  resume: "M6 4l13 8-13 8z",
  stop: "M5 5h14v14H5z",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  add: "M5 12h14M12 5v14",
  undo: "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
  redo: "M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2",
  clear: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  moreItem: "M12 5h.1M12 12h.1M12 19h.1",
  remove: "M6 6l12 12M6 18 18 6",
  save: "M4 12l5 5L20 6",
};
function decorate(button, name, iconOnly = false) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", iconPaths[name]);
  svg.append(path);
  button.replaceChildren(svg);
  if (iconOnly) {
    button.title = t(name);
    button.setAttribute("aria-label", t(name));
  } else button.append(t(name));
}
