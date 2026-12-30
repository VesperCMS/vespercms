---
'vespercms': patch
---

Search and forms keep working on a site with Astro's page transitions (`<ClientRouter>`). Before, once a visitor had followed a link, the search button only led to the search page, and a form visited again had no checks of its own.
