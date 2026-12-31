const form = $("settings");
const fields = [...form.querySelectorAll("[name]")];
const separator = $("separator");
function previewSeparator() {
  $("separatorPreview").textContent = ["A", "B", "C"].join(separator.value);
}
separator.oninput = previewSeparator;
for (const symbol of [">", "→", "›", "/", "|"]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = symbol;
  button.onclick = () => {
    separator.value = " " + symbol + " ";
    separator.dispatchEvent(new Event("input", { bubbles: true }));
  };
  $("separatorChoices").append(button);
}
async function load() {
  const { settings = {}, autoPanel = false } = await chrome.storage.local.get([
    "settings",
    "autoPanel",
  ]);
  $("autoPanel").checked = autoPanel;
  const values = {
    theme: "system",
    displayMode: "link",
    separator: " > ",
    template: "{text} ({url})",
    ...settings,
  };
  for (const field of fields) {
    if (field.type === "checkbox") field.checked = !!values[field.name];
    else field.value = values[field.name] ?? "";
  }
}
form.onsubmit = async (event) => {
  event.preventDefault();
  const settings = Object.fromEntries(
    fields.map((f) => [f.name, f.type === "checkbox" ? f.checked : f.value]),
  );
  try {
    await chrome.storage.local.set({
      settings,
      autoPanel: $("autoPanel").checked,
    });
    $("status").textContent = t("saved");
  } catch {
    $("status").textContent = t("unexpected");
  }
};
form.oninput = () => {
  $("status").textContent = "";
};
load()
  .then(() => {
    previewSeparator();
    form.inert = false;
  })
  .catch(() => {
    $("status").textContent = t("unexpected");
  });
async function shortcuts() {
  const commands = await chrome.commands.getAll();
  $("keys").replaceChildren(
    ...commands
      .filter((c) => c.description)
      .map((c) => {
        const line = document.createElement("section");
        const key = document.createElement("kbd");
        key.textContent = c.shortcut || t("unbound");
        line.append(c.description, key);
        return line;
      }),
  );
}
$("assign").onclick = () =>
  chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
window.addEventListener("focus", shortcuts);
shortcuts();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.autoPanel)
    $("autoPanel").checked = !!changes.autoPanel.newValue;
});

$("theme").onchange = () => applyTheme($("theme").value);
$("version").textContent =
  "LinkRecorder " + chrome.runtime.getManifest().version;

$("guide").href = chrome.runtime.getURL(guidePath);
if (japaneseUI)
  document.querySelector('[data-msg="privacy"]').href =
    "../PrivacyPolicy.ja.html";
