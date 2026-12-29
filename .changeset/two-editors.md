---
'vespercms': patch
'@vespercms/core': patch
'@vespercms/admin': patch
---

Two people can edit one entry without losing each other's work. Edits to different fields are both kept, and where both changed the same field, the studio asks which to keep. Reloading after a conflict no longer saves the older copy over the newer one.
