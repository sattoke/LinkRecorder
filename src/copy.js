chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action !== "clipboard") return;
  const field = document.querySelector("textarea");
  field.value = message.text;
  field.select();
  respond(document.execCommand("copy"));
});
