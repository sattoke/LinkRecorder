const $ = (id) => document.getElementById(id);
const t = (id) => chrome.i18n.getMessage(id) || id;
document.documentElement.lang = chrome.i18n.getUILanguage();
for (const element of document.querySelectorAll("[data-msg]"))
  element.textContent = t(element.dataset.msg);
for (const element of document.querySelectorAll("[data-label]"))
  element.setAttribute("aria-label", t(element.dataset.label));

const japaneseUI = document.documentElement.lang.toLowerCase().startsWith("ja");
const guidePath = japaneseUI ? "Help.ja.html" : "Help.html";
