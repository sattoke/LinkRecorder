chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action !== "clipboard") return;
  const field = document.querySelector("textarea");
  field.value = message.text;
  field.select();
  // The offscreen document cannot rely on focus. Supply both representations
  // in a single copy event so the destination can choose its preferred one.
  let written = false;
  function write(event) {
    if (!event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", message.text);
    if (message.html) event.clipboardData.setData("text/html", message.html);
    written = true;
  }
  document.addEventListener("copy", write, { once: true });
  try {
    respond(document.execCommand("copy") && written);
  } finally {
    document.removeEventListener("copy", write);
    field.value = "";
  }
});
