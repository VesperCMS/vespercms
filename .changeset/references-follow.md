---
'vespercms': patch
'@vespercms/core': patch
'@vespercms/admin': patch
---

Reference fields keep working when the entry they point to moves or gets a new slug: every entry that uses it is updated in the same save.
