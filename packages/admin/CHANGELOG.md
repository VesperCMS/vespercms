# @vespercms/admin

## 0.1.0-next.6

### Minor Changes

- 866f793: The hosted studio can preview a site from a private running copy of it: `astro dev` with `VESPER_PREVIEW_STUDIO` set to the studio's address shows its pages there, with no studio and no way to write files of its own.

### Patch Changes

- b42c0e1: Long lists open much faster in the hosted studio with Vesper's cloud. Files are read 100 to a request instead of one by one, and the site's content is fetched ahead when the studio opens. A list of 346 events took over a minute the first time, and now takes 2 to 3 seconds.
- a32c43a: A list of images adds several at once: "Add photos" takes as many files as you choose, or several of the ones already in the site, in order, and goes to the first one's alt text. So does a list of captioned pictures, in a form or in a Markdoc tag's settings. Files that can't be used, and large ones, are one question before anything uploads. An upload is also recognised as already in the site when that file still has its camera metadata.
- Updated dependencies [866f793]
- Updated dependencies [b42c0e1]
  - @vespercms/core@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- a67c7e5: Pictures in a body show in the writing view. They were loaded from their path in the file, which isn't an address, so they never appeared. One that can't be shown is named instead. A picture on a line of its own can be edited like any other, where it used to be kept as source.
- @vespercms/core@0.1.0-next.5

## 0.1.0-next.4

### Minor Changes

- 5bcf33b: A deployed site is edited in its hosted studio, and the build no longer includes `/admin` (`astro dev` keeps it). Every build publishes what the hosted studio reads under `_vesper/`. `vesper({ github })` and `studio.deploy` now only warn.

### Patch Changes

- In the preview, a click in a Markdoc body opens it at the paragraph, list item or tag under the pointer rather than at the top, and text that ends in punctuation ("Book Club!") changes on the page as you type. In `astro dev`, the studio no longer reloads the first time it loads a site's custom widgets.
- 8d0676c: In `astro dev`, an entry's Preview button shows the site's own page beside its form. Click text or a picture on the page to open its field; plain text changes on the page as you type, and the rest once you save. It works with pages that read their content through `vesper:content`, with no change to their templates, and nothing of it is in a build.
- 0267df4: A custom widget can read the site's other content, and never change it: `content.getCollection(name)` and `content.getEntry(name, id)` in its props give entries as `{ id, collection, data }`, as the studio's lists show them to the editor, with dates as `Date`s. `WidgetContent` and `WidgetEntry` are exported beside `WidgetProps`.
- 26b63fa: A custom widget that hands back a date as text, such as `2026-11-24`, for a field whose schema is a date now saves it as the date control does, `date: 2026-11-24`, instead of as quoted text. A date the file keeps as quoted text stays text.
- Updated dependencies [8d0676c]
- Updated dependencies [5bcf33b]
- Updated dependencies [76cf075]
- Updated dependencies [0267df4]
  - @vespercms/core@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- 2a1602b: Forms (Phase 6a): define a form in `src/forms.config.ts` with `defineForm` from `vespercms/forms`, and put it on a page with `<Form name="…" />` from `vespercms/components`. It works without JavaScript, posting to Vesper Cloud, which sends the browser back to the page's thanks message or shows the form again with the answers kept; with JavaScript, Vesper's own 5 KB script checks answers, posts without leaving the page and moves focus to the error summary or the thanks message. Fields can be text (`tel` is new), numbers, dates and times, choices, lists of choices (`checkboxes`), yes or no (`checkbox`) and groups. The build refuses what a form can't take and warns that a `.refine()` never runs on a submission; without a cloud project each form says it isn't connected yet. In `astro dev` posts are kept in `.vesper/forms/` and nothing is sent. `@vespercms/core/forms` has the reading, routing, confirmation and drawing the cloud shares, and `runCloudContract` a forms section. File uploads come in Phase 6b.
- 448d685: Each package includes its `CHANGELOG.md`, so `node_modules/vespercms/CHANGELOG.md` says what changed before you update.
- Updated dependencies [2a1602b]
- Updated dependencies [448d685]
  - @vespercms/core@0.1.0-next.3

## 0.1.0-next.2

### Patch Changes

- b23d2bc: The studio no longer checks PDFs: the `pdf-untagged`, `pdf-no-title` and `pdf-no-language` rules, `pdfNotes` and `pdfjs-dist` are gone, which takes about 68 MB off a site's install. PDFs still upload through `fields.file()` and the Media screen.
- 9d818e6: Discard changes from an entry's "…" menu without leaving it; the Link tool lights up with the caret in a link; and a list's rows show the pointer over their words.
- b4123f1: Unpublish an entry by hand: in a collection with a true-or-false `draft` field, the studio's "…" menu has Unpublish… and Make it live, and `vesper:content` and the search index leave drafts out of the build.
- 0231a5e: The body and tags: a line break is written as a backslash, so two in a row no longer split a paragraph; `fields.image()` with no helper and `fields.reference()` give a Markdoc tag's settings an image picker (stored as a path from the site's root, which `<Img>` resolves) and an entry picker; and `links()` from `vespercms/markdoc` opens links to other sites in a new tab, saying so to screen readers.
- 94e5547: Fields for real schedules: `.meta({ showWhen: { field, equals } })` shows a field only while a sibling holds a value (hidden, it keeps its value); `fields.time()` is a time of day, stored as 24-hour `"18:00"`, with the browser's time picker; a list's `summary` can name several fields (`['date', 'start', 'title']`), joined with " · ", and rows show dates and times in words. Also: list columns show a select's label, `listSort` sets a list's first sort, `getSingleton()` in `vesper:content`, and a `url` function may return `undefined` for an entry with no page.
- Updated dependencies [b23d2bc]
- Updated dependencies [b4123f1]
- Updated dependencies [0231a5e]
- Updated dependencies [94e5547]
  - @vespercms/core@0.1.0-next.2

## 0.1.0-next.1

### Patch Changes

- GitHub mode says the site's GitHub App may not be installed when GitHub can't find the repository, instead of telling the editor to ask for write access.
- 475a434: The studio colours an entry's state word (Live, Scheduled, Draft), pulses the status dot while a save runs, and leaves an empty date field blank in Safari until it's used.
- Updated dependencies [475a434]
  - @vespercms/core@0.1.0-next.1

## 0.1.0-next.0

### Minor Changes

- The first prerelease on npm, under the `next` tag: `npx astro add vespercms@next`.

### Patch Changes

- Updated dependencies
  - @vespercms/core@0.1.0-next.0
