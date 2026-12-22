---
'vespercms': patch
---

`fields.select()` is typed by its values, as `fields.icon()` is: `fields.select({ news: 'News', events: 'Events' })` reads as `'news' | 'events'`, not `string`.
