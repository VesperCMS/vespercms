---
'vespercms': patch
---

Search works on a site whose pages are drawn on request (`output: 'server'`). It covers the pages made at build, and the build's log names the ones it can't find. Before, the search button led to a page that wasn't there.
