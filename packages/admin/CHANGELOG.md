# @vespercms/admin

## 0.1.0-next.15

### Patch Changes

- 178307a: A relation field that holds several items shows each as a tidy row: its name opens it, a handle drags it to a new place, and Move up, Move down and Remove are in its "…" menu.
- 8406d47: A Markdown field can link to another collection's entries: `fields.markdown({ inline: true, links: [{ collection: 'affiliates', saveAs: '[[affiliate:{id}|{text}]]' }] })`. Editors type `@` or press a button to find one, see it by name, and the file keeps the site's own shorthand. Renaming an entry updates the links to it.
  
  A list of one-line Markdown texts is edited as lines in one frame: one toolbar, and Enter starts the next line. A list of strings whose items ask for a control of their own, such as `z.array(fields.markdown())` or `z.array(z.string().meta({ widget: 'textarea' }))`, now gets it instead of a tag list.
- Updated dependencies [178307a]
- Updated dependencies [8406d47]
  - @vespercms/core@0.1.0-next.15

## 0.1.0-next.14

### Minor Changes

- 332a08f: In a hosted studio, Admin has Updates: which Vesper the live site is built with, what a newer one brings, and the command that updates it.

### Patch Changes

- 79ecdc7: The link dialog lists your pages as soon as it opens, and when an edit changes an entry's address, links to it are updated and visitors are redirected, in every collection.
- f459e49: A `file()` list named by `slug` edits cleanly: rows with an empty `id` or `slug` are left out, as Astro leaves them out, where two of them stopped the studio's list from opening. A new item is named by the `slug` typed for it, with no `id` added beside it.
- 28930e2: Reference fields keep working when the entry they point to moves or gets a new slug: every entry that uses it is updated in the same save.
- 3b75d23: A Markdoc tag's text attribute can be a reference: with `schema: fields.reference('collection')`, editors search that collection's entries instead of typing an ID. A name typed before the entries have loaded now finds them, in every reference field.
- Updated dependencies [79ecdc7]
- Updated dependencies [f459e49]
- Updated dependencies [28930e2]
- Updated dependencies [332a08f]
- Updated dependencies [3b75d23]
  - @vespercms/core@0.1.0-next.14

## 0.1.0-next.13

### Patch Changes

- eef511a: A block inserted with the cursor in a list or a quote goes after it. It used to go inside, and was lost with its text when the entry was saved. After closing a new box's settings, what's typed goes in the box instead of replacing it.
- 4b81919: A new entry can go in one of its collection's folders, and a copy starts in its original's. Pictures added to a new child page before it's first saved point at the right files.
- 7b91fb7: A field that takes several kinds of answer, such as yes, no or a web address, has controls instead of raw YAML, and Starlight's rarely used settings are on Details. A switch left out of a file shows its schema's default.
- 81c37ea: Starlight's asides (`:::note`, `:::tip`, `:::caution` and `:::danger`) are blocks in the body editor, with a kind and a title, and can be inserted.
- 7e0862d: A Starlight site's docs and translations can be edited as they are, with Starlight's own `docsLoader()` and `i18nLoader()`. Before, the studio said there were none. A collection Vesper can't read now says so instead.
- a116c5f: Typing in a paragraph that's wrapped over several lines in its file no longer adds a line break to it.
- Updated dependencies [eef511a]
- Updated dependencies [4b81919]
- Updated dependencies [7b91fb7]
- Updated dependencies [81c37ea]
- Updated dependencies [7e0862d]
  - @vespercms/core@0.1.0-next.13

## 0.1.0-next.12

### Minor Changes

- addb1a7: In the cloud, a site's admins manage its people in the studio, under Admin: roles, what each person can change, and the forms they handle. Giving someone more access, or inviting them, is confirmed in a small window on Vesper's own address.
- In a hosted studio, Admin holds the rest of a site's settings: the keys its forms send email and check spam with, the studio's branding, the site's addresses, scheduled publishing and the repository. Keys, the deploy hook and addresses are entered or confirmed in Vesper's own window.
- b5e2670: In a hosted studio, a site admin can pause a form, choose how long its submissions are kept and whether Akismet checks them, and set email rules about any question, with every comparison, from the form itself.
- 698036e: History, from the site's own git repository: "History" in an entry's "…" menu lists its versions, shows any of them beside what each field says now, and restores one as a draft or unsaved changes. "Deleted" in a list's Show menu brings deleted entries back. Forms made in the studio have both.
- 565ea63: In a hosted studio, a form's email rules can be tried on sample answers before they're saved, and Admin's Scheduled publishing lists what became of the last scheduled changes. The user menu's "Open dashboard" is now "Your sites".
- 8c71de1: The hosted preview shows the site's published page at once, while the preview starts, and changes to the preview where you were reading. A preview left on no longer starts by itself the next time you open a page, and one that couldn't start waits until you ask again.
- 1ca6308: `fields.seo()` gives a collection an SEO tab with a search title, a description, a share image and "Hide from search engines", under a preview of the search result. `<Seo>` writes them into the page's head, and `seo.siteName` in vesper.config.ts ends every title with the site's name.

### Patch Changes

- 2dacf9a: A block's settings stay open when they hold YAML or a condition that can't be read, and say so, instead of losing what was typed. "Close without it" lets it go.
- fad2271: Every field in the studio has the same background as the text editor: white in light, a step lighter than the page in dark.
- 69ce80d: In a hosted studio, going elsewhere with unsaved changes asks “Leave without saving?” again. The link did nothing instead.
- 87b8abb: On a phone, Content, Site and Search are on the same line as the logo and the user menu, and stay there while you edit. The way back, the status and Publish share the line below.
- 9ce6844: On a phone, a list's search and its New button are on one line.
- Updated dependencies [addb1a7]
- Updated dependencies
- Updated dependencies [b5e2670]
- Updated dependencies [698036e]
- Updated dependencies [565ea63]
- Updated dependencies [8c71de1]
- Updated dependencies [1ca6308]
  - @vespercms/core@0.1.0-next.12

## 0.1.0-next.11

### Minor Changes

- f5b8da9: A Markdoc tag's or MDX component's block in the editor shows the pictures in its settings. `preview` in `vesper.config.ts` names the setting to show, or `false` for none.
- 4e47ad8: In the cloud, Publish stops when someone changed a draft after you looked at it. Only site admins change the hosting settings in `vercel.json` or read files outside the site's own source.
- 99edc62: A hosted studio can wear its organization's brand: its colors, worked out from one brand color to read well in light and dark, and its picture beside the site's name.
- 3bf57ac: In the cloud, the user menu has "Your account", where people add their picture, and a field someone just changed shows theirs.

### Patch Changes

- 1e8a9d8: A deleted form's submissions stay in Forms until someone deletes them.
- f539cd4: The studio says so when two versions can't be loaded to compare, when a change in the Scheduled view fails, and when a deletion fails, and its delete dialogs say what deleting does where the site is edited.
- f539cd4: An optional choice can be cleared again: radio buttons, lists and color palettes offer "None".
- f539cd4: A field edited as YAML stops a save while its text can't be read, instead of leaving it out.
- Updated dependencies [f5b8da9]
- Updated dependencies [1e8a9d8]
- Updated dependencies [515270a]
- Updated dependencies [4e47ad8]
- Updated dependencies [99edc62]
  - @vespercms/core@0.1.0-next.11

## 0.1.0-next.10

### Patch Changes

- 7153b82: The studio opens on a start page, with buttons to add something, the drafts waiting and what was published last, and Search in the top bar looks through the whole site. The cloud keeps unfinished work as a draft, and Publish says what's missing. After a publish, View it opens the page. The Insert menu has descriptions, headings and a search box, a collection's `group` lists it under a heading of its own, and Media shows the newest files first.
- Updated dependencies [7153b82]
  - @vespercms/core@0.1.0-next.10

## 0.1.0-next.9

### Minor Changes

- 3a3c41e: The studio's lists say what tells entries apart: when an event happens, with the new `listDate`, the title of what a reference links to, and a state only when an entry isn't simply live. Lists with dates open on what's upcoming, search looks in the whole row, and lists fit a phone. A new item opened from a reference field has one button, "Add this venue", which publishes it, picks it and closes. Buttons name what they make ("New event"), with `singular` for names Vesper can't work out.

### Patch Changes

- Updated dependencies [3a3c41e]
  - @vespercms/core@0.1.0-next.9

## 0.1.0-next.8

### Minor Changes

- 6f40cb9: Forms can ask a question only after a certain answer, check an answer (its length, digits, how it starts, its range or date), and take files: pictures, PDFs, Office documents and plain text. A form's Emails tab in the studio sets who hears about it and the confirmation people get, which can include a copy of their answers.

### Patch Changes

- 3c5c6db: Changes: "Open" goes to a moved page's new place and to entries with their own `slug`; a review you've asked for changes on no longer counts as waiting for you, and can be sent again from Changes once it's edited; an answer or a discard that fails says so; and a publish that went out is never reported as "Nothing was published" because the drafts couldn't be read again after it.
- 1ad732b: Inserting a tag that holds only other tags, such as Columns or Accordion, works: columns start as two, and an accordion with its first section. An error in one part of the studio no longer blanks all of it.
- dc127d7: The body's Insert button is there when a whole block is selected, as on a page that's a single tag, and what it inserts goes after that block.
- a5b4e10: The Media screen no longer offers to delete a file the site's own templates, styles or settings use, such as its logo or favicon, and finds files whose names an entry writes encoded (`town%20map.png`).
- 5ff3e90: A studio sign-in no longer ends when the cloud asks it to wait before renewing. In `astro dev`, lists no longer fail while another save is writing. A studio address with a stray `%` shows "not found" rather than a blank page.
- 994943d: The Redirects screen shows the current list after someone else changed it, and saves an edit to the redirect it was made to. Changing an entry's time from the Scheduled view no longer publishes a draft that was waiting: the new time joins the draft.
- 29a1fe2: Publish, Unpublish and Schedule work while a draft is still saving, instead of doing nothing, and take in what was typed meanwhile. What you type while a new entry is first saved is kept, and publishing a new entry says so. Discard draft puts the published version back without asking which changes to keep.
- e8e795d: Typing a year into a date-and-time field that already has a value no longer turns 2027 into 1907.
- 29a1fe2: An image chosen while a save is under way goes out with the next save, instead of being lost.
- 7396531: In the hosted studio, "View on site" opens the page on the site instead of the studio's own address, and "Copy page address" copies that same address.
- fa71588: The studio builds on Windows again: two of its files had names that differ only by case, which Windows treats as one.
- Updated dependencies [3c5c6db]
- Updated dependencies [255fc8c]
- Updated dependencies [6f40cb9]
- Updated dependencies [a5b4e10]
- Updated dependencies [5ff3e90]
- Updated dependencies [2da6b00]
- Updated dependencies [1612eb4]
- Updated dependencies [e8e795d]
- Updated dependencies [29a1fe2]
  - @vespercms/core@0.1.0-next.8

## 0.1.0-next.7

### Minor Changes

- 1981695: Site admins can make forms in the studio. The new Forms screen lists the site's forms and builds one by its questions, with a preview beside it; each is saved as a file, `src/forms/<name>.yaml`, and drawn by `<Form>` like a form in `src/forms.config.ts`.
- 271b244: What people send with a form is read and handled in the studio: each form has a Submissions tab, and someone given only a site's forms can sign in to the studio and see just those.

### Patch Changes

- c7740e8: A relation field can open its items beside the entry: a plus button, or "Add “Jane Smith”" as a new name is typed, opens the new item's whole form in a pane of its own, and Open shows the one already picked. Publishing an entry that uses items still in draft offers to publish them together.
  
  Zooming in, or narrowing the window, no longer loses keyboard focus in the studio.
- 2ef2d70: Lists of more than 60 entries draw only the rows in view, so opening, searching and coming back to a long list is quicker. A list you come back to is where you left it.
- 69455f2: The Insert menu, and every other menu and list, scrolls when the window has little room, instead of covering its button and choosing an item as the mouse was let go.
- 8336cf8: The editor's status has no dot any more: its words pulse while a save or publish runs.
- edc27a7: Two people can edit one entry without losing each other's work. Edits to different fields are both kept, and where both changed the same field, the studio asks which to keep. Reloading after a conflict no longer saves the older copy over the newer one.
- f1a471f: The hosted studio shows who else is here: under an entry in the lists, beside Preview in the open entry, and on the field they're in. Their changes appear in your form as they're saved, without a reload.
- Updated dependencies [1981695]
- Updated dependencies [a5ffcb4]
- Updated dependencies [271b244]
- Updated dependencies [edc27a7]
- Updated dependencies [f1a471f]
  - @vespercms/core@0.1.0-next.7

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
