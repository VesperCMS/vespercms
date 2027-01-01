---
'vespercms': patch
'@vespercms/core': patch
'@vespercms/admin': patch
---

A Markdown field can link to another collection's entries: `fields.markdown({ inline: true, links: [{ collection: 'affiliates', saveAs: '[[affiliate:{id}|{text}]]' }] })`. Editors type `@` or press a button to find one, see it by name, and the file keeps the site's own shorthand. Renaming an entry updates the links to it.

A list of one-line Markdown texts is edited as lines in one frame: one toolbar, and Enter starts the next line. A list of strings whose items ask for a control of their own, such as `z.array(fields.markdown())` or `z.array(z.string().meta({ widget: 'textarea' }))`, now gets it instead of a tag list.
