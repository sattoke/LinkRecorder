let state,
  editing,
  drag,
  busy = false;
const past = [],
  future = [];
const types = {
  link: "linkItem",
  menu: "menuStep",
  button: "buttonItem",
  action: "actionItem",
  note: "noteItem",
  heading: "headingItem",
  divider: "dividerItem",
};
for (const [kind, key] of Object.entries(types))
  $("kind").add(new Option(t(key), kind));
let lastItems = [],
  lastResult,
  toastTimer;
function renderItems() {
  const list = $("items");
  if (JSON.stringify(lastItems) === JSON.stringify(state.links)) return;
  const oldTop = list.scrollTop;
  const follow = list.scrollHeight - list.clientHeight - oldTop < 16;
  const previous = new Set(lastItems.map((l) => l.id));
  const focused = document.activeElement;
  const item = focused.closest("#items li");
  const index = item ? [...item.children].indexOf(focused) : -1;
  const rows = state.links.map(row);
  list.replaceChildren(...rows);
  if (item)
    rows
      .find((r) => r.dataset.id === item.dataset.id)
      ?.children[index]?.focus({ preventScroll: true });
  list.scrollTop = follow ? list.scrollHeight : oldTop;
  if (lastItems.length || state.tabId != null)
    for (const r of rows)
      if (!previous.has(r.dataset.id)) r.classList.add("fresh");
  lastItems = state.links;
}
function row(link, i) {
  const li = document.createElement("li");
  li.dataset.id = link.id;
  li.draggable = true;
  li.ondragstart = () => {
    drag = i;
  };
  li.ondragover = (e) => {
    e.preventDefault();
    li.classList.add("over");
  };
  li.ondragleave = () => li.classList.remove("over");
  li.ondrop = (e) => {
    e.preventDefault();
    li.classList.remove("over");
    if (Number.isInteger(drag)) move(i);
  };
  li.ondragend = () => {
    drag = null;
  };
  function move(to, from = drag) {
    if (from === to) return;
    const links = state.links.slice();
    links.splice(to, 0, ...links.splice(from, 1));
    edit(links);
  }
  function button(name, label, onclick, disabled = false) {
    const b = document.createElement("button");
    b.title = t(name);
    if (name === "edit") b.textContent = label;
    else decorate(b, name, true);
    b.onclick = onclick;
    b.disabled = disabled;
    li.append(b);
    return b;
  }
  const title = button("edit", i + 1 + ". " + link.text, () => openEditor(i));
  const label = document.createElement("span");
  label.className = "rowText";
  label.textContent = title.textContent;
  title.replaceChildren(label);
  const url = document.createElement("small");
  title.title = [link.text, link.url, link.annotation]
    .filter(Boolean)
    .join("\n");
  const host = document.createElement("span");
  host.className = "host";
  host.textContent = link.url ? new URL(link.url).host : t(types[link.kind]);
  url.append(host);
  url.prepend(makeIcon(link.kind || "link"));
  if (link.annotation) {
    const icon = makeIcon("annotation");
    icon.setAttribute("class", "annotated");
    url.append(icon);
  }
  title.append(url);
  const check = document.createElement("input");
  check.type = "checkbox";
  check.title = t("includeEntry");
  check.setAttribute("aria-label", check.title + " · " + link.text);
  check.checked = !link.excluded;
  check.onchange = () =>
    edit(
      state.links.map((item, n) =>
        n === i ? { ...item, excluded: !check.checked } : item,
      ),
    );
  li.append(check);
  button("moreItem", "", () => {
    actionIndex = i;
    $("itemName").textContent = link.text;
    $("openLink").hidden = !link.url;
    for (const [id, to] of [
      ["up", i - 1],
      ["down", i + 1],
    ]) {
      $(id).disabled = to < 0 || to >= state.count;
      $(id).onclick = () => {
        $("itemActions").close();
        move(to, i);
      };
    }
    $("remove").onclick = () => {
      $("itemActions").close();
      edit(state.links.filter((_, n) => n !== i));
    };
    $("itemActions").showModal();
  }).className = "moreItem";
  button("remove", "×", () =>
    edit(state.links.filter((_, n) => n !== i)),
  ).className = "hoverRemove";
  return li;
}
for (const id of ["allRows", "noRows", "flipRows"])
  $(id).onclick = () =>
    edit(
      state.links.map((item) => ({
        ...item,
        excluded: id === "flipRows" ? !item.excluded : id === "noRows",
      })),
    );
const defaults = ["presetShare", "presetManual", "presetSheet", "presetUrls"];
$("preset").onchange = () => {
  $("deletePreset").disabled = defaults.includes($("preset").value);
};
for (const id of ["applyPreset", "deletePreset"])
  $(id).onclick = () => run(id, { presetId: $("preset").value });
$("newPreset").onsubmit = (e) => {
  e.preventDefault();
  const input = $("presetName");
  const name = input.value.trim();
  if (state.presets.some((p) => p.name === name)) {
    input.setCustomValidity(t("duplicatePreset"));
    input.reportValidity();
    return;
  }
  run("savePreset", { name }, () => {
    input.value = "";
  });
};
$("presetName").oninput = () => $("presetName").setCustomValidity("");
$("archiveForm").onsubmit = (e) => {
  e.preventDefault();
  run(
    "archiveSave",
    { revision: state.revision, name: $("archiveName").value },
    () => {
      $("archiveName").value = "";
      $("archive").selectedIndex = -1;
    },
  );
};
for (const id of ["archiveDelete", "archiveLoad"])
  $(id).onclick = () => {
    const deleting = id === "archiveDelete";
    if (
      (deleting || state.count || state.unsaved) &&
      !confirm(
        t(deleting ? "archiveRemove" : "archiveReplace") +
          "\n" +
          $("archive").selectedOptions[0].text,
      )
    )
      return;
    run(id, { archiveId: $("archive").value, revision: state.revision });
  };
function render() {
  const archive = $("archive").value;
  $("archive").replaceChildren(
    ...state.archives.map(
      (item) =>
        new Option(
          item.name +
            " · " +
            item.count +
            " · " +
            new Date(item.date).toLocaleString(),
          item.id,
        ),
    ),
  );
  if (state.archives.some((item) => item.id === archive))
    $("archive").value = archive;
  const empty = !state.archives.length;
  if (empty) $("archive").add(new Option(t("archiveEmpty"), ""));
  $("archive").disabled = $("archiveDelete").disabled = empty;
  $("archiveLoad").disabled = empty || state.tabId != null;
  $("archiveSave").disabled = !state.count;

  const selected = $("preset").value;
  $("preset").replaceChildren(
    ...defaults.map((id) => new Option(t(id), id)),
    ...state.presets.map((p) => new Option(p.name, p.id)),
  );
  if ([...$("preset").options].some((o) => o.value === selected))
    $("preset").value = selected;
  $("preset").onchange();
  $("copyOptions").disabled = !state.count;
  $("bulk").hidden = !state.count;
  $("included").textContent =
    t("includedRows") +
    " " +
    state.links.filter((item) => !item.excluded).length +
    "/" +
    state.count;
  const active = state.tabId != null;
  $("status").textContent = [
    t(active ? (state.paused ? "paused" : "recording") : "stopped"),
    chrome.i18n.getMessage("recordCount", String(state.count)),
    active ? chrome.i18n.getMessage("tabCount", String(state.tabs.length)) : "",
  ]
    .filter((x) => x !== "")
    .join(" · ");
  if (state.result === "OK" && lastResult !== state.revision) {
    clearTimeout(toastTimer);
    $("toast").hidden = false;
    $("toast").textContent = t("copied");
    toastTimer = setTimeout(() => {
      $("toast").hidden = true;
    }, 2300);
  }
  if (state.result !== "OK") $("toast").hidden = true;
  lastResult = state.revision;
  $("notice").textContent = [
    state.notice ? t(state.notice) : "",
    state.sensitive ? t("sensitive") : "",
    state.result === "CHECK"
      ? t("copyBlocked")
      : state.result === "EMPTY"
        ? t("noOutput")
        : "",
    state.result === "ERR" ? t("failed") : "",
    state.unsaved
      ? t("unsaved") + " " + (state.unsaved.url || state.unsaved.text)
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  $("source").textContent = active ? t("target") + " · " + state.source : "";
  $("targets").hidden = state.tabs.length < 2;
  $("targets").replaceChildren(
    ...state.tabs.map(
      (tab) =>
        new Option(
          "#" + tab.id + " · " + tab.name,
          tab.id,
          false,
          tab.id === state.tabId,
        ),
    ),
  );
  const tracked = state.tabs.some((tab) => tab.id === state.currentId);
  if (active && !tracked)
    $("status").textContent =
      t("outsideTab") +
      " · " +
      chrome.i18n.getMessage("tabCount", String(state.tabs.length));
  $("tracking").hidden = !active || (tracked && state.tabs.length === 1);
  $("joinTab").hidden = tracked || !state.follow;
  $("joinTab").title = t("joinHint");
  $("leaveTab").hidden = !tracked || state.tabs.length <= 1;
  $("scope").textContent = tracked
    ? ""
    : t(state.follow ? "joinHint" : "onlyStartHint");
  $("scope").hidden = tracked;
  $("jump").hidden = !active;
  $("source").hidden = state.tabs.length > 1;
  $("source").title = "#" + state.tabId + " · " + state.source;
  $("structure").value = state.structure;
  updateFormats(state.structure, state.format);
  const rich = state.format === "rich";
  $("preview").hidden = rich || !state.count;
  $("preview").value = rich ? "" : state.preview;
  const box = $("richPreview");
  box.hidden = !rich || !state.count;
  box.replaceChildren();
  if (rich) {
    const doc = new DOMParser().parseFromString(state.preview, "text/html");
    for (const link of doc.links) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    box.replaceChildren(...doc.body.childNodes);
  }
  $("previewBox").hidden = !state.count;

  $("start").hidden = $("includeRow").hidden = active;
  const canContinue = !active && state.count > 0;
  $("continueRecording").hidden = !canContinue;
  $("start").classList.toggle("primary", !canContinue);
  decorate($("start"), canContinue ? "newRecording" : "start");
  $("includeRow").querySelector("span").textContent = t(
    canContinue ? "includeNew" : "includeCurrent",
  );
  $("empty").hidden = state.count > 0;
  $("status").dataset.mode =
    active && !tracked
      ? "outside"
      : active
        ? state.paused
          ? "paused"
          : "recording"
        : "stopped";
  $("pause").hidden = $("stop").hidden = !active;
  decorate($("pause"), state.paused ? "resume" : "pause");
  $("downloadFile").disabled = $("copy").disabled = !state.preview;
  $("clear").disabled = active || (!state.count && !state.unsaved);
  $("undo").disabled = !past.length && !state.count;
  $("redo").disabled = !future.length;
  renderItems();
}
// A passive refresh must not consume a user click while the worker is responding.
let refreshDone;
async function run(action, extra = {}, onSuccess) {
  if (refreshDone && action !== "view") await refreshDone;
  if (busy) return;
  busy = true;
  let finishRefresh;
  if (action === "view")
    refreshDone = new Promise((resolve) => {
      finishRefresh = resolve;
    });
  $("structure").disabled = $("format").disabled = true;
  try {
    const next = await chrome.runtime.sendMessage({
      action,
      structure: $("structure").value,
      format: $("format").value,
      ...extra,
    });
    if (next.error && !next.links) {
      if (next.error === "stale") {
        state = await chrome.runtime.sendMessage({ action: "view" });
        past.length = future.length = 0;
        render();
      }
      $("notice").textContent = t(next.error);
      return;
    }
    if (
      [
        "start",
        "current",
        "continueRecording",
        "clear",
        "archiveLoad",
        "appendPage",
        "joinTab",
        "leaveTab",
      ].includes(action)
    )
      past.length = future.length = 0;
    if (action === "view" && state?.revision !== next.revision)
      past.length = future.length = 0;
    onSuccess?.();
    state = next;
    render();
    if (action === "savePreset") {
      $("preset").value = next.presets.at(-1).id;
      $("preset").onchange();
    }
  } catch {
    $("notice").textContent = t("unexpected");
  } finally {
    busy = false;
    if (finishRefresh) {
      refreshDone = null;
      finishRefresh();
    }
    $("structure").disabled = $("format").disabled = false;
  }
}
function cursors() {
  return {
    final: state.finalHead,
    ...Object.fromEntries(state.tabs.map((t) => [t.id, t.head])),
  };
}
function edit(links, direction = "edit", heads) {
  const snapshot = { links: state.links, heads: cursors() };
  run("edit", { links, heads, revision: state.revision }, () => {
    if (direction === "undo") {
      past.pop();
      future.push(snapshot);
    } else {
      past.push(snapshot);
      if (past.length > 30) past.shift();
      if (direction === "redo") future.pop();
      else future.length = 0;
    }
  });
}
let actionIndex, position;
function insertItem(item, i, after) {
  const links = state.links.map((l) => ({ ...l }));
  const anchor = links[i];
  const heads = cursors();
  const id = crypto.randomUUID();
  const parent = after ? anchor.id : anchor.parent;
  if (after) {
    for (const l of links) if (l.parent === anchor.id) l.parent = id;
    for (const key of Object.keys(heads))
      if (heads[key] === anchor.id) heads[key] = id;
  } else anchor.parent = id;
  links.splice(i + Number(after), 0, { ...item, id, parent, from: undefined });
  edit(links, "edit", heads);
}
$("closeItem").onclick = () => $("itemActions").close();
$("openLink").onclick = () => {
  $("itemActions").close();
  chrome.tabs.create({ url: state.links[actionIndex].url }).catch(() => {
    $("notice").textContent = t("unexpected");
  });
};
$("duplicateItem").onclick = () => {
  $("itemActions").close();
  insertItem(state.links[actionIndex], actionIndex, true);
};
for (const id of ["beforeItem", "afterItem"])
  $(id).onclick = () => {
    $("itemActions").close();
    openEditor(state.count, { i: actionIndex, after: id === "afterItem" });
  };
function openEditor(i, insert) {
  position = insert;
  $("annotation").value = state.links[i]?.annotation || "";
  editing = i;
  $("kind").value = state.links[i]?.kind || "link";
  $("kind").onchange();
  $("label").value = state.links[i]?.text || "";
  $("url").value = state.links[i]?.url || "";
  $("editor").showModal();
}
$("kind").onchange = () => {
  const kind = $("kind").value;
  $("url").closest("label").hidden = $("url").disabled = kind !== "link";
  $("label").closest("label").hidden = $("label").disabled = kind === "divider";
  $("annotation").closest("label").hidden = $("annotation").disabled = [
    "heading",
    "divider",
    "note",
  ].includes(kind);
  $("label").required = kind !== "link" && kind !== "divider";
};
$("edit").onsubmit = (e) => {
  e.preventDefault();
  const links = state.links.slice();
  links[editing] = {
    ...links[editing],
    kind: $("kind").value,
    annotation: $("annotation").disabled ? "" : $("annotation").value,
    text: $("label").value,
    url: $("url").disabled ? "" : $("url").value,
    destinationTitle:
      links[editing]?.url === $("url").value
        ? links[editing]?.destinationTitle
        : undefined,
  };
  $("editor").close();
  if (position) insertItem(links[editing], position.i, position.after);
  else edit(links);
};
$("cancel").onclick = () => $("editor").close();
$("add").onclick = () => openEditor(state.count);
$("undo").onclick = () =>
  edit(
    past.at(-1)?.links || state.links.slice(0, -1),
    "undo",
    past.at(-1)?.heads,
  );
$("redo").onclick = () =>
  edit(future.at(-1).links, "redo", future.at(-1).heads);
for (const id of [
  "help",
  "settings",
  "jump",
  "copyOptions",
  "undo",
  "redo",
  "clear",
  "appendPage",
])
  decorate($(id), id, true);
for (const id of ["start", "stop", "copy", "add", "up", "down", "remove"])
  decorate($(id), id);
decorate(document.querySelector("#edit .primary"), "save");
const include = $("includeCurrent");
async function loadPreference() {
  const {
    includeCurrent = true,
    autoPanel = false,
    panelTipDismissed = false,
  } = await chrome.storage.local.get([
    "includeCurrent",
    "autoPanel",
    "panelTipDismissed",
  ]);
  $("autoPanel").checked = autoPanel;
  $("panelTip").hidden = !inPopup || panelTipDismissed;
  include.checked = includeCurrent;
  include.disabled = $("start").disabled = false;
}
include.onchange = async () => {
  try {
    await chrome.storage.local.set({ includeCurrent: include.checked });
  } catch {
    await loadPreference();
    $("notice").textContent = t("unexpected");
  }
};
decorate($("continueRecording"), "continueRecording");
$("continueRecording").title = t("continueHint");
$("continueRecording").onclick = () => {
  if (busy && !refreshDone) return;
  run("continueRecording", { revision: state.revision });
  if (inPopup && $("autoPanel").checked) openPanel();
};
$("start").onclick = () => {
  if (busy && !refreshDone) return;
  run(include.checked ? "current" : "start");
  if (inPopup && $("autoPanel").checked) openPanel();
};
for (const id of ["pause", "clear", "appendPage"])
  $(id).onclick = () => run(id);
for (const name of Object.keys(combinations))
  $("structure").add(new Option(t(name), name));
for (const name of dataFormats) $("format").add(new Option(t(name), name));
function updateFormats(structure, format) {
  for (const opt of $("format").options)
    opt.disabled = !combinations[structure].includes(opt.value);
  $("format").value = selection(structure, format).format;
}
$("structure").onchange = () => {
  updateFormats($("structure").value, $("format").value);
  run("output");
};
$("format").onchange = () => run("output");
const initialView = run("view");
$("help").onclick = () =>
  chrome.tabs.create({ url: chrome.runtime.getURL(guidePath) });
$("settings").onclick = () => chrome.runtime.openOptionsPage();
const inPopup = chrome.extension.getViews({ type: "popup" }).includes(window);
document.body.classList.toggle("panel", !inPopup);
$("previewBox").open = !inPopup;
let windowId;
async function setupPanel() {
  if (inPopup) {
    decorate($("panel"), "panel");
    windowId = (await chrome.windows.getCurrent()).id;
    $("panel").hidden = $("panel").disabled = false;
  } else {
    const panels = await chrome.runtime.getContexts({
      contextTypes: ["SIDE_PANEL"],
    });
    if (panels.length) await dismissTip();
  }
  await initialView;
  await loadPreference();
  document.querySelector("main").inert = false;
}
async function dismissTip() {
  $("panelTip").hidden = true;
  await chrome.storage.local.set({ panelTipDismissed: true });
}
async function openPanel() {
  try {
    await chrome.sidePanel.open({ windowId });
    await dismissTip();
    window.close();
  } catch {
    $("notice").textContent = t("panelError");
  }
}
$("panel").onclick = $("panelOpen").onclick = openPanel;
$("dismissPanel").onclick = dismissTip;
$("autoPanel").onchange = async () => {
  try {
    await chrome.storage.local.set({ autoPanel: $("autoPanel").checked });
  } catch {
    await loadPreference();
    $("notice").textContent = t("unexpected");
  }
};
setupPanel().catch(() => {
  $("notice").textContent = t("unexpected");
});
$("jump").onclick = async () => {
  try {
    const tab = await chrome.tabs.update(
      Number($("targets").value) || state.tabId,
      { active: true },
    );
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch {
    run("view");
  }
};
let refreshTimer;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if ($("editor").open || $("itemActions").open) return;
    if (busy) {
      scheduleRefresh();
      return;
    }
    run("view");
  }, 100);
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.panelTipDismissed?.newValue)
    $("panelTip").hidden = true;
  if (area === "local" && changes.autoPanel)
    $("autoPanel").checked = !!changes.autoPanel.newValue;
  if (area === "local" && changes.includeCurrent)
    include.checked = changes.includeCurrent.newValue ?? true;
  if (
    (area === "session" && ("state" in changes || "notice" in changes)) ||
    (area === "local" &&
      ("settings" in changes ||
        "presets" in changes ||
        "archiveIndex" in changes))
  )
    scheduleRefresh();
});
$("editor").addEventListener("close", scheduleRefresh);
$("itemActions").addEventListener("close", scheduleRefresh);

$("targets").onchange = $("jump").onclick;

$("downloadFile").onclick = () => {
  if (!state?.preview) return;
  $("copyMenu").close();
  const formats = {
    plain: ["txt", "text/plain"],
    markdown: ["md", "text/markdown"],
    rich: ["html", "text/html"],
    html: ["html", "text/html"],
    csv: ["csv", "text/csv"],
    tsv: ["tsv", "text/tab-separated-values"],
    json: ["json", "application/json"],
  };
  const [ext, type] = formats[state.format];
  let content = state.preview;
  if (ext === "html")
    content =
      '<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>LinkRecorder</title><style>body{max-width:64rem;margin:2rem auto;padding:1rem;font:1rem/1.6 system-ui;overflow-wrap:anywhere}table{border-collapse:collapse}th,td{padding:.4rem;border:1px solid #abb}</style></head><body>' +
      content +
      "</body></html>";
  if (ext === "csv" || ext === "tsv") content = "\uFEFF" + content;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: type + ";charset=utf-8" }),
  );
  a.download =
    "LinkRecorder-" +
    new Date().toISOString().slice(0, 19).replaceAll(":", "-") +
    "." +
    ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};

for (const action of ["joinTab", "leaveTab"])
  $(action).onclick = () => run(action, { currentId: state.currentId });
chrome.tabs.onActivated.addListener(() => {
  if (state?.tabId != null) scheduleRefresh();
});

function requestCopy(action, quick) {
  const risk = quick ? state.allSensitive : state.sensitive;
  const confirmed = risk && confirm(t("confirmSensitive"));
  if (risk && !confirmed && action === "copy") return;
  run(action, {
    quick,
    confirmed,
    skipCopy: risk && !confirmed,
    revision: state.revision,
  });
}
$("copyOptions").onclick = () => {
  const menu = $("quickCopy");
  menu.replaceChildren();
  function addChoice(id, label) {
    const choice = document.createElement("button");
    choice.textContent = label;
    choice.dataset.quick = id;
    choice.onclick = () => {
      $("copyMenu").close();
      requestCopy("copy", id);
    };
    menu.append(choice);
  }
  for (const id of Object.keys(quickFormats)) addChoice(id, t(id));
  if (state.presets.length) {
    const group = document.createElement("strong");
    group.textContent = t("savedFormats");
    menu.append(group);
    for (const p of state.presets) addChoice(p.id, p.name);
  }
  $("copyMenu").showModal();
};
$("closeCopy").onclick = () => $("copyMenu").close();
for (const id of ["stop", "copy"]) $(id).onclick = () => requestCopy(id);
