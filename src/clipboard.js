async function copy(state, options = {}) {
  let text, html;
  try {
    const stored = await chrome.storage.local.get(["settings", "presets"]);
    let settings = stored.settings || {};
    if (options.quick) {
      const id = options.quick;
      if (Object.hasOwn(quickFormats, id))
        state = { ...state, ...selection(...quickFormats[id]) };
      else {
        const preset = stored.presets?.find((p) => p.id === id);
        if (!preset) return false;
        state = { ...state, ...preset.output };
        settings = { ...settings, ...preset.style };
      }
    }
    const links = outputRows(state, await readLinks(state));
    if (!options.confirmed && sensitive(links, settings)) return "CHECK";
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
