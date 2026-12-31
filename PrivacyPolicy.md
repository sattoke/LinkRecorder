# LinkRecorder Privacy Policy

**English** | [日本語](PrivacyPolicy.ja.md)

## Information used and why

LinkRecorder uses the following information to display, edit and copy the steps you record.

- When you start recording, LinkRecorder uses the selected tab's ID and page information to show which tab it is recording. If you include the current page, the first item contains its title and URL.
- While recording, LinkRecorder captures the names of menus you open, the labels and destinations of HTTP and HTTPS links you click, and the titles of the source and destination pages. If a link or menu item has no explicit destination, LinkRecorder may use the URL detected after the click. If the link has no visible text, it can use an accessibility label, image description, link title or URL.
- If you enable **Record button clicks**, LinkRecorder also records button text or accessibility labels. It does not read form field values. Button labels may contain personal information, so review them before sharing.
- To organize your path, LinkRecorder may use browser history entry identifiers or the URL of the page you came from. Manual additions, edits and notes are part of the recording.

LinkRecorder does not send your recordings to an external server. URL cleanup applies only to output. The original recording still contains any parameters you choose to remove from the output.

## Storage, retention and deletion

- Pending click events stay briefly in browser session storage and are removed after processing. Working recordings are encrypted in session storage. They remain available after you stop so you can copy them again.
- To remove the working recording, select **Clear** after stopping, start a new recording or end the browser session. This does not erase your clipboard or content you have pasted elsewhere.
- Only **Save a copy** creates a persistent recording. LinkRecorder encrypts the recording name, save time, all items including unchecked entries and original URLs, paths, and output content and format choices in local extension storage. The key is stored on the same device. Saved copies remain until you delete them under **Saved recordings** or uninstall the extension.
- Files downloaded using **Save file** are unencrypted. They remain on the device after you uninstall the extension. Delete them separately when you no longer need them.
- Local extension storage also holds the encryption key and preferences, including the side panel tip and automatic opening settings, whether to include the current page, the theme, output choices, link display, presets, templates and URL parameter names. Uninstalling the extension removes this storage. Keep secrets out of templates.

## How LinkRecorder uses permissions

- **webNavigation** identifies where a new tab or window came from and where it goes. By default, recording follows tabs opened from recorded tabs, including further tabs opened from those pages. Child tab URLs and relationships between tabs are part of the recording.
- **HTTP and HTTPS page access** lets LinkRecorder detect clicks and navigation in pages and frames. Automatic recording is limited to recorded tabs and stops when you pause or stop. **Record this tab too** explicitly adds another tab. **Add current page** and **Add link to recording** capture the chosen page or link label and URL on request.
- **activeTab** provides page information when you start recording. **contextMenus** enables right-click commands. **sidePanel** displays your steps while you browse.
- **storage** holds working recordings, explicitly saved copies and settings. During recording, the extension's page scripts can write temporary click events.
- **offscreen** and **clipboardWrite** let a hidden extension document copy results to your clipboard.

## Sharing

The developer does not collect, sell or share your recordings or settings with third parties. LinkRecorder uses no analytics services. Opening a recorded link causes your browser to visit that site. Information you paste or share in a file may become available to the destination application or recipient. Check URLs for credentials and personal information before sharing.
