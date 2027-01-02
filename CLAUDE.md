# CLAUDE.md

Working rules for this repository. Each rule is one bold sentence plus the reason. The long-form reasoning, measurements and rejected alternatives live in `DECISIONS.md` under the same headings. Read that before relaxing a rule. The two files must never disagree.

`vesper-spec.md` is the source of truth for scope and decisions. Addendum 1 (D18–D23) is folded into it, and where the addendum text and older spec text conflict, the addendum wins.

## What Vesper is

A git-based CMS for Astro sites. The editor ("studio") is generated from the site's own `src/content.config.ts`. Content stays as files in the repo, and the built site is plain static output that runs on any host. The open-source packages (`core`, `astro`, `admin`, `ui`) are MIT. A paid cloud service (Cloudflare Workers) adds accounts without GitHub, drafts, previews, forms, comments, media and an agency dashboard.

It is the static, git-based sibling of Taproot (`C:\code\taproot`), not a storage mode inside it. Reuse Taproot's ideas where they fit, not its code paths.

## Where things stand

| Phase | Status |
|---|---|
| 0 Scaffold | Done (2026-10-17). CI green on GitHub (run 39054499051). |
| 1 Core | Done (2026-10-17). CI green on GitHub (run 39060134100); outcome in `PLAN.md` |
| 2 Integration and local mode | Done (2026-10-17). CI green on GitHub (run 39072815810); outcome and open questions in `PLAN.md` |
| 2.5 Markdoc tags and MDX components | Done (2026-10-17). CI green on GitHub (run 39085788652); outcome and open questions in `PLAN.md` |
| 2.6 URLs, hierarchy and redirects | Done (2026-10-18). CI green on GitHub (run 39134480284); outcome and open questions in `PLAN.md` |
| 2.7 Focal points, crops and `<Img>` | Done (2026-10-18). CI green on GitHub (run 39141980527); outcome and open questions in `PLAN.md` |
| 2.8 Accessibility checks, studio and build | Done (2026-10-18). CI green on GitHub (run 39152989394); outcome and open questions in `PLAN.md` |
| Studio design pass | Done (2026-10-18), ahead of 2.9. CI green on GitHub (run 39169607328); outcome and open questions in `PLAN.md` |
| 2.9 Site search | Done (2026-10-19). CI green on GitHub (run 39264241554); outcome and open questions in `PLAN.md` |
| 3 GitHub mode | Done (2026-10-19). CI green on GitHub (run 39287685831), and the real-world check passed on GitHub and Cloudflare Pages; outcome and open questions in `PLAN.md` |
| vespercms.com and the docs | Live (2026-10-21), ahead of Phase 9 at Jeremy's request: `apps/site` on Cloudflare Pages, edited with Vesper, in its hosted studio since 2026-12-11 (its cloud project's `/admin` before); `vesper agents`. CI green on GitHub (run 39636024765). The home page's drawn hero, studio screenshots, icons and theme toggle (2026-10-26). Pages by audience, Why static and Build with AI, built from blocks (2026-12-30). Decisions in `DECISIONS.md` ("Vesper's own site") |
| thosegeeks.com port (dogfooding) | Started (2026-10-27) at Jeremy's request: ThoseGeeks' own site ported from EmDash in its own repository (`C:\code\thosegeeks-vesper`, installing `vespercms@next` from npm since 2026-10-28), running beside the live site at thosegeeks-vesper.jeremy-bise-9bc.workers.dev. Its first nine gaps were decided by Jeremy and built (2026-10-28) but one, an importer from another CMS, which waits for Phase 9: dragging flat collections into order, wrapping titles, notes named by path, `<Img decorative>`, icon fields with pictures, Cloudflare Workers, and prereleases on npm as `vespercms`. Three more (2026-10-29) were built and deployed the same day: Safari's blank date fields and status in colour (in `0.1.0-next.1`), and the cloud's connect error, which now says which answer GitHub gave. **New gaps go into `PLAN.md` ("Dogfooding thosegeeks.com"): put them to Jeremy whenever studio or cloud work resumes, before choosing what to build.** |
| 4 Cloud foundation | Done (2026-10-26). Both halves built (2026-10-20), CI green on GitHub (run 39438657706), and the cloud on production at vespercms.com; the GitHub App, VesperCMS, is live (2026-10-21). The real-world check passed (2026-10-21) on `vesper-github-test` and on vespercms.com itself. A publish credits every draft's author, on production since 2026-10-22. The studio against the real API under `wrangler dev` passed e2e in vespercms-cloud (2026-10-26, CI green, run 40358823912). Screen reader passes wait until before launch (Jeremy's call). Progress and design in `PLAN.md` (the cloud's own in vespercms-cloud's), decisions in `DECISIONS.md` ("The cloud") |
| washcofair.com port (dogfooding) | Started (2026-11-09) at Jeremy's request: the Washington County Fair's site ported from Sanity in its own private repository (`jeremybise/washcofair-vesper`, `~/code/washcofair-vesper`), installing `vespercms@next`. Twelve of its gaps were decided by Jeremy and built the same day on `claude/washcofair-gaps`: conditional fields, `fields.time()`, image and reference pickers in tag settings, rows named by several fields, backslash line breaks, select labels and `listSort` in lists, `url` functions returning `undefined`, links to other sites in a new tab, `getSingleton`, and no more PDF checks. Outcome in `PLAN.md` ("Dogfooding washcofair.com"). |
| Studio layout, panes and tabs | Done (2026-10-25), at Jeremy's request between Phase 4's steps: fields as sections, Appearance and pictures, Markdoc settings, then the studio as full-width panes with tabs in the editor (merged from `studio-panes`). With nothing chosen, a start page is beside the collections (2026-12-30). Outcome and open questions in `PLAN.md`, decisions in `DECISIONS.md` |
| 4.5 Scheduled publish and unpublish | In progress (started 2026-10-26, its calls confirmed 2026-10-21). Built: core's `scheduledEvents`, the status words and times in the site's zone, with DST tests; the build's one instant, filtering in `vesper:content`, unpublish redirects, `schedule.json` and the build's warnings; and the studio's Publish ▾, Schedule dialog, schedule in Details, status words, Scheduled filter and view, and the dev marker; `vesper deploy init` with its SFTP, FTP, Workers (2026-10-28) and build-hook workflows; and the cloud's half here: the schedule in the protocol, `runCloudContract` and the fake, and the studio's held drafts, states and cancelling (2026-10-26). The cloud's own half in `vesper-cloud` (step 6), on production since 2026-10-27. The real-world check (step 7) passed 2026-10-29: live 30 seconds after the time on Netlify and 55 on an SFTP host (Hostinger), against 2 minutes. The docs page is written (2026-10-29). Next: the free tier's real-world check, a scheduled rebuild with the `hook` template on `vesper-github-test`. Progress and design in `PLAN.md`, decisions in `DECISIONS.md` ("Scheduling") |
| Cloud-first: 4.6 The hosted studio | Live (2026-12-11) at Jeremy's request (decided 2026-12-10): a deployed site is edited in its hosted studio, on an origin of its own under `vespersite.net`, and builds have no `/admin` (`astro dev`'s stays). D14 is amended. Built and merged (PR #17 here, vespercms-cloud PR #5), deployed to production, checked by Jeremy, and the docs follow it. Left: the cloud's own studio e2e, retiring the relay, then step 3, self-serve sign-up and onboarding, and forms' 6b. Design and progress in `PLAN.md` ("Phase 4.6: The hosted studio (design)" and the to-do list), decisions in `DECISIONS.md` ("Vesper goes cloud-first, and D14 is amended", "Phase 4.6's calls", "The build has no `/admin`, and the old options warn") |
| 7, first slice: click-to-edit in local mode | Prototype (2026-12-22) at Jeremy's request, ahead of its phase: in `astro dev`, Preview shows the site's page beside the form, and a click on its text opens the field. The hosted studio's preview, a copy of the site that the cloud runs, is a trial for vespercms.com alone (built 2026-12-29); where one runs for good is still Jeremy's call. Design, limits and what's next in `PLAN.md` ("Phase 7, first slice: click-to-edit in local mode"), decisions in `DECISIONS.md` ("The preview marks text, not templates") |
| History and restore | Built (2026-12-30) at Jeremy's request, to the design approved that day: "History" in an entry's or a form's "…" menu, restoring a version, and "Deleted" in the lists' Show menu, in local mode, GitHub mode and the cloud. The API's half is in vespercms-cloud. Decisions in `DECISIONS.md` ("History comes from git in every mode"). |
| Reviewing a change | Built (2027-01-02) at Jeremy's request, to the design approved that day: a screen that shows what a review or a draft would change, and Changes laid out by what each draft waits for. Decisions in `DECISIONS.md` ("A review shows what would change"). |
| The open demo | Live (2027-01-02) at Jeremy's request, to the prototype approved that day: `apps/demo`, which anyone can try with no account, at demo.vespercms.com (the Cloudflare Pages project `vesper-demo`, which builds `main`), with "Try it" on the home page. Decisions in `DECISIONS.md` ("The open demo is the studio in the visitor's own browser"). |
| 6 Forms | 6b built 2026-12-29, with questions that depend on an answer, checks on one, a form's Emails tab and copies of answers in the confirmation, all at Jeremy's request (DECISIONS.md, from "Questions can depend on an answer, and check one"). 6a started (2026-11-15) at Jeremy's request, ahead of Phase 5 and with Phase 4.5's free-tier check still open, for wcpl.net's six forms: `defineForm`, `<Form>`, the cloud endpoint, the inbox, routing and emails. 6b (uploads to R2, D21) follows, and Phase 6 is done only once 6b lands; webhooks move to Phase 7.5. A forms access level (a per-site grant, for every form or some) lets librarians handle submissions without being site admins. Submissions live in the site's Durable Object, which the dashboard reads through a narrow `Dashboard` RPC over a service binding. Its calls were confirmed the same day: each site sends form email with its own Resend key and checks spam with its own Akismet key, and D20 is amended. Design and calls in `PLAN.md` ("Phase 6: Forms (design)"), decisions in `DECISIONS.md` ("Phase 6a is pulled ahead of Phase 5, for wcpl.net") |

`PLAN.md` holds the short to-do list at its top, then the current phase plan, the next phase's design and the roadmap.

**Build in the phase order of spec §11, and don't start a phase until the previous one meets its acceptance criteria.** Later phases build on the foundations of earlier ones.

**Decisions marked Proposed (D13, D15) are confirmed with Jeremy at the start of the phase that first depends on them.** They are defaults, not commitments.

**Items in spec §13 are open: propose options, never pick silently.** They are product calls.

**Never build anything on the spec's "Considered, not adopted" list (addendum §9) unless Jeremy asks for it.** That covers instant site notices, client reports, accessibility history and cloud scans, broken-link checks, uptime alerts, sitemap/RSS/OG images, search insights, newsletters, payments, analytics, machine translation and AI writing.

**When unsure whether something belongs in the free or the paid tier, ask.** Tiering is a business decision.

## Commands

Always run tools through `npm run` (or `npm exec`), never a bare `npx tsc` or `node`. The `.npmrc` sets `--conditions=@vesper/source`, and it only applies inside npm.

**Preview the playground on port 4402 and vespercms.com on 4408 (`.claude/launch.json`), never 4321, 4400–4407, 4409, 4410, 4412 or 4423.** Jeremy's own sites run on 4321 in dev, and a studio opened on the wrong port would edit that site's files. The e2e tests own 4400 (static build), 4401 (studio), 4403–4405 (GitHub mode: the fake GitHub, the relay and the built site), 4406–4407 (the cloud: the fake cloud and the built site), 4409 (vespercms.com, built), 4412 (the cloud's preview copy) and 4423 (the open demo, built; its preview is 4422), and never reuse a running server, so a preview can't stand in for what they test.

**Never serve `scripts/studio-site.mjs` yourself while `npm run e2e` runs.** Both use the one copy in `e2e/.studio-site`, and two dev servers over the same files make the tests' saves fail.

**Don't edit `packages/` or the playground's config while `npm run e2e` runs in the same checkout, from this session or another.** The studio tests run `astro dev` from source, so Vite reloads `/admin` mid-test and the test's unsaved edits are lost. `markdoc.spec.ts` fails such a test with "The studio reloaded mid-test".

**Under an AI agent on macOS or Linux, `astro dev` starts in the background and returns; a script that needs it attached passes `--ignore-lock`.** Astro 7 detects agents and detaches the server, so a test runner reads it as exited and the port stays taken (DECISIONS.md, "The studio test server stays attached under an AI agent").

**On Windows, stopping a background `npm run dev` leaves `astro dev` running, and it locks native modules so `npm ci` fails with EPERM.** Find the tree's root shell and stop it with `taskkill /PID <pid> /T /F`. Never kill Node processes that belong to other projects.

| Command | What it does |
|---|---|
| `npm install` | Install all workspaces. |
| `npm run dev` | The playground in `astro dev`, with the studio at `/admin`. Nothing to prebuild. Astro picks 4321 or the next free port; previews use 4402 (see above). |
| `npm test` | Vitest, from source (no build needed). |
| `npm run typecheck` | `tsc -b` over package build configs, then each package's `tsconfig.json` (which includes tests). |
| `npm run lint` | ESLint, including the core package-boundary rules. |
| `npm run format` / `format:check` | Prettier over code and config (never prose or content). |
| `npm run a11y:contrast` | Token contrast (WCAG 2.1, both themes) and the §10.4 token budget, parsed from `packages/ui/src/tokens.css`. |
| `npm run changeset` | Record a release note and bump for changed published packages (`vespercms`, `@vespercms/core`, `@vespercms/admin`; all share one version). `npm run changeset -- version` makes the next version; the Release workflow publishes it (`.changeset/README.md`). |
| `npm run build` | `dist/` for every package: tsc for the libraries, Vite for the studio bundle and its CSS. |
| `npm run build -w @vespercms/playground` | Static build of the playground into `apps/playground/dist/`, and its accessibility report into `apps/playground/.vesper/`. |
| `npm run e2e` | Playwright + axe. `static`: the built playground on `scripts/static-server.mjs` (build first). `studio`: `/admin` on `astro dev` over a throwaway copy of the playground (`scripts/studio-site.mjs`). `github`: the hosted studio's stand-in (`scripts/hosted-studio.mjs`, at `studio.localhost`) signed in with GitHub, the real relay and a fake GitHub over real git (`scripts/github-site.mjs`). `cloud`: the same stand-in against the fake cloud over a fake GitHub (`scripts/cloud-site.mjs`). `site`: vespercms.com, built (build it first). `demo`: the open demo, built (build it first). |
| `npm run dev -w @vespercms/site` | vespercms.com in `astro dev`, with its studio at `/admin`. `npm run build -w @vespercms/site` builds it into `apps/site/dist/`. |
| `npm run screens` | Retake vespercms.com's studio screenshots, light and dark, into `apps/site/src/assets/home/`, from the hosted studio's stand-in (`scripts/cloud-site.mjs --screens`, `playwright.screens.config.ts`). It uses the cloud tests' ports, so never beside `npm run e2e`. |
| `npm run screens:starlight` | Retake the Starlight page's pictures, light and dark, into `apps/site/src/assets/starlight/`, from `fixtures/starlight-docs` installed with this checkout's packages (port 4421). |
| `npm run build -w @vespercms/demo` | The open demo into `apps/demo/dist/`; `npm run preview -w @vespercms/demo` serves it on 4422. |
| `npm run agents -w @vespercms/site` | Regenerate `apps/site/AGENTS.md` with `vesper agents` after changing the site's schema or `vesper.config.ts`. CI runs it with `-- --check`. |
| `npm run manifest` | Print the playground's manifest, generated from source. |
| `npm run check:dist` | Build `dist/` and import every published entry point with the source condition off. |

## Layout

```
packages/core      Schema introspection, manifest, serializers, storage interface and GitHub storage, URL and image geometry, accessibility rules, and the cloud's shared pieces (grants, DPoP, drafts, the API's types, client and contract). No framework imports.
packages/astro     The Astro integration (vesper(), /admin, dev API, vesper:content), fields helpers, defineConfig, Node tooling, <Img>, the crop step, the build's accessibility check, and site search (the Pagefind index, <Search>, /search).
packages/ui        Design tokens and the accessible component kit. Tokens enforce the §10.4 budget.
packages/admin     The studio (astro dev's /admin, and the hosted build the cloud serves): screens, widgets, body editor, upload hygiene, GitHub mode's and the cloud's sign-in and back ends. Precompiled for sites.
apps/playground    Astro 7 site that exercises every feature. Its content doubles as test fixtures.
apps/site          vespercms.com: the marketing pages and the docs, edited with Vesper. Its AGENTS.md is generated by `vesper agents`.
apps/demo          The open demo, for demo.vespercms.com: the real studio on a made-up site, whole in the visitor's browser.
fixtures/          astro6-site: an Astro 6 site, installed on its own, for the Astro 6 CI job.
                   starlight-docs: a Starlight site, for vespercms.com's pictures of one.
e2e/               Playwright specs: static-*.spec.ts (the built site), studio/ (local mode), github/ (GitHub mode) and cloud/ (the cloud).
scripts/           Repo tooling (contrast check, static server, dist check, the studio, GitHub-mode and cloud test sites, the fake GitHub and the fake cloud).
templates/         oauth-relay: the GitHub sign-in relay a site owner deployed before the hosted studio; retiring, and the e2e tests' relay until then.
```

Phase 9 adds `packages/create-vesper`. The docs live in `apps/site`, not a separate `apps/docs` (DECISIONS.md, "vespercms.com is a plain Astro site edited with Vesper"). The cloud (`cloud-api`, `cloud-app`) lives in its own private repository, never this one (spec §13.3, decided 2026-10-19).

## Constraints that are easy to violate

### Packages and imports

**`packages/core` imports nothing from Node, Astro, React, Vite or Zod.** It must run in Node, in Workers and in the browser (spec §12), and it reads site schemas structurally.

**In anything that touches a site's schemas, import Zod from `astro/zod`, never `zod`.** A second Zod copy makes `.meta()` hints silently disappear (spec §6.3).

**Workspace code imports `@vesper/*` by package name, which resolves to `src/` through the `@vesper/source` condition. Never import from a `dist/` path.** The dev loop never builds, so `dist/` is stale by definition; `check:dist` covers the published path.

**Use only erasable TypeScript syntax: no enums, namespaces or constructor parameter properties.** Node's built-in type stripping runs workspace sources directly, and it can't transform those (`erasableSyntaxOnly` enforces this).

**Relative imports carry the `.ts` extension.** Node needs real file names, and `rewriteRelativeImportExtensions` turns them into `.js` in `dist/`.

**`packages/core` has no `@types/node`. If code there needs `process`, `Buffer` or `node:*`, it belongs in `vespercms`.** The missing types make typecheck fail before review has to catch it.

### Reading a site's config

**Whatever loads a site's `content.config.ts` or `vesper.config.ts` takes the site's `AstroSetup` (`node/astro-setup.ts`), and whatever is built for the browser takes only `publicEnv`.** A config with an alias or `astro:env` otherwise gives a studio with no collections, and `_vesper/` files are public (DECISIONS.md, "A content config gets what Astro gives it").

### Content files

**Never re-stringify a whole file to save one field. Splice the change into the original text.** Re-saving through the `yaml` Document API rewrote 73 of 988 real frontmatter blocks; round-trip fidelity is a hard requirement (spec §6.5).

**Never run a formatter over content, fixtures or the playground's content folders.** They are byte-exact test data, protected by `.prettierignore`, `.editorconfig` and `-text` in `.gitattributes`.

**Read YAML with `files/yaml/read.ts` (Astro 7.4's exact options), and edit structurally only when it says the block is editable.** Astro 7.4 parses with `yaml` and older Astro with js-yaml; where they disagree, a structural save could silently change content for one of them.

**Save through `writeEntryFile`, `writeDataFile` or `writeCollectionEntry`, never by writing text yourself.** They splice, verify the result reads back exactly, and refuse rather than write anything wrong.

**Edit raw input values, never Zod's parsed output.** Defaults, coercions and transforms must not leak into files the editor didn't touch.

**Parse Markdoc bodies with `parseBody` / `parseMarkdoc` and the manifest's Markdoc options, never `Markdoc.parse(text)`.** Astro parses with its own tokenizer options (`allowComments`, plus `html` with `allowHTML`), and Markdoc's defaults read HTML comments and inline HTML differently.

**Change a tag through `editMarkdocTag` or `editJsxTag`, and never run `Markdoc.format()` over content.** They change one attribute's bytes and keep the rest of the tag, and a list written one item (or one key) per line changes item by item; `format` normalizes everything it touches.

**Change a table through `editTable`, never by writing pipe text yourself.** It splices cells, rows and columns into the table as loaded and refuses a result that doesn't read back as the table intended; the studio's grid checks each change with it before making it (DECISIONS.md, "Tables are edited as a grid, and a save splices cells").

### URLs, hierarchy and redirects

**Compute an entry's URL with `entryUrlKey` and `formatUrl` from `@vespercms/core/urls`, never by replacing tokens in a pattern yourself.** The studio, the dev API, the build and `vesper:content` must agree on every address (spec §6.15.1).

**Whatever saves an entry says what to do about a new address (`SaveRequest.address`), and links and redirects follow it only through `PageService.followAddress`.** A draft that saves itself says `hold`: a slug saved as it's typed would leave a redirect per pause (DECISIONS.md, "A change of address takes its links along in every collection").

**References follow an entry's new ID only through `LinkContext.ids`, and only in fields declared as references, never by matching the value.** An ID such as `ada` is also an ordinary word (DECISIONS.md, "References follow an entry whose ID changes").

**Offer the site's pages only through `PageList` and `usePages` (`editor/PagePicker.tsx`), never a list kept elsewhere.** They're read again after each save, and an old list writes a moved page's old address (DECISIONS.md, "The link picker shows the site's pages at once").

**Change a tree's structure through `PageService` (moves, order, child and section pages), never by renaming files or editing `_order.yaml` yourself.** A move is one change set: its files, both order files, a redirect per page and every rewritten link (spec §6.15.4).

**Change a flat collection's order through `ContentService.reorderEntry` (core's `placeAfter`), never by renumbering its files yourself.** A move writes as few numbers as it can and keeps the ones editors chose by hand, such as a 420 meant to stay last (DECISIONS.md, "Flat collections are put in order by a number").

**Write a redirect's target as the page's exact URL (`formatUrl`: base and trailing slash), never a bare key.** On a plain host a bare path gets the host's own slash redirect first, so every redirect becomes a chain.

**Redirects that need the host's rules before the build runs go into the repository when the studio writes them, not into `dist`.** Vercel reads `vercel.json` before building; everything else is written into `dist` at build.

### Images

**Compute crops with `@vespercms/core/images` (`cropForRatio`, `pixelRect`), never by hand.** The studio's previews, `<Img>` and the crop step must cut the same rectangle.

**An image in a Markdoc tag's settings is a path from the site's root (`rootReference`), and `<Img>` and `getImg()` resolve it with `resolveRootImage`; never store it relative to the entry.** A tag's component doesn't know its entry, and link rewriting doesn't reach tag attributes (DECISIONS.md, "A tag's image is a path from the site's root").

**Never pass a focal point as Astro's `position`; it goes into `style` as `object-position`.** Sharp takes only its own keywords, and a percentage fails the build (DECISIONS.md, "Astro hands `position` to Sharp unchanged").

**Where the site has `security.csp`, `<Img>` writes the focal point with `focalAttributes`, never a style; no component may count on an inline style being applied.** The browser refuses them there (DECISIONS.md, "Under a content security policy, a focal point is two attributes").

**The crop step's planning half (`crop-service.ts`) imports nothing from Node at its top, only inside the functions that cut.** Cloudflare's adapter plans its pages' images in workerd (DECISIONS.md, "Crops with Cloudflare's adapter are cut at build, in Node").

**A new option for the crop step goes into its `propertiesToHash`, its `/_image` URL and its HTML filter.** Astro hashes only the properties a service names and passes the rest to the page as attributes.

**`<Img>` and `getImg()` take alt text only from the image field; `decorative` is the one way to `alt=""` there, and an `alt` prop fails the build.** A template's own words would replace the editor's on every page (DECISIONS.md, "`<Img decorative>`, and an `alt` prop fails the build").

**The crop step loads `sharp` from Astro's own Sharp service module, never with an import of its own.** A site's `sharp` can differ from the one Astro brings, and a second libvips in one process fails to load (DECISIONS.md, "The crop step loads the sharp Astro loads").

**A list of images adds through `PicturesPicker`, which prepares every file before it uploads any, and hands over what did upload even when it's closed part way.** An upload nothing uses would otherwise go out with the next publish (DECISIONS.md, "A list of images adds several at once").

**A focal-point or crop edit writes only the entry, never the image file.** Edits are non-destructive (spec §6.6); the studio e2e test hashes every file under `src/` to prove it.

### Static output, any host

**No feature may depend on a host's rewrites, headers, functions or image service.** The built site and the studio must work when `dist/` is copied to an FTP host (D4, D16). Host-specific extras are optional and always have a universal fallback.

**Test static behavior against `scripts/static-server.mjs`, never a dev server or a host with rewrites.** It behaves like Apache with no `.htaccess`: `/x/` serves `x/index.html`, `/x` redirects to `/x/` only if that folder exists, everything else is a 404.

**The studio uses hash routing (`/admin/#/…`) and respects Astro's `base`, `trailingSlash` and `build.format`.** Deep links must survive a reload on a host with no rewrite rules.

### Accessibility checks

**Accessibility rules live in `@vespercms/core` (`entryChecker` for the studio, `BUILD_RULES` for the build). The studio, the build and the cloud use them, never their own copies.** Spec §6.18 asks for one rule set and one message style; the image widget's Phase 2 alt advice was folded in for that reason.

**The accessibility report goes to `.vesper/` in the project, never into `dist/`.** A report must never be deployed (spec §6.18); the integration refuses to write it inside the output folder, and CI checks `dist/`.

**A rule joins `BUILD_RULES` only once its result in jsdom has been checked against Chromium.** jsdom has no layout, so visual rules give wrong answers there; a snapshot pins the list (DECISIONS.md, "The build checks with axe-core in jsdom").

**The build's accessibility check is off unless a site sets `vesper({ a11y })`; the playground and vespercms.com keep it on, for the tests.** On a big site it was most of the build, and nobody reads the report on a host (DECISIONS.md, "The build's accessibility check is off unless a site turns it on").

**What decides a page's result at build goes into `madeWith` or `keyOf` (`a11y-pages.ts`), and the report never says which results were kept.** A page whose HTML hasn't changed isn't checked again, so anything left out would keep an old answer (DECISIONS.md, "The build checks again only pages that changed").

**A built page is traced to its entry only through the collection's `url`, never by recording reads at build.** Production `vesper:content` re-exports `astro:content`, filters only scheduled collections and drafts, and never records reads (spec §6.10, §6.11, §6.17).

**Notes are text beside their field: no badges, no panel, and the count stays outside the live status.** Spec §10.4; an announcement on every keystroke would drown the editor.

### Search engines

**Work out a page's title only with core's `pageTitle`, and write a page's search and sharing tags only with `<Seo>`.** The studio's preview on the SEO tab uses the same rule, and must say what the page will (DECISIONS.md, "SEO fields are one line in the schema, with a tab and a component").

### Scheduling

**Every check in a build that depends on the time takes the build's one instant (`buildInstant`, set by `VESPER_BUILD_TIME`), never a `new Date()` of its own.** One build can't then show an entry on one page and leave it out of another, or search, redirects and `schedule.json` (DECISIONS.md, "Scheduled collections are filtered in `vesper:content`, by one instant per build").

**In the studio, read and write an entry's schedule through `schedule/times.ts` (`timesOf`, `withTimes`), and say it with core's `scheduleStatus`, never by the field names.** A collection names its own fields, and the editor, the lists, the Scheduled view and the toolbar must say the same thing.

**The playground builds as of noon on 26 October 2026 (`VESPER_BUILD_TIME` in its `astro.config.mjs`); a test that needs another time builds a copy with its own.** Its events are fixtures with fixed dates, which would otherwise pass and change what every build of it holds.

### Site search

**Annotate a page for Pagefind in the copy handed to `addHTMLFile`, never in `dist/`.** The deployed page must stay the one Astro built (DECISIONS.md, "What the index knows about a page").

**A script of a public component also mounts on `astro:page-load`, mounts each element once, and takes its document and window listeners off once its element is gone.** With Astro's `<ClientRouter>` a script runs once and pages come after it (DECISIONS.md, "Search and forms start again for each page `<ClientRouter>` brings").

**Never index a page drawn on request from its entries.** It may be for signed-in people only, and the index is a public file (DECISIONS.md, "Pages drawn on request aren't searched, and keep `/search`").

**`<Search>` loads no framework on public pages: its script is Vesper's own, on Pagefind's JS API.** Pagefind's Component UI failed the spec's criteria, and React alone would break the 300 KB first-search budget (DECISIONS.md, "Site search is Vesper's own UI on Pagefind's JS API").

**The dialog's live region stays inside the `<dialog>`.** `showModal()` makes everything outside it inert, live regions included, which is how Pagefind's modal lost its announcements.

**Leave entries out of the index with `isPublished`, `isDraft` and `isHiddenFromSearch` from `@vespercms/core`, never a date or `draft` check of your own.** The build's filtering uses the same checks, so search and the site can't disagree; a draft is `draft: true` only where the collection's schema has a true-or-false `draft` field (DECISIONS.md, "Unpublishing is `draft: true`").

**Vesper's injected `/search` page never counts as the site using `<Search>`, and it's found by its route, never its markup.** It renders `<Search variant="inline">` on every site, so counting it indexed every site, and a site's own page copied from it must still count (DECISIONS.md, "Vesper's /search page isn't a use of `<Search>`").

**Take the index from Pagefind with `getFiles` and write it with `writeBundle`; never call `writeFiles`.** Pagefind 1.5.2 answers `writeFiles` before its writes land, and `close()` then leaves files empty (DECISIONS.md, "Vesper writes Pagefind's files itself").

### Studio and cloud

**`app.{{domain}}` never hosts a copy of the editor. A deployed site is edited in its hosted studio, on an origin of its own, and a build has no `/admin`; `/admin` is `astro dev`'s, in local mode.** Cloud features are reached by signing in to the cloud from the studio (D14, amended 2026-12-10: DECISIONS.md, "Vesper goes cloud-first, and D14 is amended" and "The build has no `/admin`, and the old options warn").

**An icon field's pictures come only from the manifest's `icons` (`fields.icon`), resolved from the site's own `lucide` at build. Never import Lucide's icons into the studio beyond the kit's own.** The studio would otherwise carry the whole set; collection icons work the same way (DECISIONS.md, "Icon fields show their icons").

**Cloud-only features are absent, not disabled, when the studio isn't connected.** No upsell banners (spec §6.9).

**The accent is Pine, except in a hosted studio with branding, whose colors come only from core's `brandingCss`; never write a brand color anywhere else.** It alone makes every pair readable in light and dark (DECISIONS.md, "A studio can wear its organization's brand").

**Fill with `accent-fill`, and use `accent` for words, lines and ticks; words on `danger` are `on-danger`.** A brand's exact color can be a good button and an unreadable link, so one token can't do both.

**Fill every field, checkbox and text editor with `surface-raised`, never `surface-sunken`.** A form with two fills looks like some of it is turned off; sunken is for hover, table headers and chips (DECISIONS.md, "Every field has the same fill").

**The studio's font is Figtree 400 and 600, self-hosted in `@vespercms/admin`; `/admin` loads no font, script or style from Google or a CDN.** Code, slugs and URLs use the system monospace stack (DECISIONS.md, "The studio self-hosts Figtree"). GitHub mode's user picture loads from GitHub's image host, which that mode already talks to for every read and save (DECISIONS.md, "GitHub mode loads the editor's picture from GitHub").

**Studio labels mark what's optional, "(optional)", and say nothing on required fields; required controls carry `aria-required`.** Most schema fields are required, so "(required)" repeated on nearly every label (DECISIONS.md, "The studio marks what's optional"). Public `<Form>`s keep "(required)".

**An optional choice takes its options, value and change from `clearableChoice` (`widgets/basic.tsx`).** Radio buttons and lists can't be cleared once something is chosen, and a field with a default must not offer "None" (DECISIONS.md, "An optional choice can be left empty again").

**A widget holding text it can't turn into a value says so with `EditorState.unreadable`.** The text is in no value, so a save would go ahead without it and say it was saved (DECISIONS.md, "Text that can't be read stops a save").

**The editor's bar never wraps or changes height: its status is never empty ("No changes", "Read only") and is cut short first, and what has no room goes into the "…" menu. Build it from `BarLead`, `BackTo` and `BarStatus` (`app/EditorBar.tsx`).** A bar that wrapped as the cloud's statuses came and went moved Save under the editor's thumb on a phone (DECISIONS.md, "The editor's bar keeps one row, and the status has a line of its own").

**One screen at a time, the site's menus stay on the top bar's first line on every screen, and a screen's own bar is the line below; anything new there must fit a 320px phone or go into a menu.** (DECISIONS.md, "On a phone, the site's menus stay on one line, and the editor's bar is the line below").

**A formatting toolbar sticks at `--sticky-top` (the screen's or pane's header, measured), opaque, and its editor scrolls the cursor clear of it with `scrollClearOfToolbar`.** ProseMirror can't see a sticky toolbar, and the cursor went up beneath it out of sight (DECISIONS.md, "The formatting toolbar stays in view").

**A list that can grow long sets `long` on the kit's `Tree`, fixed by the collection's size, and never with drag and drop.** Only the rows in view are drawn; 346 rows took a second to draw on a slow computer, and again for each search (DECISIONS.md, "A long list draws only the rows in view").

**A popover that holds a list takes `listPopoverClass`, and its list `overflow-y-auto`.** React Aria caps only the popover's height; a list that spilled out of it covered the Insert button, and letting go of the mouse chose an item (DECISIONS.md, "A menu with little room scrolls, and never covers its button").

**Measure an element's size with `useMeasure` (`app/Screen.tsx`) and its callback ref, never a ref object.** The top bar among panes leaves and comes back new as the window crosses 768px, and a ref object kept its last size, 0, so every pane's header sat beneath it (DECISIONS.md, "Sizes are measured through a callback ref").

**Say an entry's state with `entryState` and `StateWords` (`screens/status.tsx`), never by colouring a word yourself.** The editor's bar, the lists and the page tree must agree, and Live is said only where an entry could be something else (DECISIONS.md, "Status words have colour"). A list's rows go through `rowState`, which leaves Live out: they mark only exceptions (DECISIONS.md, "A list row says what tells entries apart").

**Name one entry with core's `entryName`, and build a list's rows, search and filters only in `useEntryRows`.** The pane and the phone's list then say the same words, and "New event" never becomes a guess such as "New new".

**A restore changes what an entry says, never where it is or when it shows: leave out `placeKeys` (`history/compare.ts`) wherever versions are compared or put back.** Restoring old words must not move a page, or publish or unpublish it (DECISIONS.md, "History comes from git in every mode").

**Read earlier versions only through `HistoryApi`, core's services and `StorageAdapter`'s `history`, `readAt` and `removed`, and in the cloud through `readHistory`, `readVersion` and `readRemoved`.** They follow moves, check that a commit is the site's own, and show nobody a file `mayRead` refuses.

**A `date`, `datetime-local` or `time` input takes `useBlankWhenEmpty` (`widgets/blank-date.ts`).** Safari draws today's date in an empty one, and editors read it as a time already chosen (DECISIONS.md, "An empty date field is blank until it's used").

**A Markdown editor's hard break is `LineBreak` (`body/hard-break.ts`) with StarterKit's `hardBreak: false`, and its text goes through `dropEndBreaks` before it's saved.** Two breaks written as Tiptap's trailing spaces read back as two paragraphs, and without `LineBreak`'s parser a key typed in a wrapped paragraph adds a break (DECISIONS.md, "A line break is written as a backslash" and "Typing in a wrapped paragraph keeps its newlines").

**Decide whether a conditional field shows with core's `conditionMet`, in `Field`, never in a widget of its own.** Every place a field is drawn then agrees, and the field keeps its value while hidden (DECISIONS.md, "Fields can show only when a sibling has a value").

**A form's ids, and anything looked up by them, go through `formScope` and `useFormPlace`, never a fixed id: two entry forms can be on the page at once.** An item opened from a relation field has a form of its own beside the entry's, and a folded form stays mounted, hidden (DECISIONS.md, "A linked item opens beside its entry").

**Find, write and rename links to entries inside text only with core's `findLinks`, `writeLink` and `renameLinks`, and read a field's own with `linksOf`.** The site declares the shorthand, and the studio, a rename and the publish check must read the same links (DECISIONS.md, "Text can link to another collection's entries, in the site's own shorthand").

**A compact Markdown editor's chip keeps the name `vesperInline`.** Tiptap's editors share one Markdown parser, so a second name for the same placeholder is read by whichever editor was made last.

**In a list edited as lines, a line reaches the others only through `Lines` (`widgets/lines.ts`), and an empty last line is never in the value.** People press Enter after the last item, and an empty one must not be saved (DECISIONS.md, "A list of short texts is edited as lines").

**A field that needs a collection's entries for many rows at once takes them from `useEntryLists`, never a fetch of its own.** A recipe has dozens of rows.

**A widget takes its value from its props, and only what depends on another field reads `useEntryValues()`; never put the values back into `EditorState`.** Whatever reads them is drawn again on every key, and that made typing take half a second on a long page (DECISIONS.md, "A key draws again only the field it's typed in").

**Move focus to a field with `focusWhenShown` (`editor/reveal.ts`), never `element.focus()` alone.** A field inside a closed list item, or on a tab that isn't chosen, is in the page but hidden; it asks every item around the field to open first (DECISIONS.md, "Top-level groups are sections, and list items are rows that open in place").

**A drag in the studio carries its own type (`application/x-vesper-…`), never `text/plain`, and its drop target accepts only that type.** A Markdown field takes the plain text of any drag dropped on it, and the outline beside the entry took a list's row for a page (DECISIONS.md, "List rows drag by a handle").

**Pair every `outline-2` with `outline-solid` (`data-[focus-visible]:outline-2 data-[focus-visible]:outline-solid`).** Tailwind 4's `outline-none` sets the outline style to `none` through a variable `outline-2` reuses, so the ring otherwise isn't drawn; the budget test checks it (DECISIONS.md, "Every focus outline is drawn solid").

**Never transition what changes as focus moves (focus rings, the halo, chevrons): hover colours only, and nothing under reduced motion. A `duration-*` sits on the line of a `transition-*` in the same state.** After a screen reader's or a script's click, React Aria moves focus only once every running transition has ended, and focus sits on the page meanwhile; a bare duration animates `all` (DECISIONS.md, "Transitions never touch focus").

**A body blocks saving only for what the site's build would fail on (`validateMarkdocBody`'s filter); everything else is a warning. Unknown tags and functions block only in the dev API (`siteConfig`), which has the site's whole config.** Blocking on less would let a broken build through, and blocking on more would stop saves whenever the studio knows less of the config than Astro does.

**Make a new block with `newNode` (`body/commands.ts`), never with an empty paragraph put inside by hand.** A tag may take no text, and ProseMirror throws on content its schema doesn't allow (DECISIONS.md, "A new frame starts with what its tag allows").

**A block the writing view adds is never inside a list or a quote: extend `PLAIN_BLOCKS` (`body/plain-blocks.ts`), never StarterKit's own list item or blockquote.** Lists are saved whole as Markdown, and a frame in one was lost with its text (DECISIONS.md, "A block goes after a list, never inside it").

**Something new that's drawn beside the panes goes inside a `Boundary` (`app/Boundary.tsx`), and an effect that runs a caller's function catches its errors and reports them.** React takes down everything up to the nearest boundary, and one Insert item blanked the whole studio (DECISIONS.md, "One failure never blanks the studio").

**An inline node view sets no `contentEditable` inside itself; ProseMirror already makes the view's own element non-editable.** ProseMirror's caret handling steps over a non-editable element inside a node view as if it were a widget, and on a Mac ⌘← and ⌘→ beside a chip at either end of a line then did nothing (DECISIONS.md, "A chip is non-editable once, on its own element").

**On a Mac, ⇧⌘← and ⇧⌘→ beside a chip are left to the browser through `handleDOMEvents`, and no line key is bound to a textblock command.** ProseMirror's own Shift step selected only the chip, and a textblock command goes to the paragraph's ends, which breaks wrapped lines (DECISIONS.md, "⇧⌘← and ⇧⌘→ beside a chip are the browser's").

### The preview

**The preview's marks are made only while a page is drawn for the studio's frame, and never reach a build or a plain visit.** They go around text as a template reads it, and `marksToComments` turns them into comments before the page leaves the server (DECISIONS.md, "The preview marks text, not templates").

**Mark only text people read (`markPlan`): never a date, choice, address, slug, colour or a string with a format or pattern.** Site code compares and parses those, and a mark would change what it finds.

**The studio and the page in its preview speak only through core's `PreviewPageMessage` and `PreviewStudioMessage`, never by reaching into the frame.** A hosted preview is on another origin.

**In the cloud, only a press of Preview starts a copy: read whether it's on with `usePreviewOn`, and while waiting only look (`client.preview()`), never ask to open again.** A copy costs money while it runs, Jeremy said no to starting one by itself, and asking again restarted one that had failed (DECISIONS.md, "The published page stands in while the preview starts").

**A dev server run for a hosted studio (`VESPER_PREVIEW_STUDIO`) has no `/admin` and no dev API, and its pages speak only to that studio's origin.** It's reached over the network, and the dev API writes files with no sign-in (DECISIONS.md, "The hosted preview is a running copy of the site (a trial)").

### GitHub mode

**GitHub mode runs core's services over `GitHubStorage`; never give a screen a GitHub-only path.** Local and GitHub mode then save, check and splice with the same code (DECISIONS.md, "GitHub mode runs core's services in the browser").

**Use bytes from GitHub only once they match their blob SHA.** The cache and the GraphQL batches depend on it, and content must stay byte-exact.

**Keep only the 8-hour access token, in `sessionStorage`; never keep a refresh token in the browser.** `/admin` shares its origin with the site's own scripts (DECISIONS.md, "GitHub mode keeps its token in sessionStorage").

**`fileUrl` is asynchronous: show a site file with `useFileUrl` or `FileImage`.** A private repository's files have no URL a browser can load without the token.

**An upload from a field waits for the entry's publish (`ChangeSet.defer`); the Media screen's doesn't.** Spec §6.8 makes an entry and its image one commit.

**The relay stays one dependency-free file that stores nothing, and checks the site's origin on the way out and back.** Site owners deploy it themselves, and PKCE is what makes a stateless relay safe.

### The cloud

**The studio's half of the cloud lives here, under MIT; anything that holds a secret, stores customer data or runs at the cloud's domain lives in the private `vespercms-cloud` repository, never this one.** Spec §13.3; the API the studio speaks is public by nature (DECISIONS.md, "The split").

**The studio talks to the cloud only through `@vespercms/core`'s protocol and `CloudClient`, and is tested against `scripts/cloud-fake.mjs`.** The fake and the real cloud both pass `runCloudContract`; a behaviour the studio needs goes into the contract first.

**Read a collection's files together (`Promise.all`), never one after another, and let `CloudStorage` gather the reads before it asks its cache.** Only reads that wait together share a request; one by one, 346 events took over a minute to list (DECISIONS.md, "A collection's files are read together, and fetched ahead").

**Evaluate grants with core's `fileAccess` / `changeAccess`, matched on file paths, never entry IDs.** The API and the studio must refuse and hide the same things, and an ID can come from a `slug` field the editor controls.

**Only a site admin changes the site's code through the cloud; everyone else's changes are entries, order files, media and redirects, and they read only what `mayRead` allows.** In `vercel.json` they change only the redirects (`settingsRefusal`). When the studio starts writing another kind of file, `isContent` in `cloud/grants.ts` has to know it, or editors are refused (DECISIONS.md, "Editors change content, and site admins the site's code").

**Publish and hold drafts only through `DraftsStore`, which sends what this studio last showed of each (`seen`); a screen whose list follows other people's saves passes what it first showed.** Words someone saved a moment ago must never go out unread (DECISIONS.md, "A publish carries what its sender last saw").

**A publish names people only through core's `publishChangeSet` (the publisher, then each draft's authors, once each), never with trailers added by hand.** The fake and the real cloud then credit the same people in the same order, at no-reply addresses (DECISIONS.md, "A publish credits every draft's author").

**Keep the DPoP key and its tokens in IndexedDB, never a cloud token in localStorage or sessionStorage, and renew inside the Web Lock.** The key can't be exported, so a copied token is useless; two tabs renewing at once would end the sign-in (DECISIONS.md, "Token renewals run one tab at a time").

**Keep a cloud sign-in in progress in `localStorage` under its state, never `sessionStorage`.** An email sign-in link finishes it in the tab the mail client opens (DECISIONS.md, "A sign-in in progress can finish in any tab").

**Two people's edits to one entry are put together by `reconcile` (core's `mergeValues`), and unsaved changes are kept and put back only with what they began from (`StartedFrom`); never put a kept copy straight over a newer entry.** "Reload this entry" did that, and the other person's draft was lost with no word (DECISIONS.md, "Two people's edits to one entry are merged by field").

**In the entry editor, ask `unsaved()` whether something isn't saved, and save through `save`, which waits its turn; never keep a flag, and never return early because a save is running.** A draft saves itself while people type, and a press of Publish or the words typed meanwhile were lost (DECISIONS.md, "A save waits for the one under way, and what's unsaved is asked of the form").

**Say what a draft would change only with `readChanges` (`review/load.ts`), and answer a review only on its screen (`review/ReviewScreen.tsx`), which publishes what it first showed.** An approver must see everything they let through, address and schedule included, and nothing saved since (DECISIONS.md, "A review shows what would change").

**When drafts join, empty, publish or go, move their reviews and holds with core's `reviewsAfter` and `draftsAfter`.** One that names a draft nobody has can be neither published nor answered (DECISIONS.md, "Reviews and schedules follow their drafts").

**Load the page again only through `refreshKeeping` (`app/refresh.ts`), never by itself, and give a form that can keep its unsaved changes a `keep` in `setLeaveGuard`.** An open studio offers a refresh once it was updated, and nobody may lose words to it (DECISIONS.md, "An open studio notices it was updated").

**Say where the editor is, and read who else is here, only through `LivePeople` (`cloud/live.ts`) and `cloud/people.tsx`, and never make anything wait for it.** It only adds: without the live connection the studio works as before, asking once a minute (DECISIONS.md, "Who's here comes over one live connection").

**Who's here is text beside a picture, outside every label, and only someone arriving is announced.** A field's name must not change as others move about, and a word at every move would drown the editor (spec §10.4).

**A cloud draft passes the same checks as a save; the publish gate applies to Publish, never to a draft.** The one thing a draft may lack is what the schemas ask for: it's then marked `unfinished`, and is never published, scheduled or sent for review (DECISIONS.md, "A draft can be unfinished").

**Whether a change gives someone more access is core's `givesMore`, and what does is only asked for from the studio, never made there: it waits for Vesper's window (`useConfirming`).** A studio runs its site's own code, which could otherwise make anyone an admin (DECISIONS.md, "What gives access is confirmed in Vesper's window").

**Never put a field for a key, a deploy hook or any other secret in the studio: open Vesper's page for it with `WindowButton` (`admin/parts.tsx`), and send new addresses through `useConfirming`.** A site's own code could read what's typed in the studio (DECISIONS.md, "Keys and addresses are set in Vesper's window").

**Admin says pages "read the same" after an update's check, never that they are the same.** Only their words are compared (DECISIONS.md, "An update is tried on a copy, and publishes itself only when every page reads the same").

**Say and read someone's access with core's `describeAccess` and `readAccess`.** The studio's list, the cloud's window and the API must mean the same by it.

### Forms

**Draw a form only with core's `formHtml`, and read a post only with `readSubmission` and `routeSubmission`.** `<Form>`, the cloud's page after a failed post, the fake cloud, the dev API and the script must agree on markup and on what they refuse (DECISIONS.md, "A form is drawn by core's `formHtml`…").

**A field that names a form is `fields.form()`, or `form()` from `vespercms/markdoc` in a Markdoc body, never a list of names typed into a schema.** The manifest offers the site's forms by title and refuses one that's gone, which would fail the build (DECISIONS.md, "An editor puts a form on a page by choosing it from the site's forms").

**Read and write a form made in the studio with core's `FormService` and `forms/file.ts`, and never change a saved question's `name`.** Its answers, routing rules and confirmation are stored under it (DECISIONS.md, "A form made in the studio is a file in the site's repository").

**Whatever shows a submission shows `droppedAnswers` too, marked "No longer asked".** Site admins remove questions in the builder, and the answers already given must not vanish with them (DECISIONS.md, "The Forms screen").

**A form the site no longer has is core's `removedForm`, listed while it holds submissions.** People's answers must never be kept where nobody can read or delete them (DECISIONS.md, "A form that's gone leaves its submissions in reach").

**Read and change submissions in the studio only through `SubmissionsStore` (`cloud/submissions.ts`), and tell one with core's `forms/inbox.ts`; read a list only while it shows.** Each reading is on the site's record, and the dashboard, the API and the studio must say the same of a submission (DECISIONS.md, "Submissions in the studio").

**Someone who only handles forms has `Member.role` `'forms'`: check `formsOnly` before the studio asks the cloud for anything but forms.** The API refuses them the rest, pages and drafts included.

**Only a site's admins change a form's file: `fileAccess` says so in core, and `buildsForms` decides who builds and `seesForms` whether the Forms screen is there.** What a site asks the public is its admins' decision (DECISIONS.md, "Site admins build forms").

**A confirmation's message repeats back only what `mergeConfirmation` fills: fields `safeToEcho` says are safe. The one way to send more is the form's `copy` setting, which an admin turns on, and which goes out with no working link.** D20, amended; a template can't be made to send a stranger the sender's words (DECISIONS.md, "A confirmation can carry a copy of the answers").

**Read a post with files with `receiveForm`, which counts bytes as they stream and takes a file's type from its own bytes; never trust its name, its `Content-Type` or the post's length.** All three are the sender's claims (DECISIONS.md, "People can send files with a form").

**A file someone sent is served only as an attachment, through a link that lasts `FILE_LINK_MS`, and its name is only ever text.** Anything else would run a stranger's file on Vesper's own address.

**Whether a question shows is `conditionMet`'s answer, on the page and in `readSubmission` alike, and a question that doesn't show is never kept.** The page can be wrong or have no script; the cloud decides.

**`<Form>`'s script adds errors and changes the summary only on submit.** A redraw as a field is left moved Send under a click, and the click missed (DECISIONS.md, "<Form>'s script redraws nothing as a field is left").

**Send a browser back from a post only with `sentAddress`, to an origin the site registered.** The endpoint must never redirect elsewhere.

### Vesper's own site and agent instructions

**The docs menu is the `docs` collection's tree: order and move docs with `_order.yaml` or the studio, never a hand-written list.** Moves then write their redirects, and `llms.txt` follows the same order (DECISIONS.md, "vespercms.com is a plain Astro site edited with Vesper").

**The docs describe only what is built today.** They are the product's promise; check a claim against the code, not the spec, which also holds plans.

**vespercms.com's schemas use no unions but `z.discriminatedUnion` of objects.** Every field then gets a real control in the studio instead of raw YAML; a discriminated union of objects is blocks (DECISIONS.md, "Blocks are a discriminated union of objects").

**Give vespercms.com a colour only as a `light-dark()` pair, never under a `prefers-color-scheme` query.** The theme toggle sets `color-scheme` on the root, which switches the pairs, and a media query never sees it (DECISIONS.md, "The home page has a drawn hero, studio screenshots, icons and a theme toggle").

**Retake the home page's studio screenshots with `npm run screens`, never by hand or one theme at a time.** They're taken from the playground's studio in both themes, so they match each other and can follow the studio as it changes.

**A figure on vespercms.com names its source, and what's paid or not open yet is said where it's offered.** The site compares Vesper with others, and a claim nobody can check costs more trust than it wins (DECISIONS.md, "The marketing site says what Vesper solves, by audience, and its pages are built from blocks").

**The agent guide (`agentGuide`) is built only from the manifest and stays deterministic: no dates, no environment.** `vesper agents --check` compares bytes, and CI runs it on `apps/site/AGENTS.md` (DECISIONS.md, "`vesper agents` writes agent instructions from the manifest").

### The open demo

**The demo runs the studio's own code, unchanged, and core's functions in place of the cloud (`apps/demo/app/client.ts`); never give the studio a path for the demo alone.** What a visitor tries is then what they'd get (DECISIONS.md, "The open demo is the studio in the visitor's own browser").

**Nothing in the demo may send what a visitor types or uploads anywhere: its pages' policy refuses every address but its own, and no server stands behind that one.** It's promised on the page, and a stranger's words or pictures must never be ours to keep.

**A new request to the cloud, studio option or screen fails the demo's checks until someone decides what the demo does with it: answer it in `DemoClient`, or list it as switched off (`client.test.ts`, `NotHere` in `studio.tsx`, `SCREENS` in `demo.spec.ts`).** The demo then can't fall behind the studio unnoticed (DECISIONS.md, "The demo keeps up with the studio by itself").

**A studio feature that only shows with the right content or field gets some on the made-up site (`apps/demo/src`), or a line in its pull request saying why not.** No check can tell that a visitor never comes across it.

**The demo's event dates are written for `WRITTEN` and moved on by whole weeks (`app/dates.ts`); never make them relative to today in the content.** The studio then shows ordinary files.

## Accessibility is an acceptance criterion

**WCAG 2.1 AA is the floor for the studio, the dashboard and every component shipped onto customer sites. Meet 2.2 AA where it's cheap (D11).** Agencies sell to colleges and public bodies.

**Every new screen passes an automated axe check through Playwright, and the PR notes a manual keyboard pass.** Automated checks find many problems, not all.

**Vesper reports accessibility. It never claims compliance and never ships an overlay (D19).** Checks find many problems, not all, and overlays make sites worse.

## Interface budget (spec §10.4)

Treat these like lint rules. Breaking one needs a dated note in `DECISIONS.md`.

- At most one primary (accent-filled) button per screen.
- At most two levels of navigation visible at once.
- No colored status badges. Status is text. The one exception is the state's first word on its pill, `StatusPill`: Live green, Scheduled violet, Not published and Unpublished neutral, with the rest of the status plain text (DECISIONS.md, "Status words have colour").
- No icon-only buttons except close, overflow ("…"), drag handles, the outline's expand toggle and the body editor's formatting tools (DECISIONS.md, 2026-10-18), all with accessible names; the formatting tools also show a tooltip. The plus beside a relation field is one too, with a tooltip (DECISIONS.md, "A linked item opens beside its entry"). Phase 4.5 adds the menu half of the split Publish ▾ button (DECISIONS.md, "Where scheduling lives in the studio"). The panes' collapse button is one too, with a tooltip (DECISIONS.md, "The studio is panes, full width"). So is the way back on a phone, an arrow (DECISIONS.md, "On a phone, the site's menus stay on one line, and the editor's bar is the line below"). So is the user menu's button, the person's picture and a chevron, named by their name (DECISIONS.md, "The user menu's button is the person's picture"), and the "x" that removes one of a question's choices (DECISIONS.md, "The Forms screen"). Everywhere else an icon sits beside its words, and icons come only from the kit's `Icon` (Lucide).
- At most five color tokens beyond neutrals on any screen: accent, accent-subtle, danger, focus, plus optional warning. Status pills add the live and scheduled hues and their fills, and nothing else uses them.
- No tabs inside the editor but Content, Details and the collection's own (DECISIONS.md, "The entry editor has tabs"). A form's are Submissions, Questions, Emails and Details.
- Body text 15–16px, line-height ≥ 1.5, two font weights.
- Spacing only from the token scale. Hairline borders only.
- Type sizes and radii only from the tokens: `text-title`, `text-heading-1`–`3`, `text-body`, `text-label`, `text-small`, `text-caption`; `rounded-sm`, `-md`, `-lg`, `-full` (DECISIONS.md, "One type scale replaces Tailwind's sizes").
- Shadows only on overlays (`shadow-overlay`), plus four named glows in their named places: `glow-accent` (the primary button), `glow-selected` (the current item in a menu or a choice list; a pane's current row is a flat fill), `glow-focus` (outside the focus ring) and `glass-edge` (DECISIONS.md, 2026-10-18).
- Glass only on what floats (the top bar, a pane's header, menus, popovers, drawers, dialogs, the scrim), at least 88% fill, with solid fallbacks. Among panes, each pane scrolls beneath the top bar and its own header (DECISIONS.md, "Panes scroll beneath glass").

**If a new feature has no obvious quiet place in the interface, stop and propose one instead of adding a panel.** Every feature PR states where it lives in the UI and what it hides behind.

## Conventions

**TypeScript strict everywhere, Zod 4.** Same baseline as Taproot.

**Add no dependency without a one-line justification in the PR or commit message. Prefer platform APIs.** Every dependency is attack surface and upgrade cost.

**Small commits, one concern each, with conventional commit messages.** They are easier to review and to revert.

**Publish to npm only through the Release workflow, from a version commit made with `npm run changeset -- version`; never `npm publish` by hand.** A release is then always a reviewed commit, and npm trusts the workflow rather than a token (DECISIONS.md, "Vesper publishes as `vespercms` and `@vespercms/*`").

**Never commit secrets. Use `.dev.vars` locally and Wrangler secrets in production.** The repo will go public.

**Every user-facing string is plain language: "publish," "draft," "history," never "commit," "branch" or "SHA."** Editors aren't developers.

**Comments explain why, not what.** A comment earns its place by recording a constraint or a rejected alternative.

## Definition of done for a phase

- `npm run dev` brings up the playground and anything the phase touches, with seed or fixture data.
- Typecheck, lint and unit tests pass. New behavior has tests.
- The Windows tests pass on GitHub: CI runs them only weekly, so run `gh workflow run windows.yml` (DECISIONS.md, "CI skips prose, and the Windows tests run weekly").
- axe (via Playwright) passes on every new screen, and a manual keyboard pass is noted.
- Each package has a README. Anything deployable has deployment notes.
- `DECISIONS.md` and `CLAUDE.md` are updated.
