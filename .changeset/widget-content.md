---
'@vespercms/admin': patch
'@vespercms/core': patch
'vespercms': patch
---

A custom widget can read the site's other content, and never change it: `content.getCollection(name)` and `content.getEntry(name, id)` in its props give entries as `{ id, collection, data }`, as the studio's lists show them to the editor, with dates as `Date`s. `WidgetContent` and `WidgetEntry` are exported beside `WidgetProps`.
