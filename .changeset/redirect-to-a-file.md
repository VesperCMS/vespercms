---
'vespercms': patch
'@vespercms/core': patch
---

A redirect to a file, such as `/files/agenda.pdf`, no longer gets the site's trailing slash, which made it a 404 with `trailingSlash: 'always'`. A file in `public/` also counts as somewhere a redirect can lead, so the build and the Redirects screen stop saying it "isn't a page on this site".
