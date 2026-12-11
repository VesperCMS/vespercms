---
'vespercms': patch
---

Custom widgets work in `astro dev` on the first visit: Vite now bundles React's development JSX runtime up front, where it used to find it late and bundle a second React, so the widget's hooks failed and the studio showed plain fields.
