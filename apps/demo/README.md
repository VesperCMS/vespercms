# @vespercms/demo

The open demo: Vesper's real studio on a made-up arts center, which anyone can try with no account. Everything runs in the visitor's browser and stays there. How and why are in `DECISIONS.md` ("The open demo is the studio in the visitor's own browser").

| Command | What it does |
|---|---|
| `npm run build -w @vespercms/demo` | Builds it into `dist/`. |
| `npm run preview -w @vespercms/demo` | Serves `dist/` at http://127.0.0.1:4422, as a plain static host would. |
| `npm run check -w @vespercms/demo` | Type-checks the made-up site. `npm run typecheck` covers `app/`. |
| `npm run e2e -- --project demo` | Its browser tests, on the built files. |

There's no dev server: build it again after a change.

```
src/, vesper.config.ts   The made-up site, like any Vesper site. Astro builds it for its manifest and schemas.
app/index.html, shell.ts The page around the studio: the bar, the things to try, the published site.
app/studio.html, .tsx    The studio, connected to the demo in place of the cloud.
app/client.ts, store.ts  The cloud's answers, and the site's files, drafts, history and forms.
app/site.html, render.ts The made-up site's pages, for the preview and for visitors.
build.mjs                Puts them together.
```

## Hosting

`dist/` is plain files and works on any static host, at the root of an address of its own: it deletes that address's stored data when a visitor starts over. The host has to serve `404.html` for addresses it doesn't know, as nearly all do.

It's hosted on Cloudflare Pages since 2027-01-02, by the project `vesper-demo`, connected to this repository. It builds `main` and no other branch:

- Build command: `npm run build -w @vespercms/demo`
- Output directory: `apps/demo/dist`
- Environment variable: `NODE_VERSION` = `24`
- Custom domain: `demo.vespercms.com`

It has no secrets and no functions. Each push to `main` builds it again, so the demo's studio is the hosted one's or a little newer. If a build fails, the last good one stays up, and the commit's "Cloudflare Pages: vesper-demo" check fails. A visitor's changes start over only when the made-up site itself changed.

Cloudflare adds its Web Analytics script to pages on vespercms.com's domain, this address included. The demo's policy refuses it, which shows as an error in the browser's console, and as the one failure when the demo's tests run against the live address. Nothing is sent, and visits to the demo aren't counted there.
