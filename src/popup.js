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
function row(link, i) {
  const li = document.createElement("li");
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
  const url = document.createElement("small");
  url.textContent = link.url || t(types[link.kind]);
  title.append(url);
  button("up", "↑", () => move(i - 1, i), i === 0);
  button("down", "↓", () => move(i + 1, i), i === state.count - 1);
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
  button("remove", "×", () => edit(state.links.filter((_, n) => n !== i)));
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
  $("quickCopy").replaceChildren(
    new Option(t("quickCopy") + "…", ""),
    ...Object.keys(quickFormats).map((id) => new Option(t(id), id)),
    ...state.presets.map((p) => new Option(p.name, p.id)),
  );
  $("quickCopy").disabled = !state.count;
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
    state.count,
    state.result === "OK" ? t("copied") : "",
  ]
    .filter((x) => x !== "")
    .join(" · ");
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
  $("source").textContent = active
    ? t("target") + " #" + state.tabId + " · " + state.source
    : "";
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
  $("tracking").hidden = !active || (tracked && state.tabs.length === 1);
  $("joinTab").hidden = tracked || !state.follow;
  $("joinTab").title = t("joinHint");
  $("leaveTab").hidden = !tracked || state.tabs.length <= 1;
  $("scope").textContent = tracked
    ? ""
    : t("outsideTab") + " · " + t(state.follow ? "joinHint" : "onlyStartHint");
  $("scope").hidden = tracked;
  $("jump").hidden = !active;
  $("source").title = $("source").textContent;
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
  $("items").replaceChildren(...state.links.map(row));
  $("start").hidden = $("includeRow").hidden = active;
  const canContinue = !active && state.count > 0;
  $("continueRecording").hidden = !canContinue;
  $("start").classList.toggle("primary", !canContinue);
  decorate($("start"), canContinue ? "newRecording" : "start");
  $("includeRow").querySelector("span").textContent = t(
    canContinue ? "includeNew" : "includeCurrent",
  );
  $("empty").hidden = state.count > 0;
  $("status").dataset.mode = active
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
}
async function run(action, extra = {}, onSuccess) {
  if (busy) return;
  busy = true;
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
    $("structure").disabled = $("format").disabled = false;
  }
}
function edit(links, direction = "edit") {
  run("edit", { links, revision: state.revision }, () => {
    if (direction === "undo") {
      past.pop();
      future.push(state.links);
    } else {
      past.push(state.links);
      if (past.length > 30) past.shift();
      if (direction === "redo") future.pop();
      else future.length = 0;
    }
  });
}
function openEditor(i) {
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
  $("label").required = kind !== "link" && kind !== "divider";
};
$("edit").onsubmit = (e) => {
  e.preventDefault();
  const links = state.links.slice();
  links[editing] = {
    ...links[editing],
    kind: $("kind").value,
    text: $("label").value,
    url: $("url").disabled ? "" : $("url").value,
    destinationTitle:
      links[editing]?.url === $("url").value
        ? links[editing]?.destinationTitle
        : undefined,
  };
  $("editor").close();
  edit(links);
};
$("cancel").onclick = () => $("editor").close();
$("add").onclick = () => openEditor(state.count);
$("undo").onclick = () => edit(past.at(-1) || state.links.slice(0, -1), "undo");
$("redo").onclick = () => edit(future.at(-1), "redo");
for (const id of ["settings", "jump"]) decorate($(id), id, true);
for (const id of ["start", "stop", "copy", "add", "undo", "redo", "clear"])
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
  if (busy) return;
  run("continueRecording", { revision: state.revision });
  if (inPopup && $("autoPanel").checked) openPanel();
};
$("start").onclick = () => {
  if (busy) return;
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
$("settings").onclick = () => chrome.runtime.openOptionsPage();
const inPopup = chrome.extension.getViews({ type: "popup" }).includes(window);
document.body.classList.toggle("panel", !inPopup);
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
    if ($("editor").open) return;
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

$("targets").onchange = $("jump").onclick;

$("downloadFile").onclick = () => {
  if (!state?.preview) return;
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
$("quickCopy").onchange = () => {
  const id = $("quickCopy").value;
  $("quickCopy").value = "";
  if (id) requestCopy("copy", id);
};
for (const id of ["stop", "copy"]) $(id).onclick = () => requestCopy(id);
