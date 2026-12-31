# LinkRecorder プライバシーポリシー

## 記録する情報

指定したタブで記録中に開いたメニューのボタン名、クリックしたHTTP・HTTPSリンクの名前、リンク先URL、クリック元と移動先のページタイトルを、一覧の編集・表示・コピーに使用します。リンク先が指定されていないリンクやメニュー項目では、クリック後に検出した移動先のURLを使用します。リンク名がない場合はアクセシビリティ用ラベル、画像の代替テキスト、リンクのタイトル、URLを利用します。

「ボタンのクリックを記録する」を有効にすると、ボタンに表示された文字やアクセシビリティ用のラベルなども記録します。フォームの入力値は取得しません。サイトによってはボタン名に個人情報が表示される場合があります。共有前にご確認ください。

開始時に対象タブの番号とページ情報を取得し、記録対象を表示します。「現在のページを含めて開始」では開始ページのタイトルとURLも一覧に含めます。経路の整理にはブラウザの履歴項目の識別子または移動元URLを使用します。手動で追加・編集した情報や注釈も記録に含めます。

拡張機能が記録内容を外部サーバーに送信することはありません。出力から削除するよう設定したURLパラメータも記録中の元データには含まれます。

## 保存期間と削除方法

- クリック情報はブラウザのセッション用メモリに一時的に置き、処理後に一時項目を削除します。記録履歴は同じセッション用メモリに暗号化して保存します。停止後も再コピーのために保持します。
- 停止後の「全削除」、次の記録開始、またはブラウザのセッション終了で作業中の一時記録を消去します。クリップボードや貼り付け先の内容は削除されません。
- 「名前を付けて保存」を押したときだけ、記録名、保存時刻、除外項目や整理前のURLを含む全項目、経路、出力内容と形式を拡張機能専用のローカル領域に暗号化して保存します。鍵も同じ端末に保持します。「保存した記録」の「削除」または拡張機能の削除まで残ります。
- 「ファイル保存」でダウンロードしたファイルは暗号化されません。拡張機能を削除しても残るため、必要に応じて利用者が削除してください。
- サイドパネルの案内の表示状態と自動表示の設定、現在のページを含めるかどうか、出力内容、出力形式、リンクの表示方法、出力プリセット、テンプレート、パラメータ名などの設定と記録保護用の鍵は、ブラウザの拡張機能専用のローカル領域に保持します。拡張機能を削除するとこの領域も削除されます。テンプレートに秘密情報を入力しないでください。

## 権限の用途

- webNavigation は新しいタブやウィンドウの開き元と移動先の判定に使います。初期設定では記録中の対象タブから開かれた子孫タブも対象にします。子タブのURLやタブ間の親子関係も記録に含まれます。

- HTTP・HTTPSのページとそのフレームでクリックと画面遷移を検出します。記録対象外のタブや記録停止中、一時停止中には自動記録を行いません。「このタブも記録する」で明示的にタブを対象に追加できます。「現在のページを追加」や右クリックの「リンクを記録に追加」を選んだ場合はそのページやリンクの名前とURLを取得します。
- activeTab は開始時のページ情報の取得、contextMenus は右クリック操作、sidePanel は操作中の記録一覧の表示に使います。
- storage は一時的な記録、明示的に保存した記録と設定の保存に使います。記録中は拡張機能内のページ検出スクリプトが一時項目を書き込めるようにします。
- offscreen と clipboardWrite は非表示の拡張機能ページを使って結果をクリップボードに書き込むために使用します。

## データの共有

開発者は記録や設定を収集、販売、第三者に提供しません。解析サービスも使用しません。記録したリンクを開くと、ブラウザはそのサイトにアクセスします。コピーやファイル保存を行うと、貼り付け先やファイルの共有先にも情報が渡る場合があります。URLに含まれる認証情報や個人情報を共有前に確認してください。

# LinkRecorder Privacy Policy

## What LinkRecorder handles

LinkRecorder helps you turn browsing steps into instructions. When you start recording, it uses the selected tab's ID, title and URL. It records clicked HTTP and HTTPS link labels and destinations, page titles and menu labels in the selected tabs and their frames. Labels may come from visible text, accessibility labels, image descriptions or titles. For some scripted actions it uses the subsequent navigation to identify the destination. It may use navigation entry identifiers or source URLs to organize paths.

By default, recording follows tabs or windows opened from a recorded tab and stores their relationships. You can restrict it to the starting tab. You can explicitly add a tab, page or link. Automatic recording stops when you pause or stop. Optional button recording captures labels, not form field values. Labels, URLs, titles and notes you add may contain sensitive information. Removing parameters from output does not remove them from the source recording.

## Local storage and deletion

- Pending click events are temporarily placed in browser session storage and removed after processing. Working records are encrypted in session storage. Stopping leaves them available for editing. Clear them after stopping, start a new recording, or end the browser session to remove them.
- Saving a named copy stores the name, timestamp, original URLs, excluded items, notes, paths and output choices in encrypted local extension storage. The key is on the same device. Delete saved copies individually or uninstall the extension. Clearing the working list does not delete saved copies.
- Preferences, templates, preset names and the encryption key remain in local extension storage until removed or the extension is uninstalled. Do not put secrets in templates.
- Copies and downloaded files are outside extension storage. Downloads are unencrypted. Delete them separately.

## Sharing and permissions

The developer does not receive, sell or share your records or settings. LinkRecorder uses no analytics services. Opening a link visits its destination. Review what you copy, paste or share, including any sensitive URL parameters.

Page access and activeTab support click detection and reading the selected page. webNavigation identifies newly opened tabs. contextMenus and sidePanel provide controls. storage holds recordings and settings. offscreen and clipboardWrite allow copying when the popup is closed.
