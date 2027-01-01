---
'vespercms': patch
'@vespercms/core': patch
'@vespercms/admin': patch
---

A Markdoc tag's text attribute can be a reference: with `schema: fields.reference('collection')`, editors search that collection's entries instead of typing an ID. A name typed before the entries have loaded now finds them, in every reference field.
