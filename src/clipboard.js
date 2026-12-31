async function copy(state) {
  let text, html;
  try {
    const links = outputRows(state, await readLinks(state));
    const { settings = {} } = await chrome.storage.local.get("settings");
    const rich = state.format === "rich";
    text = formatLinks(
      links,
      rich ? "plain" : state.format,
      settings,
      state.structure,
    );
    if (rich) html = formatLinks(links, "rich", settings, state.structure);
  } catch (error) {
    console.error(error);
    return false;
  }
  if (!text) return null;
  try {
    if (!(await chrome.runtime.getContexts({ documentUrls: [page] })).length) {
      await chrome.offscreen.createDocument({
        url: page,
        reasons: ["CLIPBOARD"],
        justification: "Copy the recorded links when recording stops",
      });
    }
    return await chrome.runtime.sendMessage({
      action: "clipboard",
      text,
      html,
    });
  } catch (error) {
    console.error(error);
    return false;
  } finally {
    await chrome.offscreen.closeDocument().catch(console.error);
  }
}
