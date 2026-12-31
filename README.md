# LinkRecorder

**English** | [日本語](README.ja.md) · [Privacy policy](PrivacyPolicy.md)

LinkRecorder is a Chrome extension that records the links you follow and the menus you open. Copy a short trail of clickable links, turn the same recording into numbered instructions, or export a table of URLs. The interface is available in English and Japanese, depending on Chrome's display language.

Select **?** in the top right of the popup or side panel for an illustrated guide that works offline.

<!-- web-only -->

## Installation

### Install from the Chrome Web Store (recommended)

Open [LinkRecorder in the Chrome Web Store](https://chromewebstore.google.com/detail/linkrecorder/lihjaaddnmciikdgebodokfdinkgdgck?hl=en) and click **Add to Chrome**. Review the requested permissions and select **Add extension**.

This guide covers LinkRecorder 1.0.0. If the store offers an earlier version, some features and screens may differ.

### Load a ZIP or source checkout (for developers)

1. Use Chrome 116 or later. Clone the [GitHub repository](https://github.com/sattoke/LinkRecorder) or select **Code → Download ZIP** and extract the archive. You can also extract a release ZIP.
2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Reload any web pages that were already open. Before updating the extension, copy or save any work you want to keep. Reload both the extension and the pages you plan to record.

<!-- end-web-only -->

## Make your first recording

1. Open an HTTP or HTTPS page, click the extension icon and select **Start recording**. **Include current page** is on by default. Turn it off to begin with the next link you click. Starting a new recording replaces the working list. Use **Saved recordings** first if you want to keep it.
2. Follow some links. The icon badge shows **REC** until you have an item, then shows the item count. By default, recording follows new tabs and windows opened from a recorded tab, including further tabs opened from those pages.
3. Select **Stop and copy**. An empty recording leaves the clipboard unchanged. Closing all recorded tabs stops recording without copying. If the extension icon shows an **ERR** badge, open the popup for error details. If copying failed, try copying again.

![Start recording with Include current page checked in the popup](docs/screenshots/en/start.png)

The popup, side panel and keyboard shortcut share the **Include current page** preference across sessions. The right-click menu offers two explicit choices regardless of that preference. **Start recording** skips the current page and **Start with current page** includes it.

A Markdown breadcrumb trail looks like this.

```markdown
[Products](https://example.com/products/) > [Product A](https://example.com/products/a/)
```

## Include menu actions in a guide

When you open a supported menu, LinkRecorder adds the button label as a step without a URL. For example, opening **Find a book** and selecting **Advanced search** gives you this trail.

```markdown
Find a book > [Advanced search](https://example.org/search)
```

Closing the menu adds no step. If a menu and its link have the same label, both steps remain. You can edit the menu label. URL lists omit menu steps, and custom templates leave `{url}` and `{domain}` empty for them.

## Edit in the popup or side panel

Choose **Side panel** at the top of the popup to work beside the page. The introductory tip disappears after you dismiss it or open the side panel.

In this example, a reader opened **Find a book** and selected **Advanced search**. Recording controls are at the top, editable steps in the middle and the copy preview at the bottom.

![The side panel shows three steps from City Library to Advanced search and a linked preview](docs/screenshots/en/panel.png)

**Open the side panel when recording starts** is off by default. Changing it in the tip saves it immediately. In **Settings**, select **Save** to apply the change. With this option enabled, starting from the popup, context menu or keyboard shortcut opens the panel.

Scroll to the bottom of the list to follow new steps automatically. Scroll up to read earlier steps without losing your place. **Preview** starts expanded in the side panel and collapsed in the popup. Hover over a link label to see its full URL. **Go to recording tab** returns you to the selected tab.

### Edit a step

- Click a label to edit the text and URL. Use **Add** to insert a link, menu, button, action, note, heading or divider. Drag rows to reorder them. Hover over a row to reveal the delete button.
- Open **⋮** to move, delete or duplicate an item, or insert one above or below it. You can open the original URL in a new tab. A step inserted below a branch point becomes part of all its branches.

![Use the item menu to insert, duplicate, move or delete a step](docs/screenshots/en/actions.png)

- **Note for instructions** adds a comment below the step only in **Instructions** output.

![Editing Advanced search and adding the note Enter a book title](docs/screenshots/en/edit.png)

- Uncheck a row to omit it from the output while keeping it available for editing. **Select all**, **Select none** and **Invert** adjust the selection in bulk. In a hierarchy, children of an excluded item move up to the nearest included parent.
- **Undo** and **Redo** work while the view stays open. Closing it or receiving changes from another view clears the edit history. With no history, **Undo** removes the last item.
- You can pause, resume and copy during recording. After stopping, **Clear** removes the working list.
- If another view changes the recording, LinkRecorder rejects edits based on an outdated list. Review the updated list and try again.

### Continue a recording

With a stopped or saved recording open, choose **Continue recording**. The next action in the current tab extends the previous path. LinkRecorder skips adding the current page a second time and leaves previously closed tabs closed. It keeps the original path-trimming setting. **Start new** replaces the working list.

![Continue recording or start a new recording after stopping](docs/screenshots/en/continue.png)

## Add a page or link

The document icon with a plus sign beside **Add** is **Add current page**. It appends the active HTTP or HTTPS page. To add a link without visiting it, right-click it and choose **Add link to recording**. If its label is unavailable, the URL becomes the label.

These actions leave automatic recording in its current state. Adding a page or link from a tab outside the recording keeps that tab outside the recording.

## Save a recording or download a file

- Under **Saved recordings**, enter a name and choose **Save a copy**. Each save creates a separate local copy of the entire recording, including unchecked items, other branches and original URLs before cleanup.
- Stop recording, select a saved copy and choose **Open** to edit or export it. The copy restores its content and format choices. Your current link display and URL cleanup settings apply. **Clear** affects only the working list. Use **Delete** under **Saved recordings** to remove a saved copy.

![Open a named copy from Saved recordings](docs/screenshots/en/archive.png)

- Select the arrow beside **Copy**, then **Save file** to download the preview. Markdown uses `.md`, plain text uses `.txt`, and both rich text and HTML source produce a standalone `.html` file. Tables and URL lists also support `.csv`, `.tsv` and `.json`. CSV and TSV files include a UTF-8 byte order mark.

## Keyboard shortcuts

| Suggested shortcut | Action |
| --- | --- |
| Alt + Shift + R | Start recording or stop and copy |
| Alt + Shift + P | Pause or resume |
| Alt + Shift + C | Copy |
| Alt + Shift + Z | Remove the last link |

Chrome may leave a shortcut unassigned if it conflicts with another command. **Settings** shows the current assignments. Change them at `chrome://extensions/shortcuts`.

## Settings

### Appearance

Choose **Follow system** (the default), **Light** or **Dark** under **Theme**. Preview the theme in Settings, then select **Save** to apply it to the popup and side panel.

![Dark theme and automatic side panel opening in Appearance](docs/screenshots/en/theme.png)

### Recording

LinkRecorder keeps clicks in chronological order by default. Changes to recording preferences apply to the next new recording.

![Choose which tabs, navigation events and clicks to record](docs/screenshots/en/recording.png)

- Use the tab selector to switch between recorded tabs. Recording continues if you close the original tab while another recorded tab remains. Tabs opened independently or without an identifiable source stay outside automatic tracking.
- Select **Record this tab too** to append the current page to the last selected tab's path and track future actions here. While paused, only the page is added until you resume. If multiple tabs are recorded, **Exclude this tab** stops tracking the current tab and keeps existing steps and other tabs. **Record only the starting tab** disables adding tabs.
- **Record button clicks** is off by default. Enable it to capture labels such as Search or Submit as steps without URLs. **Instructions** turns them into click instructions. Keyboard actions that trigger a click also count.
- **Trim the path on Back** limits output to the selected tab's path. Other branches remain available in the editor. Returning to a recorded source page trims the steps after it on that path. For example, visit Products, open A, go back to Products, then open B. The result is **Products > B**. Forward navigation does not restore removed steps.
- **Include middle clicks** and **Skip same-page anchors** are independent options.

### Content and format

Choose **Content** for the structure and **Format** for how to represent it. You can change either after stopping. LinkRecorder remembers the combination, disables unsupported choices and switches to Markdown if the previous format is unavailable.

| Content | Available formats |
| --- | --- |
| Breadcrumbs, Numbered list, Instructions, Bulleted list, Hierarchy, Custom | Plain text, Markdown, Rich text, HTML source |
| Table, URLs | All four above, plus TSV, CSV and JSON |

**Instructions** describes opening the starting page, opening menus and clicking links. Manual actions use your wording. Headings, notes and dividers do not increment the step number.

![Instructions preview with the note below Advanced search](docs/screenshots/en/instructions.png)

#### Quick copy and presets

**Hierarchy** shows all branches based on the relationships between tabs when they opened. **Table** includes the item number, name and URL. **URLs** skips menu actions and other entries without a URL.

Open the arrow beside **Copy** for **Quick copy**. Choose Markdown or rich text breadcrumbs, rich text instructions, a plain URL list or a saved preset. This copies immediately and leaves your preview and regular copy settings unchanged.

![The arrow beside Copy opens Quick copy and Save file](docs/screenshots/en/copy.png)

Under **Output presets**, select **Share rich text**, **Instructions**, **Spreadsheet** or **Collect URLs**, then choose **Apply**. You can also save a named preset with the current content, format, link display, separator and template. Applying one updates the corresponding settings and leaves URL cleanup and recording preferences unchanged. Select a saved preset to delete it.

![Name and save the current output settings as a preset](docs/screenshots/en/presets.png)

#### Breadcrumb separator

In **Settings**, go to **Output**, change **Trail separator**, and select **Save**. Choose the arrow to change the default `A > B > C` to `A → B → C`. Each suggested symbol includes a space on either side. Type directly in the field to omit the spaces or use another separator.

![Preview the breadcrumb trail with an arrow separator](docs/screenshots/en/separator.png)

#### Link display and templates

**Link display** offers **Link label** (default), **Destination page title**, **URL only**, **Label and URL**, and **Text without link**. If the destination title was unavailable for the recorded URL, the link label is used. URL lists and custom output ignore this setting. Tables always retain the URL column.

Custom text uses the same separator as breadcrumbs. Custom templates expand as text. For example, use `{index}. {text} ({domain})` with the separator ` → `.

| Placeholder | Value |
| --- | --- |
| `{index}` | Item number, starting at 1 |
| `{text}` | Link label |
| `{url}` | URL after output cleanup |
| `{title}` | Title of the page where you clicked, falling back to the label |
| `{domain}` | Destination hostname |

### Paste clickable links into Teams or another editor

1. Choose **Breadcrumbs** and **Rich text** in the popup or side panel.
2. Check **Preview**, then select **Copy** or **Stop and copy**.
3. Paste normally with Ctrl+V or ⌘+V on a Mac.

![Breadcrumbs in Rich text with two clickable links and a menu step](docs/screenshots/en/rich.png)

The clipboard includes HTML and a plain text alternative. A rich text editor can show **Find a book** as ordinary text followed by a clickable [Advanced search](https://example.org/search) link. With the default link display, an editor that strips formatting shows the URL after the label. Choose **HTML source** if you need the tags themselves.

### URL cleanup on export

Settings can remove `utm_*`, `gclid`, `fbclid`, fragments and specified query parameters from output. All cleanup options are off by default. Removing a required parameter may change the destination.

![Remove tracking parameters or specify other names under URL cleanup on export](docs/screenshots/en/cleanup.png)

If a URL appears to contain credentials, LinkRecorder asks before copying. Canceling the copy during **Stop and copy** still stops recording. Copies requested by a shortcut or context menu are held for review. Check the URLs and select **Copy** in the interface to confirm. Detection can miss sensitive information. Review URLs, titles and notes before saving or sharing.

## Recording limits

- LinkRecorder supports HTTP and HTTPS links. It does not capture address bar entries, automatic redirects, clicks inside closed shadow roots or pages where Chrome blocks extensions.
- A menu opening is detected when `aria-expanded` or a `details` element's `open` state changes within two seconds of a click. Without `aria-expanded`, a change to the attributes of the element identified by `aria-controls` can reveal the menu. Hover-only menus and some custom menus cannot be detected.
- When a site intercepts normal navigation, LinkRecorder waits for evidence of navigation, such as a history change, until the next click or 30 seconds, whichever comes first. A different destination may prevent a match.
- For items with `role="link"` or `role="menuitem"` and no URL, LinkRecorder uses a destination detected in the same frame within three seconds.
- Back navigation uses main-frame history entries. If unavailable, URL matching may be ambiguous when a path visits the same URL repeatedly.
- Labels and source and destination titles are limited to 2,048 characters each. Recording pauses if the estimated size exceeds 2 MiB or a clicked URL exceeds 32,768 characters. Copy your existing steps and remove unnecessary entries.

See the [privacy policy](PrivacyPolicy.md) for details about local storage, permissions and deletion.

<!-- web-only -->

## Development and testing

Use Node.js 22, npm, Make and zip. The installed extension runs without npm dependencies.

```sh
npm ci
npm run lint
npm run check
npm test
npx playwright install --with-deps chromium --no-shell
npm run browser
make package
```

Browser tests use a temporary profile and write test data to the clipboard. The service worker simulates starting from the context menu. Also check the native menu, keyboard assignments and side panel behavior in Chrome.

- `make` generates `manifest.json` from the template and `VERSION`, and builds the Japanese and English HTML guides and privacy policies using Pandoc.

- To refresh the screenshots, install Playwright Chromium and Japanese fonts, then run `node tools/screenshots.cjs`. Run `make` to regenerate the HTML guides and offline help from the two READMEs.
- `make format` formats the source and tests.
- `make package` runs unit tests and creates `chrome_webstore/<version>/LinkRecorder-<version>.zip` for upload to the Chrome Web Store. The same package is available in `dist/`. GitHub Actions runs checks and browser tests on pushes and pull requests, then uploads the ZIP as a workflow artifact.

## Icons

![LinkRecorder](icons/chain/icon-128.png)

The [original SVG](icons/chain/link-recorder.svg) supplies the 16, 32, 48 and 128 pixel PNG icons for Chrome.

<!-- end-web-only -->
