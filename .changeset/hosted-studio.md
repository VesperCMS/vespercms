---
'vespercms': minor
'@vespercms/core': minor
'@vespercms/admin': minor
---

A deployed site is edited in its hosted studio, and the build no longer includes `/admin` (`astro dev` keeps it). Every build publishes what the hosted studio reads under `_vesper/`. `vesper({ github })` and `studio.deploy` now only warn.
