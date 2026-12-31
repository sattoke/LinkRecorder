# [Prerequisite]
# - Pandoc must be installed.

SED = sed
PANDOC = pandoc
PANDOC_OPTIONS = --standalone --toc --toc-depth=4 --no-highlight --from markdown+pandoc_title_block+autolink_bare_uris+footnotes-ascii_identifiers+header_attributes+definition_lists+multiline_tables-hard_line_breaks --to html5

VERSION_FILE = VERSION
MANIFEST_SRC = manifest.json.tmpl
MANIFEST_DST = manifest.json

DOCS = README.html README.ja.html PrivacyPolicy.html PrivacyPolicy.ja.html
HELP = Help.html Help.ja.html
LANG_CODE = $(if $(findstring .ja.,$@),ja,en)
PrivacyPolicy.html: TITLE = LinkRecorder Privacy Policy
PrivacyPolicy.ja.html: TITLE = LinkRecorder プライバシーポリシー
Help.html: TITLE = LinkRecorder Help
Help.ja.html: TITLE = LinkRecorder ヘルプ
TITLE = LinkRecorder
OMIT_WEB = /<!-- web-only -->/,/<!-- end-web-only -->/d;

.PHONY: all screenshots
all: $(MANIFEST_DST) $(DOCS) $(HELP)

screenshots:
	node tools/screenshots.cjs

Help.html: README.md
Help.ja.html: README.ja.md
$(DOCS): %.html: %.md

# The installed help omits installation and development sections.
$(DOCS) $(HELP): Makefile README.css
	$(SED) '1d;$(if $(filter $(HELP),$@),$(OMIT_WEB))' $(filter %.md,$^) | \
	  $(PANDOC) $(PANDOC_OPTIONS) --metadata=title:"$(TITLE)" --metadata=lang:$(LANG_CODE) --css README.css --output $@
	$(SED) -i -E 's/href="(README|PrivacyPolicy)(\.ja)?\.md"/href="\1\2.html"/g; /<\/head>/i <script src="src/theme.js" defer></script>' $@
	$(if $(filter $(HELP),$@),$(SED) -i -E 's/href="README(\.ja)?\.html"/href="Help\1.html"/g' $@)

$(MANIFEST_DST): $(MANIFEST_SRC) $(VERSION_FILE)
	$(SED)  s/__VERSION__/$$(cat $(VERSION_FILE))/g < $(MANIFEST_SRC) > $(MANIFEST_DST)

.PHONY: format
format:
	npm run format

.PHONY: test package
test:
	node --test tests/*.test.js

PACKAGE_VERSION = $(shell cat $(VERSION_FILE))
PACKAGE_ZIP = dist/LinkRecorder-$(PACKAGE_VERSION).zip
STORE_DIR = chrome_webstore/$(PACKAGE_VERSION)

package: $(MANIFEST_DST) test
	mkdir -p dist $(STORE_DIR)
	zip -FS -r $(PACKAGE_ZIP) manifest.json src _locales icons/chain/*.png LICENSE PrivacyPolicy.md PrivacyPolicy.ja.md PrivacyPolicy.html PrivacyPolicy.ja.html $(HELP) README.css docs/screenshots/*/*.png
	cp $(PACKAGE_ZIP) $(STORE_DIR)/
