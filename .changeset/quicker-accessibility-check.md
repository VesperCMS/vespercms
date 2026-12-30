---
'vespercms': minor
---

The build's accessibility check is off unless a site turns it on with `vesper({ a11y: true })`, or with its options, so builds are much quicker. Where it's on, it checks a page again only when its HTML changed, and several pages at once. The studio's accessibility notes are unchanged.
