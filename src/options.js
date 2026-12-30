const form = $("settings");
const fields = [...form.querySelectorAll("[name]")];
async function load() {
  const { settings = {} } = await chrome.storage.local.get("settings");
  const values = { separator: " > ", template: "{text} ({url})", ...settings };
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
    await chrome.storage.local.set({ settings });
    $("status").textContent = t("saved");
  } catch {
    $("status").textContent = t("unexpected");
  }
};
form.oninput = () => {
  $("status").textContent = "";
};
load();
