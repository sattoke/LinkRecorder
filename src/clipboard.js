async function copy(state) {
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
      text: formatLinks(
        await readLinks(state),
        state.format,
        (await chrome.storage.local.get("settings")).settings,
      ),
    });
  } catch (error) {
    console.error(error);
    return false;
  } finally {
    await chrome.offscreen.closeDocument().catch(console.error);
  }
}
