---
'vespercms': patch
'@vespercms/core': patch
'@vespercms/admin': patch
---

A `file()` list named by `slug` edits cleanly: rows with an empty `id` or `slug` are left out, as Astro leaves them out, where two of them stopped the studio's list from opening. A new item is named by the `slug` typed for it, with no `id` added beside it.
