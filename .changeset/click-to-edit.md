---
'vespercms': patch
'@vespercms/admin': patch
'@vespercms/core': patch
---

In `astro dev`, an entry's Preview button shows the site's own page beside its form. Click text or a picture on the page to open its field; plain text changes on the page as you type, and the rest once you save. It works with pages that read their content through `vesper:content`, with no change to their templates, and nothing of it is in a build.
