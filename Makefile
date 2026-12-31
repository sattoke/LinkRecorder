# [Prerequisite]
# - Pandoc must be installed.

SED = sed
PANDOC = pandoc
PANDOC_OPTIONS = --standalone --self-contained --number-sections --toc --from markdown+pandoc_title_block+autolink_bare_uris+footnotes-ascii_identifiers+header_attributes+definition_lists+multiline_tables-hard_line_breaks --to html5

VERSION_FILE = VERSION
MANIFEST_SRC = manifest.json.tmpl
MANIFEST_DST = manifest.json

DOCS = README.html README.en.html PrivacyPolicy.html PrivacyPolicy.en.html

.PHONY: all
all: $(MANIFEST_DST) $(DOCS)

$(DOCS): %.html: %.md README.css Makefile
	$(PANDOC) $(PANDOC_OPTIONS) --metadata=title:"$(if $(findstring PrivacyPolicy,$@),$(if $(findstring .en.,$@),LinkRecorder Privacy Policy,LinkRecorder プライバシーポリシー),LinkRecorder)" --metadata=lang:$(if $(findstring .en.,$@),en,ja) --css README.css --output $@ $<
	$(SED) -i -E 's/href="(README|PrivacyPolicy)(\.en)?\.md"/href="\1\2.html"/g' $@

$(MANIFEST_DST): $(MANIFEST_SRC) $(VERSION_FILE)
	$(SED)  s/__VERSION__/$$(cat $(VERSION_FILE))/g < $(MANIFEST_SRC) > $(MANIFEST_DST)

.PHONY: format
format:
	npm run format

.PHONY: test package
test:
	node --test tests/*.test.js

package: $(MANIFEST_DST) test
	mkdir -p dist
	zip -FS -r dist/LinkRecorder-$$(cat VERSION).zip manifest.json src _locales icons/chain/*.png LICENSE PrivacyPolicy.md PrivacyPolicy.en.md PrivacyPolicy.html PrivacyPolicy.en.html
