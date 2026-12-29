---
'@vespercms/admin': patch
'@vespercms/core': patch
---

Long lists open much faster in the hosted studio with Vesper's cloud. Files are read 100 to a request instead of one by one, and the site's content is fetched ahead when the studio opens. A list of 346 events took over a minute the first time, and now takes 2 to 3 seconds.
