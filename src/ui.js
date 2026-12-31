const $ = (id) => document.getElementById(id);
const t = (id) => chrome.i18n.getMessage(id) || id;
document.documentElement.lang = chrome.i18n.getUILanguage();
for (const element of document.querySelectorAll("[data-msg]"))
  element.textContent = t(element.dataset.msg);
for (const element of document.querySelectorAll("[data-label]"))
  element.setAttribute("aria-label", t(element.dataset.label));

const systemDark = matchMedia("(prefers-color-scheme: dark)");
function applyTheme(theme = "system") {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme =
    theme === "system" ? (systemDark.matches ? "dark" : "light") : theme;
  root.classList.toggle("dark", root.style.colorScheme === "dark");
}
systemDark.onchange = () => applyTheme(document.documentElement.dataset.theme);
applyTheme();
chrome.storage.local
  .get("settings")
  .then(({ settings }) => applyTheme(settings?.theme));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings)
    applyTheme(changes.settings.newValue?.theme);
});
