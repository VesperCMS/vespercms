---
'vespercms': patch
---

`getBuildTime()` from `vesper:content` returns the moment the build is built as (`VESPER_BUILD_TIME`, or when the build started), the one its scheduled entries are filtered by, so a page that lists upcoming events agrees with them. In `astro dev` it's the current time.
