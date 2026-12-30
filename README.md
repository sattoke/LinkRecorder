# LinkRecorder

Chromeでクリックしたリンクを順番に記録し、Markdown形式のパンくずリストなどをクリップボードにコピーする拡張機能です。

# インストール

Chrome 116以降を使用してください。

1. [リポジトリ](https://github.com/sattoke/LinkRecorder)をクローンするか、ZIPをダウンロードして展開します。
2. `chrome://extensions/` で「デベロッパー モード」を有効にします。
3. 「パッケージ化されていない拡張機能を読み込む」で、manifest.jsonのあるフォルダを指定します。
4. すでに開いている対象ページは再読み込みしてください。更新時も拡張機能と対象ページの両方を再読み込みします。

# 使い方

1. HTTPまたはHTTPSのページで右クリックし、LinkRecorderから「Start recording」を選びます。「Start recording with current page」なら現在のタイトルとURLも先頭に追加します。新しい記録を開始すると前回の内容が消えます。
2. 同じタブでリンクをクリックします。アイコンに記録件数が表示されます。
3. 「Stop recording」で停止してコピーします。空の記録ではクリップボードを変更しません。

出力例

```markdown
[製品一覧](https://example.com/products/) > [製品A](https://example.com/products/a/)
```

拡張機能アイコンからプレビューを開き、記録の開始・停止、一時停止と再開、最後の1件の取り消し、再コピー、停止後の削除ができます。形式はMarkdownのパンくずリスト、番号付きリスト、URL一覧から選択できます。コピーに失敗して「ERR」が表示されたら、プレビューから「Copy」で再試行するか、テキストを選択してコピーしてください。

# 記録範囲と注意点

- 一度に記録できるのは1タブです。別タブで開くリンクもクリック元で記録しますが、移動先の別タブは追跡しません。記録元のタブを閉じるとコピーせずに停止します。
- 記録するのはHTTP・HTTPSリンクのクリックです。戻る・進む、アドレスバー入力、リダイレクト後のURL、中クリックは対象外です。拡張機能を実行できないページや、サイトがクリック処理を遮る場合は記録できません。
- URLのクエリやフラグメントも含みます。共有前に個人情報などが含まれていないか確認してください。
- [プライバシーポリシー](PrivacyPolicy.md)

# 開発

- `make test` で自動テストを実行します（Node.js 20以降を推奨）。
- ブラウザテストはPlaywrightとChrome for Testingを用意し、`node --test tests/browser.cjs` を実行します。テスト用の文字列でクリップボードを上書きします。
- `make` でVERSIONとテンプレートからmanifest.jsonを、README.mdからREADME.htmlを生成します（Pandocが必要）。
- `make format` でPrettierを実行します。
- `make package` でテスト後に配布用ZIPを作成します（zipが必要）。

# リソース

- アイコンは下記の [icon rainbow](https://icon-rainbow.com/) の素材を使用。
  - [プレッツェルの無料アイコン素材 2 | 商用可の無料(フリー)のアイコン素材をダウンロードできるサイト『icon rainbow』](https://icon-rainbow.com/%e3%83%97%e3%83%ac%e3%83%83%e3%83%84%e3%82%a7%e3%83%ab%e3%81%ae%e7%84%a1%e6%96%99%e3%82%a2%e3%82%a4%e3%82%b3%e3%83%b3%e7%b4%a0%e6%9d%90-2/)
    - colorは `rgb(182, 110, 15)`
