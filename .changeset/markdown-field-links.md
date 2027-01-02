---
'vespercms': patch
'@vespercms/core': patch
'@vespercms/admin': patch
---

When a page moves or an entry's address changes, links to it inside Markdown fields (`fields.markdown()`) are updated too, as they already were in the body and in URL fields.
