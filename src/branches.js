// Store one cursor per tab. An entry's parent is the cursor before the click.
function ancestors(links, head) {
  const rows = new Map(links.map((l) => [l.id, l]));
  const ids = new Set();
  while (head && rows.has(head) && !ids.has(head)) {
    ids.add(head);
    head = rows.get(head).parent;
  }
  return ids;
}
function outputRows(state, links) {
  if (state.structure === "tree") {
    const parents = new Map(
      links.filter((l) => l.excluded).map((l) => [l.id, l.parent]),
    );
    return links
      .filter((l) => !l.excluded)
      .map((l) => {
        let parent = l.parent;
        const seen = new Set();
        while (parents.has(parent) && !seen.has(parent)) {
          seen.add(parent);
          parent = parents.get(parent);
        }
        return { ...l, parent };
      });
  }
  if (!state.path) return links.filter((l) => !l.excluded);
  const ids = ancestors(
    links,
    state.tabs?.[state.tabId]?.head ?? state.finalHead,
  );
  return links.filter((row) => !row.excluded && ids.has(row.id));
}
async function trimBranch(state, branch, key) {
  const links = await readLinks(state);
  const route = ancestors(links, branch.head);
  const cut = links.find((l) => route.has(l.id) && l.from === key);
  if (!cut) return;
  branch.head = cut.parent;
  delete branch.recent;
  for (const other of Object.values(state.tabs)) {
    for (const id of ancestors(links, other.head)) route.delete(id);
  }
  delete state.result;
  await replaceLinks(
    state,
    links.filter((l) => !route.has(l.id)),
  );
  await display(state);
}
async function setTarget(state, id) {
  if (!state.tabs?.[id] || state.tabId === id) return;
  state.tabId = id;
  await save(state);
}
async function removeTarget(state, id) {
  if (!state.tabs?.[id]) return;
  const ids = Object.keys(state.tabs);
  if (ids.length === 1) return change(state, "closed");
  delete state.tabs[id];
  if (state.tabId === id) state.tabId = Number(Object.keys(state.tabs)[0]);
  state.token = state.tabs[state.tabId].token;
  await save(state);
}
async function followTarget(state, { sourceTabId, tabId, url }) {
  const source = state.tabs?.[sourceTabId];
  if (!state.follow || !source?.token || state.tabs[tabId]) return;
  const item = linkInfo("", url);
  if (!item && url !== "about:blank") return;
  const child = {
    token: crypto.randomUUID(),
    name: item?.url || "…",
    head: source.head,
  };
  state.tabs[tabId] = child;
  // Chrome can deliver tab creation before or after the click inbox write.
  const recent = source.recent;
  if (item && recent?.url === item.url && Date.now() - recent.time < 2500) {
    child.head = recent.id;
    child.index = source.index;
    source.head = recent.parent;
    delete source.recent;
  } else if (item) {
    await record(state, {
      token: child.token,
      url: item.url,
      text: item.text,
      synthetic: true,
    });
    source.pendingChild = { url: item.url, id: child.head, time: Date.now() };
  }
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab?.active) state.tabId = tabId;
  await save(state);
  // An early document may already have asked for its token.
  await chrome.tabs
    .sendMessage(tabId, {
      action: "state",
      buttons: state.buttons,
      token: child.token,
    })
    .catch(() => {});
}
async function broadcast(state, enabled) {
  await session.setAccessLevel({
    accessLevel: enabled
      ? "TRUSTED_AND_UNTRUSTED_CONTEXTS"
      : "TRUSTED_CONTEXTS",
  });
  await Promise.all(
    Object.entries(state.tabs).map(async ([id, target]) => {
      target.token = enabled ? crypto.randomUUID() : null;
      delete target.recent;
      delete target.pendingChild;
      await chrome.tabs
        .sendMessage(Number(id), {
          action: "state",
          buttons: state.buttons,
          token: target.token,
        })
        .catch(() => {});
    }),
  );
  state.token = state.tabs[state.tabId].token;
}

// Only attach titles reported by a recorded top-level document. Do not fetch URLs.
async function updateTitle(state, tabId, msg) {
  const branch = state.tabs?.[tabId];
  if (
    !branch?.head ||
    !branch.token ||
    msg.token !== branch.token ||
    !msg.title
  )
    return;
  const title = msg.title.slice(0, 2048).replace(/\s+/g, " ").trim();
  if (!title) return;
  let index = branch.index;
  let id = slot(index);
  const row = (await session.get(id))[id];
  let entry = row && (await openRow(row, id));
  if (entry?.id !== branch.head) {
    const links = await readLinks(state);
    index = links.findIndex((link) => link.id === branch.head);
    entry = links[index];
    id = slot(index);
  }
  if (!entry || entry.url !== msg.url || entry.destinationTitle === title)
    return;
  const updated = { ...entry, destinationTitle: title };
  const bytes = state.bytes - sizeOf(entry) + sizeOf(updated);
  if (bytes > MAX_BYTES) return;
  branch.index = index;
  branch.name = title;
  state.bytes = bytes;
  await save(state, { [id]: updated });
}
