const select = document.querySelector("select");
const statusLine = document.querySelector("p");
const button = (id) => document.getElementById(id);
async function run(action) {
  const state = await chrome.runtime.sendMessage({
    action,
    format: select.value,
  });
  if (state.error) {
    statusLine.textContent =
      state.error === "reload"
        ? "Reload this page before recording."
        : "Storage full. Copy your links.";
    return;
  }
  const active = state.tabId != null;
  const count = state.links.length;
  select.value = state.format;
  document.querySelector("textarea").value = state.preview;
  statusLine.textContent = [
    state.notice === "reload"
      ? "Reload the page."
      : state.notice
        ? "Storage full. Copy your links."
        : "",
    state.source,
    active ? (state.paused ? "Paused" : "Recording") : "Stopped",
    count + " links",
    state.result === "OK"
      ? "Copied"
      : state.result === "ERR"
        ? "Copy failed. Try again."
        : "",
  ]
    .filter(Boolean)
    .join(" · ");
  button("current").hidden = button("start").hidden = active;
  button("pause").hidden = button("stop").hidden = !active;
  button("pause").textContent = state.paused ? "Resume" : "Pause";
  button("undo").disabled = button("copy").disabled = !count;
  button("clear").disabled = active || !count;
}
document
  .querySelectorAll("button")
  .forEach((b) => (b.onclick = () => run(b.id)));
select.onchange = () => run("format");
run("view");
