---
'vespercms': patch
---

`vesper deploy init --nightly` also builds the site every night at 00:07 in `vesper.config.ts`'s `timeZone`, whatever is scheduled, for pages that show the day's events or hours. A daily check (`--rebuild-every 1440`) now runs at that time in that zone too, rather than at midnight UTC.
