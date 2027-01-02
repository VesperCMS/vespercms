# PLAN.md

The working plan: where each phase stands, the design of the next phase, and the roadmap. Scope and decisions come from `vesper-spec.md`. This file records how we intend to build them, and it changes as phases land. Reasons for choices live in `DECISIONS.md`.

## To do (2026-10-30)

The short list, in order. Tick or remove an item as it lands; the history stays in the sections below. On 2026-10-30 every branch with work of its own was on GitHub: this repository's open PRs, and the two real-world copies' branches in `jeremybise/vesper-netlify-test` and `jeremybise/vesper-sftp-test`.

**Land what's open**
- [x] Merge #6, the Scheduled publishing docs page and this list (2026-10-30).
- [x] Merge #8: gaps 15, 16 and 18 (Discard changes…, the lit Link tool, rows that point) (2026-10-30).
- [x] Fix #9's e2e failure and its conflict with #6 (2026-10-30). The site helpers' parity test (`e2e/studio/pages.spec.ts`, `astro dev` against the static build) failed because the build now leaves the playground's one draft, `blog/notes-from-the-field`, out and dev keeps it; it now sets drafts aside as it does scheduled events, and checks dev has them and the build doesn't. In `getting-started/first-edit.mdoc`, #9's sentence on what a build's `vesper:content` leaves out stays, with #6's link to the scheduling page.
- [x] Merge #9: gap 17, unpublishing through `draft: true` (merged as `e893ab3`).
- [x] Merge the washcofair.com round (#10, 2026-11-09).
- [x] A `next` prerelease with #8, #9 and the washcofair round: `0.1.0-next.2`, published 2026-11-10 (Release run 42817286392, its second attempt). The runs of 2026-11-09 failed at npm's provenance check, which compares `repository.url` with the repository, case included, now that it's public; #12 spells it `VesperCMS/vespercms`. The first attempt on 2026-11-10 failed a unit test that didn't wait for the page tree's rows, fixed in #13.
- [x] Move thosegeeks.com and washcofair.com to `0.1.0-next.2`, using its features (2026-11-10, both pushed to their `main`). What each took, and Jeremy's calls on setting them up, are under "Dogfooding thosegeeks.com" and "Dogfooding washcofair.com", below.
- [ ] Ship `CHANGELOG.md` in the packages (thosegeeks gap 19): in #13, out with the next prerelease.

**Starlight (Jeremy, 2026-12-30)**
- [x] A stock Starlight site works without configuration: its pages list, open, save and preview (`DECISIONS.md`, "Starlight's docs are edited like any `glob()` collection").
- [x] Controls for the settings that showed as YAML, with the rarely used ones on Details, and a folder for a new page (`DECISIONS.md`, "A field with several kinds of answer is a choice" and "A new entry can go in a folder that's there"). A sidebar group whose items are listed by hand in `astro.config.mjs` still needs its line there.
- [x] Asides (`:::tip`) are blocks (`DECISIONS.md`, "Starlight's asides are one block with a kind").
- [ ] Jeremy's calls: a page on vespercms.com that shows it; Starlight's components as blocks; and click-to-edit, which marks nothing because Starlight reads `astro:content`.

**What else Astro does (Jeremy, 2026-12-30)**
- [x] Five faults found on small test sites: page transitions, content configs with `astro:env` or aliases, search with `output: 'server'`, Cloudflare's adapter (preview marks and crops), and focal points under a content security policy. Crops still don't show in `astro dev`, or on pages drawn on request, with Cloudflare's adapter.
- [ ] Jeremy's calls, each needing a design: sites in several languages, content that can't be edited (TOML, CSV, other loaders, pages in `src/pages`), task lists and footnotes, and the field types still shown as YAML.

**Linked items in panes (prototype, 2026-12-29)**
- [ ] Jeremy tries it, then decides: keep it, change it or drop it. On `claude/project-thread-jh3m51`; how it works is in `DECISIONS.md` ("A linked item opens beside its entry").
- [ ] If kept: whether the browser's Back button should close the pane first, a per-field switch to turn adding off, and a docs page.

**The interface review (2026-12-29)**
- [x] Jeremy's first six: what list rows say, unpublished edits, one button for a new linked item, lists on a phone and plainer words, here (`DECISIONS.md`, "A list row says what tells entries apart" and "A new linked item has one button"), and wcpl.net's event form order there.
- [ ] After the next prerelease: wcpl.net's `listDate`, from its `src/lib/next-date.ts`.
- [x] The review's other eight ideas, approved by Jeremy and built 2026-12-30: a start page, Insert descriptions, unfinished drafts, search across everything, "View it" after a publish, groups in the sidebar, newest media first, and a studio button in the dashboard.

**History and restore (Jeremy, 2026-12-30)**
- [x] The studio's half, in every mode: an entry's history, restoring a version, deleted entries, and the same for forms made in the studio.
- [ ] The cloud's half, in vespercms-cloud: its API answers `/history` and `/removed`. The hosted studio shows History once both are deployed.

**Branding (Jeremy, 2026-12-30)**
- [x] The studio's half: colors from one brand color, the picture, the top bar (`DECISIONS.md`, "A studio can wear its organization's brand").
- [x] The cloud's half, in vespercms-cloud: the Branding page, and serving it. Live since 2026-12-30, and in the docs (Publishing, "Make the studio your organization's own").
- [ ] Which part of it is paid: with pricing, Jeremy's call.

**Site settings in the studio (Jeremy, 2026-12-30)**
- [x] Admin, with People, and Vesper's window for what gives access: the studio's half here, the cloud's in vespercms-cloud (`DECISIONS.md`, "Admin is in the studio" and "What gives access is confirmed in Vesper's window"). On production since 2026-12-30.
- [x] Branding, scheduled publishing, addresses, email and spam keys, and the repository, with Admin's list of its parts (`DECISIONS.md`, "Keys and addresses are set in Vesper's window"). On production since 2026-12-30.
- [x] What only the dashboard did for forms: pausing one, how long submissions are kept, and the longer email rules (`DECISIONS.md`, "A form is paused, and its storage set, from its menu"). On production since 2026-12-30.
- [x] A home for the last two things only the dashboard had: testing a form's rules, and recent scheduled changes (`DECISIONS.md`, "What was left in the dashboard has a place in the studio"). On production since 2026-12-30.
- [x] The dashboard's pages are gone, and their links lead to the studio. It keeps signing in, the list of sites, adding one, and a plain setup page per site. On production since 2026-12-30.
- [x] The docs.

**Updating sites from Vesper (Jeremy, 2026-12-30, from a clickable design)**
- [x] Admin → Updates: the site's version, what's new, and the command that updates it. The cloud's half, with the releases and who each is offered to, is in vespercms-cloud.
- [ ] The Update button, for Jeremy's own sites first: a private copy is built before and after, its pages compared, the update published, and the old version put back when the host refuses it.
- [ ] Offering a release in stages before outside customers have it.
- [ ] Updates that install themselves, off unless an admin turns them on.

**Finish Phase 4.5**
- [ ] The free tier's real-world check ("Tests, mapped to Done when", 2). `jeremybise/vesper-github-test` is the playground on Cloudflare Pages from Phase 3, older than scheduling, with GitHub Actions off. Bring it up to `main` without the playground's `VESPER_BUILD_TIME` line, sign in in GitHub mode rather than the cloud (whose trigger would fire at the exact time instead), turn Actions on, and run `vesper deploy init --target hook --rebuild-every 15 --url https://vesper-github-test.pages.dev` (the playground has no `site`, and a scheduled run reads the live `schedule.json`). Jeremy adds a Pages deploy hook as the `VESPER_BUILD_HOOK` secret. A post scheduled in the studio must be live after the first run past its time.
- [ ] Then mark Phase 4.5 done here and in `CLAUDE.md`.

**Dogfooding thosegeeks.com**
- [ ] Gap 14 (in "Dogfooding thosegeeks.com", below): the Hostinger copy's studio, "Playground on SFTP", often says "Vesper couldn't reach GitHub" while its Netlify twin doesn't. The API logs GitHub's answer as `site.github` since its redeploy on 2026-10-29 (`vesper-cloud` at `77cf8f9`): bring the error up a few times, then read Workers Logs for GitHub's status.
- [ ] Gap 12 in Safari on a Mac: the Schedule dialog's empty "Comes down" should stay blank until it's used. Checked only in Chromium.
- [ ] Before choosing more studio or cloud work, bring any new items from thosegeeks-vesper's `docs/vesper-gaps.md` across and put them to Jeremy.
- [ ] wcpl.net's gaps ("Dogfooding wcpl.net", below): 1, 7 and 10 fixed, 3, 4, 11 and 12 built, 8 documented (2026-12-11 to 22), in PR #19; 2, 5 and 6 deferred at Jeremy's word (2026-12-22), each still his call.

**Editing together (Jeremy, 2026-12-29)**
- [x] Two people's edits to one entry are merged by field (#32), on production since 2026-12-29.
- [x] Who's here: built here and in vespercms-cloud (2026-12-29; DECISIONS.md, "Who's here comes over one live connection"). It reaches editors once both are merged and the API is deployed.
- [ ] Typing together in one paragraph waits until a client asks (Jeremy).

**Loose ends**
- [ ] In the cloud, Publish (or Schedule…) pressed while a draft is saving does nothing, with no word ("Phase 4.5: progress", step 5). Have Publish wait for the save in flight, then save what's left.
- [ ] Workers, never run for real (gap 6): a Workers Builds build, `vesper deploy init --target workers` with a real token, a Workers Builds deploy hook.
- [ ] GitHub mode on real GitHub (gap 10): Try again after installing the app, without a new sign-in; and what a public repository without the app shows.
- [ ] `vesper-cloud` still imports `@vesper/core` and `@vesper/admin`; rename them to `@vespercms/*` when it next moves its submodule.
- [ ] Screen reader passes, from 2.6 on, before launch (Jeremy's call).

**Phase 6a, Forms without uploads (pulled ahead of Phase 5, Jeremy's call of 2026-11-15)**
- [x] Record the reorder: CLAUDE.md, DECISIONS.md ("Phase 6a is pulled ahead of Phase 5, for wcpl.net") and spec §11 (2026-11-15).
- [x] The design, "Phase 6: Forms (design)", below, and the cloud's half in `vesper-cloud`'s PLAN.md (2026-11-15).
- [x] Calls 2, 3 and 5, Jeremy's own way: each site's own Resend and Akismet keys, and D20 amended (2026-11-15).
- [x] Jeremy confirmed the other nine calls as recommended (2026-11-15).
- [x] Build this repository's half on `claude/forms-6a` (2026-11-15), then the cloud's (2026-11-15, in `vesper-cloud`). See "Phase 6a: progress".
- [x] Jeremy's OK (2026-11-15) for the cloud's new bindings, pushing both branches, and the staging deploy: done that day. Staging is migrated and deployed; `SECRETS_KEY` isn't set there yet.
- [x] The PRs: #14 here, merged 2026-11-15 after #13, and VesperCMS/vespercms-cloud#3.
- [x] Staging's check dropped (Jeremy, 2026-11-15: "just go live", as no site runs on the cloud yet). He saw the form, the API, routing, a confirmation and the inbox work by hand against the real API and app locally first. The cloud went to production that day, at `3ad9a2d`.
- [x] Release `0.1.0-next.3`: published under `next` on 2026-11-16 from #15, by the Release workflow (run 43777676884), with provenance. wcpl.net launches on it.

**Cloud-first: the hosted studio (Jeremy, 2026-12-10)**
- [x] Pros and cons put to Jeremy; he chose to go cloud-first and amend D14 (DECISIONS.md, "Vesper goes cloud-first, and D14 is amended").
- [x] Step 1: the design, "Phase 4.6: The hosted studio (design)", below. Jeremy answered its six calls on 2026-12-10 (DECISIONS.md, "Phase 4.6's calls").
- [x] The studios' domain is `vespersite.net` (Jeremy, 2026-12-10; call 1).
- [ ] Step 2: build the hosted studio, and drop the environment variables the cloud can hold. **Live on production 2026-12-11** (PR #17 here, vespercms-cloud PR #5; Jeremy signed in and checked it).
  - [x] Every build publishes the studio's inputs under `_vesper/`; the hosted build and page ship in `@vespercms/admin` and core; the cloud serves each site's studio on its own origin, with GitHub mode through Vesper's app (vespercms-cloud PR #5).
  - [x] GitHub mode's and the cloud's end-to-end tests run in a stand-in for the hosted studio.
  - [x] The build has no `/admin` (DECISIONS.md, "The build has no `/admin`, and the old options warn").
  - [x] Deployed to production with Jeremy's OK (2026-12-11), without a staging check ("nobody is actually using this"): migration 0006, `*.vespersite.net` routed to the API Worker over a proxied wildcard record. Each site's studio address is made the first time the dashboard shows it.
  - [x] The docs describe the hosted studio (2026-12-11).
  - [ ] vespercms-cloud's `studio` e2e builds the playground's `/admin`, which builds no longer have: move it to the hosted studio before its submodule passes 625318f.
  - [ ] Turning on Sign in with GitHub is the operator's `studio-github` for now; a switch in the dashboard (or the studio's own settings) comes with step 3.
  - [ ] Retire `templates/oauth-relay` and `githubSettings` once no site uses them.
- [x] Release `0.1.0-next.4`, the first with the hosted studio (2026-12-27).
- [ ] Release `0.1.0-next.5`, with pictures shown in body text (#23), and put every site on it with a Netlify preview (Jeremy, 2026-12-27): wcpl.net, washcofair.com, thosegeeks.com, xcdllc.com and willowtreepartners.com.
- [x] Release `0.1.0-next.6`, with several photos added at once (#25), long lists that open faster (#26) and the hosted preview's trial (#27), and put the wcpl.net demo on it (Jeremy, 2026-12-29).
- [x] Release `0.1.0-next.7`, with the form builder, submissions in the studio, two people editing one entry, and menus that never cover their button, and put the sites already on Vesper on it (Jeremy, 2026-12-29). Done 2026-12-29: npm, the hosted studio, and wcpl.net's demo, washcofair and thosegeeks.
- [ ] Release `0.1.0-next.9`, with conditional questions, answer checks, files, a form's Emails tab and copies of answers (#45), the bug and security fixes (#44, #46) and lists that tell entries apart (#48), and put the wcpl.net demo on it (Jeremy, 2026-12-29). `0.1.0-next.8` was versioned but never published: #48 landed first.
- [ ] Release `0.1.0-next.10`: the interface review's other eight ideas (#50), with `group` and `inside` in `vesper.config.ts`. Jeremy's OK 2026-12-30.
- [ ] Release `0.1.0-next.11`: the build's accessibility check as a setting, off by default (#57), with the studio's branding, pictures in blocks, account menu and fixes merged since `next.10`, and put the wcpl.net demo on it (Jeremy, 2026-12-30).
- [x] Release `0.1.0-next.12`: version history, the SEO tab, people and settings in the studio, the published page while a preview starts, and the fixes merged since `next.11`, with a block's settings keeping text that can't be read (Jeremy, 2026-12-30).
- [x] Release `0.1.0-next.13`: Starlight's docs, translations and asides, fields with several kinds of answer, a folder for a new entry, blocks inserted in lists, and the five Astro setups (Jeremy, 2026-12-30).
- [x] Release `0.1.0-next.14`: a searchable dropdown for a tag that names an entry (#88), links, references and redirects that follow a changed address (#84, #86), and which Vesper a site is built with (#85) (Jeremy, 2027-01-01).
- [ ] Release `0.1.0-next.15`: links to entries inside text, and lists of short texts as lines (#91), and linked items as rows (#90) (Jeremy, 2027-01-01).
- [ ] Client sites on it, ahead of step 3 (Jeremy, 2026-12-27): xcdllc.com, then willowtreepartners.com, both Astro 7 with Keystatic. Copies of both built with no schema change and the same HTML.
- [ ] Step 3: self-serve sign-up and onboarding (sign up, connect GitHub, pick a repository, open the studio).
- [x] Step 4: back to forms, 6b (uploads), in the hosted studio and `astro dev`'s `/admin`. Built 2026-12-29, ahead of step 3 at Jeremy's request, with conditional questions, checks on answers, a form's Emails tab and copies of answers in the confirmation ("Phase 6b: outcome"). Its files need the cloud deployed with its `UPLOADS` bucket, then a release for `<Form>`.
- [ ] Forms for editors (Jeremy, 2026-12-29), in this order: an editor inserts a form from the studio (built, 2026-12-29); a visual form builder on a Forms screen for site admins, whose forms are files in the site's repository (built, 2026-12-29; DECISIONS.md, "The Forms screen"); then submissions in the studio, for people who only handle forms too (built, 2026-12-29; DECISIONS.md, "Submissions in the studio"). A site gets the first two with the next release, and the hosted studio when the cloud is deployed.
- [ ] Proposed by Jeremy, to see first (2026-12-10): site settings (people, forms, keys, the domain) move into the studio for its admins, and app.vespercms.com shrinks to sign-in, the list of sites and billing.

**Click-to-edit (Jeremy, 2026-12-22)**
- [x] The first slice, in local mode: "Phase 7, first slice", below.
- [ ] Its next steps, listed there, are Jeremy's calls. Self-serve sign-up is paused meanwhile.

**Next phase**
- [ ] Phase 5, Billing and ops. Before it starts, Jeremy decides spec §13.4: the final prices, from the cloud's measured cost (the addendum's numbers are placeholders). Bring him options; never pick.

## Phase status

| Phase | Status |
|---|---|
| 0 Scaffold | Done (2026-10-17). CI green on GitHub (run 39054499051). |
| 1 Core | Done (2026-10-17). CI green on GitHub (run 39060134100). See "Phase 1: outcome" below. |
| 2 Integration and local mode | Done (2026-10-17). CI green on GitHub (run 39072815810). See "Phase 2: outcome" below. |
| 2.5 Markdoc tags and MDX components | Done (2026-10-17). CI green on GitHub (run 39085788652). See "Phase 2.5: outcome" below. |
| 2.6 URLs, hierarchy and redirects | Done (2026-10-18). CI green on GitHub (run 39134480284). See "Phase 2.6: outcome" below. |
| 2.7 Focal points, crops and `<Img>` | Done (2026-10-18). CI green on GitHub (run 39141980527). See "Phase 2.7: outcome" below. |
| 2.8 Accessibility checks, studio and build | Done (2026-10-18). CI green on GitHub (run 39152989394). See "Phase 2.8: outcome" below. |
| Studio design pass | Done (2026-10-18), ahead of 2.9. CI green on GitHub (run 39169607328). See "Studio design pass: outcome" below. |
| 2.9 Site search | Done (2026-10-19). CI green on GitHub (run 39264241554); Jeremy's screen reader pass is open. See "Phase 2.9: outcome" below. |
| 3 GitHub mode | Done (2026-10-19). CI green on GitHub (run 39287685831), and the real-world check passed on GitHub and Cloudflare Pages; Jeremy's screen reader pass is open. See "Phase 3: outcome" below. |
| 4 Cloud foundation | Done (2026-10-26). Steps 1 to 12 built 2026-10-20: this repository's half (CI green on GitHub, run 39438657706) and the cloud's in `vesper-cloud`, on production at app.vespercms.com and api.vespercms.com. The GitHub App, VesperCMS, went live 2026-10-21, and the real-world check passed that day on `vesper-github-test` and vespercms.com. A publish credits every draft's author (Jeremy's call b), both halves on production since 2026-10-22. The studio against the real API under `wrangler dev`, step 12's last piece, passed 2026-10-26 in `vesper-cloud` (CI green on GitHub, run 40358823912). Screen reader passes wait until before launch. See "Phase 4: progress" and "Phase 4: Cloud foundation (design)" below. |
| vespercms.com and the docs | Live 2026-10-21, ahead of Phase 9 at Jeremy's request; CI green on GitHub (run 39636024765). See "vespercms.com and the docs" below. |
| 4.5 Scheduled publish and unpublish | In progress, started 2026-10-26 at Jeremy's request, once Phase 4 met its criteria. Designed 2026-10-21, and Jeremy confirmed its calls that day. See "Phase 4.5: progress" and "Phase 4.5: Scheduled publish and unpublish (design)" below. |
| 6 Forms | 6b built 2026-12-29 ("Phase 6b: outcome"). 6a started 2026-11-15, pulled ahead of Phase 5 at Jeremy's request for wcpl.net, with Phase 4.5's free-tier check still open. Designed and its calls confirmed the same day. See "Phase 6: Forms (design)" below. |
| 5 onward | Roadmap below |

## To do next

Phase 4.5's last check: the free tier's real-world check (design, "Tests, mapped to Done when", 2), `vesper-github-test` with the `hook` template every 15 minutes, where a post scheduled in GitHub mode should appear at the first run after its time. The docs page was written 2026-10-29: "Scheduled publishing" in the docs' "On your site" section, with `vesper deploy init` in the command reference. Step 7's real-world check passed 2026-10-29: a scheduled event went live 30 seconds after its time on Netlify and 55 seconds after it on an SFTP host (Hostinger), against the bar of 2 minutes, and an event that came down left the SFTP server. It found one bug, fixed the same day: the `sftp` template refused a server that offers a host certificate. Steps 4 (`vesper deploy init`), 5 (the schedule in the protocol, the fake and the studio) and 6 (the cloud's half, in `vesper-cloud`, on production since 2026-10-27) were built 2026-10-26, and its one open call (what an unreadable `schedule.json` does) was decided and built 2026-10-27: the scheduled run fails without building. See "Phase 4.5: progress", below. Duplicate and copy links (dogfooding step 2) were built 2026-10-26, before it, and tables (step 3) the same day beside it, in their own worktree: see "Step 3: outcome".

Before that, nothing was queued. The last item, the pane beside the collections when nothing is chosen (queued by Jeremy on 2026-10-26), was built that day: see "Studio panes and tabs (outcome)", below. Jeremy's round of editor changes (queued 2026-10-27) was built that day: see "Editor round, 2026-10-27 (outcome)", below.

Blocks (proposed, decided and built 2026-10-26): "Blocks: lists of different kinds (design)", below, with its outcome. On `main`, CI green on GitHub (run 40334882211).

**Before choosing the next studio or cloud work, put any open items in "Dogfooding thosegeeks.com", below, to Jeremy.** Its first nine gaps were decided and built 2026-10-28, but the importer (Phase 9), and the packages are on npm as `vespercms@next`. The tenth (GitHub mode's message when the app isn't installed) was built 2026-10-28. The three Jeremy raised 2026-10-29 were built and deployed the same day, the studio's two in `vespercms@0.1.0-next.1` and the cloud's in the app. Of five more the same day (14 to 18), four are built and one is open: why the cloud fails so often for the Hostinger site (14), which the API now logs. Jeremy asked that new gaps come up whenever this work resumes.

**Phase 6a (2026-11-15):** forms, ahead of Phase 5, for wcpl.net. The design is below, and nothing is built until Jeremy has answered its calls.

## Phase 7, first slice: click-to-edit in local mode

Started 2026-12-22 at Jeremy's request, ahead of its phase, to test the hard part (knowing which text is which field) before deciding where a hosted preview would run. Self-serve sign-up waits for it.

**Built:** in `astro dev`, wide (72rem and up), an entry's bar has a Preview button. It folds the lists and shows the site's page beside the form, drawn 1,200 pixels wide and scaled to fit, or as a phone.
- A click on a field's text or picture opens that field, inside closed list items and other tabs too. A paragraph of the body puts the cursor in that paragraph. Text from another entry opens that entry, and the page stays.
- Plain text shows on the page as it's typed. Everything else (the body, Markdown, pictures, dates) shows once it's saved, when the page is drawn again.
- By keyboard, each place on the page has its own Edit button. With "Click to edit" off, the page works as it does for a visitor; so does a Ctrl- or ⌘-click.
- Tests: unit tests for the marks, what's marked and finding a paragraph; `e2e/studio/preview.spec.ts`, axe included.

**Limits known:**
- Only pages that read through `vesper:content` can be clicked, not `astro:content`.
- Text built from several fields, cut short or changed by a template can be clicked at best, and waits for the save.
- Dates, choices and pictures with no alt text can't be clicked.
- A template that compares a text field with a fixed value sees the marks in the preview.
- Pages rendered outside Node (Astro's Cloudflare adapter in dev) show, but probably can't be clicked: not tried.

**Next, each Jeremy's call:**
- [x] Try it on a real site in `astro dev`: wcpl.net, on a copy (2026-12-27). No template changed, and 111 pages drew the same in the preview as on the site. Of the main text on 14 sample pages, 97% opened a field, and 93% opened the entry that holds it. Recurring events had 29%, since most of their text is dates. A key took about 15 ms. Three bugs found and fixed: clicks in a Markdoc body, text ending in punctuation, and the studio reloading when custom widgets first load.
- [ ] Whether a click on a date or on opening hours opens its schedule or branch. On /hours/ only 42% of the text opened the entry that holds it, because the `hours` tag draws branches and a click there opens the page's body.
- [ ] Where a hosted preview runs: a container the cloud starts (which amends D9 and D17), or a second deployment on the customer's host (spec §6.11). Jeremy asked for a trial in a container on vespercms.com alone (2026-12-29): "The hosted preview, a trial", below. The call waits for what it measures.
- [ ] A way to turn marking off for one field, and one to name what can't be marked, if real sites need them.
- [x] The docs, at Jeremy's request (2027-01-02): `docs/content/preview`, which calls the hosted one a trial.

## The hosted preview, a trial

Built 2026-12-29 at Jeremy's request, for vespercms.com alone, and on wcpl.net too since the same day at his request. On production since 2026-12-29. Decisions in DECISIONS.md ("The hosted preview is a running copy of the site (a trial)") and in vespercms-cloud's; the cloud's half and how to deploy it are in its PLAN.md.

**Built here:** `openPreview` and `preview` in the protocol and `CloudClient`; `VESPER_PREVIEW_STUDIO` in the integration; the preview pane over a copy on another origin, with words for starting, stopped and failed; the fake cloud's preview, and `e2e/cloud/preview.spec.ts` with axe.

**Quicker to see, 2026-12-30:** the published page stands in while the copy starts (DECISIONS.md, "The published page stands in while the preview starts"). What the cloud does to start sooner is in its PLAN.md.

**What to learn from it:**
- [x] How long Preview takes to open on Cloudflare. After the first time, wcpl.net took 20 seconds (2026-12-29), 13 of them Astro's own start; only files changed since the kept disk are fetched (vespercms-cloud's PR 11). The first time took 48 seconds for vespercms.com, 34 of it installing, and 76 for wcpl.net, 37 of it fetching its files. On a development machine, with the real hosted studio and API and vespercms.com in a real container of 1 vCPU and 3 GiB: 21 seconds the first time (packages installed) and 7 after.
- [x] What an hour of previewing costs. By Cloudflare's list prices on 2026-12-29, 3 to 4 cents, most of it memory, so about a cent for a short visit and the 15 idle minutes after it; the preview Worker logs what each one used.
- [ ] Whether half a second to show a saved draft, as measured locally, holds.
- [ ] Whether to run previews on a host that can pause one with its memory and wake it in about a second. Cloudflare can't (its snapshots keep the disk alone, checked 2026-12-30). E2B says it resumes in about a second and keeps a paused one for free, on a plan of $150 a month for runs over an hour; Fly.io's machines wake in under one, but it advises against pausing over 2 GB, and wcpl.net's copy has peaked at 2.1. Neither has been tried: it needs an account, and moves the site's files and drafts to another company. Jeremy's call.

**Limits known:** another site needs a `vespercms` release with this in it, a `package-lock.json`, and no secrets to start (the copy has none). Pictures and other files drafted in the studio show; what a build does beyond `astro dev` (search, redirects) doesn't.

**By keyboard:** the pane's button to start again is the only new control, reached by Tab after the pane's two; the rest is local mode's.

## Phase 4.6: The hosted studio (design)

Written 2026-12-10, at Jeremy's request. He wants Vesper to be first a hosted, git-backed CMS for Astro: sign up, connect a GitHub repository, and edit at the cloud's address, with `/admin` on the site kept as an option. The aim is setup without the GitHub App, relay Worker, secrets and environment variables that every mode but local asks for today. He agreed to amend D14 for it (DECISIONS.md, "Vesper goes cloud-first, and D14 is amended"). This section is step 1 of four: the design and its calls. Step 2 builds the hosted studio, step 3 self-serve sign-up and onboarding, step 4 returns to forms (6b, uploads). Jeremy answered the calls on 2026-12-10: 1 to 3 as recommended, custom domains for every paid site, and then no deployed `/admin` at all, so free GitHub-mode sites are edited at the hosted studio too (DECISIONS.md, "Phase 4.6's calls"). Where the sections below say otherwise about `/admin` or the relay, that call wins.

**Done when:**
1. A site whose repository is connected to the cloud is edited at the hosted studio's address, with no environment variable and no `cloud` option in its `astro.config.mjs`.
2. Its custom widgets, function-form `url`s and real content schemas work there as they do at its `/admin`.
3. A second site's code can't read the first site's sign-in, in a test.
4. The site's own `/admin` still works, and leads to the hosted studio when it isn't set to host the studio itself.
5. axe and a keyboard pass on anything new; the studio's existing e2e suites pass against the hosted studio.

**What was found first.** In the code, most of this exists:
- **The studio is one precompiled bundle** (`@vespercms/admin`), mounted by `virtual:vesper/studio` with the manifest, the widgets, the back end and the site's name and address. Nothing in it needs to be on the site's origin except what the site's own Vite bundles in.
- **What the site's Vite bundles in** is three things from `vesper.config.ts` and `content.config.ts`: custom widgets, function-form `url`s and MDX components' props schemas (`virtual:vesper/widgets`), and the real Zod schemas, already built into the deployed `_vesper/schemas.js` for GitHub mode and the cloud. Without `schemas.js` the studio checks from the manifest and the build is the last check; without the others, custom widgets and function `url`s don't work.
- **The cloud already reads the schema from the deployed site,** `<production address>/_vesper/manifest.json`, kept five minutes with a last good copy (vesper-cloud's `manifest.ts` and `SiteObject.manifestFor`). The manifest carries `generator.version`.
- **Reading and saving files never touches the site:** the cloud's `CloudStorage` goes through the API, which reads GitHub with the app's installation token. Images in a private repository already load through it.
- **Sign-in is PKCE from any registered origin** (`site_origins`). A hosted studio is one more origin, registered by the cloud itself.
- **Environment variables the cloud already makes unnecessary:** the cloud schedules by committing at the time, so no build hook or SFTP secret; form keys are sealed in the dashboard. What's left for a cloud site is `VESPER_PROJECT` (or `cloud: { project }`). The heavy setup is GitHub mode's own: a GitHub App, a relay Worker and its secret.
- **D9: the cloud never runs `astro build`.** The schema comes from the site's own build.

### How it works (as recommended)

- **Each site's hosted studio is its own origin** on a domain of its own, apart from vespercms.com: `<site>.vesper.page` or similar (call 1). The cloud's Worker answers every such host, looks the site up by its host and serves the studio's page. A site's own code (its widgets, `url` functions and `schemas.js`) then runs on an origin only that site uses, exactly as it does at its `/admin` today, and never beside the dashboard's cookies or another client's sign-in.
- **The studio is the cloud's build of `@vespercms/admin`,** current for everyone, mounted with the site's manifest. The site's code comes from a new file its build writes, `_vesper/studio.js` (call 2): the widgets, `url` functions and MDX props schemas as one ES module, beside `schemas.js`. The cloud fetches both from the production address with the manifest and serves them from the studio's own origin, so no host needs CORS headers. A manifest older than the oldest the studio supports gets "Update vespercms to edit here", with the command.
- **Before the first deploy,** the dashboard waits for the manifest and shows the one command, `npx astro add vespercms@next`, then "Deploy your site, and the studio opens here." (call 3).
- **No configuration in the site.** Every build already writes `manifest.json`; it would write `schemas.js` and `studio.js` too, with neither `github` nor `cloud` set (static, nothing secret; `studio: { deploy: false }` still leaves out `/admin`). The cloud finds the site by its repository, so `VESPER_PROJECT` is no longer needed; it keeps working.
- **The site's `/admin`:** by default it asks the cloud whether its origin belongs to a connected site and, if so, sends the editor to the hosted studio with the same path after `#`. `vesper({ cloud: { studio: 'here' } })` keeps the studio at `/admin`, signing in as today (call 4).
- **Custom domains:** a site admin enters `cms.client.com` in the dashboard; the client adds a CNAME to the studio's domain, and Cloudflare for SaaS issues its certificate. The first 100 hostnames are included, then $0.10 a month each (Cloudflare's plans page, 2026-12-10). Which tier gets it is call 5.
- **GitHub mode stays,** free and open source, for those who'd rather run their own relay (call 6).

### In the interface (§10.4)

The hosted studio is the studio: no new screen. The dashboard's site page gains the studio's address with Open studio, the waiting state before the first deploy, and, for custom domains, a field and the DNS record to add. The site's `/admin`, when it leads on, shows a line ("Opening the studio…") with a link, for browsers that don't follow.

### The calls (confirmed 2026-12-10)

1. **Where the hosted studio lives.** (a) Each site on its own origin under a new domain registered only for studios (recommended): a site's code can run there safely, and it's where custom domains point. (b) One origin, `app.vespercms.com/sites/<id>`: no new domain, but then no site code may run, so custom widgets, `url` functions and real schema checks work only at the site's `/admin`. Option (a) needs Jeremy to register the domain.
2. **Which studio runs there.** (a) The cloud's own current build, with the site's code from `_vesper/studio.js` (recommended): every hosted site gets fixes at once, at the cost of supporting older manifests for a while. (b) The site's own deployed `/admin`, proxied: no new bundle, but each site stays on whatever version it installed, and the site must have built cloud mode in.
3. **Before the first deploy.** (a) Install and deploy once; the dashboard waits and says how (recommended). (b) The cloud opens a pull request that adds `vespercms` to the site. (c) The cloud builds the site itself to read its schema: breaks D9 and runs customer code on Vesper's machines. (b) could follow (a) later.
4. **The site's `/admin` by default.** (a) Leads to the hosted studio when the site is connected, with an option to host the studio there instead (recommended). (b) Always hosts the studio, as today, signing in to the cloud.
5. **Which tier gets custom domains.** White-label is the higher tier in the spec (§4, Agency). Options: Agency only; every paid site; or every site for now and priced in Phase 5. Jeremy's call; no recommendation, as tiering is a business decision.
6. **GitHub mode's future.** (a) Keep it as the free, self-hosted way, documented after the cloud (recommended). (b) Freeze it at what it does today. (c) Plan to retire it once the cloud has a free tier.

### Tests, mapped to "Done when"

1. The cloud's e2e: a connected playground with no `cloud` option, opened at a studio host under `wrangler dev`; the studio e2e suites run against it.
2. The playground's custom widget and function `url` collection, edited at the hosted studio.
3. Two sites' studio hosts in one test: a script on one can't read the other's IndexedDB sign-in or the dashboard's cookie.
4. A static build's `/admin`, against the fake cloud, leads on; with `studio: 'here'` it signs in as today.
5. axe and `keyboardPass` on the dashboard's new states.

## Phase 6a: progress

Started 2026-11-15, the day its calls were confirmed. The steps are the design's order of work, below. Built on `claude/forms-6a` (branched from #13's head) and merged in #14 on 2026-11-15, after #13.

| Step | What | Status |
|---|---|---|
| 1 | The design and its decisions | Done (2026-11-15) |
| 2 | Core's forms module, its diagnostics, the three widgets | Built: `@vespercms/core/forms` (`readSubmission`, `routeSubmission`, `mergeConfirmation`, `formHtml`, `formPage`, the answers' helpers, the protocol's types), `buildManifest`'s forms diagnostics, and `tel`, `checkbox`, `checkboxes` |
| 3 | `vespercms/forms`, `virtual:vesper/forms`, `<Form>` and its script, the dev capture | Built. The script is 5 KB gzipped (the test holds it to 8). A build with forms and no cloud project warns |
| 4 | The contract's `forms` section, the fake's endpoints, the playground's form, e2e, docs | Built: eight contract cases, passing against the fake and the real cloud; `e2e/cloud/forms.spec.ts` (eight tests, JavaScript on and off); `site/forms.mdoc`, the README and the reference; `vesper agents` says how a site's forms work |
| 5–8 | The cloud's half | In `vesper-cloud`: see its PLAN.md |
| 9 | The changeset and `0.1.0-next.3` | Versioned 2026-11-15, after the cloud went to production (`3ad9a2d`); the Release workflow publishes it |

**Found while building:**
- **A redraw on blur moved Send under a click.** Clearing an error or the summary as a field was left shifted the page between the button's mousedown and mouseup, so the click missed and nothing was sent. The script now adds errors and changes the summary only on submit; an error goes as its answer is fixed (DECISIONS.md, "<Form>'s script redraws nothing as a field is left").
- **The cloud's own page posts from the cloud's origin.** The page that draws a form again after a problem would have been refused by the origin check. It now carries the site's page whole in `_vesper_page`, and the cloud accepts its own origin only with a page on one of the site's (DECISIONS.md, "A post from the cloud's own page goes back to the site's page").
- **Akismet's spam and not-spam reports need the submitter's IP address**, which the cloud kept only as a salted hash. **Jeremy's call, 2026-11-16:** keep it with a checked submission, deleted with it, so the inbox can train Akismet. The cloud now keeps what each check sent (its schema 5), and Spam and Not spam report it back; see vesper-cloud's PLAN.md.

**Checks (2026-11-15):** typecheck, lint, Vitest (4,760 tests), `check:dist`, both site builds and the whole e2e suite pass locally (one search test flaked once under the suite's load and passed 36 of 36 on its own). The Windows workflow passed on the pushed branch (run 43746532290). In `vesper-cloud`, the forms pages and the playground's form pass e2e against the real API and app. A manual keyboard pass is noted for the PR; the e2e tests check Tab's order and the honeypot. Jeremy's screen reader pass is open.

## Phase 6b: outcome

Built 2026-12-29, at Jeremy's request, with what wcpl.net's forms need beyond uploads (its gaps 14 to 18): questions that depend on an answer, checks on an answer, emails set in the studio, and a copy of someone's answers in their confirmation. The design was a clickable page Jeremy approved first. Decisions are in DECISIONS.md, from "Questions can depend on an answer, and check one" to "People can send files with a form". The cloud's half (storage, limits, links) is in vespercms-cloud's PLAN.md.

| Done when | Where it's checked |
|---|---|
| A 10 MB PDF uploads with and without JavaScript, and downloads only through a signed link | `e2e/cloud/form-uploads.spec.ts`, and the contract's cases, which the fake and the real cloud both pass; the cloud's own e2e sends, downloads and deletes one in the dashboard |
| A disallowed file type is refused with a clear, linked error | The same, before it's sent with JavaScript and on the cloud's page without |

Open: a screen reader pass on a form with files and hidden questions (Jeremy's), and storage limits by plan, which wait for Phase 5.

## Phase 6: Forms (design)

Written 2026-11-15. Jeremy pulled forms ahead of Phase 5 that day, for wcpl.net, whose six Gravity Forms (3 to 25 fields each, with no uploads, conditional logic or extra pages) are the one thing it can't launch without (DECISIONS.md, "Phase 6a is pulled ahead of Phase 5, for wcpl.net"). Scope is spec §11's Phase 6 entry, §6.13 (`<Form>`), §7.5's forms access, §7.6 (the backend), D20, and the submissions table of §8.2. **6a** is everything but uploads. **6b**, uploads to R2 with signed links (D21), follows, and Phase 6 is done only once it lands. Webhooks moved to Phase 7.5. Everything the cloud does is paid (§4). `<Form>`, its script and the rules it shares with the cloud ship in the MIT packages, which are one bundle for every mode (§5).

**Done when** (§11; 6a's five):
1. The playground's contact form works with JavaScript off.
2. It passes §6.13's accessibility list, checked with a screen reader.
3. Spam submissions are blocked in tests.
4. A routing rule sends Admissions submissions to one address and everything else to another.
5. Automated tests confirm a confirmation email can't echo a field that isn't safe to echo, and is rate-limited per recipient.

6b's two: a 10 MB PDF uploads with and without JavaScript, and downloads only through a signed link; a disallowed file type is refused with a clear, linked error.

**What was found first.** In the code:
- **Forms are already read.** `load-site.ts` loads `src/forms.config.ts` with the site's own Vite, and `buildManifest` writes `forms: FormManifest[]`: each form's field models (widgets resolved with `form: true`, so the form-only `upload` widget is allowed), plus its options as plain data.
- **The cloud already has the schema.** It reads `<production address>/_vesper/manifest.json` itself, kept for five minutes, with the last good copy for when the site can't be reached (vesper-cloud's `SiteObject.manifestFor`). A form's fields come from there, never from what a browser sent.
- **`fieldModelIssues` checks values against field models without Zod:** required values, lengths, patterns, numbers, choices and nested objects. It leaves formats (email, URL) and refinements to the site's build, which a form can't wait for, so forms need a little more.
- **`<Search>` is the model for a public component:** an Astro component, Vesper's own script with no framework, and a size budget enforced by a test.
- **The contract and fake pattern:** `runCloudContract` (core) and `scripts/cloud-fake.mjs`. The fake and the real cloud must answer `<Form>` alike.
- **In the cloud:** D1 counters for throttling (`throttle.ts`); a mailer (Email Service, then Resend) with no reply-to or sender name yet; `site_origins`, the addresses a site's pages run on; secrets sealed under `SECRETS_KEY`; and the site object's one alarm, which scheduling already uses. A project's ID is its site's ID.
- **Waiting for this phase:** the playground's `forms.config.ts`, a plain object with an `attachment` field standing in for uploads, and `contact.astro`, which says Phase 6 adds the form.
- **Loose end:** the cloud's submodule is pinned at `4950e7c` and still imports `@vesper/*`. It's renamed to `@vespercms/*` when it moves to this phase's commit.

From Akismet's, Resend's and Cloudflare's pages, checked 2026-11-15:
- **Akismet's `comment-check`** takes a submission as `comment_type=contact-form`, with the submitter's IP, user agent and referrer, their name, email address and text, and the honeypot's name and value (`honeypot_field_name`). It answers `true` (spam, with `X-akismet-pro-tip: discard` when it's sure) or `false`, always with status 200; any other body is an error. `submit-spam` and `submit-ham` train it, and `akismet-guaranteed-spam` as the author is its test for spam. Its Personal plan (pay what you can) is for personal sites; Pro is $9.95 a month, billed yearly, for 500 checks on one site.
- **Resend's Free plan** is 100 emails a day, 3,000 a month and 3 domains per account; Pro is $20 a month for 50,000. A site's own account carries its own limits.
- **The `ratelimits` binding counts per Cloudflare location, over 10 or 60 seconds only.** It's right for stopping a flood without a database write, and wrong for anything counted over hours or days, which stays in D1.
- **Set aside for now:** Turnstile's Free plan allows 20 widgets per account and 10 hostnames per widget, and Email Service sends to any address only on Workers Paid.

### What lives where

| Here (MIT) | The cloud's repository (private) |
|---|---|
| **`@vespercms/core/forms`**, which runs in Node, Workers and the browser: `readSubmission`, `routeSubmission`, `mergeConfirmation`, `formHtml`, the reserved field names, the form protocol's types, and the forms diagnostics in `buildManifest`. The widgets `tel`, `checkbox` and `checkboxes` (`widgets/resolve.ts`). The `forms` section of `runCloudContract`. | **`apps/cloud-api`:** `POST /forms/{project}/{form}` and `GET /forms/{project}/config`, the Worker's guards, `SiteObject.submit`, the object's schema 4, deliveries and retention on the alarm, and the `Dashboard` RPC entrypoint. |
| **`vespercms`:** `vespercms/forms` (`defineForm`), `<Form>` in `vespercms/components` with its script (`components/form/ui.ts`), `virtual:vesper/forms`, and the dev API's local capture (call 10). | **`packages/server`:** migration `0005_forms.sql`, form settings and their checks, forms access, each site's Resend and Akismet keys (sealed, and checked when saved), Akismet's checks and reports, the throttle's new keys, the two form emails, and the mailer's reply-to and sender name. |
| **`scripts/cloud-fake.mjs`:** the form endpoints, plus `/__test/forms` to set a form's routing, pause it, give the site its keys, and read what it stored and sent. Its Akismet stand-in calls `akismet-guaranteed-spam` spam, as Akismet does. | **`apps/cloud-app`:** the forms pages (list, inbox, CSV, one submission, settings, test panel), the site's Email and spam keys, and forms access in People. |
| **The playground's** contact form, through `defineForm` and `<Form name="contact" />`. | **`scripts/`:** `forms off|on`. **Tests:** the contract against the real API, `forms.test.ts`, and e2e. |

The studio showed nothing of forms at first: a form's definition was code. Since 2026-12-29 it builds them and shows what people send (DECISIONS.md, "The Forms screen" and "Submissions in the studio"); its delivery settings live in the dashboard.

### How it works

**Defining a form.** `src/forms.config.ts` exports `forms`, each made by `defineForm` from `vespercms/forms`, with Zod imported from `astro/zod`:

```ts
contact: defineForm({
  title: 'Contact us',            // the inbox's and the emails' name; defaults to the key
  schema: z.object({
    name: z.string().min(1).meta({ label: 'Your name', autocomplete: 'name' }),
    email: z.email().meta({ label: 'Email', autocomplete: 'email' }),
    department: z.enum([...]).meta({ label: 'Department', widget: 'radio', widgetOptions: { labels } }),
    message: z.string().min(10).max(5000).meta({ label: 'Message', widget: 'textarea' }),
  }),
  successMessage: 'Thanks. We’ll be in touch.',
  confirmation: { emailField: 'email' },
}),
```

- `defineForm` checks nothing and returns its argument typed. The manifest's diagnostics do the checking, so the build and the cloud see the same form.
- **The fields a form can have in 6a:** text (`textarea`, `email`, `url` and the new `tel`), numbers, dates, a choice (select or radio), several choices (the new `checkboxes`, an array of an enum), a yes-or-no (the new `checkbox`), and an object, drawn as a `fieldset` with its label as the `legend`. Meta that `<Form>` reads: `label`, `help`, `autocomplete`, `safeToEcho`, `widget` and `widgetOptions.labels`.
- **Diagnostics** (in `buildManifest`, so `astro build`, `vesper agents` and the dev server all say them): a field named with a reserved name (`_vesper_page`, `_vesper_hp`, `_vesper_manifest`, and `cf-turnstile-response`, kept for a later Turnstile option) is an error. So is a field kind `<Form>` can't draw (images, references, blocks, Markdown), and an `upload` field ("arrives in Phase 6b"). `confirmation.emailField` must name an `email` field. A refinement, transform or custom message is a warning: the cloud checks only what the field model holds, so a `.refine()` never runs on a submission.
- **A field's length is capped** even when the schema sets none: 500 characters on one line and 10,000 in a textarea. That bounds what a submission can store and mail.

**Rendering, `<Form name="contact" />`.** One renderer, core's `formHtml(form, state)`, writes the markup. `<Form>` calls it at build, and the cloud calls it for the page it answers a failed post with when JavaScript is off (call 1). The markup is §6.13's list:
- a real `<label>` on every field, with "(required)" in its text (the studio's "(optional)" convention is for editors, CLAUDE.md);
- help and error text joined through `aria-describedby`, and `aria-invalid` on a field that failed;
- `fieldset` and `legend` for objects, radios and checkboxes;
- `autocomplete` from the meta;
- a honeypot field, `_vesper_hp`, inside an `aria-hidden` box off the screen, with `tabindex="-1"` and `autocomplete="off"`;
- hidden `_vesper_page` (the page's address, for coming back) and `_vesper_manifest` (the manifest's hash);
- the native `required`, `type`, `minlength`, `maxlength` and `pattern`, so a browser without the script still checks the easy things.

`<Form>` brings a few lines of CSS for its states (the honeypot's box, the sent message, error text), set through custom properties, and takes the site's own type and colours otherwise. A form with no cloud project is call 9.

**Without JavaScript.** The form posts (`application/x-www-form-urlencoded`) to `https://api.<domain>/forms/{project}/{form}`.
- **Success** is a 303 to `_vesper_page#vesper-form-{name}-sent`. The page already holds the success message in an element with that ID, `tabindex="-1"`, which the browser scrolls to and focuses. CSS shows it through `:target` and hides the form through `:has(:target)`. Nothing about it depends on the host.
- **A failure the person can fix** (a missing or malformed value) is call 1.
- **Spam is checked on the server,** so a post without JavaScript is checked exactly as one with it (call 2).
- `_vesper_page` is followed only to an origin the site registered. Any other address goes to the site's production address, so the endpoint can't become an open redirect.

**With JavaScript** (`components/form/ui.ts`, at most 8 KB gzipped, enforced by a test, with no framework):
- It sets `novalidate`, then checks the whole form on submit with core's own checks (the same `readSubmission` the cloud runs). A field's error goes as soon as its answer is fixed; nothing is redrawn as a field is left, since that moved the page under a click on Send and the click missed (found by the e2e tests, 2026-11-15).
- On a failed submit it fills an error summary at the top, each error a link to its field, and moves focus to it.
- It posts the same form-encoded body with `fetch` and `Accept: application/json`, a "simple" request, so there's no preflight. The answer is JSON: success, the fields that failed, or a refusal with words (paused, too many, unavailable). Success replaces the form with its message, which takes focus.
- **A paused form says so before anyone types:** on the form's first focus, the script asks `GET /forms/{project}/config` which of the site's forms are paused. Nothing loads before that, and nothing from anyone but the cloud.

**The request path in the cloud** (§7.6, in this order, so that a flood never wakes the site's object):
1. **In the Worker:** a 64 KB cap on the body; the project must be an active site; `Origin` must be one of its registered origins; the kill switch and the form's pause (call 7, call 11); the per-IP limit (call 11). None of this needs the site's keys.
2. **A filled honeypot** is answered as a success and stored nowhere, only counted, so a bot learns nothing.
3. **In the site's object, `submit`:**
   - The form comes from the deployed manifest. When `_vesper_manifest` names a newer one than the object holds, it fetches once more (at most once a minute), so a form deployed a moment ago works at once.
   - `readSubmission` turns the posted strings into values: numbers, yes-or-no, dates, lists of choices. It checks formats (email, URL), lengths and choices with `fieldModelIssues` and drops keys the form doesn't have.
   - **Akismet,** when the site has a key and the form hasn't turned it off (call 3). `true` keeps the submission as Spam, notifies nobody and sends no confirmation; `true` with `discard` keeps nothing. An error, or no answer within 3 seconds, keeps it as New and "not checked": it's delivered, without a confirmation.
   - The submission is stored (schema 4's `submissions`: the values, its status, what Akismet said, a salted hash of the IP, the route that fired, and its time; and from schema 5, where Akismet checked it, what Akismet was sent, IP address included, for the inbox's reports).
   - `routeSubmission` picks what to do from the form's rules.
   - Each email becomes a delivery row and is sent in `waitUntil` (call 4). A failure is retried by the alarm, and each delivery's status shows on the submission's page.
4. **The answer:** a 303 or JSON, as above.

**Routing** (§7.6). A form's settings hold who to notify, an ordered list of rules, "first match" or "every match", and an otherwise route. A rule compares one field with is, is not, contains, is one of, is empty or is not empty. For several choices, "is" means "includes". Its actions are: notify these addresses, use this confirmation template, mark as spam. `routeSubmission(settings, values)` returns the rules that fired, the addresses (each once), the template and whether it's spam. It lives in core, so the dashboard's test panel, the fake and the real cloud give the same answer. In the dashboard a rule reads as a sentence: "When **Department** is **Admissions**, notify **admissions@college.edu**."

**Confirmation emails** (D20, amended 2026-11-15). Sent only when the form has `confirmation.emailField`; the site sends with its own Resend key; Akismet, where the site has a key, checked the submission and didn't call it spam; the address hasn't had 3 today (`confirm-to:`, per site, in D1); and the site hasn't sent 50 today (`confirm-site:`). The template is the site admin's, and `mergeConfirmation` fills only `{tokens}` of fields that are safe to echo (call 8). An unknown token, or one for a field that isn't safe, is refused when the template is saved, and is left out if the form changes later.

**Notifications** go to the route's addresses through the site's own Resend key, from its From address and sender name, with reply-to set to the submitter's address when the form has an email field (call 5). They hold every answer, as Gravity Forms' did, and a link to the submission in the dashboard. A site without a key gets no form emails, and its forms page says so.

**The site's keys** (calls 3 and 5). A site admin sets them on the site's Email and spam page: a Resend API key (a sending-only key for one domain is enough), the From address on that domain, and a sender name; and an Akismet API key. Each is sealed under `SECRETS_KEY` as it's saved and never shown again, only who set it and when, with Replace and Remove. Saving a Resend key sends a test email to the admin saving it, and saving an Akismet key checks it with `verify-key`; a key that fails isn't kept. If a key stops working later (Resend refuses it, or Akismet says it's invalid), each delivery's status says so, and the site's admins hear about it at most once a day from Vesper's own mailer, which still sends sign-in, invite and review emails.

**Forms access** (§7.5). A person is given a site's forms (every form, or some) apart from any content role, in a table of its own (`form_access`). Someone with forms access and no site role isn't a site member: the studio and `/authorize` refuse them as before, and the dashboard shows them only those forms' pages. Site admins and account admins have every form. An invite can carry forms access.

**The inbox** (the dashboard, §9.1). The pages, each plain HTML with the kit's classes, axe and a keyboard pass:

| Page | What it has |
|---|---|
| `sites/[site]/forms/` | Each form, how many submissions are new, whether it's paused. Reached from the site's page. |
| `sites/[site]/forms/keys` | Email and spam: the Resend key, From address and sender name, and the Akismet key, each shown only as set, with who set it and when. |
| `…/forms/[form]/` | The inbox: search, New, Handled and Spam, pages of 50, and Mark handled or Delete for those checked. |
| `…/forms/[form]/export.csv` | An export of what's shown, in the audit log, with each cell that starts with `=`, `+`, `-`, `@`, a tab or a return escaped against formula injection. |
| `…/forms/[form]/[id]` | One submission: its answers, what Akismet said, the route that fired, each delivery's status, Mark handled, Spam or Not spam, Delete. Spam and Not spam tell Akismet, in the background, where it checked the submission and thought otherwise; the page says so once the report has gone (2026-11-16). |
| `…/forms/[form]/settings` | Who to notify, rules as sentences, first or every match, the confirmation template (with the fields it may use listed), reply-to, whether Akismet checks this form, Pause, and how long submissions are kept. |
| `…/forms/[form]/test` | Sample values, then which rule fires and who'd be notified, sending nothing. |

The app reads and changes submissions only through the `Dashboard` RPC (cloud DECISIONS.md, "Submissions live in the site's object"). Every write is audited, reads of a submission and exports included, since these are patron records.

**Retention** (call 6). Each form keeps submissions for its set time, spam for 30 days. The object's alarm sweeps once a day, deleting submissions past their time with their deliveries. A deleted submission is gone; there's no bin.

**The alarm** is still one per object, now set for the soonest of: scheduling's times, the next delivery retry, and the next sweep. The scheduling tests keep passing, and new ones check that each of the three fires on time with the others set.

### In the interface (§10.4)

- **On the public site:** `<Form>` is the site's own page; Vesper adds only its form, at the size of the site's text. The success message and the error summary are the only states with words of Vesper's. A paused form says "This form isn't taking submissions right now." in place of its fields.
- **In the dashboard:** Forms is a link on the site's page, beside People, never a new level of navigation; the breadcrumb is Sites › Site › Forms › Form. Each screen has one primary button at most (Save on settings, none on the inbox, whose bulk actions are secondary). Status is text: New, Handled, Spam. Without a Resend key, the forms page says "Form emails are off until this site has a Resend key." and links to Email and spam.
- **In the studio:** nothing at first. Since 2026-12-29, Forms is a line under Site, with a form's submissions, questions and details as its tabs (DECISIONS.md, "The Forms screen" and "Submissions in the studio").

### Tests, mapped to "Done when"

1. **JavaScript off:** `e2e/cloud/forms.spec.ts` with `javaScriptEnabled: false`, against the fake cloud: a post lands at `#vesper-form-contact-sent` with the message shown and focused, and a bad value comes back as the cloud's page with the values kept and the errors linked. The cloud's own e2e repeats it against the real API.
2. **§6.13's list:** axe on the form in every state, at 320 pixels wide and at 200% zoom, in the static e2e tests; the error summary's focus with JavaScript on; a manual keyboard pass, noted in the PR. The screen reader pass is Jeremy's (call it done, or deferred, before 6a is called finished).
3. **Spam:** the contract checks that a honeypot hit, an unregistered origin, a flood and a paused or killed form are each refused, and that Akismet's spam answer (`akismet-guaranteed-spam`) is kept as Spam; nothing is sent for any of them. The cloud's tests run against an Akismet stand-in (`AKISMET_API_URL`), as its mail tests do against Resend's.
4. **Routing:** unit tests of `routeSubmission`; the contract sends an Admissions submission and another, and checks who was notified; on staging, two real addresses.
5. **Confirmation:** unit tests that `mergeConfirmation` never fills a field that isn't safe to echo; the contract checks a template naming a free-text field is refused, that a site without its own Resend key and a submission Akismet called spam get no confirmation, and that the fourth to one address in a day and the 51st on a site are held back.

Every dashboard page passes axe and `keyboardPass` in the cloud's e2e.

**Order of work** (small commits, each repository green):
1. Here: this design, then the decisions once the calls are made.
2. Here: core's forms module (`readSubmission`, `routeSubmission`, `mergeConfirmation`, `formHtml`, reserved names, the protocol's types), its diagnostics, and the three widgets, with unit tests.
3. Here: `vespercms/forms`, `virtual:vesper/forms`, `<Form>` and its script with the size test, and the dev API's capture.
4. Here: the contract's `forms` section and the fake's endpoints; the playground's contact form; the static and cloud e2e tests; the docs (`site/forms.mdoc`, `reference/integration.mdoc`, the README, `npm run agents -w @vespercms/site`).
5. Cloud: the submodule moved to step 4's commit, with `@vesper/*` renamed; migration 0005; the server package's pieces.
6. Cloud: the endpoints and guards, `SiteObject.submit`, schema 4, deliveries and retention on the alarm, the `Dashboard` RPC.
7. Cloud: the dashboard's pages and forms access in People; the operator script; the contract, `forms.test.ts` and e2e.
8. Cloud: staging, with the new bindings (Jeremy's OK), then the end-to-end check there.
9. Here: a changeset, `0.1.0-next.3` through the Release workflow (Jeremy's OK). Then the cloud on production (Jeremy's OK).

### The calls (confirmed 2026-11-15)

Recommended option first. The decision is Jeremy's on each. **He decided 2, 3 and 5 on 2026-11-15**, his own way rather than as first proposed, and amended D20 with them (DECISIONS.md, "Forms send with the site's own Resend key and check spam with its own Akismet key, and D20 is amended"). The same day he confirmed the other nine as recommended ("go ahead"), and DECISIONS.md records them ("Phase 6a's calls").

1. **A failed post without JavaScript.**
   - (a) The cloud answers with a plain page: an error summary, then the form drawn again by `formHtml` with the person's values and each error linked, posting back to the same place, and a link back to the site's page. Recommended: nothing typed is lost, and the page is the same markup `<Form>` draws.
   - (b) A plain page that lists what was wrong and says to go Back, where the browser usually keeps what was typed.
2. **Posts without JavaScript: decided 2026-11-15, checked as every post is.** Spam is checked on the server (call 3), so there's no "unverified" kind of submission. Proposed first: accept posts without a Turnstile token as unverified, or refuse them.
3. **The spam check: decided 2026-11-15, Akismet with the site's own key, per site.** Each form can turn it off, since it sends the submission to Automattic. A site without a key relies on the honeypot, the origin check and the per-IP limit. Proposed first: one Turnstile widget per site, made through Cloudflare's API; Jeremy didn't want Turnstile on sites that aren't his, or the cloud tied to its costs, for now. Its field name stays reserved for a later option.
4. **Delivering emails.**
   - (a) Sent in `waitUntil` right after the submission is stored, with each failure retried on the object's alarm (after 1, 5 and 30 minutes, then 2 and 12 hours, then marked failed). Recommended: no new Cloudflare product now, and every delivery's status is in the inbox. Queues come with Phase 7.5's integrations, which need them anyway.
   - (b) Cloudflare Queues now. Retries for free, but a new binding and consumer, built twice once 7.5's delivery log arrives.
5. **Sending: decided 2026-11-15, the site's own Resend key, per site,** from its own domain and sender name, with reply-to set to the submitter on notifications and to the site's chosen address on confirmations. Vesper sends no form email, so there's no Workers Paid or Email Service binding for forms. Which tiers keep it is Phase 5's call (§13.14). Proposed first: "Site name via Vesper" from `mail.vespercms.com` through Email Service.
6. **How long submissions are kept.**
   - (a) 6 months by default, spam 30 days, changeable per form (1 month to 2 years, or until deleted). Recommended: libraries keep as little about patrons as they can, and an inbox is for answering, not archiving.
   - (b) 1 year by default.
   - (c) Until deleted, as Gravity Forms did.
7. **A paused form.**
   - (a) Refuses with a message ("This form isn't taking submissions right now."), and with JavaScript it says so before anyone types. Recommended: nobody believes they've sent something that waits unseen.
   - (b) Accepts and holds submissions, delivering them once it's unpaused.
8. **Which fields are safe to echo by default** (D20: "by default, name fields").
   - (a) Fields whose `autocomplete` is a name (`name`, `given-name`, `family-name`, `nickname` and the like); any other field only with `safeToEcho: true`. Recommended: it follows D20 from data the form already has.
   - (b) None, unless marked `safeToEcho: true`.
9. **`<Form>` on a site with no cloud project.**
   - (a) A build warning, and the page shows "This form isn't connected yet." in place of the form, so a site can be built and reviewed before it's set up. Recommended.
   - (b) The build fails.
10. **Forms in `astro dev`.**
    - (a) `<Form>` posts to the dev API, which checks the submission with core's `readSubmission`, shows which rule would fire, and keeps it in `.vesper/forms/` on the machine; no email. Recommended: a developer can try a form without the cloud or any keys. Forms stay cloud-only on a built site; this is a convenience for building one.
    - (b) It posts to the cloud, as the built site does.
11. **The kill switch and the per-IP limit.**
    - (a) The kill switch is a D1 flag (for all forms, a site or one form) set by the operator script, `forms off|on [--site --form]`, until Phase 5's console. The per-IP limit uses the `ratelimits` binding (say 10 a minute per IP per site), with an hourly count in D1 (`form-ip:`, say 30). Recommended: a flood is stopped without a database write, and the longer window catches a slow one.
    - (b) Both in D1, as sign-in's throttling is. One mechanism, but every submission costs a write before the guards pass.
12. **Entitlements before Phase 5.**
    - (a) Count submissions and emails per site per day (`usage_daily`), and limit nothing. WCPL is marked comped with an operator script. Recommended: Phase 5 sets the limits from what's counted.
    - (b) Enforce a placeholder limit now.

**Smaller defaults, built as written unless you say otherwise:**
- One body format, form-encoded, for posts with and without JavaScript, so the endpoint has one parser and a script's post needs no preflight. The answer is JSON when the request asks for it.
- A filled honeypot is answered as a success, counted, and stored nowhere.
- A submission's IP is kept only as its SHA-256 with a salt of the site's own, for spotting floods in the inbox, never as the address.
- A confirmation goes to one address at most 3 times a day, and a site sends at most 50 a day (D20, amended).
- Akismet gets 3 seconds; past that, the submission is "not checked".
- The From address must be on a domain the site's Resend key can send for; the test email on saving proves it.
- Rules are kept in D1 (`form_settings`), where the Worker reads pauses without waking the object and the dashboard saves without a deploy; submissions stay in the object.
- Search in the inbox matches any answer's text, in the object's SQLite.
- The CSV is the form's fields in the manifest's order, then status and time, in UTF-8 with a byte-order mark so Excel opens it right.
- The Worker refuses a post with no `Origin`; browsers send it on every cross-site POST.

**Spec changes:** the reorder (§11, §7.5), and calls 3 and 5 with the D20 amendment (§3's D20, §6.13, §7.6 and §13.14), all made 2026-11-15. The remaining calls change nothing in the spec.

**Accounts and resources (Jeremy's OK, each when its step arrives):**
- Each site's own Resend account, with its domain verified there, and its own Akismet key: the site owner's, not Vesper's. WCPL needs its own Akismet key before it launches.
- The `ratelimits` binding (call 11) and the app's service binding to the API, in all three environments.
- The deploys: staging, then production.

**Not in 6a:** uploads (6b); webhooks and every other integration (7.5); several pages per form; conditional fields (not adopted then, §13.12; built 2026-12-29); Vesper sending form email itself, and Turnstile (later options, 2026-11-15); billing's limits (Phase 5); the operator console (Phase 5).

## Dogfooding thosegeeks.com

Started 2026-10-27, at Jeremy's request: thosegeeks.com, ThoseGeeks' own site, ported from EmDash to Vesper as a second real site beside vespercms.com. It lives in its own repository, `C:\code\thosegeeks-vesper`, installs `vespercms@next` from npm (it began with this repository as a submodule, until 2026-10-28), is edited on the deployed site in GitHub mode with its own relay (2026-10-28), and runs beside the live EmDash site at https://thosegeeks-vesper.jeremy-bise-9bc.workers.dev until the domains move. Forms and comments wait for Phases 6 and 8: the contact form is an interim route in the site's own Worker, and comments are off (EmDash held none).

The port: seven collections (fixed pages, services, projects, posts, client quotes, authors, settings), eleven kinds of blocks, references in both directions, 18 images, Markdoc bodies converted from Portable Text, `_redirects` on Workers static assets, and posts with `schedule: true`. Every page's text matches the live site's, word for word; the build's accessibility check passed 31 pages, and a studio save of a 120-line YAML entry changed exactly one line.

The site keeps its own list, `docs/vesper-gaps.md`, for gaps found as it's edited; add each here too, as a product call for Jeremy.

**The first nine (2026-10-27): Jeremy's calls and the outcome (2026-10-28).** He made the calls on 2026-10-28 and asked for every gap but the importer in one round. Built on `claude/thosegeeks-fixes`, with the Workers pieces and the icon field built beside it in their own worktrees and merged. Decisions in DECISIONS.md under each heading named below.

1. **Long titles: built.** The title is a textarea that grows with its text and the pane; Enter adds no line break ("The title wraps").
2. **Flat collections in order: built, as dragging (Jeremy's call, over a default sort with labelled values).** `orderBy: 'order'` names a number field; the list sorts by it, and rows drag, move with Alt+↑ and Alt+↓, or take Move up and Move down from their "…" menu. A move writes as few numbers as it can, usually only the moved entry's, halfway between its neighbours, so a 420 meant to stay last survives ("Flat collections are put in order by a number"). The playground's docs use it. Not built: moving on a screen narrower than 768 pixels, where the list is the one-screen table, which only sorts by the order.
3. **Icon fields: built, as a searchable list with each icon beside its name (Jeremy's call).** `fields.icon(names)`, with the offered icons' drawings carried in the manifest, never all of Lucide. vespercms.com's icon field uses it ("Icon fields show their icons").
4. **Notes by path: built.** The drawer names a note "Block 2 (Figure) › Image, alt" ("The notes drawer names a nested field by its path").
5. **`<Img>` and `alt`: built, as a `decorative` prop, with an `alt` prop failing the build (Jeremy's call, over letting `alt` override the field)** ("`<Img decorative>`, and an `alt` prop fails the build").
6. **Cloudflare Workers: built.** `WORKERS_CI` is detected, `site/hosting.mdoc` has a Workers section, and `vesper deploy init --target workers` builds and runs the site's own wrangler ("Cloudflare Workers static assets is a host Vesper knows", and in Scheduling, "`vesper deploy init --target workers` runs the site's own wrangler"). Not yet run for real: a Workers Builds build, a `--target workers` run with a real token, a Workers Builds deploy hook.
7. **Installing outside this repository: prereleases on npm (Jeremy's call), as `vespercms`, `@vespercms/core` and `@vespercms/admin` under the `next` tag.** The packages were renamed for the `vespercms` npm org Jeremy registered, versioned `0.1.0-next.0`, and a Release workflow publishes by hand from `main` ("Vesper publishes as `vespercms` and `@vespercms/*`"). Packed and installed into a fresh Astro 7.4 site outside the repository, they built, the studio ran, and a move wrote its file; that check found the crop step's second Sharp ("The crop step loads the sharp Astro loads"), now fixed. **Published 2026-10-28** (Release run 40696467747): all three at `0.1.0-next.0`, under `next` and also `latest`, which npm gives every package's first version. For a few minutes the two scoped packages answered 404 to anyone not signed in, though public: npm's registry had cached their "not found" from before. In a fresh Astro 7.4 site, `npx astro add vespercms@next` took 30 seconds (it adds `vespercms()` and installs React, its peer) and `astro build` 9, with `/admin` and the manifest.
8. **An importer from another CMS: queued for Phase 9 (Jeremy, 2026-10-28)**, in spec §11, beside `create-vesper`: EmDash first, then WordPress.
9. **The scheduling docs line: fixed.** `reference/integration.mdoc` describes `schedule` and `rebuildEvery` as built.

**Follow-ups, once this is on `main`:**
- Done 2026-10-28: thosegeeks.com installs `vespercms@next` from npm (no submodule, source condition or token in CI), with `orderBy` on services and client quotes, `<Img decorative>` on its link cards and `fields.icon` for its 60 icons; it builds clean and its studio shows them.
- `vesper-cloud` renames its imports when it next moves its submodule: it imports `@vesper/core` and `@vesper/admin`, which are now `@vespercms/core` and `@vespercms/admin`. Its `.npmrc` condition is unchanged.

**The tenth (2026-10-28): built the same day, at Jeremy's request, as proposed below** ("GitHub mode tells a missing install apart from missing access"):
- A 404 for the repository is its own screen, "GitHub can't find this site's repository": the app may not be installed on owner/name, or the account may not see it; the owner installs it under Install App and tries again; if it's installed, ask for write access. Try again reruns the check with the same sign-in, and Sign out of GitHub is beside it.
- Beyond the proposal: any other failed answer (a 502, a rate limit) is "GitHub couldn't be reached", with Try again, instead of blaming the editor's access too. Only a repository GitHub shows without push permission says "Your GitHub account can't change this site".
- The relay's README and the docs' Publishing page say the app does nothing until it's installed, and what `/admin` says until then.
- Tests: the fake GitHub's `installed: false` answers 404 for the repository; a unit test (axe in jsdom, then Try again once it's installed) and the `github` e2e project (axe in Chromium, then Try again by keyboard).
- Not checked on real GitHub: that Try again reaches the repository after installing without a new sign-in. GitHub evaluates a GitHub App's user token against its installations on each request, so it should; Sign out of GitHub, then signing in, covers it if not. Nor what a public repository without the app shows: GitHub may answer it with the account's own `push` permission, so the studio would open and the first publish would fail.

10. **GitHub mode blames the editor's access when the app isn't installed** (2026-10-28). Setting up GitHub mode on thosegeeks.com, the GitHub App was created but not yet installed on the repository. Signing in on the deployed `/admin` then told the repository's owner "Your GitHub account can't change this site … Ask the site's owner to give your account write access". A GitHub App's sign-in reaches only repositories the app is installed on, so GitHub answered 404 for the repository, and `GitHubGate.tsx` treats any answer without `permissions.push` as no access. Installing the app and signing in again fixed it. The studio could tell the cases apart: a 404 means this sign-in can't see the repository at all, most often because the app isn't installed there ("The site's GitHub App isn't installed on owner/name, or your account can't see it. Its owner installs it from the app's settings on GitHub"); a repository it can see without push permission is the person's access, as the message says now. The relay's README could also say plainly that the app does nothing until it's installed on the repository.

**The eleventh to thirteenth (2026-10-29), from Jeremy:**

11. **Connecting a repository in the cloud said "GitHub didn't confirm who you are" several times, then worked: built and on production 2026-10-29, in `vesper-cloud`** (its DECISIONS.md, "Connecting says which answer GitHub gave"). The page now names GitHub's answer and the Worker logs it (never the code), a 5xx or no answer is tried once more, and a return whose connection is already confirmed goes straight to the choice, since a code works once and a second load of the same return was refused even after the first went through. If it happens again, the app's logs (`connect.no-code`, `connect.no-token`) say which answer GitHub gave. What was found first: "Choose a repository VesperCMS can reach" sends the admin through GitHub's sign-in and back to `/github/callback`, where `finishConnect` trades GitHub's code for the admin's own token, and the message stood for every way that could fail: GitHub came back with no code, `/login/oauth/access_token` answered with an error status, or it answered 200 with an `error` (`bad_verification_code`: the code is wrong, expired or already used). Nothing recorded which, and GitHub documents no intermittent cause.
12. **"Comes down" looked set when it wasn't: built 2026-10-29.** Nothing gives it a time; Safari on macOS draws today's date and time, greyed, in an empty date field (WebKit bug 233215), and the dialog focuses it on opening. An empty date or date-time field in the studio is now blank until it's clicked or typed in ("An empty date field is blank until it's used"). Checked in Chromium; not yet in Safari itself, which this machine doesn't have.
13. **Status in colour: built 2026-10-29, as Jeremy asked.** The state's word is a pill: Live green, Scheduled violet, Draft and Unpublished grey; the status dot pulses in the accent while a save runs ("Status words have colour"). Live is said only where an entry could be something else.

**The fourteenth to eighteenth (2026-10-29), from Jeremy:**

14. **The studio on the Hostinger site often says "Vesper couldn't reach GitHub" or "Vesper can't reach this site's repository"** (open). Its twin on Netlify "blazes right along", and both are cloud sites on private copies of this repository at the same commit, on the same GitHub account. The words come from the cloud's site object, for GitHub's 401, 403 and 404 and for its other failures, and nothing recorded which. The host itself isn't on that path: the studio talks to the cloud, and the cloud to GitHub. What differs is each site's own row and object (its installation, branch, folder, production address), which reading production D1 would show. `vesper-cloud` now logs `site.github` with GitHub's status and message (vespercms-cloud#2); once the API is deployed, a few clicks there show the cause in Workers Logs.
15. **The Link tool didn't light up with the caret in a link: built 2026-10-29.** Its label said "Edit link", but it stayed plain while Bullets lit up in a list. The kit's `ToolButton` takes `isActive`, drawn as a chosen toggle is but not announced as pressed, since it's an action that opens the link dialog; the body's toolbar and a Markdown field's use it.
16. **A list's rows showed a text cursor over their words: built 2026-10-29.** The arrow showed between words and the text cursor over them. A tree row that opens something (a pane's entries, the page tree) is `cursor-pointer` throughout, and one that doesn't is the arrow.
17. **There's no way to unpublish an entry by hand: built 2026-10-29, through `draft: true`** ("Unpublishing is `draft: true`"). Today only a scheduled collection's `unpublishAt` takes an entry off the site; `draft: true` is the site's own convention, which `vesper:content` doesn't filter, and every other collection's entries are live until deleted. Jeremy also asked for Live and Unpublished throughout the entries interface. **Jeremy chose (2026-10-29), of three ways, unpublishing through `draft: true`:** "Unpublish" sets it, and `vesper:content` leaves drafts out of the build in collections that have a `draft` field. The others were "Unpublish now" setting a scheduled collection's `unpublishAt`, and a `published: false` key of Vesper's own in every collection.
18. **Changes couldn't be discarded without leaving the entry: built 2026-10-29.** "Discard changes…" is in the "…" menu while there are unsaved changes, with a confirmation. It puts the saved values back and draws the fields and body again (the body and Markdown editors read their text only when they're made), and clears a copy kept on the device in the cloud. Focus goes back to "…".

**The nineteenth (2026-11-10), found moving to `0.1.0-next.2`:**

19. **The package ships no changelog: fixed, it ships since #13.** The site's CLAUDE.md says to read `node_modules/vespercms/CHANGELOG.md` before updating, but the packages' `files` leave it out. #13 added it to all three.

**On `0.1.0-next.2` (2026-11-10).** Posts and projects have a `draft` field (Jeremy's call), the settings are read with `getSingleton`, and FAQ items and project screens are named by their question and caption. Jeremy also chose to mark a client quote's highlight with \*asterisks\* in the quote, as headings do, instead of a separate list of phrases; the 7 quotes were spliced, and every public page built identical. Links to other sites stay in the same tab (his call, against `links()`).

**The twentieth to twenty-fifth (2026-12-31), found bringing the copy level with the live site** (jeremybise/thosegeeks-vesper#3, on `0.1.0-next.13`). All open, for Jeremy to choose from:

20. **`<Seo>`'s canonical address ends in `.html` with `build.format: "file"`.** It reads `Astro.url.pathname`, which is `/about.html` in such a build, while the site's address is `/about`. The site writes its own tags from the SEO tab's values instead. `<Seo>` could work the address out as `formatUrl` does, or take a `canonical` prop.
21. **Forms can't send an answer on to another system.** ThoseGeeks' contact form also posts each inquiry, signed, to its CRM, so the form stays on the site's own Worker, with no inbox in the studio. Webhooks are Phase 7.5.
22. **No comments** (Phase 8). The live site has a comment form under each post; nobody has used it.
23. **Nothing outside the studio can add a draft but a commit.** On EmDash a weekly task writes drafts through its connector. Here it would commit a file with `draft: true`, pictures included.
24. **An importer has to be able to run twice.** Two months after the first import, 10 pages, 5 drafts and the search titles were brought over by hand beside entries already edited here. Phase 9's importer should add what's new and leave the rest.
25. **Astro wraps a Markdoc body in an `<article>`,** which broke the spacing of every body on the site since the port, unnoticed. `document: { ...nodes.document, render: null }` in `markdoc.config.mjs` turns it off; the docs could say so.

## Dogfooding washcofair.com

Started 2026-11-09, at Jeremy's request: the Washington County Fair's site (washcofair.com) ported from Sanity to Vesper, in its own private repository, `jeremybise/washcofair-vesper` (locally `~/code/washcofair-vesper`), installing `vespercms@next` from npm. Its gaps are listed in its `docs/cms-gaps.md`, numbered as below. Jeremy chose which to build the same day (all but 5, 6, 10 and 16), and the design calls on 1, 2, 3–4 and 13, each taking the recommendation. Built on `claude/washcofair-gaps`; decisions in DECISIONS.md under each heading named.

The port: a merged fair-event model (a page and every time it's on the schedule, in one entry, with a "Schedule only" switch), one Pages tree, 44 fair events from Sanity's 35 pages and 73 events, Portable Text converted to Markdoc tags (action cards, notices, accordions, galleries, buttons), and a fair-season switch in a settings singleton that changes the menu, homepage and colour tokens. All 66 old URLs resolve, and its schedule matches the live site's day for day.

**Built (2026-11-09):**

1. **Conditional fields**: `.meta({ showWhen: { field, equals } })`. Hidden, a field keeps its value ("Fields can show only when a sibling has a value").
2. **A time-of-day field**: `fields.time()`, stored as 24-hour `"18:00"` ("`fields.time()` stores 24-hour `HH:MM`").
3. **References in a tag's settings**: `fields.reference(collection)` ("`fields.image()` with no helper, and `fields.reference()`…").
4. **Images in a tag's settings**: `fields.image()` with no helper, stored as a path from the site's root and resolved by `<Img>` ("A tag's image is a path from the site's root").
7. **Rows named by several fields**, with dates and times in words ("List rows can be named by several fields").
8. **Two line breaks in a row**: every break is written as a backslash ("A line break is written as a backslash").
9. **Select labels in list columns**, and 12. **`listSort`** ("Lists show a select's label, and `listSort`…").
11. **A `url` function may return `undefined`**, and 15. **`getSingleton()`** ("A `url` function may return nothing, and `getSingleton`…").
13. **Links to other sites open in a new tab**, site-wide, through `links()` from `vespercms/markdoc` ("Links to other sites open in a new tab, site-wide").
14. **Drafts on npm**: in `0.1.0-next.2` (2026-11-10); the site moves to it next (To do, above).
17. **PDF checks removed**, with `pdfjs-dist`: 68 MB off every install ("Vesper doesn't check PDFs").

**Not built, by Jeremy's choice:** 5 (server-side actions, such as Sanity's "Fetch Spotify data"), 6 (scheduling a singleton's field, such as turning fair season on at a time), 10 (a singleton's heading is its file name) and 16 (a static site knows "now" only at build; `rebuildEvery` covers it).

**On `0.1.0-next.2` (2026-11-10).** The site uses every answer above (its `docs/cms-gaps.md`, "Where they stand"):
- Times are `fields.time()`: 191 values spliced from "6:00 PM" to `18:00`, and the templates get "6:00 PM" back from one function at the read boundary.
- Custom location shows only for Other, a Schedule only event hides its picture, and schedule rows read "Mon, Sep 14 · 5:00 PM · Hog Show".
- Entertainment and Fairgrounds events list soonest first, the Sponsor logos tag has an entry picker, and `links()` opens outside links in a new tab.

Jeremy's calls on setting it up, the same day:
- Drafts on Fair events, Entertainment, Fairgrounds events and Pages.
- Gallery pictures as the gallery tag's `items`, each with a picture picker (gallery-item is gone).
- Entertainment and schedule rows pick from the same Location list as events, with Other for the four places not on it.

With asset hashes set aside, every built page matched the build before, except the three galleries and the four pages with outside links. The Sanity import script writes the same shapes, should it run again before cutover.

**Install weight (17), measured in washcofair.com's `node_modules` (661 MB, 349 packages, before PDF.js went):** `pdfjs-dist` with `@napi-rs/canvas` 68 MB (removed), `maplibre-gl` 42 MB (only `fields.geo()`'s map), the React Aria kit 39 MB, `lucide` 24 MB (a peer, needed only for icons), `jsdom` 21 MB (the build's accessibility check), the Tiptap editor 17 MB and Pagefind 12 MB. The studio's chunks import these at the site's build, so every site installs them. Options put to Jeremy, not built: make `maplibre-gl` and `lucide` optional peers, loaded only when a site uses a map or icons; bundle Tiptap, React Aria and DOMPurify into `@vespercms/admin`'s published chunks (React stays shared), which removes them from installs at the cost of a release for their fixes.

## Dogfooding wcpl.net

Started 2026-11-15: the Washington County Public Library's site (wcpl.net), ported from WordPress, in `C:\code\wcpl-vesper` on Jeremy's desktop, on `vespercms@0.1.0-next.2`. Its gaps are in its `docs/vesper-gaps.md`, numbered as below, and each is a product call for Jeremy. On 2026-12-11 he chose to work through them before more cloud work, small bugs first.

**Fixed, built or answered (2026-12-11 to 22):**

1. **A redirect to a file got a trailing slash**, a 404 with `trailingSlash: 'always'`. `formatUrl` follows Astro's own test for a file (`hasFileExtension`), and a file in `public/` counts as somewhere a redirect leads, in the build and on the Redirects screen.
7. **`fields.select()` typed its value as `string`.** It's typed by its values, as `fields.icon()` is.
10. **Custom widgets broke in `astro dev`.** React's development JSX runtime is pre-bundled with React, so a widget no longer gets a second React.
3. **The build's instant for templates** (Jeremy's call, 2026-12-15): `getBuildTime()` from `vesper:content`, the moment the build's scheduled entries are filtered by, and the current time in `astro dev`.
11. **A custom widget's dates were written quoted** (Jeremy's call, 2026-12-15: Vesper converts them). Where the schema has a date and the file didn't hold text there, a widget's `2026-11-24` is saved as a date, as the date control saves it.
8. **A heading's own anchor** (Jeremy's call, 2026-12-22: document what already works). `## Library cards {% #LIBRARYCARDS %}` sets the id, and the writing view keeps the annotation as a chip; the docs say so under Markdoc and MDX.
4. **A nightly build whatever `schedule.json` says** (Jeremy's call, 2026-12-22). `vesper deploy init --nightly` builds every night at 00:07 in `vesper.config.ts`'s `timeZone`, on GitHub's own time-zone schedules, and a daily check runs then too ("A nightly build, by choice, whatever is due").
12. **A custom widget saw only its own field** (Jeremy's call, 2026-12-22: read-only). A widget's props carry `content`, with `getCollection` and `getEntry`, read through the studio's own back end: what the lists show the editor, drafts included, with dates as `Date`s and nothing to write with. wcpl.net's recurrence editor can mark the days a branch is closed.

**Deferred** (Jeremy, 2026-12-22: skip the rest for now and move forward). Each still needs his call, and none was put to him but 2, whose card was withdrawn unanswered:

2. **Pattern redirects** (`/event/:slug/:date/`, `/wp-content/uploads/*`), and one slash form per redirect where the host normalizes slashes (Workers static assets allow 2,000 plain rules). The site keeps them in `public/_redirects`, which the Redirects screen doesn't show.
5. **A recurrence field**, `fields.recurrence()`, from the site's own rule, engine and widget (`src/content.config.ts`, `src/lib/recurrence.ts`, `src/cms/Recurrence.tsx`). washcofair's events could use it too.
6. **Taking an event down after its last date**, which comes from its rule; follows 5.

**Kept for Phase 9, no call:** 9, the WordPress importer's lessons: the public REST APIs are enough, a recurring event's dates share its slug, missing uploads are listed but 404, Gutenberg and Stackable blocks map to a few Markdoc tags, Canva's PNGs need resizing, and attachment pages need redirects to their files.

## vespercms.com and the docs

Started 2026-10-21, ahead of Phase 9, because Jeremy asked for it: the marketing site and the user docs as one Astro site, `apps/site`, edited with Vesper itself, plus `vesper agents`. The reasons are in DECISIONS.md ("Vesper's own site").

**Built (2026-10-21):**
- The site: the home page from a `pages` entry (hero and sections as fields), the docs as a Markdoc page tree with a menu from `getTree`, previous and next, an on-page contents list, `<Search>`, a 404 page, Pine colours and Figtree. `llms.txt`, `llms-full.txt` and a `.md` copy of every docs page.
- The first docs: introduction; getting started (install, first edit, publishing); content (fields, images, pages and URLs, Markdoc and MDX); on your site (search, accessibility, hosting); AI coding agents; reference (configuration, the `vesper` command).
- `vesper agents` in `vespercms` (a new `vesper` bin), with unit and CLI tests. `apps/site/AGENTS.md` is generated by it and checked in CI.
- CI: `astro check` and `vesper agents --check` for the site, its build, and the `site` e2e project (axe on every page in both colour schemes).

**Next, for Jeremy:**
- Done 2026-10-21: live at vespercms.com on Cloudflare Pages, with `/admin` built for its cloud project (`vesper({ cloud: { project } })`).
- Done 2026-10-21: its repository connected in the dashboard through "Choose a repository VesperCMS can reach" (folder `apps/site`), so vespercms.com/admin is edited through the cloud, a second real-world use beside `vesper-github-test` ("Phase 4: progress").
- Done 2026-10-21, from the docs writers' findings: site search leaves out the index and `/search` when no page of the site uses `<Search>` (DECISIONS.md), and `vespercms`'s README matches the code, with typed `url` functions and the `upload` widget kept to forms.
- The repository link in the footer (`settings.repository`) once this repository is public.
- Pricing stays off the site until Phase 5 sets the numbers (§13.4).

## Studio additions from dogfooding (design)

Proposed 2026-10-21, and **Jeremy took every recommendation the same day: (a) on every call below, H1 included, so history is free in local and GitHub modes.** DECISIONS.md records each, under "Studio", and spec §4 and §7.4 now list history in the free modes. Step 1 (the tab title and inline code) is built; its outcome and the order of the rest are at the end.

Building vespercms.com and editing it through the cloud showed six gaps in the studio. None of them is in a phase of spec §11, so each was a product call for Jeremy, listed at the end of its item. None adds a panel: each says where it lives and what it hides behind (§10.4). Screen reader passes still wait until before launch, but each design says how it works with one.

What the code and content showed, checked 2026-10-21:
- **Tables.** vespercms.com's docs have 27 pipe tables on 9 pages, 13 of them in `reference/integration.mdoc`. The committed corpus (Jeremy's four sites, jazzy included) has 21 more. All 48 are pipe tables, and 47 are compact (`|---|---|`, one space around each cell); one is padded so its pipes line up. No content in this repository uses Markdoc's `{% table %}`.
- **Parsers.** Against the installed Markdoc 0.5.10 and micromark:
  - micromark (`.md`, `.mdx`) gives every cell an exact range, which includes its leading pipe and padding, plus the closing pipe on a row's last cell. It also gives the column alignment.
  - Markdoc parses pipe tables as Astro tokenizes them, but records only each row's line, with the alignment on each cell.
  - `{% table %}` is a built-in tag holding a `table` node. Each cell is a list item (`* text`) on its own line, a `---` line ends a row, and the first row is the header; Markdoc records each cell's line. The studio shows it today as a protected "Markdoc tag" block, and validation passes it.
  - Both read `\|` as a pipe inside a cell, code spans included (GFM's example 200). micromark also splits a cell at an unescaped `|` inside backticks, as GFM says.
- **The tab title.** The injected `/admin` page's `<title>` is `{siteName} · Vesper` (`packages/astro/pages/admin.astro`), and each screen then sets `{screen} · {siteName}` (`app/Screen.tsx`). On vespercms.com (`siteName: 'Vesper'`) the first reads "Vesper · Vesper". Once a screen opens, the product's name isn't in the tab at all.

### 1. Tables in the writing view

**Seen.** Every table is a protected block, "Table, kept as written", edited as raw pipe text in a dialog or the source view. Changing one default in the integration's options table means editing pipe syntax by hand, escaping any `|`, and keeping the column count. Agency sites have the same tables (prices, opening hours, contacts), and raw pipe text is the most developer-like thing an editor meets in the studio. The playground has one table, in the accessibility fixture.

**Design.**
- **Reading, in core.** A table becomes a block of its own kind (`kind: 'table'`) with its syntax (pipe or Markdoc), its column alignment, and for each row and cell the exact range of the content, without pipes or padding. micromark's cell ranges are trimmed to that. For a pipe table in `.mdoc`, a row scanner splits each line at unescaped pipes. For `{% table %}`, a cell is its line after `* `. As with tags, the scanner's cells must agree with the parser's: the same number per row and the same inline content in each. When they disagree, the table stays as written.
- **Which tables become writable.** A table is writable only when every cell is one line of inline Markdown the writing view already writes back (text, emphasis, strong, code, links, images, strikethrough, and chips), and every row has as many cells as the header. These stay protected blocks, named as now:
  - HTML tables, and cells with inline HTML (`<br>` for a line break is common);
  - ragged rows, which GFM fills or truncates, so a grid can't show what the page shows;
  - footnote references, reference-style links, and links with titles;
  - `{% table %}` cells that hold blocks (lists, several paragraphs, fences) or carry annotations (`{% colspan=2 %}`, `{% align="right" %}`);
  - tables inside list items or quotes, which are already inside a protected block;
  - any table whose scanner and parser disagree.
- **Saving splices cells, not tables.** Each row and column gets an id when the body loads, so a move can be told from an edit. On save, core compares the table with how it loaded:
  - an unchanged row keeps its bytes, line ending included;
  - a changed cell rewrites only its content range, so one edit changes one line of a pipe table, or one `* ` line of a `{% table %}`;
  - a moved row moves its line as it is, a new row is written in the table's style, and a deleted row goes with its line ending;
  - a new, moved or deleted column changes each row (and the delimiter row) by exactly that cell, which it must;
  - an alignment change rewrites that column's cell in the delimiter row (`:---`, `---:`, `:---:`, `---`). A `{% table %}` aligns with annotations, which keep a table as written, so it isn't offered there.

  The result is re-parsed and must read back as the intended table, or the save is refused, as `editMarkdocTag` does. The writer lives in core (`editTable`, beside `editMarkdocTag`), so local mode, GitHub mode and the cloud splice with the same code, and the admin's `bodyItems` hands a changed table to it instead of the Markdown serializer.
- **Padding** (call T1). In a compact table a changed cell is written with its row's own spacing. In an aligned table the new text is padded to the column's width when it fits, so the row still lines up. When it's longer, it gets one space on each side, and that row's pipes stop lining up. GFM ignores padding, so the page is the same either way, and no other row changes. New rows follow the same rule, and rows written without outer pipes (`a | b`, valid GFM) keep that shape.
- **Escaping.** A `|` typed into a cell is written `\|`, inside code too, as GFM asks. A cell is one line: Enter in a cell never adds a line break.
- **The editor** (call T2). A writable table is one atom node, `vesperTable`, whose view is a grid: the WAI-ARIA data grid pattern with editable cells. Each cell shows its formatting and chips. Editing a cell opens the one-line Markdown editor in place (the `fields.markdown({ inline: true })` editor, with code from item 3). Committing a cell is one ProseMirror transaction, so Ctrl+Z undoes cell by cell along with the rest of the body.
- **Inserting** (call T4). "Table" in the toolbar's Insert menu and in the "/" list inserts a compact pipe table in every format: a header row and one row, two columns.
- The source view and the raw-text dialog still edit any table as text.

**Where it lives.** In the body, as a block, framed like a tag. It has a hairline frame, the header row on `surface-sunken` as the kit's Table has it, no zebra striping, and the focused cell's ring drawn inside the cell, as menu items draw theirs. A label line above it reads "Table · 3 columns", with one "…" button, "Table actions" (an overflow button, which §10.4 allows). Row and column actions hide behind it, and behind Shift+F10 on a cell. No new colour or panel. A table wider than the column scrolls inside its own container, as the entry list does at 320px.

**Keyboard and screen readers.**
- In the text, the arrow keys select the table as a block, announced as blocks are: "Table, 3 columns and 7 rows, selected. Press Enter to edit its cells." Alt+↑/↓ move it and Delete removes it, as for a tag's block.
- Enter moves focus into the grid, onto the cell last used (a roving tabindex). The arrow keys move by cell; Home and End go to the row's ends, and Ctrl+Home and Ctrl+End to the first and last cells.
- Enter or F2 edits the focused cell, with the caret at the end. In the cell, Enter or Escape stops editing and keeps the change; Tab and Shift+Tab edit the next or previous cell. Tab in the last cell adds a row, as word processors do, and announces it.
- Escape in the grid returns to the text with the table selected, as Escape inside a frame selects the frame. Shift+Tab from the grid reaches Table actions, as Tab from inside a frame reaches its Settings button; Tab leaves the table.
- Shift+F10 (or the menu key) opens Table actions for the focused cell:
  - insert a row above or below, or a column left or right;
  - move the row or the column (also Alt+↑/↓ and Alt+←/→ on a cell);
  - delete the row or the column;
  - align the column: left, centre, right, or as written (a radio group in the menu).

  The header row can't move below a body row or be deleted: a pipe table must have one.
- The grid has `role="grid"`, a name ("Table" with its column headers), `aria-rowcount` and `aria-colcount`. Header cells are `columnheader`, the others `gridcell`, and rows carry `aria-rowindex`. NVDA and JAWS switch to focus mode in a grid and read each cell with its column header. The cell's editor is named by its column and row ("Default, row 3").
- Changes are announced in the body's polite live region: "Row added below row 3.", "Column Default moved left.", "Row 4 deleted.", "Column Default aligned right."
- The accessibility rule for a table without a header row keeps working, on the file as written.

**Tests.**
- Core:
  - reading both syntaxes: alignment colons, escaped pipes, code spans holding pipes, compact and aligned tables, rows without outer pipes, CRLF;
  - every kind of edit changes only the bytes it must: one cell's range, one row's line, one column's cells;
  - a save is refused when its result would read back differently;
  - the scanner agrees with Markdoc and with micromark;
  - a snapshot like `tag-edits.md`: one cell edit per table in every test file.
- Corpus: vespercms.com's docs (Jeremy's own), the playground, and the committed four-site corpus, jazzy's 108 Markdoc files among it. Each table is either writable or kept with a reason. Editing each table's first cell changes only that cell, and opening and saving with no edit changes nothing. The count of tables kept as written is reported, to see what real content needs.
- Admin (jsdom): the grid's keys in both modes, Table actions, the announcements, and axe. `fidelity.test.ts` also types into every cell of every writable table.
- e2e (`studio`, keys only), on new playground fixtures: an aligned price table in Markdown, opening hours as a `{% table %}` (kept as written until it's built, under T3's (a)), a table inside a callout, and one kept as written. It edits a cell; adds, moves and deletes a row and a column; aligns a column; and tabs past the last cell. The file is checked byte for byte after each save. axe runs with the grid focused, a cell being edited, and the menu open.
- Docs: `content/markdoc-and-mdx.mdoc` says how tables are edited and which stay as written. CLAUDE.md gains a rule: change a table through `editTable`.

**Size.** Large, the largest item: about 15 commits, for core's reading and writing, the grid and its menu, fixtures, tests and docs. Fewer if `{% table %}` waits (call T3). No new dependency: the grid uses the kit's React Aria pieces and the compact editor.

**Risks.**
- Edge cases where a parser splits cells differently from the scanner, such as a backslash before an escaped pipe, or markdown-it (inside Markdoc) against micromark. The agree-or-keep rule leaves those tables protected, never wrong, and the corpus count shows how often it happens.
- Focus moving between the document, the grid and a cell's editor, inside ProseMirror. The chips' caret problems on a Mac (DECISIONS.md, "A chip is non-editable once") came from nested non-editable elements. The grid is one atom node whose view owns its focus, which keeps ProseMirror's caret walk out, but the e2e tests should cover the grid's edges on macOS too.
- An aligned table edited many times drifts out of line. That's the cost of the splice rule (call T1), and only one table in 48 is aligned.

**Free or paid.** Free, as the body editor is.

**Calls.**
- **T1. Padding when a cell changes in an aligned table.**
  - (a) Pad to the column's width when the text fits, else one space on each side, so only that row's line changes. Recommended: one edit changes one line, as the splice rule and "No unrelated diff" (DECISIONS.md) ask.
  - (b) Re-align the whole column. Tidy source, but changing one price rewrites every row in history, and "No unrelated diff" would need a dated exception.
  - (c) Never pad. The least code, but an aligned table goes ragged on its first edit, even when the text would have fit.
- **T2. How a table is edited.**
  - (a) A grid, as above. Recommended: the keys are predictable, and screen readers treat a grid as one thing.
  - (b) A table inside the text (`prosemirror-tables`, already part of `@tiptap/pm`), typed into like a word processor. Quicker to type across, but the arrow keys move through text rather than cells, screen readers' table commands are unreliable inside an editable region, and cell-by-cell splicing would have to map ProseMirror's own table model back to the source.
- **T3. Which tables come first.**
  - (a) Pipe tables first, and `{% table %}` when a site uses one. Recommended: every table in vespercms.com and the corpus is a pipe table, and none uses `{% table %}`. It stays a protected block meanwhile, and the design above already covers it.
  - (b) Both in one step. The grid and cell editor are shared, and `{% table %}`'s writer is small, but it adds a second syntax to test with no content to test it on.
- **T4. Inserting a new table** from Insert and "/". (a) Yes, a compact pipe table. Recommended. (b) Edit existing tables only.

### 2. History for an entry

**Built 2026-12-30**, to a clickable design Jeremy approved that day, which changed four things below: a pane beside the entry instead of a drawer (and not in the address), what each field says now, deleted entries, and forms made in the studio. What was built and why is in `DECISIONS.md` ("History comes from git in every mode"); the text below is the October design.

**Seen.** Spec §7.4 says history "comes from git", and §10.3 puts it in the editor's "…" menu, but nothing shows who changed an entry or when, and nothing brings an earlier version back. On vespercms.com every docs change is a cloud publish, so its history exists only on GitHub, out of an editor's reach. PLAN.md's Phase 4 defaults said history waits for its own step after Phase 4.5.

**Design.**
- **Storage.** `StorageAdapter` gains two optional methods, present only where there's history:
  - `history(path, { cursor? })` returns a page of versions, newest first. Each has the commit, the path at that time (it differs across a move), the file's blob SHA, the time, who made it, the summary, and whether the studio made it (a `Vesper-Collection` trailer);
  - `readAt(path, commit)` returns that version's bytes.

  The memory adapter implements both, and `runStorageContract` tests them for every adapter that has them.
- **Who.** For a cloud publish the author is the app's bot, so the names come from its `Co-authored-by` trailers. Those are lists since 2026-10-21: the publisher first, then each draft's authors, with their IDs in `Vesper-Editor` in the same order. History comes after the cloud's half of that is live. In GitHub mode the editor is the author; in local mode, whoever made the commit. Names only, never email addresses. A change made outside the studio shows its author and "Changed outside the studio", with the first line of its message below in muted text.
- **Local mode** (`astro dev`). When the site's folder is inside a git repository, the dev API runs `git log --follow` and `git show` with `execFile` (no shell, the path after `--`), and only for files inside the site that a collection owns. When the working file differs from its last committed version, the list starts with "Saved on this computer, not yet in history". With no git, there's no History (call H2).
- **GitHub mode.** One GraphQL request per page of 20: the branch's `history(path:)`, with each commit's `file(path:)` for its blob (to be checked against GitHub's docs before building, as Phase 3 did). Bytes come by blob SHA through the existing IndexedDB cache, checked against the SHA. GitHub's history for a path doesn't follow a move, so at the commit that added the path, one REST call (`GET /commits/{sha}`) reads its files, and a `previous_filename` continues the history under the old path. The fake GitHub answers both from `git log` over its real repository.
- **The cloud.** A contract change in `@vespercms/core` first (CLAUDE.md, "The cloud"):
  - `GET /sites/{site}/history?path=…&cursor=…` returns `{ versions: HistoryVersion[]; cursor?: string }`, with each version's commit, path, blob version, time, `by` (names, and member IDs from `Vesper-Editor`), summary, and whether the studio made it;
  - `GET /sites/{site}/history/{commit}?path=…` returns that version's bytes. The API resolves the blob from that commit's tree and refuses a path outside the site's folder (a monorepo's other code) or a commit not on the branch. `POST /blobs` keeps serving only the head's tree and drafts, so it isn't widened to any blob in the repository;
  - restoring needs no endpoint: it's an ordinary draft save, checked by `changeAccess` like any other.

  `runCloudContract` gains: two publishes list newest first, with their editors from the trailers; a moved page keeps its earlier versions; a version outside the site's folder is refused; viewers can read history. `CloudClient` and `scripts/cloud-fake.mjs` follow. The cloud's repository then runs history over the git proxy and caches each page by path and head commit in the site's Durable Object, since an older page never changes.
- **Entries, in `ContentService`.** `history(collection, id)` maps the entry to its file. For a `file()` collection, where entries share one file, it keeps only the versions in which this entry's own JSON changed (each version read through the SHA cache). `readVersion(collection, id, commit)` returns an `EntryDocument` with status `read-only`, read with the same reader as today.
- **Viewing** (call H3). An earlier version opens in the editor's own form, read-only, as a viewer sees it. A line above the title names the fields that differ from now, each a link to its field, and each of those fields says "Changed since this version" in its description: words, no colour.
- **Restoring.** "Restore this version" loads that version's raw values and body into the editor as unsaved changes, and nothing is written yet. In local and GitHub modes, Save or Publish writes them through the usual splice and checks. In the cloud, autosave makes it a draft, as spec §7.4 says, and it publishes or goes to review like any draft. The change set's summary says "Restore “Harbor at dawn” to the version of 14 October", with a `Vesper-Restored-From` trailer, so history can say so later. A restore never moves the file back to an old path. If a restored version uses an image that has since been removed, the save is refused in plain words, naming the image.

**Where it lives.** "History" in the editor's "…" menu, as §10.3 lists it, opening a drawer (the Details and notes pattern). The drawer lists versions newest first: when (in the site's time zone, as dates are shown), who, and the summary. Each row is a link to `#/c/<collection>/e/<id>/history/<commit>`, so a version survives a reload with no rewrite rules. "Show earlier" loads the next page. While a version is open, the editor's bar has a back link ("Back to the current version"), the version as status text, and "Restore this version" as the one primary button, in Save's place.

**Keyboard and screen readers.**
- History is a menu item. The drawer is modal: focus goes to its heading, Tab moves through the versions, and Escape returns to the "…" button.
- Each version's link has a full name: "14 October 2026, 3:20 pm, Jeremy Bise: Update “Harbor at dawn” in Blog posts".
- Opening a version focuses the screen's heading, as every screen does, and the heading names it: "Harbor at dawn, version of 14 October 2026, 3:20 pm".
- Fields are read-only, not disabled, so they stay in the Tab order and their values can be read. The differences line is a list of links that move focus to each field, as the error summary's do.
- After a restore, focus returns to the heading, and the status announces "Restored the version of 14 October. Not saved yet." (in the cloud, "Draft saved" follows, as usual).

**Tests.**
- Core:
  - history over the memory adapter, over a temporary git repository (local), and over the fake GitHub: newest first, authors from the author or the trailers, a move followed, paging;
  - a `file()` entry's versions filtered to its own changes;
  - restoring through `ContentService` gives the earlier values, spliced, and refuses a missing image.
- Contract: `runCloudContract`'s new cases, against the fake cloud here and the real API in the cloud's repository.
- Admin (jsdom): the drawer, a read-only version, the differences line and its links, restoring into unsaved changes, and axe.
- e2e:
  - `github`: publish twice, open the first version, restore and publish; the bare repository's file equals the first version's bytes when nothing else changed;
  - `cloud`: a restore becomes a draft;
  - `studio`: the throwaway site copy is made a git repository of its own, with one commit, then saved and restored. A unit test checks that a folder outside any repository gets no History item.
- Docs: a "History" page under Content, and the integration's README.

**Size.** Large: about 12 commits here (storage, three adapters, the contract, services, the drawer and the version view, tests, docs), plus the history endpoints in the cloud's repository.

**Risks.**
- GitHub's rename detection misses a move whose file changed a lot. History then stops at the move; a move made by the studio rewrites only links, so it should be found.
- Old versions can hold text removed on purpose (a phone number published by mistake). History shows them to everyone who can open the studio, as GitHub already shows them to everyone with access to the repository. The docs should say that removing something from history is a git task.
- Rate limits in GitHub mode: one GraphQL request per 20 versions, plus one per move, with bytes cached by SHA.
- Scheduling (Phase 4.5) publishes by rebuilding, with the date already saved in the entry (D18), so History shows the save that set the date, not the moment it went live. That save's summary should name the schedule ("Schedule “Open house” for 3 November") so the list reads well.

**Free or paid** (call H1). Free in local and GitHub modes, and part of the cloud: Jeremy's call, 2026-10-21.

**Calls.**
- **H1. Free or paid.**
  - (a) Free in local and GitHub modes, and part of the cloud. Recommended: it's git's own data, read with the editor's own sign-in, and costs the cloud nothing in those modes. The paid parts stay what only the cloud does: restore as a draft, review.
  - (b) Cloud only, as spec §7.4 places it. Local and GitHub users keep git's own tools.
- **H2. Local mode without git.**
  - (a) No History item. Recommended: an Astro site without git is rare, and git is history.
  - (b) Vesper keeps a copy of each save in `.vesper/history/`, which duplicates git and needs pruning.
- **H3. How an earlier version is shown.**
  - (a) The entry's own form, read-only, with the fields that differ named and marked in words. Recommended: editors see content, not file syntax, and every widget already has a read-only state.
  - (b) The two files' text side by side, as the cloud's conflict compare does (`ConflictCompare`). Cheaper, but it's YAML and Markdown source.

### 3. Inline code in one-line Markdown fields

**Seen.** The compact Markdown editor turns code off (`code: false` in `packages/admin/src/widgets/markdown.tsx`), so a value with backticks loses its code span, text and all: Tiptap's parser drops it, the round-trip check compares two parses that both lack it, and the field opens without it (corrected 2026-10-21; this first said the field fell back to plain text, and step 1's outcome has the fix). vespercms.com's home page writes `src/content.config.ts`, `markdoc.config.mjs` and `meta()` as plain words for that reason (DECISIONS.md, "vespercms.com is a plain Astro site edited with Vesper"; CLAUDE.md has a rule for it). The site renders these fields with micromark, which already turns backticks into `<code>`.

**Design.** Turn on Tiptap's `code` mark in the compact editor, in inline and multi-line fields alike, and add a Code tool after Italic, with the body editor's icon, name, ⌘E shortcut and tooltip. The round-trip check stays: a value the editor can't write back as it is still falls back to plain text. (A code span holding a backtick, written with a double fence, turned out to round-trip.) Nothing is rewritten until someone edits the field. Then vespercms.com's home copy gets its code formatting, edited in the studio as a check, CLAUDE.md's rule keeps only its "no unions" half, and `content/fields.mdoc` says the compact editor has code.

**Where it lives.** One more tool in the field's own formatting toolbar. Icon-only formatting tools are already the §10.4 exception for this editor and the body's.

**Keyboard and screen readers.** The tool is a toggle in the field's toolbar: one Tab stop, the arrow keys along it, and Escape from the text reaches it. It's named "Code", with `aria-pressed`, `aria-keyshortcuts`, and the tooltip "Code ⌘E" on hover and keyboard focus. ⌘E (Ctrl+E) toggles it from the text. Screen readers read code as text; NVDA names it when formatting reports are on.

**Tests.** Widget tests: a value with code opens in the editor, not the fallback; code is toggled by key and by the tool; an unchanged value isn't rewritten; a value with a backtick inside code falls back; axe. The `site` e2e project already renders the home page.

**Size.** Small: two or three commits (the widget and its tests, then the site's copy, the docs and the rule).

**Risks.** Tiptap's serializer with code beside bold or links. The round-trip check catches anything it can't write back, so the worst case is the plain-text fallback, never changed content.

**Free or paid.** Free.

**Calls.**
- **C1. Which fields get code.**
  - (a) Every Markdown field. Recommended: backticks are core Markdown, and every common renderer (micromark, marked, remark) handles them.
  - (b) Opt-in, with `fields.markdown({ code: true })`. A field that shouldn't have code stays as it is, but every site that wants it has to find the option, vespercms.com included.

### 4. Duplicate an entry, and copy links

**Seen.** A new docs page that looks like an existing one starts empty, so its fields are retyped. Pointing a colleague at an entry means copying the address bar, and the page's own address means opening it with View on site first. Spec §10.3 puts "duplicate" and "copy link" in the editor's "…" menu. The design pass listed both as not built.

**Design.**
- **Duplicate** opens a copy as an unsaved new entry, at `#/c/<collection>/e/<id>/copy`:
  - every raw value and the body are copied, and the title gets " (copy)";
  - fields that hold the entry's own address (the `slug` widget's) are cleared, so the copy gets its own, and the file name comes from the title at the first save, as for any new entry;
  - images are shared, never copied, and keep their focal points and crops;
  - in the cloud, the first save is by hand, as for any new entry (DECISIONS.md).

  Saving sends `copyOf: { id, version }` with the new entry. The service reads the original at that version, splices the edited values into its text, and writes the result at the new path (`expectedVersion: null`). So the copy keeps the original's comments, key order and body bytes, through `writeEntryFile` like any save. The services run in the browser in GitHub mode and the cloud, so the cloud's contract doesn't change. In a tree collection the copy goes right after the original among its siblings, in one change set with the folder's `_order.yaml` (`PageService`). In a `file()` collection it's appended as new items are. Singletons have no Duplicate.
- **Copy page address** copies the entry's page address: the one View on site opens, with Astro's `site` in front when it's set, so a link copied in local mode is the live one. It's offered only where View on site is.
- **Copy editing link** copies the studio's address for the entry (`/admin/#/c/<collection>/e/<id>` under Astro's `base`), which survives a reload on any host. In GitHub mode and the cloud, a colleague who opens it signs in and lands on the entry, as the review emails do.
- After a copy, the bar's status text reads "Link copied" for a few seconds (it's a polite status, so it's announced): no toast. Where the Clipboard API isn't there (a site served over plain `http`, or a refused permission), a small dialog shows the link in a read-only field, selected, with "Press Ctrl+C to copy" (⌘C on a Mac).
- **Function-form URLs** (the 2.6 follow-up). They have no View on site today, and would have no Copy page address. GitHub mode and the cloud already load `vesper.config.ts` in the browser, so the editor can run the function there, and in local mode the dev API can answer.

**Where it lives.** The editor's "…" menu, which then reads: View on site, Copy page address, Copy editing link, Duplicate, History, then the danger items (Discard draft…, Delete…). The outline's row menu gains Duplicate. Phase 4.5's Schedule dialog may want this menu too, so its place is agreed with that design. No new buttons or colours.

**Keyboard and screen readers.** Each is a menu item with an icon beside its words. Duplicate moves to the copy's screen, whose heading takes focus ("New blog post, a copy of Harbor at dawn"), and the status reads "Not saved yet". The copy items keep focus on the "…" button and announce "Link copied". The fallback dialog puts focus in its selected field.

**Tests.**
- Core: a copy splices into the original's text (comments and order kept, only the changed values differ); a tree copy is placed after its original in one change set; a `file()` copy; slug fields cleared; a copy needs edit access at its new path (`changeAccess`).
- Admin (jsdom): the menu items per mode and entry kind, the copy's status, the clipboard and its fallback, and axe.
- e2e: duplicate and save in `studio` (the new file checked byte for byte against the original, less the changed lines) and in `github` (one commit).

**Size.** Medium: about 6 commits.

**Risks.** A field that must be unique but isn't a slug (an external ID, say) gets copied. The schema's own refinements, or the build, catch it. A later hint (`.meta({ copy: false })`) could clear it, if a site needs one.

**Free or paid.** Free.

**Calls.**
- **D1. What a copy starts as.**
  - (a) An unsaved new entry with every value copied, " (copy)" after its title, and slug fields cleared. Recommended: nothing is written until the editor saves, as with any new entry.
  - (b) The same, but marked `draft: true` when the collection has a boolean `draft` field. Safer against publishing by accident, but surprising when a copy saved on purpose doesn't appear.
  - (c) Saved at once, then opened. One step less, but the folder fills with abandoned copies.
- **D2. A page with subpages, in a tree.**
  - (a) The page alone. Recommended: copying a section is rare, and it would be a move-sized change set.
  - (b) Also "Duplicate with its subpages".

### 5. The ⌘K command palette

**Seen.** Spec §10.3 puts "a search/command palette (⌘K)" in the top bar, and the design system shows it; the design pass listed it as not built. On vespercms.com, reaching a docs page means opening the Content menu, then the outline, then expanding sections. Every entry is reached by browsing.

**Design.**
- A dialog with a search field and a list of results, built from React Aria's `Autocomplete` (in the installed react-aria-components 1.22.1, so no new dependency), in the kit as `CommandPalette`.
- **What it finds** (call P2): entries by title, address and file name, across every collection the member can edit (the same grant filters as lists, so the cloud hides what someone can't change); "Go to" places (Home, Media, Redirects, Changes in the cloud); "New …" for each collection. In the editor, also the current entry's actions: History, Duplicate, and the two copy links. Each command shows its shortcut, which is the design pass's "shortcuts in menus" too.
- **Data.** The entry lists the studio already loads (`EntrySummary`), fetched for every collection the first time the palette opens, then kept for the visit. In GitHub mode and the cloud that reads each entry once, through the SHA cache. Matching is the studio's own: a prefix of the title, then of a word, then anywhere. No fuzzy-search library.

**Where it lives.** A quiet "Search" button (an icon beside the word) in the top bar of every screen except the editor, whose bar holds the entry's own controls. Under 640px, where the top bar already leaves out Vesper's mark for room, "Search…" is the first item of the Content menu instead: no icon-only button. ⌘K (Ctrl+K) opens it on every screen, the editor included (call P1). It's a dialog, on glass like other dialogs, with no primary button.

**Keyboard and screen readers.**
- ⌘K or the button opens it with focus in the field. The field is a combobox: ↑ and ↓ move through the results (virtual focus, `aria-activedescendant`), Enter opens one, and Escape clears the text, then closes the palette and returns focus to where it was.
- Results are grouped (Entries, Go to, Create), with group labels. Each entry's name includes its collection ("Harbor at dawn, Blog posts"), with its address as the description.
- The count is announced politely as the results change ("12 results"), once typing pauses, so it doesn't speak on every keystroke.

**Tests.** Unit: matching and ranking, grant filtering, and the commands per screen. Kit (jsdom): the combobox's keys, groups, the announcement, and axe. e2e (`studio`): ⌘K from Home, type, Enter opens the entry; ⌘K inside the body opens the link dialog, not the palette; Escape returns focus to where it was; axe with the palette open.

**Size.** Medium: about 7 commits.

**Risks.** The first open on a large site in GitHub mode reads every entry; it shows "Loading entries…" meanwhile, and GraphQL batches of 50 keep it to a few requests. ⌘K means Link inside text (call P1).

**Free or paid.** Free, within one site. A palette that jumps between an agency's sites is the site switcher's job (§10.3), which is the cloud's and would be paid.

**Calls.**
- **P1. The shortcut.** ⌘K is already Link inside the body editor and the compact Markdown fields.
  - (a) ⌘K opens the palette everywhere except inside a text editor, where it stays Link. Escape (which moves focus to the editor's toolbar), then ⌘K, opens the palette from there. Recommended: both are the common conventions, and neither moves.
  - (b) ⌘K always opens the palette, and Link moves to another key.
  - (c) Another key for the palette, such as ⌘/ (Ctrl+/), and ⌘K stays Link everywhere.
- **P2. What it searches.**
  - (a) Titles, addresses and file names, plus the commands above. Recommended.
  - (b) Body text too. Needs an index of every body; in GitHub mode and the cloud, that means reading every body on first open.

### 6. The tab title on Vesper's own site

**Seen.** "Vesper · Vesper" in the tab, from `{siteName} · Vesper` with vespercms.com's `siteName: 'Vesper'`. Each screen then sets `{screen} · {siteName}`, so the product's name was only ever in the tab until the first screen opened.

**Design and calls.**
- **N1. The title.**
  - (a) The page's own title follows the screens' pattern: "Studio · Highlands College", and "Studio · Vesper" on vespercms.com. Vesper's name leaves the tab, as it already does once a screen opens, and the favicon is Vesper's mark. Recommended: one pattern everywhere, and one less thing for white-label (Phase 9) to replace.
  - (b) Keep `{siteName} · Vesper`, and drop the suffix when the name is Vesper's own (in any case).
  - (c) Change only vespercms.com's `siteName` (to "vespercms.com", say). That also changes its top bar and its search page's title, and works around the studio instead of fixing it.

Where, keyboard, tests and size: one line in `admin.astro`, its static-build test, nothing to operate. Free.

### Other studio items worth grouping

From the follow-up and "Not built" lists above, briefly:
- **With item 4:** View on site for function-form URLs (Phase 2.6's follow-up), folded in above.
- **With item 5:** shortcuts shown in menus (the design pass's list), shown in the palette and in the "…" menus' items.
- **With item 1:**
  - pasting a table from a spreadsheet or a document (HTML or tab-separated) as a new pipe table;
  - task lists, footnotes and links with titles, which also stay protected blocks; each could follow tables, under the same round-trip rule.
- **With item 2:** restoring a deleted entry, from the history of its collection's folder.
- **Small, any time:**
  - a light and dark switch for the studio (it follows the system), kept per viewer in `localStorage` (designed and decided since, as item 3 of "Studio layout and fields", below);
  - DECISIONS.md's open caret item: with a chip selected, ⇧⌘← leaves a caret before it (listed again in item 4 of "Studio layout and fields");
  - a spinner on a pending button;
  - tags shown inside the combobox's field.
- **Cloud, later:** dismissing an accessibility note (Phase 2.8: cloud drafts could hold it); the site switcher in the top bar (§10.3), for members of several sites.

### Recommended order, and Phase 4.5

1. **The title (6) and inline code (3):** a few commits, now. They touch only `admin.astro` and the Markdown widget, which 4.5 won't, and vespercms.com's home copy can use code straight away.
2. **Duplicate and copy links (4),** before 4.5's studio work, so 4.5's Schedule dialog joins a "…" menu whose shape is settled. The two designs settle the menu's order together.
3. **Tables (1),** in its own worktree while 4.5 is built. It touches only `packages/core/src/body`, `packages/admin/src/body` and the playground's new fixtures, none of which 4.5 needs (4.5 is build-time filtering, rebuild templates, the Durable Object's alarms and the Schedule dialog). It also needs the compact editor's code from step 1.
4. **History (2),** after Phase 4's `Co-authored-by` lists (it reads them to name editors) and after 4.5, as Phase 4's defaults already said. It changes the cloud's contract and repository, and 4.5 changes the cloud too, so the two contract changes go one at a time.
5. **The palette (5),** last or beside History. It lists the actions from 4 and 2, so it's best built after them.

Each lands as its own step with its own outcome note here, as "Icons (after the design pass)" did. They aren't phases, so the phase status table doesn't list them.

**Step 1: outcome (2026-10-21).** Built as designed:
- **The tab title.** `/admin`'s own title is "Studio · {siteName}" (`packages/astro/pages/admin.astro`), so every title the studio sets is the screen, then the site. The static e2e test reads it from the built page before the studio runs.
- **Inline code.** The compact Markdown editor has code, with a Code tool after Italic (⌘E, Ctrl+E elsewhere), in inline and multi-line fields. Widget tests: code shows and an unchanged value isn't rewritten; the tool and Ctrl+E toggle it, and the save holds backticks; a code span holding a backtick (`` ``a`b`` ``) opens in the editor and is kept as written; axe.
- **Docs and rules.** `content/fields.mdoc` and `vespercms`'s README list code. `vesper agents` describes one-line Markdown as "bold, italic, code and links" (its snapshot and `apps/site/AGENTS.md` regenerated). CLAUDE.md's rule for vespercms.com keeps only "no unions", and DECISIONS.md's entries say they're built.
- **vespercms.com's home page** uses code for `src/content.config.ts`, `meta()` and `markdoc.config.mjs`, edited in the studio on the 4408 preview: Shift+arrows and Ctrl+E for two, the Code tool for one, then Ctrl+S. The save changed only those three values, adding backticks and nothing else, and the page renders them as `<code>`. In the app's browser pane, typing backticks around text didn't turn it into code (the pane inserts text without key events, so Tiptap's input rule never ran), so the tool and the shortcut are the way in.
- **Checks:** typecheck, lint, the format check and `vesper agents --check` pass. Vitest: 4,267 passed, 3 skipped. `npm run e2e`: 164 passed and 2 skipped (the macOS-only keys), after building the playground and the site. Not done: a screen reader pass (with the rest, before launch).
- **The fallback check, fixed afterwards.** The round-trip check missed whatever Tiptap's parser drops, since it's gone from both sides: a strikethrough, an image, a quote, a rule, a table, a code block, a task list's boxes, a link definition, and in a one-line field a list. Such a field opened without it, and the first edit saved that. `fits()` now first walks marked's tokens and falls back on any the editor doesn't hold, on a GFM footnote and on a named character reference Tiptap doesn't decode (`&nbsp;`). The walk replaced the raw HTML test, so code holding `<` and autolinks open in the editor. Widget tests cover each of those, in one-line and multi-line fields, an edit that keeps the strikethrough, the values the editor does hold, and code ending in a space; the `site` e2e project reads `<title>Studio · Vesper</title>` from vespercms.com's built `/admin/`. Typecheck, lint and the format check pass; Vitest: 4,270 passed, 3 skipped. `npm run e2e` wasn't run for the fix (DECISIONS.md, "The compact Markdown editor checks marked's tokens before the round trip").

**Step 2: outcome (2026-10-26).** Duplicate and copy links (item 4), built as designed apart from what DECISIONS.md's entry lists ("Duplicate starts an unsaved copy that keeps the original's text"):
- **Core.** `SaveRequest.copyOf` (the original's ID). `ContentService` writes a copy as the original's text with the copy's values and body spliced in, through the same writers as a save, keeping its extension. A copy in another folder has its file-relative paths rewritten, as a move does. `PageService` puts a tree copy right after its original in `_order.yaml`, in the same change set, when the order lists the original. The services run in the browser in GitHub mode and the cloud, so the cloud's contract is unchanged.
- **The studio.** `#/c/<collection>/e/<id>/copy` opens the copy: values copied (`editor/copy.ts`), " (copy)" on the title, slug-widget fields and a top-level `slug` cleared, images shared with their focal points and crops. Its heading takes focus ("New entry, a copy of …"), the status reads "Not saved yet", and in a tree it says which page it goes under. The editor's "…" menu reads View on site, Copy page address, Copy editing link, Duplicate, then Discard draft… and Delete…; the outline's row menu has Duplicate after Add child page, where the grant covers the parent's folder. A copy says "Link copied" in the bar's status for four seconds, and where the clipboard refuses, a dialog shows the link focused and selected with "Press Ctrl+C to copy." (⌘C on a Mac).
- **Function-form URLs** (Phase 2.6's follow-up) have View on site and Copy page address, from the site's page list.
- **A keyboard pass** in the app's browser pane, on the 4402 preview, without saving: the menu by arrow keys, Duplicate to the copy's focused heading and its note, and the copy-by-hand dialog. It found that closing a dialog opened from any "…" menu (Delete… too) dropped focus to the page. The kit's `Menu` now runs an action once the menu has closed, from its button (DECISIONS.md, "A menu's action runs once the menu has closed, from its button"), and the pass was repeated by mouse and by keyboard.
- **Docs.** `getting-started/first-edit.mdoc` lists the menu's items and what Duplicate does; it and `content/pages-and-urls.mdoc` add Duplicate to the outline's menu.
- **Checks.** Typecheck, lint and the format check pass. Vitest: 4,395 passed, 3 skipped, with new tests for core's copies (line endings and styles kept, a slug-made ID, an original that's gone, a copy in another folder, a tree copy and its order, an `.mdx` copy, an order that doesn't list the original), the copy's values, the routes, and the studio (the menu's order, Duplicate and its save, Copy editing link and its status, the page address on Astro's `site`, the copy-by-hand dialog, a function-form URL, no Duplicate for raw frontmatter, and Duplicate in the outline). e2e: `studio`, `github` and `cloud` pass, 53 tests, with a copy saved in local mode and checked byte for byte against its original, the clipboard read back in Chromium, focus back on the "…" button after both dialogs, and a copy published in GitHub mode as one commit adding one file. CI green on GitHub (run 40366174657), every e2e project included: 175 passed, 2 skipped.
- **Not done:** a screen reader pass (with the rest, before launch).

**Step 3: outcome (2026-10-26).** Tables (item 1), built beside Phase 4.5 in their own worktree, as designed apart from what DECISIONS.md's entry lists ("Tables are edited as a grid, and a save splices cells"):
- **Core.** A pipe table is a block of kind `table` (`BodyTable`: each line's and cell's exact range, and the column alignment), read by a scanner that follows the format's parser and must agree with it: micromark's cell ranges in Markdown and MDX, and in Markdoc each cell read back in a table of its own. Cells hold only inline Markdown the writing view writes back, with chips; anything else, ragged rows, Markdoc annotations and `{% table %}` stay protected blocks. `editTable` writes an edited table as designed (unchanged rows byte for byte, a changed cell between its pipes, padded in an aligned table, rows as whole lines, columns as one cell per line, alignment in the delimiter row), and a new one compactly, and parses its result again before returning it.
- **The studio.** `vesperTable`, one atom whose view is the grid (`body/TableView.tsx`), with the keys, Table actions, alignment choice and announcements the design lists, and the cell edited in place. "Table" is in the Insert menu and the "/" list in every format, opening with its first header cell being edited. `bodyItems` hands a changed table to `editTable`; the grid checks each change with it first, so a save can't be refused for a table.
- **In the browser pane,** on the 4402 preview: the keyboard path from the text into the grid and back, a cell edited and saved through the dev API (written padded to its right-aligned column, and a new row to the columns' widths, every other line untouched), and Table actions by Shift+F10. It found two bugs that jsdom couldn't: StrictMode ended a cell's editing as it opened, and text inserted without keys while a cell had focus landed in the paragraph above. Both are fixed (DECISIONS.md).
- **Fixtures.** The tuition page has an aligned price table in Markdown; a new docs guide, "Opening hours", has a compact Markdoc table, a `{% table %}`, a table inside `{% if %}` with a chip in a cell, and a table with `<br>` in a cell (kept as written).
- **Docs.** `getting-started/first-edit.mdoc` and `content/markdoc-and-mdx.mdoc` (a Tables section) say how tables are edited and which stay as written. CLAUDE.md has the `editTable` rule.
- **Checks.** Typecheck, lint, the format check, `vesper agents --check` and `check:dist` pass. Vitest: 4,544 passed, 3 skipped. New tests: core reading and editing in every format (`table.test.ts`), the corpus (`table.corpus.test.ts`: all 48 tables in vespercms.com's docs and the corpus are writable, save unchanged byte for byte, and change one cell when edited), the admin's cells and saves (`table.test.ts`), typing into every cell of every jazzy table (`fidelity.test.ts`), the grid in jsdom with axe (`TableView.test.tsx`), and e2e (`studio/tables.spec.ts`, 6 of 6 with `--repeat-each=3`). `npm run e2e`, after building the playground and the site: 180 passed, once `markdoc.spec.ts` stepped past "Table" in the Insert menu. Merged into `main` with Phase 4.5's studio (Vitest 4,574 passed and `npm run e2e` 183 passed on the merge) and pushed; CI green on GitHub (run 40389029507), every job, the Windows tests and the Astro 6 fixture included. Not done: a screen reader pass (with the rest, before launch).
- **Open.** The cell's editor has no toolbar: formatting in a cell is by shortcut only, so someone using a mouse alone can't make text bold there. A small toolbar while a cell is edited, or the body's toolbar acting on the cell, would cover it. `{% table %}` waits for a site that uses one (call T3), and pasting a table from a spreadsheet is the follow-up the design grouped with this item.

**The calls (decided 2026-10-21):** T1 to T4 (tables), H1 to H3 (history, H1 being the tier question), C1 (code), D1 and D2 (duplicate), P1 and P2 (palette), N1 (title), each (a), as recommended. And about all six: they're built between phases, in the order above, not held for Phase 9's polish.

## Studio layout and fields (design)

Proposed 2026-10-25, and **Jeremy took every recommendation the same day: (a) on every call below, except L1, where (b) was the recommendation.** DECISIONS.md records each, under "Studio", "Content files" and "Studio design". Spec §6.3, §6.5.1, §10.2 and §10.3 now match. Nothing here is built yet; the order is at the end.

After editing vespercms.com, Jeremy found the studio "stark", with a lot of clicking back and forth. Long forms with lists were hard to scan. He wanted a light and dark switch and his picture in the user menu, and asked what's left for Markdoc tags. Each item below ends with its calls, and each call had a recommendation.

Two of the calls depart from written rules, and DECISIONS.md has a dated note for each, under "Studio design":
- the list pane (item 2) departs from spec §10.3's "single centered column" and §10.2's "not permanently visible" ("The entry list sits beside the editor on wide screens");
- GitHub's pictures in GitHub mode (item 3, call A2) narrow the rule that `/admin` never requests anything from Google or a CDN to fonts, scripts and styles ("GitHub mode loads the editor's picture from GitHub"). CLAUDE.md's wording changed when the pictures landed (2026-10-25).

What the studio showed, measured 2026-10-25 on vespercms.com's home page at 1440×1000 (the 4408 preview):
- The form is 9,628px tall, about ten screens. It holds 49 controls, 30 fieldsets and 66 Move up, Move down and Remove buttons.
- 22 of the 30 fieldsets are named "Item N (required)": 2 actions, 5 sections and their 15 points. The real names ("No second schema", "Hints where you need them") are already worked out by `itemSummary` in `packages/admin/src/widgets/group.tsx`, but only for accessible names and announcements.
- 65 of the 78 labels and legends say "(required)". Only the lists with a default and the two optional fields (Hero, Intro) don't.
- A group's legend ("Hero", "Sections") is `text-label`, 15px semibold, exactly like a text field's label (`packages/admin/src/editor/Field.tsx`), so nothing marks where a part of the page begins. Objects are `'boxed'` (`widgets/registry.ts`), so a point's fields sit two frames deep, and every item is open with its three buttons under it.
- Moving between entries is always a full screen: list, entry, back to the list, the next entry. On the editor screen the top bar holds the entry's own controls, so the Content menu isn't there either.

### 1. Fields that are easy to scan

**Seen.** As measured above. Spec §10.2's principle "typography and space do the work, not boxes" is what the nesting breaks: the form's structure is drawn with frames, and its type has one level.

**Design.**
- **Sections.** A top-level object or list (the `group` and `repeater` widgets, at the first level) becomes a section:
  - a hairline above it;
  - its legend in `text-heading-3`, holding an `h2`, as GOV.UK puts a heading inside a legend;
  - its description beneath.

  Screen reader users can then move through a long form by heading, which they can't today. Plain fields between sections keep `text-label`. Sections get `gap-10` (40px) above them, and plain fields keep `gap-6` (24px) between them.
- **No frames inside the form.** Objects lose their frame. A nested object gets an indent guide instead: a hairline on its left and `pl-4`, with its legend in `text-label`. The image and geo widgets keep their frames, since those hold a preview or a map. No new token.
- **Items as rows.** A list of objects or images shows each item as one row:
  - **The item's name.** It comes from the field a `summary` hint names. Without a hint, it's the first of `title`, `name`, `label`, `heading` and `text`, as `itemSummary` does now. Failing both, it's "Point 3", from the item's own label. An image item shows its alt text, or else its file name, with a 40px thumbnail through `useFileUrl`.
  - **A muted detail after it.** The count of its first nested list ("3 points"), or else its second text value, truncated. A problem shows as text after it: "1 problem" in `danger`, "1 note" in muted text (notes stay text, never badges).
  - **A "…" menu**, the overflow button §10.4 allows: Move up, Move down, Duplicate and Remove, with Remove as the danger item. Duplicating an item is new and costs little.
  - **Opening in place.** The row's name is the trigger of the kit's `Disclosure`, with its chevron. Open, the item's fields sit under the row behind the indent guide.
- **Which items are open** (call F1). All are closed when an entry opens, except:
  - a new item, which opens with focus on its first field;
  - items holding a field a refused save names, since the error summary's links open every item on the way to that field, as they open Details now;
  - an item a notes drawer's Go to field leads into.

  A quiet "Open all" button, which becomes "Close all", sits on the list's legend line once a list has three items, for reading everything through.
- **Closed items stay in the page.** The kit's `Disclosure` already closes its panel with `hidden="until-found"`, so the browser's find opens the item that matches, where the browser supports it. Elsewhere React Aria falls back to `hidden`, and find misses closed items. Nothing unmounts, so the editors inside keep their state and their undo history. The page renders the same controls it renders today, so mounting costs no more.
- **Stable identity.** Each item gets an id when the entry loads, as the tables design gives rows, so the open state and focus follow an item through a move. The ids never reach the file.
- **The `summary` hint**, `.meta({ summary: 'question' })` on the list, joins `META_KEYS` in `packages/core/src/schema/walk.ts`. It's the same word Markdoc tags use for their frames' summary, and it's needed only when the guess picks the wrong field.
- **Labels inside lists.** An item no longer says "Item 2 (required)": it's named by its content, and an item never says "(required)", since it either exists or doesn't. The rest of the required question is call F2.
- **Other lists.** Lists of numbers or dates keep one control per item, and the "…" menu replaces their three buttons. Lists of strings, choices and references already have their own widgets (tags, multiselect, references) and don't change. A custom widget that claims a list, like the playground's store hours, isn't affected.
- Markdoc tags' settings dialogs use the same widgets, so item 4's list attributes get rows from this.

Estimated effect on vespercms.com's home page: with every item closed, the form is the title, the summary, the hero (two fields and two action rows) and five section rows, under 2,000px. To be measured once it's built.

**Where it lives.** In the form itself. There's no new screen, panel or colour: rows are `surface-raised` with hairlines, a problem is `danger` text, and the indent guide is `border`. The "…" menu is §10.4's overflow exception. Dragging is call F3.

**Keyboard and screen readers.**
- A row's name is a button with `aria-expanded` and `aria-controls` (React Aria's `Disclosure`), named by the item and its detail: "No second schema, 3 points". Rows of a top-level list sit in `h3`s, so heading navigation reaches each section and each of its items. Deeper rows are plain buttons.
- Enter or Space opens and closes a row. Alt+↑ and Alt+↓ on a row move its item, as in the page outline, announced in the list's polite status ("Moved No second schema to position 2 of 5."), with focus staying on the row.
- The "…" button follows its row in the Tab order. Shift+F10 on a row opens it too, as "Table actions" does on a cell.
- Remove moves focus to the next row, or else the previous one, or else "Add …", and is announced, as now. Add opens the new item, focuses its first field and announces "Added point 4."
- With every item closed, the home page's Tab stops in the lists fall from 66 move and remove buttons plus every field to two per row (its name and its "…").

**Tests.**
- Unit: `itemSummary` with and without the hint, image items, the fallback name; ids survive moves and removals.
- Admin (jsdom):
  - rows named by their content;
  - opening and closing, and Open all;
  - Alt+↑/↓ with its announcement and focus;
  - the menu's items and Duplicate;
  - focus after Remove and Add;
  - a refused save opening the item with the error, and Go to field opening nested items;
  - closed panels are `hidden="until-found"`;
  - sections are `h2` and top-level rows `h3`;
  - axe with rows closed, one open, and the menu open.
- e2e (`studio`, keys only), on the playground's pages: move a section with Alt+↓, edit a field inside a point, remove one and add one. The file is checked byte for byte: only the changed lines differ. axe with an item open.
- Docs: `content/fields.mdoc` describes lists and the `summary` hint. `vesper agents` lists the hint (its snapshot and `apps/site/AGENTS.md` regenerated).

**Size.** Medium: about 7 commits (sections and frames; rows and their menu; the open state and reveal on errors; the hint through core and the manifest; tests; docs and the agent guide).

**Risks.**
- Someone who liked seeing everything at once. Open all covers that, one click per list.
- Find in a browser without `until-found` misses closed items; the fallback is Open all.
- Closed items hold Tiptap editors (the one-line Markdown fields) inside hidden panels, which must work as before once shown. jsdom can't show the browser's find either, so the e2e test checks both in Chromium.

**Free or paid.** Free.

**Calls.**
- **F1. How list items show.**
  - (a) Rows, closed when the entry opens, opening in place. Recommended: the entry stays one page, the error summary and the browser's find still reach every field, and it's the disclosure pattern screen readers already know.
  - (b) Rows that open an item in a view of its own, replacing the column, with a trail ("Home › Sections › No second schema"), as Sanity now does. Deep lists stay calm, but the rest of the entry is out of sight while you edit, Back then means two things, and a refused save has to send people into the right view.
  - (c) Rows that open an item in a dialog or drawer, as Sanity did before. Nested lists then stack dialogs.
  - (d) Keep every item open, and only restyle: sections, no frames, items named, the "…" menu. The least change, but the home page stays several screens long.
- **F2. Required and optional.**
  - (a) Mark what's optional, "(optional)", say nothing on required fields, and set `aria-required` on required controls so screen readers still say it. Recommended: in a Zod schema a field is required unless it says otherwise, so most forms have far more required fields than optional ones. vespercms.com's home page would mark 13 labels "(optional)" (Hero, Intro and the lists with a default) instead of 65 "(required)". It changes the kit's `FieldLabel`, the editor's `Field`, and spec §6.5.1's table line ("Marked required in text") for the studio. `<Form>` on public pages (§6.13) keeps "(required)", where visitors expect it.
  - (b) Keep "(required)" as now, minus list items. The least change, and the word stays on 43 labels of that page.
  - (c) Per form, whichever is rarer, with a line at the top of the form saying which. The fewest words, but a label with no mark then means different things in different entries.
- **F3. Dragging items.**
  - (a) Not in this step: Alt+↑/↓ and the menu move items. Recommended: drop targets inside open, nested lists are hard to get right, and §10.6 asks for the keyboard way anyway. Drag can follow later with React Aria's drag and drop, as the outline has it.
  - (b) A drag handle on every row now (an allowed icon-only button). More code, and nested lists need drop rules.

### 2. The entry list beside the editor

**Seen.** The back-and-forth Jeremy described: going from one entry to the next is a full screen each way. From one vespercms.com docs page to its neighbour means back to Docs, finding it in the outline, and opening it. The editor screen's bar has no Content menu, so even another collection is two screens away. Spec §10.3 asks for "a single centered column, about 720px max", and §10.2's first principle says everything but the document is "one click away, not permanently visible".

**Design** (call L1's (b)).
- **When.** At 80rem (1280px) and wider, the editor screen shows its collection's list in a pane on the left, 18rem wide, beside the 720px column. The pane, a 2.5rem gap and the column fit in the top bar's 72rem container (65.5rem plus its padding), and the two are centred together. Narrower, including 200% zoom on most laptops, nothing changes: the column alone, with its back link. That's above the Details drawer's 68.75rem, so Details still opens as a drawer over the right side whenever the pane shows.
- **What it shows.**
  - A flat collection, or a `file()` one: a search field, then the entries. Each shows its title with the list screen's muted "who · when" beneath, and its status as text when it isn't plainly published ("Draft"). Sorting and the status filter stay on the list screen.
  - A tree collection: the outline, read-only, with expanding, collapsing and links. Moves, order and the row menus stay on the Pages screen, so `PageService`'s rules don't change.
  - A singleton: no pane, since there's nothing to list.
  - "New post" (the collection's own word) as a quiet button at the pane's foot. The editor's one primary button stays Save or Publish.
- **Moving between entries.** Opening another entry swaps the column. The pane keeps its scroll, search text and open rows for the visit. Unsaved changes ask first, through the leave dialog the router already has ("Leave without saving?", `app/App.tsx`). In the cloud, autosave has already made a draft, so nothing asks.
- **Keeping up.** After a save, the pane shows the new title and status. A deep link straight into an entry loads the list for the pane: the same summaries the list screen reads, through the SHA cache in GitHub mode and the cloud. In the cloud, the pane shows what the list shows (`shownTo`, `fileAccess`).
- **Showing and hiding** (call L2). Beside the editor bar's back link, a quiet "List" button with the sidebar icon beside the word shows and hides the pane (`aria-expanded`, `aria-controls`). It appears only at the pane's width. The choice is kept per viewer in `localStorage`. The back link still goes to the full list screen.
- **Navigation levels.** On the editor screen the pane is the only navigation, since the bar holds the entry's controls. The list and Home screens don't change, so §10.4's "two levels at once" holds.
- **Phase 7's preview** (side by side) takes the pane's place while it's on: editor and preview, never three columns.

**Where it lives.** The editor screen, on wide screens only. The pane is `surface` with a hairline on its right. The current entry has `glow-selected` and `aria-current="page"`, in that glow's named place ("the current item"). There's no new colour. It departs from §10.3's single column and §10.2's "not permanently visible": the dated note is in DECISIONS.md ("The entry list sits beside the editor on wide screens"), and spec §10.2 and §10.3 say so.

**Keyboard and screen readers.**
- The pane is a `nav` landmark named for the collection ("Docs"). It comes before `<main>` in the page, as it does on screen: `Screen` gains a slot for it outside `<main>`, so the screen's `h1` stays the first thing in `<main>`.
- The entries are one Tab stop: a React Aria `GridList` of links, or the kit's `Tree` for an outline. The arrow keys move, Home and End jump, typing finds an entry, and Enter opens one. A 60-page docs tree is then one Tab stop, not 60.
- Opening an entry moves focus to the editor's heading, as every navigation does now, so focus lands where the person asked to go. Shift+Tab from the heading reaches the pane's list again, and "Skip to content" passes the pane.
- The List button's state is read as expanded or collapsed.

**Tests.**
- Admin (jsdom, `matchMedia` mocked as the Details tests do):
  - the pane above and below its width;
  - flat, tree, `file()` and singleton collections;
  - search;
  - the current entry marked;
  - opening another entry keeps search and scroll;
  - unsaved changes ask;
  - the toggle is kept;
  - focus after opening;
  - axe.
- e2e:
  - `studio` at 1440×900: open an entry from the pane by keys, edit it, open another (the leave dialog), save, and the pane shows the new title. At 1024px wide and at 200% zoom, no pane. axe with the pane.
  - `github`: a deep link fills the pane.
  - `cloud`: a folder grant limits the pane as it limits the list.
- Docs: the editing page mentions the list beside the editor.

**Size.** Medium: about 8 commits (the compact list and the read-only outline; the layout and its width; the toggle and its storage; state kept across entries; leaving with unsaved changes; tests; docs).

**Risks.**
- "Stark" may be as much the form's type and spacing as its columns. Item 1 answers that part, and is worth seeing first.
- A collection of thousands of entries renders every row in the pane, as the list screen does today. `GridList` can be virtualized if it shows.
- The editor's bar gains a control at wide widths.

**Free or paid.** Free.

**Calls.**
- **L1. How far to go.**
  - (a) Sanity's columns: collections, entries, the entry, then a nested item, each a column, with older columns narrowing as you go deeper. It breaks the single column and the two-level rule, the editor gets narrow by the third column, and at 320px or 200% zoom it has to fall back to one column anyway, so there would be two layouts to build and test.
  - (b) Two panes, the list and the entry, on wide screens only, with nested items opening in place (item 1). Recommended: it removes the back-and-forth between list and entry, keeps the 720px writing column, and stays within two levels.
  - (c) No pane. The ⌘K palette (step 5 above, decided) and "Previous" and "Next" in the editor's "…" menu. The cheapest, but it doesn't change how the studio feels.
- **L2. The pane at first.**
  - (a) Shown at 1280px and wider until someone hides it, then kept per viewer. Recommended: the point is less clicking, and hiding it is one click.
  - (b) Hidden until someone shows it.

### 3. Light and dark, and who's signed in

**Seen.**
- The studio follows the system's light or dark, with no way to choose. The tokens already switch on `html[data-theme='light']` and `html[data-theme='dark']` (`packages/ui/src/tokens.css`), but nothing in the studio sets it. The dogfooding section's "Small, any time" list has the switch.
- The user menu appears on every screen but the editor, and only in GitHub mode (`@login`) and the cloud (the person's name) (`app/Screen.tsx`). Local mode has none.
- There are no pictures. GitHub's `/user`, which GitHub mode already calls for the login (`github/GitHubGate.tsx`), also returns `avatar_url`. The cloud's user is `{ id, name, email }` (`CloudUser` in `@vespercms/core`'s protocol).

**Design.**
- **Appearance.** The user menu gains a section, "Appearance": System, Light and Dark, one of them chosen (React Aria's `MenuSection` with `selectionMode="single"`, so the items are `menuitemradio`). The kit's `Menu` gains sections and a chosen item. Today it has items with `isCurrent` only.
  - Choosing sets `data-theme` on `<html>`, or removes it for System, and keeps the choice in `localStorage` as `vesper:appearance`, per viewer and per site. Storage that throws (a private window) leaves the system's choice. The value isn't a credential, so the rule against keeping tokens there doesn't apply.
  - No flash: `admin.astro` gets a few lines of inline script in `<head>` that set `data-theme` before the page paints. The studio sets it again when it starts, so a site whose CSP blocks inline scripts gets a brief flash and nothing worse.
  - The favicon keeps following the system, since an SVG favicon can't read the page.
- **A user menu in every mode** (call A1). In local mode the menu is named by git's `user.name`, which the dev API reads with `execFile` as History's design does. Without git, it's named "You". There it holds only Appearance, since there's nothing to sign out of on your own computer.
- **The editor.** Its bar holds the entry's own controls (§10.3), and the user menu stays off it, as now. Appearance is one screen away, and in the ⌘K palette once that's built ("Appearance: Dark").
- **Pictures.** The menu's button shows a 24px round picture before the name. Inside the menu, the first line shows it at 32px with the full name and the sign-in line ("Signed in to GitHub as @jeremybise").
  - GitHub mode: `avatar_url` from the `/user` call it already makes, at 64px (`&s=64`), with no referrer (call A2).
  - The cloud (call A3): `CloudUser` gains `avatar?: string`, an address on the API's own domain. That's a contract change first: `runCloudContract`, `CloudClient` and `scripts/cloud-fake.mjs` follow. The cloud fills it from GitHub when someone signs in with GitHub (fetched by the API and stored), and from an upload on the dashboard's account page for anyone. Uploads are resized to 128px square, re-encoded, and stripped of metadata such as a photo's location. It's served at an unguessable, content-hashed address with long caching, so an `<img>` loads it without the DPoP token. As with GitHub's pictures, anyone with the address can see it.
  - Everywhere else, and whenever a picture fails to load: the person's initials (at most two) in `accent` on `accent-subtle`, a pair added to `a11y:contrast`'s checks. No request.
  - No Gravatar: it would send a hash of the person's email address from `/admin` to a third party.
  - The picture is `alt=""`, since the name is beside it. It never stands alone, so §10.4 needs no new icon-only exception. On a narrow screen the name truncates.
- **Later, not in this step:** pictures beside names in Changes, reviews and History.

**Where it lives.** The user menu in the top bar, on every screen but the editor. `accent` and `accent-subtle` are already in the budget.

**Keyboard and screen readers.** The menu button keeps the account's description as its name ("Signed in to GitHub as @jeremybise"). In local mode, with no sign-in to describe, it's named for what it holds: "Appearance, for Jeremy Bise". The appearance items are `menuitemradio` with `aria-checked`. Enter or Space chooses one, closes the menu and returns focus to the button, and the colours change at once. axe runs in both schemes, as the `site` project's tests already do.

**Tests.**
- Kit (jsdom): `Menu` sections and single choice; axe.
- Admin:
  - the choice sets and clears `data-theme` and is kept;
  - storage that throws;
  - initials;
  - a picture that fails falls back to initials;
  - local mode's menu with and without a git name.
- Astro: the built `/admin` holds the inline script (the static test reads it); the dev API reads git's name with `execFile`, with no shell, and returns none without git.
- Contract: the cloud's `avatar`, against the fake here and the real API in the cloud's repository.
- e2e:
  - `studio`: choose Dark, reload, and it's still dark; axe in both schemes;
  - `github`: the fake GitHub's `/user` returns an `avatar_url` it serves itself (it's empty today), and the menu shows the picture.
- Docs: a line on Appearance in the editing docs; the cloud docs on the picture.

**Size.** Small here: about 4 commits (the kit's menu sections; Appearance and the inline script; the menu in local mode; pictures and initials). The cloud's half is a contract commit here, then storage and the dashboard's upload in `vespercms-cloud`.

**Risks.** A site that already has a CSP on `/admin` without `'unsafe-inline'` sees a brief flash in a dark choice on a light system. A cloud picture's address is public to whoever has it, as GitHub's are.

**Free or paid.** Appearance is free in every mode, and so are GitHub's pictures in GitHub mode. The cloud's pictures are part of the cloud, as its accounts are.

**Calls.**
- **A1. Appearance in local mode, which has no user menu.**
  - (a) A user menu named by git's `user.name`, else "You", holding Appearance. Recommended: Appearance is in the same place in every mode, and the name is the one git puts on local commits.
  - (b) Appearance in the Site menu, in local mode only. No dev API change, but Appearance then moves between modes.
  - (c) A quiet "Appearance" menu in local mode's top bar.
- **A2. GitHub's pictures in GitHub mode.** They come from `avatars.githubusercontent.com`, GitHub's own image host.
  - (a) Load them from there, with no referrer. Recommended: in GitHub mode the studio already talks to GitHub for every read and save, so GitHub learns nothing new. A dated note in DECISIONS.md narrows CLAUDE.md's rule to "no fonts, scripts or styles from Google or a CDN".
  - (b) Initials only in GitHub mode, and the rule stays as written.
- **A3. Pictures in the cloud.**
  - (a) From GitHub for people who sign in with GitHub, and an upload on the dashboard's account page for anyone, all served from the cloud's own domain. Recommended: email-only accounts get a picture too, and the studio stays an editor (account settings stay in the dashboard).
  - (b) Initials only in the cloud for now.
  - (c) As (a), plus an upload from the studio's user menu. More convenient, but account settings would live in two places, and the studio would gain an upload to the cloud that isn't content.

### 4. What's left for Markdoc tags

**Seen.** Phase 2.5 met its five criteria (its outcome, below), and nothing in its design is unbuilt. What's left came later, or is v2 in the spec:
- **Tables in the writing view.** Designed and decided (item 1 of "Studio additions from dogfooding", calls T1 to T4), and step 3 of that section's order. Not built. Task lists, footnotes and links with titles are noted to follow it.
- **List and object attributes are edited as raw YAML, and an edit puts them on one line.**
  - A Markdoc attribute of type `Array` or `Object` gets the raw YAML field (`packages/core/src/markdoc/fields.ts`), since Markdoc says nothing about what's inside it.
  - The corpus has a real one. Jazzy's `faq` tag has `items`, a list of `{ question, answer }`, on 9 pages, written one question per line (`edibles-calculator.mdoc` has 7).
  - `editMarkdocTag` replaces the attribute's whole value with `markdocValue`'s output, which is one line. So changing one answer rewrites all seven questions as a single line of about 2,200 characters. The page is the same, but the change is the whole list, against DECISIONS.md's "No unrelated diff".
  - `editJsxTag` writes an MDX prop's array with `JSON.stringify`, so it has the same problem.
- **Variables, functions, `{% if %}` and annotations** are protected source chips, as §6.5.1 says for v1. Outside the playground's fixtures, which test them, no content in this repository or the corpus uses a variable, and `{% if %}` appears only on vespercms.com's Markdoc docs page, which explains it.
- **The real component inside a block** (§6.5.1's v2) is Phase 7, through the dev server and preview deployments.
- **The caret.** On a Mac, with an inline chip itself selected, ⇧⌘← leaves a caret before it (DECISIONS.md, "⇧⌘← and ⇧⌘→ beside a chip are the browser's", still open).
- **Size of the editor's code.** The body editor (512 KB) and the body checks (513 KB) are lazy chunks over Vite's 500 KB warning. Neither is in the first load.

**Design.**
- **List and object attributes as fields** (call M1). A hint in `vesper.config.ts` gives such an attribute its shape as a Zod schema, as MDX components' `props` already do (spec §6.5.2):

  ```ts
  markdoc: {
    tags: {
      faq: {
        label: 'FAQ',
        attributes: {
          items: {
            label: 'Questions',
            schema: z.array(z.object({ question: z.string(), answer: z.string().meta({ widget: 'textarea' }) })),
          },
        },
      },
    },
  },
  ```

  The settings dialog then renders it with the frontmatter's widgets, item 1's rows included. Markdoc's own validation stays the authority when saving. The schema only shapes the form and checks it as a field is checked. Without a hint, the raw YAML field stays.
- **Writing items, not the whole list** (call M2). When a value was written one item per line, as Jazzy's is:
  - a changed item rewrites only its own line;
  - a new item is written in the same layout after the last;
  - a removed item goes with its line;
  - a moved item moves its line as it is.

  Any other layout (one line, or one the scanner doesn't recognize) is written whole, as now. As with tables, the result is parsed again and must read back as the intended value, or the save is refused. This lives in core beside `editMarkdocTag`, and `editJsxTag` gets the same for array props.
- **The caret fix,** small, on its own.
- **Not now** (call M3): variables and conditions as more than chips, and component rendering, which is Phase 7.

**Where it lives.** In the tag's Settings dialog, as now, with the hint in `vesper.config.ts`. No new interface.

**Keyboard and screen readers.** The dialog's lists use item 1's rows and keys. Nothing else changes.

**Tests.**
- Core:
  - the hint's schema becomes field models;
  - item splicing: a change, an addition, a removal and a move each touch only their lines;
  - one-line values are written as now;
  - a refused read-back;
  - the Jazzy corpus with a hint for `faq`: changing one answer in each of the 9 tags changes one line.
- Admin (jsdom): a dialog with a list attribute; axe.
- e2e (`studio`): a new playground FAQ tag with a list attribute, edited by keys, with the file checked byte for byte.
- Docs: `content/markdoc-and-mdx.mdoc`, the integration's README, and `vesper agents` (the hint).

**Size.** Small to medium: about 5 commits (the hint and its fields; item splicing in core; the fixture and tests; docs). The caret is one more.

**Risks.**
- Markdoc's object syntax has variants (quoted and unquoted keys, spacing inside braces). The scanner must agree with Markdoc's parser, or the value is written whole as now, so it's never wrong.
- A Zod shape in `vesper.config.ts` leans toward field definitions there, which §6.4 rules out for collections. The precedent is MDX props, which also have no other source.

**Free or paid.** Free, as the body editor is.

**Calls.**
- **M1. List and object attributes.**
  - (a) A Zod `schema` hint per attribute in `vesper.config.ts`, as MDX props have. Recommended: Markdoc can't describe what's inside, and this is the one place Vesper already takes a shape for a component.
  - (b) Guess the shape from the values in the file: Jazzy's items all have `question` and `answer`. No config, but a new tag has nothing to guess from, and one odd item changes the form.
  - (c) Keep raw YAML, with M2's item-by-item writing so edits at least stay small.
- **M2. Writing a changed list.**
  - (a) Item by item when it was written one per line, else whole, as now. Recommended: one changed answer is one changed line, as "No unrelated diff" asks.
  - (b) Always whole, as now.
- **M3. Variables and conditions.**
  - (a) They stay protected chips until a site uses them. Recommended: no real site's content in the corpus uses a variable.
  - (b) A variable picker in "/" from the config's variables, and `{% if %}` as a labelled frame with its condition as text, now.

### Order, and how these fit

Step 1 of the dogfooding additions is built. Duplicate (4), Tables (1), History (2) and the palette (5) aren't, and Phase 4.5 waits for Phase 4's last item. The order:
1. **Appearance, and pictures in GitHub mode (3),** first. They're small, and they touch the kit's `Menu`, `Screen.tsx` and `admin.astro`, which neither 4.5 nor Duplicate changes. The cloud's pictures follow as a contract change, one at a time with History's and 4.5's, as that section's order already asks.
2. **Fields (1),** next. They change `widgets/group.tsx`, `editor/Field.tsx` and the editor column's spacing and reveal, and they answer the scanning problem and part of "stark" before any layout change.
3. **Markdoc list attributes (4),** after fields, since its dialog uses the rows. Not beside Tables, which changes the same core files under `packages/core/src/body`.
4. **The list pane (2),** after Duplicate, since both change the editor's bar. It's designed together with the palette, since both are about getting around, so the pane's List button and the palette's Search button are settled at once.

Each lands as its own step with an outcome note, as the dogfooding steps do.

**The calls (decided 2026-10-25):** F1 to F3 (fields), L1 and L2 (the list pane), A1 to A3 (Appearance and pictures), M1 to M3 (Markdoc), each as recommended: (a), and (b) on L1. They're built between phases, in the order above, as the dogfooding additions are.

**Outcome (2026-10-25).** Jeremy asked for all four at once, so they were built the same day, in the order above but with the list pane before Duplicate. Duplicate (step 2 of the dogfooding order) will add its item to the editor's "…" menu beside the pane's List button.
- **Appearance and pictures (3).**
  - The kit's `Menu` has a header, a picture before its trigger's words, and one choice as a radio group; `Avatar` shows a picture or initials.
  - The user menu holds Appearance in every mode: `data-theme` and `localStorage` (`vesper:appearance`), applied by `admin.astro` before paint. Local mode's menu is named by git's `user.name`, from the dev API's new `person` route.
  - GitHub mode shows the editor's GitHub picture and name. `CloudUser.avatar` is in the contract, the fake cloud serves one, and the studio shows it.
- **Fields (1).**
  - Top-level objects and lists are sections (an `h2` in the legend), objects lose their frames for an indent guide, and lists of objects or images are rows that open in place, with a "…" menu (Move up, Move down, Duplicate, Remove), Alt+↑/↓, Shift+F10, Open all, and `focusWhenShown` opening closed items.
  - The `summary` hint is in core. Labels say "(optional)" instead of "(required)".
  - On vespercms.com's home page the form went from 9,628px to 1,840px tall.
- **Markdoc (4).** The `schema` hint shapes list and object attributes, and `editMarkdocTag` and `editJsxTag` write lists item by item, one item or one key per line. Each of Jazzy's nine FAQs now changes by one line for one changed answer.
- **The list pane (2).** At 80rem and wider the editor shows its collection's list or outline in a `nav` before `<main>`, with search, the open entry marked, and "New entry" or "New page". It keeps its state across entries, follows saves, and hides with the List button (kept per viewer). It isn't shown for singletons or on narrower screens. (Replaced the same day by the panes: "Studio panes and tabs", below.)
- **Docs and rules.** `content/fields.mdoc`, `content/markdoc-and-mdx.mdoc` and `getting-started/first-edit.mdoc` describe the rows, the hints, "(optional)", Appearance and the list. `vespercms`'s README describes the `schema` hint. CLAUDE.md has the narrowed font rule and two new ones (optional marks, `focusWhenShown`). DECISIONS.md's entries say what was built and what changed.
- **Checks.**
  - Typecheck, lint, the format check, `a11y:contrast` and `vesper agents --check` pass.
  - Vitest: 4,325 passed.
  - `npm run e2e`, after building the playground and the site: 170 passed and 2 skipped (the macOS-only keys).
  - The design-budget test then caught the pane drawing `glow-selected` outside the kit. The kit's `Tree` takes a `currentKey` instead, and the pane's e2e test passes again after that change.
  - Checked by hand in the app's browser pane: Light kept across a reload, git's name in local mode, the home page's rows, and the docs outline beside the editor.
- **Not done, or open:**
  - **Cloud pictures.** The cloud's half (storing pictures from GitHub, the dashboard's upload) is vespercms-cloud's. Until it's built, cloud members get initials.
  - **The caret fix (item 4).** On a Mac, ⇧⌘← with a chip selected still leaves a caret. It can only be checked on macOS, and this was built on Windows.
  - **`aria-required` on selects.** The kit's Select, tag and reference comboboxes don't carry `aria-required` yet (DECISIONS.md, "The studio marks what's optional").
  - **Moving a YAML list item: done the same day.** The list diff now matches items up and emits an `order` patch. The YAML and JSON writers move each item's text as it is, and fall back to comparing by position when they can't (DECISIONS.md, "A moved list item moves its text as it is"). The studio e2e test moves the About page's first section down and checks the file byte for byte: the block scalar moves as written. Vitest: 4,335 passed. The studio, GitHub and cloud e2e projects: 46 passed and 2 skipped.
  - **Screen reader passes.** With the rest, before launch.

## Editor round, 2026-10-27 (outcome)

Five changes Jeremy asked for, all about editing, then three that came from trying them. Reasons in DECISIONS.md under the same names.

1. **The bar on a phone** ("The editor's bar keeps one row, and the status has a line of its own"). The status has a line of its own under the way back (one screen at a time) or the title (among panes), never empty ("No changes", "Read only"), the buttons never wrap, and the notes' count moves into the "…" menu where the bar has no room for it. The site's name leaves the top bar on a phone.
2. **The toolbar stays in view** ("The formatting toolbar stays in view"), in the body and in Markdown fields, with the cursor scrolled clear of it.
3. **Headings down to 6** ("Headings are one Text style menu, from where the collection's headings start"), in one menu that replaces Heading and Subheading, starting at the collection's `headingStart`.
4. **A closed list row hovers** ("A closed list row answers the pointer").
5. **No afterglow on Redirects** ("No afterglow on Redirects").
6. **Panes after a narrow window** ("Sizes are measured through a callback ref"), found by Jeremy while trying the bar: widening from a phone width left every pane's header, Save included, beneath the top bar. Older than this round (since panes scroll beneath glass, 2026-10-26).
7. **The top bar on a phone** ("One screen at a time, the top bar is the site's line, then its menus"), asked for by Jeremy after trying the bar: the site's name with the user menu, then Content, Site and Changes flush left below.
8. **The user menu's button is the person's picture** ("The user menu's button is the person's picture"), at Jeremy's request: the avatar and a chevron, named by the person's name.

Tests: unit tests for the status's "No changes" and "Read only", the Text style menu (it lists the levels from `headingStart`, applies one, gives focus back to the text, and the save writes `####`), the kit's `onClosed`, `scrollClearOfToolbar`, and the notes' count in the "…" menu one screen at a time (the notes drawer's tests now run among panes, where the count is a button). An e2e test at 375px checks that the bar keeps its height and its buttons' places from untouched to unsaved to saved, and passes axe. Unit tests, typecheck, lint and the `studio` and `cloud` e2e projects pass locally (the dev-against-build helpers test once the playground was rebuilt: its `dist` predated `opening-hours`). On `main`, CI green on GitHub (run 40521126320, which also covers items 7 and 8). It passed on its third attempt: the first two failed only on `cloud.test.tsx` timeouts in the Windows job, which predate this round. Checked by hand in the 4402 preview at 375px, 1100px and 1280px, dark: the bar in each state and with a long cloud status, the count from the menu with focus back on "…", the toolbar stuck below the top bar and below a pane's header, the cursor scrolled clear of it, and Heading 4 chosen with the mouse.

Open: a keyboard pass with a screen reader, and a look on a real phone, where iOS Safari moves the layout viewport as the keyboard opens and a sticky toolbar can sit above what's visible.

## Studio panes and tabs (outcome)

Started 2026-10-25, the same day as "Studio layout and fields", because Jeremy wanted to see the studio go further toward Sanity:
- full width;
- panes beside each other, all the way through, with the site's collections always one click away;
- tabs at the top of the entry (Content, Details and a site's own, such as SEO) instead of a separate Details.

It was built on its own branch, `studio-panes`, so `main` stayed as it was until he'd seen it. He took it as it stands, and it merged into main on 2026-10-25, with spec §10.2 to §10.4 and CLAUDE.md's budget rewritten for panes and tabs. DECISIONS.md has both entries ("The studio is panes, full width" and "The entry editor has tabs"), with what each supersedes.

**Built (2026-10-25):**
- **Panes.** At 48rem and wider: the structure pane (collections with counts, Settings, Site), then a collection's list, then the entry, Media or Redirects. Each scrolls on its own, and the top bar spans the width. Earlier panes fold into strips when they don't fit. One component tree serves both widths, so resizing keeps the open entry as it is. This replaced main's list pane and its List button.
- **Jeremy's second round (2026-10-25).**
  - A collection's list is always one pane, entry open or not, with the list screen's tools: search, Show, Sort, the list fields under each title, and New entry (the outline's New page for a tree). The whole-list screen among panes is gone.
  - Any pane but the deepest collapses into its strip from a button in its header, and stays collapsed in this browser until its strip opens it.
  - The chosen tab is an accent underline instead of the current item's fill and halo.
- **After the merge (2026-10-25).** The outline pane has search, and the page no longer scrolls past the panes.
- **The pane beside the collections (2026-10-26),** as recommended under "Open, for Jeremy" and queued by him (DECISIONS.md, "The studio is panes, full width").
  - Wide, with nothing chosen (`#/`, and `#/changes` under its drawer), the structure pane is the only pane and the page's `<main>`: "Content" is its `h1` and the focus target, it has no collapse button, and the rest of the row is the sunken filler. Its Settings and Site headings follow its level (`h2` as `main`, `h3` as `nav`).
  - In the cloud, while drafts wait, a pane beside the collections holds `DraftsWaiting` under an `h2`, "Changes": a `region` (a third `PaneInfo` landmark), and the filler when none wait.
  - The waiting pane is beside the page, not the deepest pane. The design left that open, and drafts arrive in the background, so as the deepest it would have moved the `h1`, the page title and the focus target with them.
  - Narrow, Home is unchanged.
  - Docs: `getting-started/first-edit.mdoc` (Home and Panes), `getting-started/publishing.mdoc` (the waiting line). Spec §10.3's home-screen line says what it is among panes.
  - Tests: `panes.test.tsx` (the home route's landmarks, `h1`, subheadings, filler and no collapse button, even with the collections collapsed by choice; focus on going back to it; narrow Home kept), `cloud.test.tsx` (the waiting pane wide, with axe, See changes, and absent once published), the studio e2e's home step (waits on the pane's counts instead of Home's "4 entries"), and the cloud e2e's two-author publish (from the waiting pane, with axe, instead of `#/changes`).
  - Checked by hand in the app's browser pane: the landmarks and headings at 1024px, focus on Content after going home from an entry, narrow Home at 375px, and both themes.
  - Checks: typecheck, lint and the format check pass. Vitest: 4,342 passed, 3 skipped. `npm run e2e` on macOS, after building the playground and the site: 172 passed, 1 failed. The failure is `pages.spec.ts`'s axe check on Redirects (`color-contrast`), which fails intermittently on `main` without this change too.
- **Tabs.** Content, the collection's own tabs (`tabs` and `placement` in vesper.config.ts, or `.meta({ placement })`), then Details. Problem counts are in the tab names, and the error summary and Go to field choose the right tab first. The kit has `Tabs`. The Details drawer and closing section are gone.
- **Docs.** `getting-started/first-edit.mdoc` (Panes, the editor's tabs), `content/fields.mdoc` (tabs, placement), `reference/integration.mdoc` (`tabs`).
- **Checks.**
  - Typecheck, lint and the format check pass.
  - Vitest passes, with new tests for the panes (landmarks, keys, search kept, the leave dialog, trees, singletons, folding, narrow; then the list pane's tools, collapsing, where focus goes and the outline as a pane) and the tabs (layout, keys, problem counts, the summary choosing a tab, declared tabs in core and in the arrangement).
  - Every e2e project passes, with the branch's builds of the playground and vespercms.com: studio, GitHub and cloud (46, plus 2 macOS-only skips), static and site (124). They include e2e tests for the tabs at two widths and for the panes by keyboard at 1440, 1000 and 700px, the list as a pane with no entry open, and collapsing a pane across a reload. Run again after the second round.

**Open, for Jeremy:**
- **The home pane: done 2026-10-26.** With nothing chosen, nothing is beside the collections but the cloud's waiting drafts, when there are any (above).
- **Where tabs go in a tag's settings dialog.** Not at all, today: a tag's attributes are one form.
- **Moving between collections.** The list pane remounts when the collection changes, so its scroll and search start again, kept per collection.
- **The collapse button.** It's icon-only, an exception to §10.4 noted in DECISIONS.md. Words ("Hide") would be the alternative.
- **Not done here:** a screen reader pass.

## Blocks: lists of different kinds (design)

Proposed 2026-10-26, from a review of what moving thosegeeks.com off EmDash would take. **Jeremy took (a) on every call the same day, and it was built that day** (outcome at the end). DECISIONS.md records the calls ("Blocks are a discriminated union of objects"), and spec §6.2's mapping table matches.

**Seen.**
- **What sites write.** A page builder in Astro is a list whose items are different kinds, told apart by one key:

  ```ts
  sections: z.array(z.discriminatedUnion('type', [cardGrid, faq, showcase, servicesGrid])).default([]),
  ```

  thosegeeks.com's `sections` field has 11 kinds: card grid, tag list, FAQ, stats, rich text, showcase, a label card for the hero, and four that list another collection (services, featured work, quotes, recent writing). Its home page and service pages are built from it. The 420 landing page has six blocks of four kinds: three card grids, a showcase with a screenshot, rich text and the label card. EmDash edits it as a block list (`~/code/thosegeeks-emdash/seed/seed.json` has the kinds).
- **What Vesper does.** `unionField` in `packages/core/src/schema/walk.ts` makes any union that isn't string literals `kind: 'unknown'`, so the whole list is one raw YAML box (`content/fields.mdoc`, "Raw YAML fields"). vespercms.com avoids it with sections of one shape, and CLAUDE.md's rule against unions on that site exists for this reason.
- **Markdoc tags aren't the answer here.** Each kind could be a tag in the body, and the `schema` hint gives its lists rows. But a tag attribute can't use the image picker and its path doesn't go through Astro's image pipeline, and a template can't place one block somewhere else: thosegeeks lifts its label card into the hero, and puts a proof band before the first tag list or FAQ. Tags stay the way to put components inside prose.
- **What Zod gives,** checked against the installed Zod 4.6.7 through `astro/zod`:
  - `z.discriminatedUnion('type', [...])` has `def.type: 'union'`, `def.discriminator` and `def.options`, and each option's `.meta()` reads as usual.
  - A missing or unknown `type` is one issue: `invalid_union`, `note: 'No matching discriminator'`, at `[…, index, 'type']`, listing the allowed values. A known `type` reports that kind's own issues at their own paths.
  - A plain `z.union` of objects reports `invalid_union` with every option's issues nested inside it, so its messages can't point at a field.
- **What already works.** A block is a plain map in the file, so saving needs nothing new: the patch diff and the YAML and JSON writers already splice, move and copy list items as whole maps (DECISIONS.md, "A moved list item moves its text as it is"). The rows that open in place (`RepeaterWidget` in `packages/admin/src/widgets/group.tsx`) already name, move, copy and remove items. The cloud needs nothing either: drafts are checked with the site's own schemas (`_vesper/schemas.js`), and grants match file paths.

**Design.**
- **In the field model.** A new kind, `union`, for a discriminated union whose options are all objects, each holding the key as one string literal:

  ```ts
  { kind: 'union', discriminator: 'type', variants: [{ value: 'faq', label: 'FAQ', description?, summary?, children: FieldModel[] }] }
  ```

  - A variant's `label`, `description` and `summary` come from `.meta()` on its object, as a field's do. Without a label, it's the value in sentence case: `card_grid` is "Card grid".
  - The key itself isn't among a variant's `children`: it is the variant.
  - Children's paths are value paths, as an object's are: `['sections', '[]', 'heading']`, whichever variant holds it.
  - Anything else stays raw, with its reason: an option that isn't an object, a key that allows several values or none, a union as an option, `unionFallback`. A plain `z.union` of objects that share a string-literal key gets a diagnostic in the terminal: "Use z.discriminatedUnion('type', …) for this field to get a control in the studio" (call B1).
- **One place that knows variants.** Core gains `fieldChildren(field)` (every variant's children, for walks over a schema) and `childrenFor(field, value)` (the variant the value names, for walks over an entry). Every walker that reads a field's `children` switches to one of them. Found today: widget resolution (`widgets/resolve.ts`), the manifest's ratio and contrast checks (`manifest/build.ts`), the field accessibility rules (`a11y/fields.ts`), the field checks (`studio/field-checks.ts`), link rewriting (`studio/links.ts`), search's field marks (`search/fields.ts`), the issue target (`packages/admin/src/editor/target.ts`) and `vesper agents` (`packages/astro/src/node/agents.ts`); a search for `.children` finds the rest when building. The union model has no `children`, so a walker that hasn't learned variants skips them rather than misreading them.
- **A list of unions: blocks.** The repeater, with these differences:
  - **Add.** "Add {item}" (from the list's label, as today: "Add section") opens a menu of the kinds, each with its description under its name. Choosing one adds the kind, its key first, with its fields' defaults as a new entry gets them, at the end. Its row opens and its first control gets focus. A list of one kind adds it directly.
  - **Add below.** Each row's "…" menu gains "Add below", a submenu of the same kinds (call B3).
  - **Rows.** A row is named by its kind, with its summary as the muted detail: "Card grid · This industry has rules. Your website should already know them." The summary is the kind's `summary` field, else a title-like field, else its first text, as `itemSummary` already finds it. On a page the order of kinds is what someone scans for, and kinds are short names.
  - **Change to.** The "…" menu gains "Change to", a submenu of the other kinds (call B4). Fields whose key and kind are the same in both keep their values, and the rest are dropped. When anything would be dropped, a confirmation names those fields. Dropped values are kept for the visit, so changing back before saving brings them back.
  - **An unknown kind.** An item whose key the schema doesn't list, or that has none, is a row named "Unknown kind: {value}" holding the raw YAML field for that item, with "Change to" to fix it. The save is refused by the schema, as now, and the message for a missing or unknown key becomes "Choose a kind for this {item}." instead of "This value doesn't match any of the allowed shapes."
  - **At most.** At the list's `max`, Add is disabled and a line under it says so: "At most 20 sections." This applies to every list, which doesn't check `max` today.
- **A single union: a choice of kinds** (call B2). The field's group starts with the kinds, as radio buttons for four or fewer, otherwise a select, labelled "Kind", then the chosen kind's fields. An optional field adds "None". Changing the kind works as "Change to" does.
- **Inside Markdoc and MDX.** A tag attribute's `schema` hint and an MDX component's `props` go through the same walk, so a union there gets the same control in the settings dialog.
- **Nesting.** A kind may hold its own blocks, such as a two-column kind with a list in each column: rows open inside rows, as lists of lists already do.
- **On the site.** Nothing from Vesper (call B6). The docs show the pattern:

  ```astro
  ---
  const kinds = { card_grid: CardGrid, faq: Faq, showcase: Showcase };
  ---
  {entry.data.sections.map((block) => {
    const Block = kinds[block.type];
    return <Block {...block} />;
  })}
  ```
- **Docs and rules.** `content/fields.mdoc` gets a "Blocks" part and a row in its table, and discriminated unions of objects leave its "Raw YAML fields" list. `vesper agents` describes a union by its key and each kind with its fields. CLAUDE.md's rule against unions on vespercms.com narrows to plain unions.

**Where it lives.** In the form, as a list's rows. No new screen or panel. Add stays a secondary button with its words and icon, and kinds are words with a description, not icons (call B5). The kit's `Menu` gains a description line under an item's name and submenus (React Aria's `SubmenuTrigger`); it has neither today.

**Keyboard and screen readers.**
- Add opens a menu: the arrows move through the kinds, typing jumps to one by name, Enter adds it, and Escape returns to Add. The new row opens with focus on its first control, announced as "Added FAQ, section 4 of 4."
- In a row's "…" menu (Shift+F10 on the row, as now), "Add below" and "Change to" open their submenus with → and close them with ←. After "Change to", focus returns to the row, announced as "Changed to Stats. Heading kept; Cards removed."
- A row's accessible name is its kind, then its detail, then its problems, as now: "Card grid, This industry has rules…, 1 problem".
- The single choice is a radio group or select labelled "Kind" inside the field's fieldset, so it's heard after the field's name.
- Alt+↑ and Alt+↓, Open all, and `focusWhenShown` opening closed rows work unchanged.

**Tests.**
- Core: the walk (variants, labels from meta and from values, the key left out, each raw case with its reason, the plain-union diagnostic, nesting, optional and default); `fieldChildren` and `childrenFor`; each walker above with a field inside a variant (an image's alt, a link to a moved page, a ratio, an issue's target); the new message; `vesper agents`' snapshot.
- Admin: widget tests for Add (one kind and several), Add below, row names, Change to (kept and dropped fields, the confirmation, changing back), an unknown kind, a refused save opening the row, `max`, the single choice with None, and axe in each state. The kit: the menu's descriptions and submenus, by keyboard, with axe.
- Playground: `pages` gains an optional `blocks` field with three kinds (text with one-line Markdown, an FAQ list, an image with a caption through `fields.image`), used on one new page. `events` gains an optional `ticket`, `{ kind: 'free' }` or `{ kind: 'paid', price, url }`, so one kind has no fields of its own.
- e2e (studio): add a block below the first, fill it in, save, and check the file byte for byte: only the new block's lines are added. Change a block's kind and save. axe on the form with blocks open. The GitHub and cloud projects need nothing new, since they save through the same services.

**Size.** Medium: about five commits. The model and the walk; the walkers; the kit's menu; the widget; the playground, docs and agents.

**Risks.**
- A walker that should follow variants and doesn't. Each one gets a test with a field inside a variant, and a missed one skips variants instead of misreading them.
- Submenus are new to the kit. React Aria has them, but they need their own keyboard and axe tests.

**Free or paid.** Free, as every field control is.

**Calls.**
- **B1. Which unions get the control.**
  - (a) `z.discriminatedUnion` of objects only, with the diagnostic for a plain union that could be one. Recommended: the key is written down, and Zod's errors for a plain union can't point at a field.
  - (b) Also a plain `z.union` of objects that share one string-literal key. It saves a site one edit, but its errors land on the whole item.
- **B2. Single fields as well as lists.**
  - (a) Both. Recommended: the kind's form is the same component, and a one-of field ("a page on this site, or a web address"; "free or paid") is common.
  - (b) Lists only. A single union stays raw until a site asks.
- **B3. Where a new block goes.**
  - (a) At the end from Add, and below any row from its "…" menu. Recommended: thosegeeks' home page and its 420 page have six blocks each, so a block added at the end can be several Alt+↑ presses from where it belongs.
  - (b) At the end only, then Move up, as lists are today.
- **B4. Changing a block's kind.**
  - (a) "Change to" in the row's menu, keeping the fields that match and confirming what's dropped. Recommended: the single choice needs the same switch anyway, and without it changing a kind means retyping the block.
  - (b) Not in lists: Duplicate, edit and Remove instead.
- **B5. Icons for kinds.**
  - (a) Words and a description only. Recommended: it keeps the menu quiet (§10.4), and a description tells kinds apart better than a picture.
  - (b) A Lucide icon beside each kind's name, from `.meta({ icon })`.
- **B6. A helper for rendering.**
  - (a) None: the docs show the pattern above. Recommended: it's plain Astro a site can read and change, and a helper is API to keep.
  - (b) A `<Blocks>` component in `vespercms` that takes the list and a map of components.

**Order.** None of Duplicate, Tables, History or Phase 4.5 changes the schema walk or the repeater, so this can go next, or in its own worktree beside Tables. The palette also uses the kit's `Menu`, so whichever of the two comes second builds on the other's changes there. It comes before moving thosegeeks.com off EmDash, which needs it.

**The calls (decided 2026-10-26):** B1 to B6, each (a), as recommended.

**Outcome (2026-10-26).** Built as designed, and CI green on GitHub (run 40334882211), with these differences and details:
- **Core.** `FieldKind` gains `union`, with `discriminator` and `variants` on the model (`packages/core/src/schema/walk.ts`). `childrenFor`, `variantFor` and `fieldChildren` (`schema/variants.ts`) serve widget resolution, the manifest's ratio and contrast checks, the field accessibility rules, the field checks, link rewriting, the issue target and `vesper agents`. Search's field lookups stay as they were: they only reach top-level fields and objects. A discriminated union that can't be kinds, and a plain union of objects with a shared literal key, get a warning in the terminal. A key that matches no kind reads "Choose one of the kinds the site has."
- **The single choice doesn't confirm.** Its radio buttons change as the arrow keys move, so a dialog would fire on each step; changing back brings the fields back instead. "Change to" in a list confirms, as designed.
- **The kit.** `Menu` takes a description per item, submenus (React Aria's `SubmenuTrigger`, whose own item takes its id from the collection) and a caller's trigger. `change-kind` (Lucide's Replace) is a new icon beside words.
- **At most.** Every list now stops at its `max`: Add, Add below and Duplicate are disabled, with "At most N items." under Add.
- **Playground.** `pages.blocks` (text, FAQ, figure), used on `admissions/tuition.md` and rendered by `[...path].astro`; `events.ticket` (free or paid), a single union with a kind of no fields. The manifest and `vesper agents` snapshots are regenerated.
- **Docs and rules.** `content/fields.mdoc` has a Blocks part, the table rows, `union` among the widget names and `.max()`. CLAUDE.md's no-unions rule for vespercms.com now allows discriminated unions of objects.
- **Checks.** Typecheck, lint and the format check pass. Vitest: 4,367 passed, 3 skipped, with new tests for the walk, the helpers, widget resolution, accessibility, field checks, links, messages, `vesper agents`, the kit's menu and the studio (`widgets/blocks.test.tsx`: rows, Add, Add below, Change to with and without its confirmation, cancelling, an unknown kind, `max`, the single choice). The playground builds, and the tuition page renders its blocks; its accessibility report is unchanged (only the fixtures page, on purpose).
- **e2e.** `studio.spec.ts` adds an FAQ below the tuition page's text block, with one question, saves, then changes it to Text (confirming that its questions go), types its body and saves again; each time the file is checked byte for byte, and axe runs on the open block and on the dialog. In Chromium a row is named "Text , Paying in parts", the hidden comma being a span of its own, so the test matches the words around it. Every project passed: the studio's 37, and 173 across all of them in the full run before the test's last fix (static, GitHub, cloud and the site included), after building the playground and the site.
- **Not done yet:** a manual keyboard pass in the browser (the 4402 preview was another session's when this was built), and a screen reader pass (with the rest, before launch). A plain FAQ added from Add can't be saved until it has a question, because the playground's `items` has no default; that's the schema's call, and a site that wants empty lists to save gives them `.default([])`.

## Calls of 2026-10-19

Jeremy took the recommendation on every open item on 2026-10-19: the earlier phases' "Open, for Jeremy" lists, the Phase 2.9 calls and spec §13. The spec's §13 records the product calls, and DECISIONS.md the reasons. What changes in the code:

| Item | Call | Work |
|---|---|---|
| Unknown Markdoc tags (2.5) | Block in the dev API, which has the site's whole config; keep warning in the browser | Changed |
| Publish gate in local mode (2.8) | Refuse, with "Save anyway" in local mode only | Changed |
| Lowercase site name (design pass) | Lowercase only Vesper's own wordmark; a site's name shows as written | Changed |
| React 18 sites (2) | Require React 19, with a plain message at build when the site has 18 | Changed |
| Internal-link build check (2.6) | Not built | None |
| HEIC outside Safari (2) | Kept for launch; `heic-to` as a separate chunk only if editors ask | None |
| Vercel redirects, the outline's toggle, `role="application"`, `sharp` as a peer, jsdom, heading start, PDF.js legacy, empty alt, colours, layer 2 on, 93% glass, body headings | As built | None |
| Custom Markdoc validators in GitHub mode (2.5) | The site's build is the last check | Phase 3 |
| Free OAuth relay | The cloud runs one, and the template stays | Phase 3, needs the domain |
| Phase 2.9 calls 1 to 10 and the smaller defaults | All (a), as recommended | Phase 2.9 |
| Filing the audit's findings with Pagefind | Yes, once Jeremy's screen reader Part A confirms findings 1 and 2; posted only with his OK | Drafted in 2.9 |

Still Jeremy's: claim the `@vesper` npm org and the screen reader passes (2.6, 2.7, 2.8, the design pass, 2.9's Part B, then 3).

## Phase 0: Scaffold

The deliverables are listed in spec §11 Phase 0, plus addendum §7's playground additions. Phase 0 is done when:

- CI is green.
- The playground builds as static output with no adapter.
- The contrast check and the Playwright and axe e2e suite pass.
- `npm run dev` serves the playground.
- Typecheck, lint and tests pass.
- Each package has a README.
- `CLAUDE.md` and `DECISIONS.md` are current.

Two parts of the playground wait for their phase:

- `<Form>` arrives in Phase 6. `src/forms.config.ts` holds the contact form's definition in raw Zod until then.
- `<Search />` arrives in Phase 2.9. The header reserves its slot until then.

## Phase 1: outcome

All five "Done when" criteria are met and tested:

| Criterion | Evidence |
|---|---|
| Every playground collection produces a correct manifest | `packages/astro/test/manifest.integration.test.ts`: a snapshot, assertions for each collection, no diagnostics, determinism, and entry IDs and file paths equal to Astro's own `.astro/data-store.json` |
| No unrelated diffs across at least 30 real files | 165 real files from four sites plus 18 CRLF and mixed-EOL variants. The YAML and entry corpus tests apply the definition in DECISIONS.md |
| Unmappable schema parts fall back to the raw field | `schema/walk.test.ts` (union, discriminated union, transform, record, tuple, intersection, any, numeric enum, recursion, a throwing schema). The playground's `series` field |
| Meta before or after `.optional()` / `.default()` resolves identically | `schema/walk.test.ts`: every wrapper and every wrapper order |
| An unknown widget name falls back with a warning | `widgets/resolve.test.ts` and the edge-site integration test |

**Changes from the design:**
- Astro 7.4 parses YAML with `yaml`, not js-yaml, so js-yaml is the parity check rather than the reader.
- The `astro/loaders` shim is wired through a Vite alias (see DECISIONS.md).
- Sequences of entries with ids are diffed by id.

**Deferred:**
- The Astro 6 fixture site and its CI job move to Phase 2, with the integration. Astro 6's `reference()` shape is already covered by a unit test.
- Loading `markdoc.config.mjs` moves to Phase 2.5, which uses it.

## Phase 2: outcome

The spec's three "Done when" criteria, with evidence:

| Criterion | Evidence |
|---|---|
| A fresh Astro 7 site goes from `npx astro add` to editing content in under two minutes, with zero config | `vesper()` needs no options and no `vesper.config.ts`: `fixtures/astro6-site` uses exactly what `astro add` writes, and builds with `/admin` and the manifest (CI job `astro6`). From `astro dev` starting to a working `/admin` and a successful save on that site took 4.2 seconds. The package has the `astro-integration` keyword and a default export, which `astro add` requires. At the first publish (2026-10-28), `npx astro add vespercms@next` in a fresh Astro 7.4 site took 30 seconds, installing React with it, and the build 9 more. |
| Every §10.4 rule holds on every screen | One primary action per screen (Home none, list "New entry", editor "Save", media "Upload"). Status is always words. The toolbar uses words. The only icon-only buttons are close, the "…" menu and the map pin (a drag handle), all named. `packages/admin/src/budget.test.ts` fails on thick borders, extra font weights, ad hoc shadows or raw colours in the studio's source, and `tokens.css` removes off-budget utilities. Contrast is checked by `npm run a11y:contrast`. |
| Each built-in widget meets its §6.3.2 accessibility requirements; colour and geo can be set by keyboard alone and with a screen reader | The colour hex field is the primary control, and palettes are named radio swatches (`widgets.test.tsx`). Latitude and longitude are always-visible number fields. The map pin moves with the arrow keys and announces each move (checked in Chromium). axe runs in jsdom per widget, and in Chromium on every screen (`e2e/studio`). |

**Standing criteria:**
- `npm run dev` serves the playground with `/admin`.
- Typecheck, lint and 2,600-odd unit, corpus and integration tests pass.
- axe passes on every studio screen in Chromium.
- READMEs, `DECISIONS.md` and `CLAUDE.md` are current.
- Keyboard passes done by hand:
  - list row → editor with Enter;
  - Ctrl+S;
  - Escape out of the body editor to its toolbar;
  - the map pin's arrow keys;
  - every dialog (focus in, Escape, focus back);
  - the unsaved-changes guard.

**Also delivered in Phase 2:**
- Studio screens:
  - Home;
  - the entry list (search, status filter, sortable columns);
  - the editor (title as heading, Details, validation summary, conflict handling, delete);
  - the media browser.
- Every built-in widget:
  - colour, geo with an optional MapLibre map, slug, URL, email;
  - date-time in the site's time zone, keeping DST offsets;
  - select and radio, tags, the repeater, references;
  - image (required alt or decorative), file;
  - compact Markdown;
  - the raw YAML fallback.
- The body editor:
  - Tiptap writing view, splicing only changed blocks;
  - protected source blocks;
  - source view;
  - link and image dialogs.
- Upload hygiene, run in the browser:
  - lossless metadata stripping;
  - upright re-encoding;
  - SVG sanitizing;
  - duplicate detection;
  - size limits.
- Custom widgets, compiled as React by the integration, with the playground's `store-hours` example.
- `vesper:content`, and the dev toolbar's "Edit this page".
- The local dev API:
  - localhost only;
  - same-origin only;
  - the `X-Vesper` header required;
  - validated with the site's own schemas.
- Studio e2e tests on `astro dev` over a throwaway copy of the playground.
- The Astro 6 fixture, its CI job, and the `astro:content` shim contract test for both majors.

**Open, for Jeremy** (decided 2026-10-19; see "Calls of 2026-10-19"):
- **HEIC conversion.** Converting HEIC outside Safari needs an LGPL-3.0 library (libheif-js or heic-to). Until that's decided, the studio converts where the browser can and otherwise explains what to do (DECISIONS.md).
- **React 18 sites.** The studio needs React 19 (a peer dependency). A site already on React 18, through `@astrojs/react`, would get a peer conflict. Not tested yet: decide whether to support it (load the studio's own React) or document React 19.

**Follow-ups noted, not blocking:**
- The body editor and the compact Markdown field (Tiptap) now load on first use, like the map. The `/admin` script went from 1,818 KB to 843 KB minified in the playground build. Vite still warns that the two lazy chunks (the body editor, 972 KB, and the map, 1,018 KB) are over 500 KB. That no longer affects the first load.
- `fields.image()` with focal points and crops is Phase 2.7. The image field keeps those values untouched until then.

## Phase 2.5: outcome

The spec's five "Done when" criteria, with evidence:

| Criterion | Evidence |
|---|---|
| Every tag in the playground's Markdoc collection can be inserted, configured, moved and removed by keyboard alone | `e2e/studio/markdoc.spec.ts`, in Chromium, keys only, with the file checked byte for byte after every save. **Callout:** inserted with "/", type set with the arrow keys, title typed, moved with Alt+↑, removed with Delete. **YouTube video:** inserted from the toolbar's Insert menu, settings reopened with Enter, the captions switch, Alt+↑ and Alt+↓, Delete. **Abbreviation:** inserted inline, configured, moved with cut and paste, Delete. **Partial:** points at the nearest partial file, Alt+↑, Delete. axe passes with the "/" list, the Insert menu and each dialog open. `packages/admin/src/body/blocks.test.tsx` covers the same commands in jsdom. Manual keyboard pass below. |
| Editing one tag changes only that tag's text in the file (snapshot tests) | `packages/core/test/tag-edits.snapshot.test.ts` records one attribute edit per tag in every playground Markdoc file (`__snapshots__/tag-edits.md`), and each edit's only changed bytes are that tag's. `markdoc-tag.test.ts` and `jsx-tag.test.ts` cover each kind of edit: changed, removed, added in schema order, set back to its default, quoting. `document.test.ts` checks the same through Tiptap: an attribute change rewrites only the opening, typing in a callout only that paragraph, and an inline tag's change only that tag. |
| Variables, conditionals, functions and annotations survive any edit byte-identical | `packages/admin/src/body/fidelity.test.ts` (206 tests) opens every Markdoc file in the playground and the jazzy corpus in the real editor. It types into each editable block in turn, at any depth, and checks that every byte outside that block is unchanged and that the block still holds its chips, byte for byte, in order. Opening and saving with no edit changes nothing. `document.test.ts` checks variables, conditions and annotations beside edited neighbours. |
| A missing required attribute shows inline and blocks publish | `blocks.test.tsx`: the message shows on the card and in the error summary, and the save is never sent. `dev-api.test.ts`: the dev API refuses the body too, checked with the site's real Markdoc config. In Chromium (`markdoc.spec.ts`): a YouTube video with no ID or title shows both messages on its card, Ctrl+S is refused, the summary takes focus and the file is unchanged. In local mode, publishing is Save. GitHub and cloud modes go through the same check. |
| A real Markdoc site's content passes the round-trip suite (Jazzy Cabbages) | `packages/core/test/markdoc.corpus.test.ts` (433 tests) runs over jazzy-astro5's 108 Markdoc files, with jazzy's own tag definitions (`test/helpers/jazzy-markdoc.ts`, from jazzy commit ea28ab6). For each file: keeping everything reproduces it; every tag Markdoc finds is a block or a chip (inside tables, which stay protected, excepted); validation blocks nothing in content the site builds; editing each tag's first attribute changes only that tag's opening. The suite found two bugs, both fixed in their own commits: a rewritten block dropped its trailing whitespace (seven files), and an inline tag's edit re-serialized its whole paragraph. |

**Standing criteria:**
- `npm run dev` serves the playground with `/admin`. Every Markdoc tag and the declared MDX `Callout` are blocks there.
- Typecheck, lint, the format check, and 3,721 unit, corpus and integration tests pass. `check:dist` loads all seven entry points from `dist/`. `astro check` on the playground reports 0 errors, 0 warnings and 0 hints. The Astro 6 contract test and fixture build pass.
- `npm run e2e`: 52 passed, static and studio. The Markdoc spec passed 24 of 24 in four repeated serial runs.
- axe passes in Chromium with the "/" list, the Insert menu, each settings dialog and the refused-save summary on screen, and in jsdom for each kind of block.
- Manual keyboard pass in Chromium, on the playground's writing-callouts guide:
  - Escape inside a callout selects the frame and announces it;
  - Enter opens its settings, with focus on the chosen type; the arrow keys change it, and Tab moves through the fields;
  - Escape closes the settings, and the block stays selected;
  - Tab from inside a frame reaches only that frame's Settings button, and Shift+Tab goes back;
  - Escape on a selected block moves to the toolbar, whose arrow keys reach Insert;
  - "/" turns the text into a combobox with a filtered list, and Enter inserts;
  - a save with a missing required attribute is refused, and the summary takes focus.
- READMEs, `DECISIONS.md` and `CLAUDE.md` are current.

**Changes from the design:**
- Modules. `mdx.ts` became `mdast.ts` (structure) and `jsx-tag.ts` (attributes). `inline.ts` folded into `markdoc.ts` and `mdast.ts`. The admin's `issues.ts` became `useBlockIssues` in `body/ui.ts`, plus `body/checks.ts`. `body/catalog.ts`, `body/chips.ts` and `body/commands.ts` are new.
- Frames have no "…" menu. The Settings dialog holds every action (DECISIONS.md).
- Body checks and `vesper.config.ts` load on first use. Loaded eagerly, they took `/admin`'s first load to 1,480 KB; it's now 846 KB, against 843 KB after Phase 2.
- Commits. The design's twelve became 25: fixes found by the corpus, fidelity and e2e suites landed as their own commits.
- Found by the e2e suite on Windows: a save's rename could fail with `EPERM` while the dev server's watcher read the file. It's now retried briefly, as graceful-fs does (DECISIONS.md).

**Open, for Jeremy** (decided 2026-10-19; see "Calls of 2026-10-19"):
- **Unknown Markdoc tags warn instead of blocking a save.** That follows the spec's table ("a validation warning"), but Markdoc rates them critical, so Astro's build fails on them. The studio never inserts one; one can only come from the source view or an existing file. Options:
  - keep the warning;
  - block in the dev API only, which has the site's complete config, and keep warning in the browser;
  - block everywhere, which would refuse saves whenever the studio's copy of the config is incomplete.
- **Custom attribute types and `validate` functions run only in the dev API.** They're code, so the browser can't run them. In GitHub mode (Phase 3) the site's build is the last check for them. Decide in Phase 3 whether that's enough.
- Still open from Phase 2: HEIC conversion licensing and React 18 sites. (`npx astro add` was timed at the first npm publish, 2026-10-28: 30 seconds.)

**Follow-ups noted, not blocking:**
- Tables stay protected source blocks, edited as text.
- Vite warns about three lazy chunks over 500 KB: the map (1,018 KB), the body checks (513 KB) and the body editor (512 KB). None is in the first load.

## Phase 2.6: outcome

The spec's five "Done when" criteria, with evidence:

| Criterion | Evidence |
|---|---|
| Moving a playground section with descendants produces one commit (or one set of disk renames), with the moved files, the updated `_order.yaml` files, a redirect for every old URL and every internal link updated | `packages/core/src/studio/pages.test.ts` moves Nursing (four pages) over a memory copy of the playground and asserts exactly one change set and its contents: five file moves, both `_order.yaml` files (comment kept), the redirects file byte for byte (four new redirects, and the old chain now ending at `/nursing`), and eight rewritten links in Markdown, MDX, a Markdoc partial that isn't an entry, and an event's URL field. A second test checks each linking file changes only that address. `e2e/studio/pages.spec.ts` does the same move by keyboard in Chromium and checks every file on disk. `links.test.ts` covers every link form, relative paths included. |
| The built site serves every old URL as a redirect to the new one, with no chains | `packages/astro/test/redirects.integration.test.ts` copies the playground, moves Nursing through `PageService` over `LocalStorage` exactly as the studio does, runs `astro build`, and serves `dist/` with `scripts/static-server.mjs`. All seven old URLs (the four moved pages and the file's own chain) land on a real page in one Vesper hop, and the moved section's links point at the new address. The static e2e suite checks the committed playground's redirects the same way, from `_vesper/redirects.json`, and in a real browser. |
| The tree can be fully operated by keyboard and screen reader: expand, collapse, move, reorder, add a child | `e2e/studio/pages.spec.ts`, keys only: Tab into the outline, arrows to move and expand, Left back to the parent and to collapse, Alt+↑/↓ to reorder (announced, and checked in `_order.yaml`), Shift+F10 to the "…" menu, "Move to…" through the combobox and the confirmation, "Add child page" then Ctrl+S, "Create section page", and drag and drop in React Aria's keyboard mode. axe passes with the outline, the menu, both move dialogs, the Redirects screen and its dialogs on screen. `PageTree.test.tsx` covers the same in jsdom. The outline is a treegrid with `aria-level`, `aria-expanded`, named row buttons and a polite live region. **Not done: a pass with a real screen reader** (see below). |
| A path colliding with a static route in `src/pages` is blocked with a plain-language message | Refused before anything is written, for moves, renames and new pages: "/contact/ is already a page on this site that isn't edited here (src/pages/contact.astro). Choose a different address." `pages.test.ts` (move, rename, create), `dev-api-pages.test.ts` (over HTTP, file untouched), `routes.test.ts` (static routes from `astro:routes:resolved` and from `src/pages`), and in Chromium (`pages.spec.ts`). |
| `getTree()`, `getChildren()`, `getBreadcrumbs()` and `getUrl()` return identical results in dev and in a production build | `/site-tree.json` (the playground prints every helper's output there) is fetched from the static build and from `astro dev` in one e2e test and must be equal. `helpers.test.ts` unit-tests the runtime. The static suite checks the four-level breadcrumbs and the section list in `_order.yaml` order. Parity with live previews is Phase 7. |

**Standing criteria:**
- `npm run dev` serves the playground with `/admin`; Pages opens as the outline, and the Redirects screen is in the Site menu.
- Lint, the format check, typecheck and the contrast check pass. Vitest: 3,845 tests in 75 files (unit, corpus and integration; the integration project's 29 include the Astro 6 contract test, with the fixture installed locally).
- `npm run e2e`: 66 passed, static and studio. The new studio spec passed 24 of 24 in three repeated runs on one worker.
- `check:dist` loads all eight entry points from `dist/`, `@vespercms/core/urls` included. `astro check` on the playground: 0 errors, 0 warnings, 0 hints. The Astro 6 fixture builds with the new hooks.
- READMEs, `DECISIONS.md` and `CLAUDE.md` are current.
- Keyboard pass: every flow above was driven by key presses in Chromium (Playwright). In the app's browser pane, expanding a row with the arrow keys worked. The pane couldn't take key presses after that because the window was hidden, so no hand-driven pass was possible this session.

**Changes from the design:**
- `ReorderRequest` also takes a target index, so a drop several places away lands there, not one step along.
- React Aria's rows keep their key events, so the outline reads Alt+arrows and Shift+F10 in the capture phase from the focused row.
- The kit gained `SuggestField` (the link picker) and `FileButton` (CSV import) besides `Tree`.
- The route check lives in `integration/site-check.ts`. The link picker for URL fields is a "Choose a page…" button, since the widget contract has the editor own the field's label.
- The YAML writer fix grew: lists edited and resized at once now change item by item in general, and a new item after one-line flow maps is written as one. The corpus suites pass unchanged.
- `src/lib/pages.ts` in the playground is gone; its pages use the helpers.
- Commits: the design's sixteen became 23. One ordering slip: the outline's commit (477c05b) imports the Redirects screen, which lands in the next commit, so that one commit doesn't build on its own. The branch builds at every later commit.

**Open, for Jeremy** (decided 2026-10-19; see "Calls of 2026-10-19"):
- **A screen reader pass.** The outline, the dialogs and the Redirects screen were checked with axe and driven by keyboard, but not heard. Worth ten minutes with NVDA in Chrome: reading rows (title, address, status), expanding, the menu, a move and its announcement.
- **The internal-link build check** (spec §6.15.6, "optional build check") wasn't built. It overlaps "weekly broken-link checks" on the do-not-build list.
- **Vercel's redirects** go into the site's `vercel.json` when the studio writes them, because Vercel reads it before the build (DECISIONS.md). Confirm that's acceptable, or prefer HTML redirect pages only on Vercel.
- **The outline is a treegrid, and its expand toggle is an icon-only button** (DECISIONS.md, with the §10.4 budget note). Confirm the exception.
- **Redirects aren't served by `astro dev`.** They work in every build.
- **Edit grants on both ends of a move** (spec §6.15.4) wait for cloud roles in Phase 4.
- Still open from earlier phases: HEIC conversion licensing, React 18 sites, and unknown Markdoc tags (warn or block).

**Follow-ups noted, not blocking:**
- A function-form `url` has no "View on site" in the studio (the studio's bundle doesn't run it); the link picker still lists those pages, from the dev API. Done 2026-10-26 with Duplicate: the editor takes the address from the same page list.
- In dev the playground logs a hint to set `tree: true` for `docs`, whose guides sit in a folder. It's the spec's suggestion working as meant.
- The S3 deploy template's redirect metadata is Phase 9; `_vesper/redirects.json` is its input.

## Phase 2.7: outcome

The spec's five "Done when" criteria, with evidence:

| Criterion | Evidence |
|---|---|
| The playground hero renders correct crops at every declared ratio. A manual crop overrides the focal point only for its own ratio. | `e2e/static-images.spec.ts`, on the plain static host. On `/images/`, both heroes at wide, square, portrait and og: every served file has its ratio's exact size and is compared pixel by pixel with the rectangle cut from the original by Sharp in the test. The expected rectangles are worked out in the spec, not with Vesper's geometry. All are within a mean difference of 2 in 255. Harbor's square matches its stored crop and is far from its focal square (over 10); every other ratio is the focal crop, and the winter market's (no focal point) the centre's. The og image and the blog list's thumbnails are checked the same way. Unit: `images/geometry.test.ts` (`cropForRatio`), `images/plan.test.ts`. |
| Art direction outputs a valid `<picture>` with per-breakpoint sources, and each source is correctly cropped. | The same spec on the post page: `<source media="(min-width: 48rem)" type="image/webp">` at 2400×1350, then the base `<source>` at 1080×1080, then the `<img>` with its alt text. Every `srcset` entry's file has its stated width and its source's ratio, and matches that source's crop pixel by pixel. At 375 pixels wide Chromium loads a square file, at 1280 a wide one (`currentSrc` and the natural size). `plan.test.ts` covers the order, the formats and the fallback format. |
| The focal point and crop box can be set fully by keyboard, with values announced to screen readers. | `e2e/studio/images.spec.ts` in Chromium, keys only: Enter opens the disclosure; Tab reaches the focal point; arrows and Shift+arrows move it, announced ("Focal point 65% across, 45% down."); Tab to "Adjust crop for Wide", Enter; the box has focus; Shift+← ten times and → twice, announced ("Crop 7% from the left, 7% from the top, 90% of the width."); Enter applies and focus returns to the button; Ctrl+S; Tab to "Adjust crop for Square", Enter, Tab to "Reset to focal point", Enter; Ctrl+S. axe passes with the disclosure open and with the dialog open. jsdom: `focal-point.test.tsx` and `crops.test.tsx` cover every key, the number fields, clicks and corner drags, Escape, an untouched Apply, and axe. **Not done: a pass with a real screen reader** (below). |
| Original image files are byte-identical before and after any focal-point or crop edit. | The studio spec hashes every file under the site copy's `src/` before, and again after a focal-point move, a crop applied, a crop reset and two saves: only the entry differs, and it differs by exactly the expected bytes (two focal values, one added crop line, then the square crop's line gone). `images.integration.test.ts` hashes the playground copy's `src/` before and after a build with the crop step and one without. |
| Disabling the service wrapper leaves the site building, with crops falling back to Astro's own server crop plus focal `object-position`. | `images.integration.test.ts` builds a copy of the playground with `vesper({ imageService: false })`. It builds; every ratio's file is exactly what Sharp makes on its own for that size and anchor (top, right, right, top for wide, square, portrait, og); every `<img>` carries `object-position`; no `crop` reaches the page; and the manual square isn't applied. With the step back on, the same copy cuts the manual square. `register.test.ts`: the step replaces only Astro's Sharp service (the one service or either Astro 7.4 target), keeps its `config`, and leaves other services alone. |

**Standing criteria:**
- `npm run dev` serves the playground; the hero's "Focal point & crops" is in the blog editor, and `/images/` shows every crop.
- Lint, the format check, typecheck and the contrast check pass. Vitest: 3,942 tests in 83 files (unit, corpus and integration). The integration project includes the fallback build and the Astro 6 fixture's crop build, with the fixture installed locally.
- `npm run e2e`: 84 passed, static and studio (66 before this phase).
- `check:dist` loads all 11 entry points from `dist/`; the new ones are `@vespercms/core/images`, `vespercms/images` and `vespercms/image-service`. `vespercms/components` ships as source and is covered by the playground and fixture builds.
- `astro check` on the playground: 0 errors, 0 warnings, 0 hints. The Astro 6 fixture builds with the crop step and `<Img>`, and cuts its manual og crop and its focal square.
- READMEs, `DECISIONS.md` and `CLAUDE.md` are current.
- Keyboard pass: the flows above were driven by key presses in Chromium (Playwright). In the app's browser pane, by hand: arrows and Shift+arrows on the focal point (fields and announcement followed), Enter on "Adjust crop for Wide", focus on the box, Shift+← and arrows, Enter, focus back on the button and "Custom crop" on the preview. That pass found two bugs, both fixed before their commit: the previews took the figure's width instead of their ratio, and the box didn't have focus when the dialog opened.

**Changes from the design:**
- Commits: the design's twelve became fourteen. The finding was recorded in its own commit first, as the spec asked. `maxUploadEdge` for uploads got its own commit, and the focal point, the previews and the dialog landed together, since they share one disclosure. Found by the studio spec: a new crop beside one-line flow maps was written as a five-line block map, fixed in the YAML writer in its own commit (DECISIONS.md).
- `fields.image()` labels the focal point "Focal point"; otherwise the manifest is the same as the raw schema it replaced.
- Every dialog now scrolls inside itself on a short screen, not only the wide one.
- The Astro 6 fixture has no `vesper.config.ts` (it's the zero-config site), so its manual crop is on the built-in `og` ratio.

**Open, for Jeremy** (decided 2026-10-19; see "Calls of 2026-10-19"):
- **A screen reader pass.** The focal point and the crop dialog were driven by keys and checked with axe, not heard. Worth ten minutes with NVDA in Chrome: the focal point's description and announcements, the number fields, the crop box (`role="application"`, so NVDA should switch to focus mode on it) and its announcements.
- **`role="application"` on the crop box** (DECISIONS.md) needs a lint exception. Confirm, or prefer number fields for the crop as well.
- **`sharp` as an optional peer dependency of `vespercms`** (DECISIONS.md). Confirmed at the first publish (2026-10-28): Astro brings its own `sharp`, and the crop step loads that copy (DECISIONS.md, "The crop step loads the sharp Astro loads"), so a site needn't install one.
- **`<Img>` from an npm install**: checked at the first publish (2026-10-28), from packed tarballs and then from npm, building and in `astro dev`. It found the crop step's second Sharp, fixed before publishing.
- Still open from earlier phases: the 2.6 items (screen reader pass, Vercel redirects in `vercel.json`, the treegrid's icon-only toggle, the skipped internal-link build check), HEIC licensing, React 18 sites, and unknown Markdoc tags.

**Follow-ups noted, not blocking:**
- Body images keep Astro's own processing with no focal point or crops (§6.6.5: not in v1).
- R2 media (§6.6.1) is cloud work; `<Img>` treats a remote `src` as Astro does, with `object-position` only.
- In this workspace the Astro 6 fixture's crop step loads the root's Astro 7 Sharp service (DECISIONS.md). A published install loads the site's own.
- The redirects integration test still builds with Vitest's environment; the image tests don't (DECISIONS.md).

## Phase 2.8: outcome

The spec's four "Done when" criteria, with evidence:

| Criterion | Evidence |
|---|---|
| Every layer-1 rule fires on the playground's deliberately flawed fixtures, with the message shown beside the right field | `packages/core/src/a11y/playground.test.ts` runs the checks over the real fixture file with the playground's manifest: all seventeen rule IDs fire, 23 notes in all, each at its place: `color-contrast` on `textColor`, the three PDF rules on `brochure` and on the body link at line 29, and every body rule at its line (images 9–15, headings 17–21, links 25–27, the table 33, the typed list 40, the videos 47 and 49). The PDF facts come from PDF.js reading the same file in `packages/admin/src/a11y/pdf.test.ts` (untagged, no title, no language; a generated tagged PDF reads as tagged, titled and in `en-US`). In Chromium (`e2e/studio/a11y.spec.ts`): the colour field's description holds "Contrast 2.3:1 against Page, light is below 4.5:1.", the file field's holds the three PDF notes PDF.js found, and the body's list holds the other 19 notes in order, each naming its subject. Core unit tests cover each rule with cases that must and mustn't fire, in all three formats; admin jsdom tests cover notes beside a field (in its description), beside an image's alt text, under the body with Show, and PDF notes beside a file field. The real content gets one note, a question: the callouts guide's video doesn't say it has captions. |
| The layer-2 report maps issues to entries | `packages/astro/test/a11y.integration.test.ts` builds a copy of the playground plus one page no entry produces. The report lists the fixture page with its entry (`fixtures`, `accessibility-mistakes`, its file, `/admin/#/c/fixtures/e/accessibility-mistakes`) and its three issues (`image-alt` as an error, `empty-heading` and `heading-order` as warnings, in plain words), the extra page with `entry: null`, and nothing else; three redirect pages and the studio shell are skipped and counted. The static e2e suite reads the playground's own report and finds the fixture page mapped to its entry. Unit tests cover file-to-URL for both build formats and `base`, skipping, and axe's impact as error or warning. The Astro 6 fixture builds with the check too ("checked 1 page, no issues"). |
| No report file appears in `dist/` | The integration test walks `dist/` for anything named like a report or `.vesper`, and the static e2e suite does the same on the playground's build. CI's build job checks it again, and hands the report to the e2e job as its own artifact. The report sits in `.vesper/` with a `.gitignore`; a unit test checks it isn't written when the output folder would contain it. With `failBuildOn: 'error'` the second build fails, after writing the report, with "Accessibility: 2 errors at build, and vesper({ a11y: { failBuildOn: 'error' } }) fails the build on them." |
| The notes drawer can be fully operated by keyboard and screen reader | `e2e/studio/a11y.spec.ts`, keys only, in Chromium: Enter on "23 accessibility notes" opens the drawer with focus on it; Tab reaches Close, then the first "Go to field", described by its note; Enter closes the drawer and focuses the Text color field; reopened, ten Tabs reach the skipped heading's Go to field, and Enter puts the caret in that heading in the body editor; Escape closes it and focus returns to the count. axe passes with the drawer open and on the fixture's editor. jsdom tests cover Enter, Tab and Escape, both kinds of Go to field, and axe. Manual keyboard pass below. **Not done: a pass with a real screen reader** (below). |

**Standing criteria:**
- `npm run dev` serves the playground; the accessibility fixture's editor shows its notes and the count, and every build writes `apps/playground/.vesper/a11y-report.json`.
- Lint, the format check, typecheck and the contrast check pass. Vitest: 4,063 tests in 93 files (unit, corpus and integration; the integration project includes the new build test, two builds, and the Astro 6 fixture with it installed locally).
- `npm run e2e`: 88 passed, static and studio (84 before this phase).
- CI green on GitHub (run 39152989394): every job, the Windows tests and the Astro 6 fixture included.
- `check:dist` loads all 11 entry points from `dist/`. `astro check` on the playground: 0 errors, 0 warnings, 0 hints. The Astro 6 fixture builds, with the accessibility check.
- The first load grows by about 2 KB: the studio's own entry is 67.09 KB minified against 65.09 KB at 305daee, the rest unchanged. The checks (with micromark and Markdoc), the reveal code and PDF.js all load on first use.
- The build check takes about 4 seconds on the playground's 34 pages, most of it loading jsdom.
- READMEs, `DECISIONS.md` and `CLAUDE.md` are current.
- Keyboard pass by hand, in the app's browser pane, one key at a time: Enter on the count opened the drawer with focus on it; Tab reached Close, then the first Go to field with its note as description; Enter closed the drawer and focused the Text color field. Reopened: ten Tabs reached the skipped heading's Go to field, and Enter put the caret in that heading in the body editor. Escape closed the drawer; focus returning to the count couldn't be seen by hand, because the app's window was hidden and animation frames (which React Aria waits for) don't run there. Playwright confirmed it in Chromium. That pass found the bug fixed before its commit: Go to field moved focus in an animation frame, so in a hidden window focus fell to the page.

**Changes from the design:**
- Commits: the design's eleven became fifteen. Found while building, each in its own commit: two caption notes read the same (subjects now carry the block's summary value); the "Edit as text" button of a protected block didn't contain its visible words in its name (WCAG 2.5.3), found by the new spec's axe check on the first page tested with protected blocks on screen; the build log said "checked 1 pages" on the Astro 6 fixture; and one Phase 2.6 test read the Redirects table's rows before React Aria rendered them, which failed once under a full run's load.
- The image widget's own alt-text advice (Phase 2) is replaced by the shared rules, beside the alt text box.
- `PageService.pageEntries()` was added, so the build gets each entry's URL key and file from the same code as the link picker.
- The playground's fixtures collection got a URL pattern (`/fixtures/:id`): without one, a page can't be traced to its entry.
- The drawer's groups are `h3`: React Aria's dialog makes its title an `h2`.
- The report lists only pages with issues, with the counts of pages checked and skipped.

**Open, for Jeremy** (each built with the recommendation; decided 2026-10-19, see "Calls of 2026-10-19"):
- **The publish gate in local mode**, where the button is Save: refuse the save as built (one rule in every mode, and the gate is opt-in), warn only in local mode, or refuse with "Save anyway".
- **The DOM for axe at build**: jsdom as built (matched Chromium on every page, never runs the page's scripts, 25 MB, about 100 ms a page) or happy-dom (also matched, about 60 ms a page, 20 MB, but runs the page's inline scripts to load axe). linkedom can't run axe.
- **Where the heading start is set**: `collections.<name>.headingStart` as built (default 2), a site-wide `a11y.headingStart` with overrides, or a hint on the title field.
- **PDF.js**: lazy as built, legacy build (524 KB plus a 1,321 KB worker, minified); or the modern build if the studio may require Chrome 140, Firefox 133 or Safari 18.2; or a small reader of Vesper's own. Installed, `pdfjs-dist` is 35 MB, and npm adds its optional `@napi-rs/canvas` (37 MB on Windows) unless optional dependencies are skipped.
- **An empty alt in a body image**: decorative as built (HTML's rule, and what the studio's image dialog writes for "Decorative"), so only an `<img>` with no `alt` and image fields get `missing-alt`; or a note on every empty alt; or a decorative marker in the body syntax.
- **Which colours are text, and where backgrounds come from**: `fields.color({ contrast })` and `a11y.backgrounds` as built; or every colour at 3:1; or the site's CSS.
- **Layer 2 on by default** (off since 2026-12-30: DECISIONS.md, "The build's accessibility check is off unless a site turns it on"), as the spec reads: it adds jsdom (25 MB) and about 4 seconds on the playground. Alternatives: off by default, or jsdom as an optional peer the build asks for.
- **Docs links**: each rule has a docs slug, but no link is shown until the docs site (Phase 9) has a domain (§13.1).
- **A screen reader pass.** The notes, the drawer and Go to field were driven by keys and checked with axe, not heard. Worth ten minutes with NVDA in Chrome: a field's note read as its description, the count, the drawer's title and groups, each Go to field with its note, and where focus lands after it.
- Still open from earlier phases: the 2.7 items (screen reader pass, `role="application"` on the crop box, `sharp` as an optional peer, `<Img>` from an npm install), the 2.6 items (screen reader pass, Vercel redirects in `vercel.json`, the treegrid's icon-only toggle, the skipped internal-link build check), HEIC licensing, React 18 sites, and unknown Markdoc tags.

**Follow-ups noted, not blocking:**
- Headings inside the body editor's text are part of the studio page's heading outline (the fixture's body puts an `h1` and an `h4` there). It's been so since Phase 2; worth a look in the studio design pass.
- A collection with no `url` can't be traced to its pages in the report (`entry: null`); the docs should say so.
- Notes can't be dismissed; there's nowhere to keep that in local mode. Cloud drafts (Phase 4) could hold it.
- Layer 3 (report uploads, history, rendered scans with contrast, exports) was Phase 8.5, which Jeremy dropped on 2026-10-26 (DECISIONS.md, "No accessibility history or cloud scans").

## Studio design pass: outcome

Every studio screen now follows Vesper's design system (Pine) in both themes. Jeremy's three calls are in DECISIONS.md, "Studio design": the accent is Pine and fixed, four named glows and glass on what floats, and Figtree self-hosted. At the checkpoint he approved the Details drawer for wide screens.

| Criterion | Evidence |
|---|---|
| Every studio screen follows the design system, light and dark | Before and after screenshots at 1280px, light and dark, on the 4402 preview: Home, the entry list, the page outline, the blog editor, a Markdoc body with blocks, the accessibility fixture, a location (map, colour, switch, custom widget), an event (date-times, link picker), site settings (palette, repeater), the media browser, Redirects, NotFound, the Content menu, the delete, leave, link and crop dialogs, the media picker, the notes drawer and the Details drawer; Home and the editor at 360px too. The checkpoint comparison is a private Artifact for Jeremy. Tokens, the kit and every screen use the type scale, radii, glass, glows and afterglow; Unavailable gets the afterglow without the top bar. |
| Contrast, both themes | `npm run a11y:contrast`: 39 pairs in each theme. New pairs cover text on the top bar's glass and on overlays' glass, composited over black and over white, and on the afterglow at its brightest. The overlays' fill went from 88% to 93% for that (DECISIONS.md). Script tests cover the compositing. |
| The budget test, with the new allowances only | `budget.test.ts`: shadows are `overlay`, `glow-accent`, `glow-selected`, `glass-edge` and `glass-overlay`, each only in its named file; `tokens.css` declares exactly those; rings only as the focus halo; no arbitrary colours, sizes or radii; spacing only from the scale; every `outline-2` drawn solid. |
| Typecheck, lint, format, unit tests | All pass. Vitest: 4,081 tests in 93 files (unit, corpus and integration). New unit tests: the Details drawer on a wide screen (opens from the bar, axe, focus back on Escape; the problem count; a summary link opens it at the field). |
| `npm run e2e`, axe on every screen | 90 passed, static and studio (88 before this pass). New: axe over Home, the list, the outline, the editor, Media and Redirects in the dark theme; Details as a drawer by keyboard (axe with it open, Escape returns focus) and, at 800px, as the closing disclosure. No selectors changed: the markup kept its roles and names. |
| `check:dist`, with the font in `dist/studio.css` | 11 entry points load from `dist/`. `dist/studio.css` holds both Figtree files as `data:font/woff2` URLs; the only address in it is Tailwind's licence comment, so `/admin` requests nothing from Google or a CDN. |
| `astro check` | The playground: 0 errors, 0 warnings, 0 hints. |
| CI | Green on GitHub (run 39169607328): every job, the Windows tests and the Astro 6 fixture included. |
| 200% zoom, 320px, forced colours, keyboard | See below. |

**Manual checks**, in Chromium (Playwright) against the 4402 preview, over eleven screens:
- **320px wide:** no screen scrolls sideways. The check found the entry list (393px) and Redirects (677px) did; each table now scrolls inside its own container.
- **200% zoom** (a 640px viewport at twice the scale): no screen scrolls sideways; Details is the closing section, as on any screen under 1100px.
- **Forced colours** (Chromium's emulation): overlays and the top bar fall back to Canvas with a CanvasText border; every button keeps an edge through a transparent hairline; focus outlines show; the switch's thumb and the radio's dot take a system colour. Found by this check: primary, quiet and danger buttons read as plain text before.
- **Keyboard**, real key presses with each focused element's computed outline logged: the top bar's Content and Site menus (Enter, arrows, Escape back to the trigger, Enter to navigate), the list's controls and grid, the editor's fields, the Details drawer (Enter opens it with focus inside, Escape returns to the button), the body (the frame rings while the text has focus; Escape moves to the toolbar; arrows move along it), and the notes drawer (Enter, Tab to Close and Go to field, Escape back to the count). Every focused control draws the 2px focus outline with the halo outside it; menu items and list options draw it inside. The app's browser pane started focus partway down the page, so the walkthrough was recorded with Playwright instead.

**Found while building, each fixed in its own commit:**
- **The focus outline wasn't drawn on kit controls** (since Phase 2). Tailwind 4's `outline-none` sets the style variable `outline-2` reuses, so the ring had a width and no style. Found by the keyboard walkthrough; axe doesn't check it. Every `outline-2` now has `outline-solid`, and the budget test holds it (DECISIONS.md).
- **Transitions held back focus.** After Shift+F10 (a click from code, which React Aria treats like a screen reader's), React Aria waited for running transitions before focusing the menu, and with reduced motion it never did. Found by the outline's e2e tests. Focus rings and chevrons no longer transition, and reduced motion turns transitions off (DECISIONS.md).
- A select showed its option's tick inside the closed field; tables overflowed at 320px; buttons had no edge in forced colours; an editor with no title field set its heading outside the column; and the secondary button briefly lost its border to the forced-colours hairline (two border colours on one element resolve by Tailwind's order, not the class string's).

**Size.** For a site installing `@vespercms/admin` from npm, `dist/studio.css` goes from 30,484 to 83,096 bytes (6,665 to 32,518 gzipped): the two latin Figtree files, 22,928 bytes as woff2, are inlined as base64, and the rest is the new styles. In this workspace's playground build the fonts are separate files (11,384 and 11,544 bytes, fetched once, from the site), and the admin CSS goes from 29,470 to 49,115 bytes (6,601 to 8,866 gzipped). The studio's JavaScript grows only by the drawer, the media query and the save pulse: `studio.js` from 71,548 to 74,254 bytes.

**Vesper's mark.** After the checkpoint Jeremy chose the refined "Launch" mark (DECISIONS.md): it's `/admin`'s favicon, an inline SVG with a dark variant, and sits at 20px before the site's name in the top bar, hidden from screen readers so the home link keeps the site's name. Tests: the kit draws the small cut at 24px and below, the home link's name is the site's alone, and the static build's `/admin` carries the inline favicon.

**The 2.8 follow-up (body headings in the page's outline):** they stay real headings, and the body is now a landmark named "Body", so screen readers say where a heading belongs (DECISIONS.md, with the rejected alternatives).

**Commits:** twenty-one, from the decisions (5398cf6) to Vesper's mark, its record and its narrow-screen fix. The checkpoint's batch came first (tokens and kit, the font, the screens, the budget test), then the drawer, each remaining group of screens, the fixes above and the tests.

**Open, for Jeremy** (decided 2026-10-19; see "Calls of 2026-10-19"):
- **The lowercase site name.** Built as asked, with CSS, so screen readers read the name as written. It also lowercases a site that names itself ("Highlands College" shows as "highlands college"). Keep, or lowercase only Vesper's own wordmark?
- **93% glass on overlays** instead of the design system's 88% (above).
- **Body headings:** confirm keeping them as headings in a "Body" region, or prefer isolating the editor (an iframe; not cheap).
- **A screen reader pass** of the Details drawer, the menus' inset focus and the "Body" region, with the earlier phases' items.
- The 2.8 product calls are untouched and still open, including the publish gate's "Save anyway"; the editor's bar has room for it beside Save.

**Not built** (the design system shows them; listed in "Studio design pass (plan)"): the ⌘K palette, site switcher and user menu; the Preview toggle; history, duplicate and copy link; a studio light/dark switch; the home greeting and sign-in; shortcuts in menus; choosing an accent. Also not done: the toolbar's "More" menu for overflow (it wraps instead), a spinner on a pending button, tags inside the combobox's field, and the 180ms chevron rotation (dropped, see above).

**Follow-ups noted, not blocking:**
- ~~In `astro dev` (React's development build) the first Tab on a fresh load starts after the screen's heading.~~ Fixed (de40775): the navigation count ignores StrictMode's second run, with a test in StrictMode.
- The overlays' 93% fill makes the glass subtler than the design system's previews; if Jeremy wants it lighter, the contrast check shows exactly what fails below 93%.

### Icons (after the design pass, 2026-10-18)

Jeremy asked for icons, the body editor's toolbar first. His calls are in DECISIONS.md: Lucide's icons beside words; the body's formatting tools as icons alone, with tooltips (an exception to spec §10.4); and an icon per collection, named in `vesper.config.ts`.

- **Kit:** `Icon` draws the kit's 41 Lucide icons by name, or a drawing from the manifest, at 1.75px at every size and always `aria-hidden`. `Button`, `ButtonLink`, `Link`, `FileButton`, `TextField` and `Menu` items take an `icon`. `Tooltip` is React Aria's. A toolbar tool given `icon`, `label` and `shortcut` is icon-only: the label is its name, the tooltip shows the label and shortcut on hover and keyboard focus, and `aria-keyshortcuts` carries the shortcut (Mac-aware).
- **Studio:** the body's and the Markdown widget's formatting tools are icons; primary and secondary actions, menu items, back links, search fields, the Insert menu and the notes' warning mark carry an icon beside their words; non-image files in Media and the picker show a file-type icon.
- **Collection icons:** `collections.<name>.icon` (`'newspaper'`) is resolved at build from the site's own `lucide`, an optional peer of `vespercms`, and only that drawing goes into the manifest (`presentation.icon`). Home, the Content menu and the collection's heading show it; without one, a collection shows a page, a tree an outline and a singleton sliders. A missing `lucide` or an unknown name warns, and the default stays.
- **Checks:** typecheck, lint, format and Vitest (4,090 tests) pass; new tests cover the drawing whitelist, the tooltip and `aria-keyshortcuts` by keyboard, the manifest's icon and its own-key lookup, the config's name check, and the icons on Home, in the Content menu and in a collection's heading. The playground manifest snapshot gained the seven icons. `npm run e2e`: 90 passed, static and studio. `check:dist` passes, with `lucide` bundled into the studio, not imported. CI green on GitHub (run 39230773589): every job, the Windows tests and the Astro 6 fixture included. Contrast adds the warning mark on the notes drawer's glass (3.20:1 light, 6.88:1 dark). Screens checked at 1280px and 320px, light and dark.
- **Size:** the kit's 41 drawings are 6,839 bytes of data, in the studio's shared chunk. `studio.js` goes from 74,254 to 75,761 bytes.

**Found while building:**
- **Shift+F10 in the outline could leave focus on the menu, not its first item.** The outline opened the row's menu with a click from code. React Aria treats that like a screen reader's: it moves focus a frame later, both to the menu and then to the first item, and the second move is dropped when the first has already landed. The icons shifted the timing, and two e2e tests failed on this machine (the same tests passed on a checkout of HEAD). The outline now presses Enter on the button, as the keyboard does, so focus moves at once. Earlier the same path waited on transitions (above); now it doesn't depend on timing at all.
- **React Aria closes a tooltip when the page scrolls,** so a tooltip shown as focus scrolls a toolbar into view can vanish at once. That's React Aria's behaviour, kept; the screenshot script settles the scroll first.

**Commits:** the decisions (6acbf46), the kit (13e20f3), the formatting tools (057f787), icons beside words (95a9978), the Shift+F10 fix (1c21e3f), collection icons (b09ddb9) and this note. The first-Tab fix (de40775) came just before.

## Phase 3: outcome

Built 2026-10-19 on the design below, with every call as recommended (Jeremy, 2026-10-19). CI is green on GitHub (run 39287685831). The first run (39284180201) failed only in the GitHub-mode e2e tests: the sign-in helper waited for the user menu, which an editor's own bar doesn't have, so it passed only while the entry was still loading. The helper now waits for the signed-in studio, and the github project doesn't retry, since a serial file reruns against a repository its first attempt already changed (2509206).

| Criterion (spec §11) | How it's met |
|---|---|
| An editor with a GitHub account can edit and publish, with an image, from a deployed static site | `e2e/github/github.spec.ts`: a GitHub-mode build of the playground on the plain static server signs in through the real relay (`templates/oauth-relay`) against a fake GitHub whose repository is real git. It edits a post, uploads a new image through the field, and publishes. The bare repository then has exactly one new commit, by the editor, with the post changed and the image added, and every other file's bytes unchanged. The same project covers a deep link across a reload, a conflict with a change published elsewhere, a reorder as one commit, and axe on the sign-in screen, Home and the user menu. **And on real GitHub and a real host** (below). |
| GitHub adapter passing the storage contract suite (roadmap) | `packages/astro/test/storage-github.test.ts`: `GitHubStorage` passes `runStorageContract` against the fake, plus a push from elsewhere mid-save (built on once, or a conflict), branch rules, an expired sign-in, rate limits, a truncated tree, a monorepo's subfolder, byte exactness (CRLF, a BOM, non-UTF-8), batched reads with a warm cache, and held uploads. |
| OAuth relay template (roadmap) | `templates/oauth-relay`: one dependency-free Worker, a `wrangler.toml` and a README. Its tests sign in from end to end against the fake, and refuse unknown sites, missing state or challenge, wrong verifiers and forged callbacks. |

Measured: the playground's schemas for the browser are 93 KB minified, loaded on the first save. A warm visit reads from GitHub only files whose blob SHA changed.

**Built as designed, with these differences:**
- **An upload from a field waits for the publish** (`ChangeSet.defer`). The design missed that the studio uploads when a file is chosen, which would have made an entry and its image two commits (spec §6.8 says one). The Media screen still publishes an upload at once (DECISIONS.md).
- **Entry saves carry a `Vesper-Collection` trailer** in every mode; adapters without history ignore it.
- **The user menu is in the top bar of every screen but the editor**, whose bar holds the entry's own controls.
- **The field model's fallback checks** (`fieldModelIssues`) are new in core; nothing had them before.
- **The Details focus test waits for the field** (a479c50): it raced on a fast run, before this phase and after.

**The real-world check** (2026-10-19). The setup:
- a private copy of this repository, `jeremybise/vesper-github-test`, with GitHub Actions off;
- a GitHub App, "Vesper (test)", installed on that copy only;
- the relay as a Worker on Jeremy's Cloudflare account;
- the playground on Cloudflare Pages at `vesper-github-test.pages.dev`, with only `github: { relay }` added to its config.

Jeremy signed in and published a title change and a new image on Harbor at dawn. GitHub has one commit for it (3f0894d), by him, with the `Vesper-Collection: blog` trailer. The post changed by two lines (the title and `hero.src`), with its line endings kept, and the image was added beside the others in `apps/playground/src/assets/blog/`. Pages rebuilt within three minutes, and the live post shows both. The build read the repository, `main` and the site's folder from git on Cloudflare's builder, with no settings.

The copy, the app, the relay and the Pages site are still up. Delete them when they're no longer useful.

**Open, for Jeremy:**
- **Replacing an image keeps the old one's alt text, focal point and crops.** This happens in every mode: the image field's `setSrc` changes only `src`. On the test site the new picture went live with the old one's description. No check catches it, because the alt text isn't empty. Options:
  - (a) Clear the focal point and crops, keep the alt text, and show a note beside it asking whether it still describes the new image. Recommended.
  - (b) Clear all three, so the missing-alt check asks for new words.
  - (c) Leave it as built.

  **Decided 2026-10-19: (a), and built.** A different image from the picker, chosen or uploaded, drops `focus` and `crops` and keeps `alt` and `decorative`. A note beside the alt text, or beside the decorative option when that's set, says "You replaced the image. Check that the alt text still describes it." It is part of that control's description, never in the live status, and goes once the editor changes either one. A first image, the same image again and a plain `image()` path change nothing. Tests: `packages/admin/src/widgets/image.test.tsx`. Reasons: DECISIONS.md, "Replacing an image clears its geometry, not its words".
- **Publishes are unsigned commits.** The Git Data API doesn't sign them, so GitHub doesn't mark them as verified, and a branch rule that requires signed commits would refuse every publish (not tried). GraphQL's `createCommitOnBranch` makes commits that GitHub signs, with the expected head built in. But it takes the whole change in one request, which limits image size, and it would replace the retry path. Options:
  - (a) Leave it as built, and say so in the deployment notes. Recommended for now.
  - (b) Switch to `createCommitOnBranch`.
  - (c) Use `createCommitOnBranch` for small changes and the Git Data API for large ones.
- **Cloudflare's Create button now makes a Worker, not Pages.** A Worker's default deploy command, `npx wrangler deploy`, fails at a workspace root ("application detection … root of a workspace"). Pages is a link on the same screen. A Worker also works with `npx wrangler deploy --assets ./apps/playground/dist --name … --compatibility-date …`: a dry run read the built site. This is for the deployment notes (Phase 9's docs).
- **A screen reader pass** of the sign-in screen, the user menu and Publish, with the earlier phases' passes.

**Not built** (as planned): pull-request mode (Phase 9), deploy status (cloud), the cloud's free relay (when the domain exists), a read-only studio, GitLab and Bitbucket.

## Phase 4: progress

**This repository's half is built (2026-10-20):** steps 1 to 5 of the design's order of work. Unit tests (4,241) and every e2e project (118 tests, now four projects with `cloud`) pass locally on macOS, and CI is green on GitHub (run 39438657706).

**The cloud's half is built and on production (2026-10-20):** steps 6 to 12 in `jeremybise/vesper-cloud`, with this repository as its submodule. `runCloudContract` passes against the real API in workerd, and the dashboard's pages pass e2e with axe. The app and the API run at app.vespercms.com and api.vespercms.com, with sign-in by email through Resend. The GitHub App, VesperCMS, went live on 2026-10-21, and Jeremy connected `jeremybise/vesper-github-test` through it. The cloud's own progress, environments and accounts are in its PLAN.md.

| Criterion (spec §11) | Where it stands |
|---|---|
| ThoseGeeks can onboard one real client site | Passed 2026-10-21, on two sites: `vesper-github-test` (a contributor's draft, a review, the approver's publish) and vespercms.com itself (connected through an installation the account already had, then a docs change published as one commit by `vespercms[bot]` with its trailers, and rebuilt by Pages). |
| An editor with no GitHub account drafts, requests review and is published by an approver | Here, against the fake cloud: `packages/admin/src/cloud/cloud.test.tsx` (jsdom) and the `cloud` e2e project (Chromium, a built site on the plain static server). A contributor's review is published by an approver from Changes, as one commit by the app's bot. The real API: the cloud's repository runs `runCloudContract`, and since 2026-10-26 its `studio` e2e project drives the built playground's studio against the API under `wrangler dev` and the app, where an invited contributor's review is published from the review email's link. |
| A folder grant is enforced in the API and the UI | Core's `changeAccess` (unit tests), the fake API (the contract suite's grant tests), and the studio, which hides collections, entries and page-tree branches outside it (tests). The real API runs the same contract. |
| The site works from an FTP-style host: sign-in, drafts, publishing, deploy status | The `cloud` e2e project serves the build from `scripts/static-server.mjs` (no rewrites, headers or functions): sign-in, a reload staying signed in, drafting, publishing and deploy status. The real-world sites ran on Cloudflare Pages, whose rewrites Vesper doesn't use; no real FTP host was tried. |
| With the cloud unreachable, unsaved work is kept; signed out, no cloud UI | Unit and e2e: the cloud goes down mid-edit, the page reloads, and once it's back the changes return and are saved. The signed-out screen shows nothing of the cloud's features. |

**Built as designed, with these differences:**
- **A draft passes the same checks as a save,** and a new entry's first draft is saved by hand (DECISIONS.md). The design didn't say what an invalid draft does.
- **Approvers answer reviews in Changes.** There's no separate review screen: Changes lists what waits for an approver, with Publish and Ask for changes.
- **Drafts belong to the site,** not to one person: everyone who can see a file sees its draft, and two editors on one entry get a conflict rather than two drafts.
- **New media** can be added by anyone who edits; replacing or removing media needs the whole site.
- **Renewals run one tab at a time** (a Web Lock), which the design missed: rotating refresh tokens would otherwise end the sign-in when two tabs renew together.

**Calls, decided by Jeremy on 2026-10-21 (DECISIONS.md):**
- **Page moves with a folder grant stay refused** (option a): a move rewrites the site's redirects file, which needs the whole site, so moves stay with site admins and whole-site editors. Rejected: the API checking each redirect against the grant, which needs pages' URLs on the server, where function-form URLs can't run.
- **`Co-authored-by` credits every draft's author** (option b): trailers become lists in core's commit message, and the cloud passes each draft's author. This repository's half is built (2026-10-21, below), and the cloud's went to production on 2026-10-22 (vesper-cloud b900e99).

**Screen reader passes** (every phase's, from 2.6 on) wait until the end, before launch: Jeremy's call on 2026-10-21. Automated axe checks and keyboard passes continue as each screen lands.

**The real-world check, passed (2026-10-21)** on `vesper-github-test`, its playground built with `vesper({ cloud: { project } })`: Jeremy signed in by email as an invited contributor, drafted a change and requested review, the approver's email arrived, and the approver published it. Then on vespercms.com: connected, and a docs change published through the cloud. On the way it found, and these fixed:
- A sign-in by email link was refused in the tab the mail client opened (DECISIONS.md, "A sign-in in progress can finish in any tab").
- A monorepo connected with its site folder empty showed no entries; connecting now checks the folder, and the dashboard can change it (vesper-cloud DECISIONS.md).
- The review email opened the studio's Home, and an open studio didn't see the review until reloaded (DECISIONS.md, "Review emails open Changes").
- Signing out of the studio left the dashboard signed in, and the other way round; now one ends both on that browser, server-side in the cloud (vesper-cloud DECISIONS.md; nothing changed in the studio).
- Connect repository needed a first install of the GitHub App, so an account that already had it never came back from GitHub; "Choose a repository VesperCMS can reach" is the second way in (vesper-cloud DECISIONS.md).

**Crediting every draft's author, this repository's half (2026-10-21).** Commit trailers can hold lists (`CommitTrailers`), written one line per value. A draft keeps `authors`, everyone who saved it, and `publishChangeSet` now takes the publisher and the no-reply domain and writes `Vesper-Editor` and `Co-authored-by` itself: the publisher first, then each draft's authors, each person once (DECISIONS.md, "A publish credits every draft's author"). GitHub mode is unchanged: the editor is the commit's author, with one `Vesper-Collection`. Tested in core's unit tests, a new `runCloudContract` test (each draft lists its authors; a publish of three people's drafts names each once, in order, never at their email), and the `cloud` e2e project, where a contributor's draft and an admin's are published together from Changes as one commit naming both. The fake cloud now publishes through `publishChangeSet` instead of adding trailers itself.

**What `vesper-cloud` must change to pass the new contract** (done 2026-10-22: merged as b900e99, CI green, the API deployed):
1. Move the `vesper` submodule to the commit with this work, once it's on `main`.
2. `apps/cloud-api/src/site.ts`, `publish`: call `publishChangeSet(this.drafts, ids, { by: by(who), noReplyDomain: this.env.NOREPLY_DOMAIN })` and commit the change set as it comes back, dropping its own `Vesper-Editor` and `Co-authored-by` and the `oneLine` name (core does both, with "Vesper editor" for a blank name). Its typecheck fails until then: the third argument is required.
3. `apps/cloud-api/src/store.ts`: keep each draft's `authors` (schema 2, for example an `authors_json` column on `drafts`), and load drafts saved before it as `[updatedBy]`, the best it knows. `trailers_json` already keeps lists, which a join of drafts can now produce.
4. `cleanMessage` can stay: the studio still sends one string per trailer, and core ignores any `Vesper-Editor` or `Co-authored-by` a draft carries.
5. `api.test.ts`'s one-editor messages stay byte for byte the same. Then the contract passes in workerd, and the deploy follows.

With the cloud deployed, the docs' publishing page says every author is named. In each site's Durable Object the authors are schema 2, which a site upgrades itself the next time it starts; drafts open at the deploy credit only whoever saved them last.

**Phase 4 is done (2026-10-26).** Step 12's last piece, the studio against the real API under `wrangler dev`, is the `studio` e2e project in the cloud's repository (CI green on GitHub, run 40358823912; its DECISIONS.md, "The studio's end-to-end tests build vesper's playground against the real API"):
- the playground built with `vesper({ cloud })` and served by the plain static server, the API under `wrangler dev` and the app under `astro dev` over one fresh database, and the fake GitHub holding the playground;
- the owner signs in by email from the studio, saves a draft, publishes it as one commit by the app's bot and sees the host's check run reported as live;
- an invited contributor, with no GitHub account, requests review, and the owner publishes it from the review email's link, as one commit crediting both;
- under a folder grant the studio shows only that branch, and the API takes a draft inside it through the manifest it read from the built site;
- with the API unreachable, unsaved work is kept through a reload and saved once it's back.

It found nothing to fix in either half; the cloud's repository now pins this one at `7e5d917`. Phase 4.5 can start; its design is below (2026-10-21).

## Phase 4: Cloud foundation (design)

Scope is the §11 Phase 4 entry, the cloud half of §6.9 (connecting the studio), §7.1 to §7.5 (services, identity, the git proxy, drafts and review, roles), §7.8 and §7.10 (email, security), the Phase 4 tables of §8, and §9.1's Phase 4 dashboard. D13 (drafts live in the cloud) and D15 (a Durable Object per site) were confirmed on 2026-10-17, and §13.3 on 2026-10-19: the cloud lives in its own private repository. Everything the cloud does is paid (§4). What the studio needs to talk to it ships in the MIT `/admin` bundle, which is one bundle for every mode (§5).

**Done when** (§11):
1. ThoseGeeks can onboard one real client site.
2. A client editor with no GitHub account can draft, request review and get published by an approver.
3. A grant scoped to a folder is enforced in both the API and the UI.
4. The same client site works from an FTP-style plain static host: sign-in, drafting, publishing and deploy status, with no host features.
5. With the cloud unreachable, the studio keeps unsaved work and falls back cleanly. Signed-out users see no cloud UI at all.

**Before it can be finished (Jeremy):**
- **The domain (§13.1).** The cloud's addresses, its cookies, the sign-in providers' redirect addresses, the email sending domain and the GitHub App's URLs all need it. Building can start on `workers.dev` and `localhost`; criterion 1 can't be met without it. Registered 2026-10-20: vespercms.com.
- **The accounts listed after the calls.** Each is created by you, under the domain, when its milestone arrives.

**What was found first.** In the code:
- **Storage was built for this.** The interface already has a `cloud` kind, and a file's version is its git blob SHA in every mode, so a draft can record the version it was based on and find conflicts later.
- **The cloud can run GitHub mode's adapter.** `GitHubStorage` needs only `fetch` and a token (DECISIONS.md, 2026-10-19), so the git proxy in a Worker can read and commit with an installation token through the same code GitHub mode uses and tests.
- **GitHub mode's pieces carry over:** sign-in by top-level redirect with PKCE, the gate before the studio, the user menu, kept changes when a sign-in expires, asynchronous file URLs, and field uploads that wait for the publish (`ChangeSet.defer`).
- **Hooks waiting for this phase:** `vesper.config.ts` accepts a `roles` key that nothing reads yet, and every build writes `/_vesper/manifest.json` for the cloud.
- **From Taproot:** opaque session tokens stored as their SHA-256, 30-day sessions refreshed at half their life, and sign-in throttling counted in the database by email and by IP (10 failures in 15 minutes). Ideas only, not its code.

From GitHub's, Cloudflare's, Microsoft's and OpenCage's docs, checked on 2026-10-20 (sources go into DECISIONS.md with the calls):
- **The app's commits are Verified.** A commit made with an installation token is signed by GitHub and shown as Verified, as long as it sets no author, committer or signature of its own. That satisfies a rule requiring signed commits. Setting the editor as the author would lose it, which settles §7.3's bot author. Phase 3's open item about unsigned commits is GitHub mode's alone.
- **Connecting a repository needs the installer's own GitHub sign-in.** GitHub warns that the `installation_id` it returns after an install can be spoofed. The fix is a user token for whoever installed the app, then `GET /user/installations` to confirm the installation is theirs. The install link carries a `state` through. Only the person connecting the repository (usually the agency's developer) needs a GitHub account, never the editors.
- **Branch rules can be read before publishing.** Rulesets come from `GET /rules/branches/{branch}`, with Metadata read. Classic protection comes from `GET /branches/{branch}`, with Contents read. A refused push is a 422 whose message isn't stable enough to parse.
- **Deploy status** needs three read-only permissions: commit statuses, checks and deployments. Some hosts report through deployments.
- **Hosts and bot authors.** Netlify holds a private repository's deploys from authors it doesn't recognize. It recognizes GitHub Marketplace bots, and auto-approve or a build hook gets round the hold. Vercel deploys a private repository's commit only when its author has access to the project. Its docs don't mention app bots, and a 2024 forum thread shows a bot's commits blocked. Cloud editors have no GitHub accounts, so no author would be recognized anyway. The bot at least is one identity a team can approve.
- **Email Service is still in beta** (public since April 2026):
  - it needs Workers Paid, and the sending domain must use Cloudflare's DNS;
  - 3,000 emails a month are included, then $0.35 per 1,000;
  - new accounts get a daily quota that isn't published and grows with reputation.
- **Limits are far away:** 10 GB per Durable Object and per D1 database.
- **Microsoft sign-in** for any organization needs the issuer checked against the token's own tenant. Publisher verification isn't required for sign-in alone. But a tenant that lets people consent only to verified publishers blocks an unverified app, and colleges often set that. Verification is free through Microsoft's partner program.
- **OpenCage passes §13.9's check.** Results may be stored for good, even after cancelling, with OpenStreetMap's attribution. Calling it from a server is what OpenCage recommends. The free trial isn't for production, and the smallest plan is $50 a month for 10,000 requests a day.

### What lives where

**The rule:** anything that ships in `/admin` or runs on a customer's site is MIT and lives here. Anything that holds a secret, stores customer data or runs at the domain is private and lives in the cloud's repository. The API the studio speaks is public by nature, so its contract lives here too.

| Here (MIT) | The cloud's repository (private) |
|---|---|
| **`@vespercms/core`:** grant evaluation (§7.5: "lives in core, shared by the API and the UI"); the cloud API's request and response types; `runCloudContract`, the behaviour the studio relies on, which the cloud runs against its real API. | **`apps/cloud-api`** (a Worker): sign-in, sessions and throttling; `/token`; invites; the GitHub App (connecting, tokens, the git proxy); the site Durable Object (drafts, reviews, the repository cache); deploy status; email; the audit log. |
| **`vespercms`:** `vesper({ cloud: { project } })` and `VESPER_PROJECT`, plus the cloud's addresses (overridable for staging and tests), written into the studio at build. | **`apps/cloud-app`** (Astro on Workers): sign-in pages, `/authorize`, and dashboard v1. |
| **`@vespercms/admin`:** "Sign in with Vesper", the redirect and callback, tokens; `CloudStorage` over the git proxy; drafts and autosave; Changes and Publish; request review and the review screen; conflicts; grants in the studio; deploy status; offline handling. | **D1 schema and migrations** for Phase 4's tables (§8.1), operator scripts, Wrangler configuration, secrets, deployment notes. |
| **`@vespercms/ui`:** components the dashboard needs that the studio lacks (a table, an invite form's pieces), in the kit with axe and keyboard tests. | **Tests:** the Workers test pool for the API and the Durable Object; `runCloudContract` against the real API; end-to-end with this repository's playground and fake GitHub. |
| **`scripts/cloud-fake.mjs`:** a fake cloud that keeps the contract over the fake GitHub's real git, for a new e2e project, `cloud`, here (ports 4406 and 4407). | |

The studio never depends on the private repository: everything here is built and tested against the fake cloud. The private repository depends on this one (call 1).

### How it works

**Accounts and sessions** (cloud-app and cloud-api, §7.2).
- People sign in with an email link, Google or Microsoft. Identities join on a verified email address.
- Dashboard sessions follow Taproot: a random 32-byte token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie on `app.`, stored as its SHA-256 in D1, 30 days, extended at half life, replaced when someone's role changes. Every form that changes something checks a CSRF token.
- Email links and code exchanges are throttled by email and by IP in D1.
- Nobody signs up in Phase 4 (call 6): an operator script creates the account, and everyone else joins by invite.

**The studio's connection** (§6.9, §7.2).
1. The build writes the project ID and the cloud's addresses into the studio.
2. The sign-in screen offers "Sign in with Vesper", and "Sign in with GitHub" too when GitHub mode is set up.
3. A top-level redirect goes to `app.<domain>/authorize` with the site, a state and a PKCE challenge. The page signs the person in if needed, checks that they belong to the site and that the return address is one of the site's registered origins, and sends them back to `/admin/#/callback` with a one-time code. In the hash, the code never reaches the host's logs.
4. The studio exchanges the code and its verifier at `api.<domain>/token` for an access token: about 10 minutes, for that one site, carrying the person's role and grants. How it stays signed in is call 2.
5. The API checks membership and grants again from D1 on every write. A token alone is never trusted for permissions.

Registered origins are the site's production and preview addresses, plus `localhost` ports for development. Codes go only to them, and the API answers CORS only for them.

**Reading the repository** (the git proxy, §7.3). `CloudStorage` in the studio lists and reads through the API, which reads GitHub with an installation token through `GitHubStorage`. The studio never sees that token. The API caches the tree per commit in the site's Durable Object, and the studio keeps GitHub mode's IndexedDB cache by blob SHA, so a warm visit fetches only what changed.

**Drafts** (§7.4). One Durable Object per site (D15) holds drafts, reviews and the repository cache in SQLite.
- A draft is the file the save would write: the same splice and the same checks as a local save, kept with the version it was based on. Publishing is then exactly what local mode would have written. §8.2's sketch stores parsed data and a body instead; the file's own text keeps round-trip fidelity (§6.5) in one place.
- The studio autosaves a second after typing stops. The status is text: "Draft saved", or "Saving…".
- Uploads from a field wait in R2 under the site's own prefix until the draft is published, then go into the same commit, as `ChangeSet.defer` does in GitHub mode. A discarded draft deletes them.

**Publishing.**
- Someone who may publish chooses drafts and publishes them. The API checks the publish grant on every file, builds one change set with each draft's base version as the expected version, and commits it through `GitHubStorage`: one commit for any number of drafts. Then it clears them.
- The commit's author is the app's bot (§7.3). The editor appears in a `Co-authored-by:` trailer and a `Vesper-Editor:` trailer with their user ID, plus `Vesper-Collection` as today.
- If a file changed on GitHub since its draft began, the studio shows the published version and the draft side by side (§7.4). The editor keeps theirs, now based on the new version, or discards it. Nothing is overwritten silently.
- A branch rule that refuses the push is call 5.
- The accessibility publish gate (§6.18, `a11y.blockPublishOn`) applies to Publish as in local mode. Request review isn't gated: reviewers see the same notes.

**Review** (§7.4). Someone who can edit but not publish sees "Request review" instead of Publish. It sends the chosen drafts to the site's approvers by email and in the studio. An approver opens the review, sees each change beside the published version, and publishes, asks for changes with a comment, or comments only. Editing a draft that's under review updates the review.

**Grants** (§7.5, call 3). A member has a site role (admin, editor, contributor or viewer) and, optionally, grants: a collection, an entry glob, and whether publishing needs approval. `@vespercms/core` evaluates them for both sides:
- the API refuses drafts, publishes and reviews outside them, and a move needs a grant at both its old and new place (§6.15.4);
- the studio hides what someone can't do, except where a line helps ("Publishing needs approval").

**Deploy status** (§6.16). After a publish, the studio and dashboard read the commit's statuses and check runs through the API and show "Publishing…", "Live" or "Build failed", with a link to the host's log. With no status at all (a host built by hand), the studio says "Published. It will be live after the site is next built."

**When the cloud is unreachable.** Unsaved changes are written to IndexedDB as they're typed. The studio says "Can't reach Vesper. Your changes are kept on this device, and they'll be saved when it's back." and retries with backoff. A reload with the cloud down keeps them. Signed out, the studio shows no cloud wording at all.

**The dashboard, v1** (§9.1), at `app.<domain>`:
- **Sites:** the list, and Add site (name, production address, preview addresses).
- **Connect repository:** install the GitHub App and choose the repository. The person connecting signs in to GitHub once, so the cloud can confirm the installation is theirs. The page checks the branch's rules and says plainly if publishing straight to it won't work.
- **People:** invite by email with a role and grants; change or remove them.
- **Open studio:** a link to the site's `/admin`.

It's built with `@vespercms/ui` and the same tokens and budget as the studio, and every screen passes axe with a keyboard pass.

**Email** (§7.8): sign-in links, invites and review requests, as plain accessible HTML with a text version. The provider is call 7.

**The audit log** (§7.10) records every write from the first day: who, what, which site, when.

**Operator scripts** (§9.2, before the Phase 5 console): create an account, add a site, suspend, and list, run with `wrangler d1 execute`.

### In the interface (§10.4)

- **Sign-in screen:** one primary button, "Sign in with Vesper". "Sign in with GitHub" is secondary when GitHub mode is set up.
- **User menu** (where GitHub mode's is): "Signed in as Name", "Open dashboard", "Sign out".
- **The editor's bar:** the status is text ("Draft saved"). The primary button is Publish for editors and Request review for contributors. Viewers get no button, and the fields are read-only.
- **Drafts, reviews and Publish N changes:** call 4.
- Nothing about billing, forms, comments or the dashboard's settings appears in the studio, and a signed-out studio shows nothing of the cloud (§6.9).

### Tests, mapped to "Done when"

1. **Onboarding a real client site:** the real-world check, with a checklist in the outcome. You onboard one ThoseGeeks client: an account, the site, the repository, one editor invited.
2. **Draft, review, publish without GitHub:** in the cloud's repository, end-to-end against the real API under `wrangler dev`, with the fake GitHub standing in for GitHub and this repository's playground as the site. Here, the `cloud` e2e project does the same against the fake cloud, checking the bare repository for one commit with the drafts' files and nothing else changed.
3. **A folder grant, in both places:** unit tests for the evaluation in core; API tests that a request outside the grant is refused even when the studio is bypassed; studio tests that entries and actions outside it are hidden.
4. **A plain static host:** both e2e suites serve the site from `scripts/static-server.mjs`. The real-world check also runs once from a plain host with no CI, uploaded by hand.
5. **The cloud unreachable:** studio tests stop the fake cloud mid-edit, reload, and check the changes are kept and saved when it returns. Signed-out runs check that no cloud wording appears.

Every new screen in the studio and the dashboard passes axe, and each gets a keyboard pass.

**Order of work** (each step small commits, each repository green):
1. Here: this design, then the decisions once the calls are made.
2. Here: grant evaluation, the API's types and `runCloudContract` in core; the fake cloud.
3. Here: the `cloud` option; sign-in, tokens and the callback in the studio.
4. Here: `CloudStorage`, drafts and autosave, Changes and Publish, conflicts, deploy status, offline.
5. Here: Request review and the review screen; grants in the studio; the `cloud` e2e project and CI.
6. Cloud: the repository with this one as its source (call 1), Wrangler, D1 migrations, CI.
7. Cloud: sign-in, sessions, throttling, email, invites, the audit log.
8. Cloud: `/authorize` and `/token`.
9. Cloud: the GitHub App, connecting a repository (with the installer check), tokens, the git proxy, deploy status.
10. Cloud: the site Durable Object, with drafts, reviews and publishing.
11. Cloud: dashboard v1.
12. Cloud: `runCloudContract` and e2e against the real API; a staging deploy on `workers.dev`, then production on the domain.
13. The real-world check.

### The calls (confirmed 2026-10-20)

Jeremy confirmed every recommendation on 2026-10-20: 1a to 9a, and the smaller defaults. DECISIONS.md records each, under "The cloud", and the spec's §6.4, §7.2, §7.3 and §7.5 are changed to match.

1. **How the cloud's repository gets this one's packages.**
   - (a) This repository as a git submodule inside the cloud's, with its `packages/*` in the cloud's npm workspaces. Recommended. Through Phase 4 the studio and the cloud change together, and this way there's no release in between. The cloud pins an exact commit of this repository. Its CI needs a read-only token for this repository until it goes public.
   - (b) Prereleases of `@vesper/*` on npm. Needs the `@vesper` org claimed, and every studio change needs a release before the cloud can use it.
   - (c) GitHub Packages as a private registry. The same release step, and one more registry to look after.
2. **How the studio stays signed in.**
   - (a) As §7.2 says: a 10-minute access token in memory, and a top-level redirect whenever it expires or the page reloads. Simple, with no long-lived secret in the browser. But an editor is sent away and back every 10 minutes while working, and on every reload.
   - (b) Tokens bound to a key the browser can't export (DPoP). Recommended.
     - The studio makes a key pair it can't read back out and keeps it in IndexedDB. Every token is bound to that key, so a copied token is useless anywhere else.
     - The 10-minute access token is renewed in the background with a refresh token that rotates on every use. That token is bound to the same key, and lapses after 12 hours unused or 7 days at most.
     - The redirect happens only when the refresh token lapses. A script on the site's own pages could still use the key while `/admin` is open, so the API's checks and the short lives still matter.
   - (c) A 1-hour token in `sessionStorage`, the way GitHub mode keeps its 8-hour one. Simple, but a copied token works from anywhere for an hour.
3. **Where grants are defined.**
   - (a) In the dashboard, per member. Recommended.
     - A site admin picks a collection and a folder from the site's manifest, and whether publishing needs approval.
     - A change takes effect at once, with no developer and no deploy, which is what a college's web office needs.
     - The unused `roles` key leaves `vesper.config.ts`.
   - (b) Named in `vesper.config.ts`, as §6.4 shows, and assigned in the dashboard. Grants get reviewed in git, but every change waits for a developer and a deploy, and the API has to trust the deployed manifest for them.
   - (c) Both: names in the config as presets, and grants in the dashboard. Two places to look when someone can't edit.
4. **Where drafts, reviews and "Publish 3 changes" live in the studio.** CLAUDE.md asks for this before building.
   - (a) A Changes button in the top bar with its count in words ("3 changes"), opening a drawer. Recommended.
     - The drawer lists your drafts, each with a checkbox, and "Publish 3 changes". For approvers it also lists what's waiting for their review.
     - Home's "drafts waiting" line, from the design system, links to it.
     - It's one quiet control and no new level of navigation, and the drawer is the pattern Details and the accessibility notes already use.
   - (b) A Changes screen in the sidebar, beside the collections. Easier to find, but it adds a navigation item that isn't content.
5. **A branch rule that refuses a direct push** (pull requests or status checks required).
   - (a) Refuse plainly, as GitHub mode does, and check the rules when the repository is connected, so the agency hears about it before an editor does. Recommended. The pull-request fallback comes with pull-request mode in Phase 9 (§13.5), where its "waiting on GitHub" state belongs.
   - (b) Open a pull request and tell the editor, as §7.3 says. A college with protected branches can publish from the first day. But Phase 4 gains a third state, published but not merged, across the studio, deploy status and drafts.
6. **Sign-up in Phase 4.**
   - (a) None. You create each account with an operator script, and everyone else joins by invite. Recommended: there's no billing until Phase 5, and the first sites are ThoseGeeks' own.
   - (b) Open sign-up with a 30-day trial (§13.4), with nothing to pay when it ends yet.
7. **Email.**
   - (a) Email Service for everything, plus a second provider for sign-in links only, as §7.8 says. Recommended. Email Service is in beta with an unpublished quota for new accounts, and a sign-in link that never arrives locks a client out.
   - (b) Email Service alone. One provider, but that beta quota stands between your clients and signing in.
   - (c) The second provider for everything until Email Service leaves beta. The simplest to trust, with a monthly bill from the start.
   - The second provider is Resend, as §7.8 suggests, unless you prefer another.
8. **Who owns the GitHub App.**
   - (a) A new GitHub organization for Vesper. Recommended: the app moves with the product rather than with ThoseGeeks or your personal account, and an organization can have several owners.
   - (b) The ThoseGeeks organization.
   - (c) Your own account.

   With any owner, the app is set up the same way:
   - it's public;
   - it asks for contents read and write, plus metadata, commit statuses, checks and deployments read-only;
   - "Request user authorization during installation" is on, so connecting a repository checks who installed it;
   - its webhooks cover installation changes only.

   Call 9's relay could later use the same app, so a site that changes modes keeps one installation.
9. **The free relay for GitHub mode.** It was decided on 2026-10-19 that the cloud runs one, but not who may use it. An open relay would let any website ask for tokens to repositories where Vesper's app is installed, so it needs a list of sites.
   - (a) Leave it until launch preparation (Phase 9). GitHub mode works today with the template. Recommended: it keeps Phase 4 on the paid path.
   - (b) Build it now, for sites registered in the dashboard. That means a free cloud account that can register GitHub-mode sites, and that's a tier decision for you: do you want a free dashboard account at all?

**Smaller defaults, built as written unless you say otherwise:**
- The cloud's repository is `jeremybise/vesper-cloud`, private, with the same tooling as this one (npm workspaces, TypeScript strict, Vitest, ESLint, Prettier).
- `Co-authored-by` uses the editor's name and a no-reply address at the domain, never their real email: a public repository's history is public forever.
- In `astro dev` the studio stays in local mode. The cloud's sign-in works from `localhost` only for developing the cloud.
- History (§7.4) isn't in Phase 4's build list, so it waits. It comes from git, so it would serve GitHub mode as well; it deserves its own small step after Phase 4.5.
- Database access in the cloud uses Kysely over D1, as Taproot does: typed queries and migrations for one small dependency.
- The deployment notes say how to let the bot's commits build on Netlify (auto-approve or a build hook) and on Vercel (a deploy hook). The real-world check uses a host with no author rule. A GitHub Marketplace listing, which Netlify recognizes, is for launch.
- Geocoding for `fields.geo` isn't in Phase 4's build list. Its check passed (above), but the free trial can't serve production, so it waits until a client needs address search, and the plan is bought then.
- Tier: everything above is paid, except that the studio's half ships in the MIT bundle as §5 requires. Call 9 has the one tier question.

**Spec changes these calls would make:** 2(b) changes §7.2's "silently repeats the redirect"; 3(a) removes `roles` from §6.4's `vesper.config.ts`; 5(a) moves §7.3's pull-request fallback to Phase 9. Each would get a dated entry in DECISIONS.md and an edit to the spec.

**Accounts you'll create, each when its step arrives:**
- **The domain, on Cloudflare's DNS.** Email Service needs that DNS, and Cloudflare Registrar sets it up in one step.
- **The GitHub organization and the public "Vesper" app** (call 8).
- **Google:** an OAuth client in a Google Cloud project, with its consent screen published for outside users.
- **Microsoft:** an app registration in Entra ID for any organization and personal accounts. Get publisher verification through Microsoft's partner program before onboarding a college.
- **Email:** Email Service on the domain, and the second provider's account (call 7).
- **Cloudflare:** Workers Paid ($5 a month; Email Service needs it), then the D1 database, R2 bucket and KV namespace. I can create those once you OK it.
- **The private repository,** `jeremybise/vesper-cloud`. I can create it once you OK it.

**Not in this phase:** billing and the operator console (Phase 5); scheduling (4.5); forms (6); previews and click-to-edit (7); comments (8); the media library on R2; history; SSO and white-label (9); pull-request mode (9); GitLab.

## Phase 4.5: progress

Started 2026-10-26, when Jeremy asked for Duplicate first and then this phase. The steps are the design's order of work, below.

**Step 2, core's half (2026-10-26):**
- **`scheduledEvents`** (`packages/core/src/schedule/events.ts`): every change still to come in a site's files, soonest first, from the fields each collection's `schedule` names. A collection with `unpublish: false` has no unpublish events, and a time already passed has none.
- **The status words** (`schedule/words.ts`): `scheduleStatus` says "Scheduled · Sat, Oct 31, 8:00 AM", "Live until Fri, Nov 13, 12:00 AM" or "Unpublished · Sun, Oct 25", in the site's zone, with the zone's short name only in the hour a DST change repeats ("1:30 AM EDT"). Beyond the design: the year is named when it isn't this year's ("Mon, Jan 4, 2027, 9:00 AM").
- **Times in the site's zone** moved from the studio into core (`schedule/time.ts`), since the words, the build and the cloud need them. The DST tests found that a time the clocks skip was saved an hour early (2:30 AM on 14 March 2027 as 1:30 AM EST), and that east of Greenwich a repeated time took the second; both are fixed (DECISIONS.md, "Times are entered in the site's time zone").
- **Tests:** America/New_York across 1 November 2026 and 14 March 2027 (a time chosen in October for November keeps `-05:00`, the repeated 1:30s read EDT and EST, a skipped 2:30 becomes 3:30), Europe/Paris's repeated and skipped hours, the words, and the events. Vitest: 4,403 passed, 3 skipped. CI green on GitHub (run 40370987523), Windows included.

**Step 2, the build's half (2026-10-26),** as designed; DECISIONS.md's "Scheduling" entries say how:
- **One instant per build:** `buildInstant` reads `VESPER_BUILD_TIME` once at config setup, refuses a value that isn't a time, and says in the log when a build is pinned. Redirects, search, `schedule.json` and the warnings take it.
- **Filtering:** in builds, `vesper:content`'s `getCollection`, `getEntry` and `getEntries` leave out a scheduled collection's entries outside their window (`runtime/schedule.ts`, on a new entry point, `@vespercms/core/schedule`). The helpers follow. Dev keeps every entry.
- **Unpublish redirects:** `PageService.unpublishRedirects(at)`, cleaned with the file's against the pages the build will have (`pageKeys({ at })`), temporary, through the same host rules; the file wins, with a warning. The schedule names the field (`unpublishRedirect` by default), now in the manifest.
- **`dist/_vesper/schedule.json`** on every build: `{ version: 1, builtAt, next }`.
- **Warnings:** a built page whose entry is outside its window (the page read `astro:content`), and a scheduled collection whose schema lacks its time fields.
- **The playground** builds as of noon on 26 October 2026, from its `astro.config.mjs`, so its events stay fixtures: `harvest-concert` and `night-owl-study-hall` aren't built, `fall-open-house` and `summer-orientation` redirect, and `next` is `harvest-concert`'s time.
- **Docs:** `vespercms`'s README has a Scheduling section. The docs site's page waits for step 7, as the design says, once the studio and the templates are built.
- **Tests:** the build's module (the instant, `schedule.json`, the warning) and the loaders; unpublish redirects, the file winning, and Apache's and Netlify's rules carrying them; the manifest warning; an integration test that builds the playground as of four instants (a minute either side of `harvest-concert`, then inside and at the end of `night-owl-study-hall`'s repeated hour), checking pages, the events list, search and `next`; and the static e2e on the plain server: the two not-yet-live events answer 404, `fall-open-house` lands on `/events/` in one hop, and `schedule.json` is served. Existing tests now count the two unpublished events' redirect pages, and the manifest snapshot has `unpublishRedirect`. The helpers' parity test (`/site-tree.json`, dev against the build) lists every event's URL too, which the design missed; it now compares all but the events, and checks the build has only the live ones. Vitest: 4,418 passed, 3 skipped; every e2e project passes locally. CI green on GitHub (run 40376509571), Windows included.

**Step 3, the studio (2026-10-26),** as designed; DECISIONS.md's "Where scheduling lives in the studio" says how, and where it differs:
- **Core and the API:** each list row carries its entry's schedule (`EntrySummary.schedule`), `ContentService.scheduledChanges` lists what's to come with titles, and every back end has `listScheduled` (the dev API's `scheduled` route; the browser's services in GitHub mode and the cloud). `rebuildEvery` joins `vesper.config.ts` and the manifest.
- **The studio** (`packages/admin/src/schedule/`): the status words in the editor's bar and both lists; the lists' Scheduled filter, linking to the view; Publish ▾ (Schedule…, Publish now, Cancel schedule); the Schedule dialog, with the zone, the checks (a time passed, coming down before going live), the skipped and repeated hours' notes, the line on accuracy and, in GitHub mode, the public-repository line; the schedule in Details with Change schedule…; and the Scheduled view at `#/scheduled`, with Reschedule… and Cancel, reached from "N scheduled changes" on Home and at the top of the collections pane.
- **The dev marker:** a fixed note on a scheduled entry's own page, and its words and the dot in the toolbar app.
- **A changed test:** the link picker's test used the events' redirect field, which now lives in the Schedule dialog, so it goes through Change schedule….
- **Not built here:** the cloud's held drafts, states and cancelling a publish (step 5), and the docs page (step 7).
- **Tests:** core (rows' schedules, the changes to come, `rebuildEvery` and its check); the studio in jsdom with only Date faked (words in the list and the bar, the Scheduled filter, the line and the view, Cancel and Reschedule… from it, Publish ▾'s items per entry, the dialog's checks, notes and accuracy line, with and without `rebuildEvery`, a live entry's dialog, Details and Change schedule… without saving, the public-repository line in GitHub mode); the `studio` e2e on Tokyo time (by keyboard, schedules an event's time to come down through Publish ▾ in the skipped hour of 8 March 2099, checks the file byte for byte, then reschedules and cancels it from the Scheduled view until the file is as it was, with axe in both themes on the dialog and the view, and focus back on the row's menu button), the dev marker on a page of a 2099 event, and the `github` e2e (one commit of just the time). Vitest: 4,433 passed, 3 skipped; every e2e project passes locally, 180 tests. CI green on GitHub (run 40386533648), Windows included.
- **A keyboard pass** is in the e2e test above, in Chromium. The 4402 preview was another session's (the Tables worktree) while this was built, so there was no pass in the app's browser pane; a screen reader pass waits with the rest.

**Step 4, `vesper deploy init` (2026-10-26),** as designed; DECISIONS.md's "`vesper deploy init` writes SFTP, FTP and build-hook workflows" says how, with the platform facts checked:
- **The command:** `vesper deploy init --target sftp|ftp|hook [--rebuild-every <minutes>] [--url] [--branch] [--force]` writes `.github/workflows/vesper-deploy.yml` at the repository's root and lists the secrets to add, then the `rebuildEvery` line. It never replaces a workflow without `--force`, and it says in words what it can't find (no git repository, no lockfile, Bun, no address for a schedule, an interval a schedule can't keep, an output folder outside the site).
- **The workflows:**
  - `sftp` and `ftp` build on push to the default branch and mirror the output folder with lftp, deleting what the build no longer has;
  - `hook` only posts to the host's build hook, an hour apart unless told otherwise;
  - all three run on the cloud's `repository_dispatch` and from the Actions tab;
  - a scheduled run first checks the live site's `schedule.json` in a job of its own.
- **Beyond the design:**
  - SFTP checks the server's host key from a secret;
  - FTP insists on TLS;
  - the server's `.well-known` and `cgi-bin` folders are spared unless the build has its own;
  - runs start a few minutes past the hour, where GitHub delays fewer;
  - `--rebuild-every` takes only intervals a schedule keeps exactly.
- **Tests:**
  - **The workflow:** snapshots of the three targets; triggers, jobs and quoting from the parsed YAML; the secrets each reads, exactly the ones it lists; the schedule for every interval.
  - **The due step,** taken out of the generated YAML and run with Node against a local server: `next` passed, still to come and null; a 404, HTML, an unknown version, a time that isn't one and an unreachable host; and the address under the site's base, past caches.
  - **The upload and hook steps:** run in bash with stand-ins for lftp and curl, checking the exact lftp and curl commands, the known-hosts file, a key in place of a password, a build's own `.well-known`, and each missing secret. They're skipped on Windows, where they were run by hand in Git Bash instead.
  - **`planDeploy` and the CLI:** a site in a subfolder, each package manager, Astro's `outDir`, the hook's hourly default, each refusal, the default branch from git, and writing, refusing to overwrite and `--force`.
  - **Integration:** astro.config read through Vite on vespercms.com and the playground.
  - Vitest's unit and integration projects pass for these files; typecheck and lint pass.
- **Not checked here:** a real lftp against a real server, and a real build hook. That's step 7's real-world check, on an SFTP host and on Netlify.

**Decided by Jeremy, 2026-10-27:**
- **A scheduled run that can't read `schedule.json` fails without building,** with the address it tried in the message, as recommended (DECISIONS.md, "A scheduled run that can't read `schedule.json` fails"). The design had it rebuild every run, so a scheduled change was never missed. But Netlify's free plan has about 20 production deploys a month (300 credits at 15 each), and a wrong address, or a site that has never deployed with Vesper, would have spent them in under a day of hourly runs. Built the same day: the due step prints an `::error::` naming the address, exits 1 and writes no `due` output, so the deploy skips the run. GitHub notifies whoever last changed the workflow's schedule, and a site whose file is briefly unreadable waits for the next run. Tests: the due step's script, run as it ships, for a 404, HTML, an unknown version, a time that isn't one, an unreachable host and an address with `%` in it; the workflows' snapshots.

**Step 5, the cloud's half here (2026-10-26),** as designed; DECISIONS.md's "The cloud's schedule in the protocol, the contract and the studio" says how, and where it differs:
- **The protocol** (`@vespercms/core`): `GET /schedule`, `POST /schedule` and `DELETE /schedule/{id}`, with `CloudClient.schedule()`, `hold()` and `release()`, and `Draft.held`.
- **`runCloudContract`:** an `events` collection and `fair.md` join the fixture, which gains `setSchedule`, `advance` and `rebuilds`. Six new cases:
  - what `GET /schedule` says, with and without a trigger;
  - one rebuild for two changes at one instant, and only once;
  - holding, then one commit at the time crediting whoever held it, with no rebuild beside it;
  - who may hold (not a contributor, not outside a grant, not a time passed, not on a site that doesn't hold);
  - releasing a hold;
  - a held draft whose file changed since: not published, failed in words, the draft kept.
- **The fake cloud** keeps a scheduling clock of its own (`advance`, `/__test/advance`) and runs what falls due as the alarm would. It publishes held drafts as their scheduler, asks for one rebuild per instant, and sends `repository_dispatch` to the fake GitHub's new `POST /dispatches`. Its own tests add the dispatch and a scheduler who lost the right to publish (failed, emailed).
- **The studio, connected:**
  - Publish (and Schedule…, and Reschedule…) holds on a site that holds;
  - the dialog's lines say the time is exact, or that Vesper keeps it, or what a public repository means;
  - Cancel schedule releases a held draft, or takes a published entry still to come back to a draft;
  - the Scheduled view has a State column and says which held change failed;
  - Changes leaves held drafts out of Publish.
- **Tests:**
  - **Contract:** the fake passes all 20 cases, and its own tests pass.
  - **jsdom, against the fake:** holding from the editor, with axe on the dialog, then cancelling; back to a draft from "…"; the view's states, a failed hold and Cancel, with axe; Changes leaving a held draft out, with axe.
  - **The `cloud` e2e project:** an unpublish time set in the studio is rebuilt once by dispatch when the clock passes it; a held draft is published as one commit at its time, with no dispatch beside it.
  - **Every e2e project passes** after rebuilding the playground and vespercms.com: 183, with 2 macOS-only skips.
  - **Vitest passes:** 4,613, with 4 skipped (unit 1,523, integration 78, corpus 3,012).
  - Typecheck, lint and the format check pass.
  - Not yet on GitHub's CI.
- **Not built here:** the cloud's own half (step 6), and holding a draft that's published from Changes or approved from a review (DECISIONS.md, "Not held").
- **Found while testing, from Phase 4:** in the cloud, Publish (or Schedule…) pressed while the draft is saving does nothing, with no word. `save` returns early while a save is in flight, and `publishDraft` stops there. The cloud's e2e tests wait for "Draft saved" before publishing, which hid it. A person meets it only by publishing within about a second of typing. The fix is to have Publish wait for the save in flight, then save what's left; it isn't made here.

**Step 6, the cloud's own half (2026-10-26),** built in `vesper-cloud` with its `vesper` submodule at `4950e7c`; on production since 2026-10-27. Its PLAN.md ("Phase 4.5") and DECISIONS.md say how:
- the site object's `/schedule`, held drafts and one alarm;
- the deploy hook or `repository_dispatch` at each instant;
- live or failed from the live site's `schedule.json`;
- GitHub's push webhook;
- the dashboard's settings and recent results.

The six new contract cases pass against the real API in workerd, and both of its e2e projects pass, the studio's included. On 2026-10-27, with Jeremy's OK, migration 0004 was applied, `SECRETS_KEY` and `GITHUB_WEBHOOK_SECRET` set, and both Workers deployed at `vesper-cloud`'s `8470c8d`. Jeremy turned on VesperCMS's push webhook, and a commit from the studio was answered 204.

**Next: step 7,** the real-world check: a Netlify site with a build hook and an SFTP host with the `sftp` template, a post scheduled 5 minutes ahead on each, against §11's 2 minutes. Then the docs page. Each site is a private copy of this repository at `main`, connected to the cloud, with two changes: the playground's `VESPER_BUILD_TIME` line removed, or every build stays at noon on 26 October and the post never appears, and vesper's own CI workflow deleted, so a publish doesn't run it.

**The docs page (2026-10-29):** "Scheduled publishing" (`apps/site/src/content/docs/site/scheduling.mdoc`), between Accessibility checks and Hosting: turning it on, what a build leaves out, coming down, the studio, and the three ways a site is built at the time. `vesper deploy init` joined the command reference, the hosting page links both, and "Your first edit" no longer says a build's `vesper:content` is unchanged.

**Step 7, the real-world check (2026-10-29): passed on both hosts.** Two private copies of this repository at `46d348e`, each with all three of its workflows deleted, the playground's `VESPER_BUILD_TIME` line removed and its own cloud project in the playground's `astro.config.mjs`. Each event's page was timed from here every 3 seconds, from its `publishAt` until it answered 200, with the live `schedule.json`'s `builtAt` to show when the rebuild began.
- **Netlify: passed, live 30 seconds after its time.**
  - **The site:** `jeremybise/vesper-netlify-test`, at vesper-netlify-playground.netlify.app, with the build settings in a `netlify.toml`. Its cloud site, "Playground on Netlify", calls its build hook.
  - **The run:** at 14:05:19 UTC a duplicated event was scheduled in the studio for 10:10 AM Eastern (14:10:00 UTC). The scheduling commit's own build began 12 seconds later and left the page a 404.
  - **At the time:** the hook's build began at 14:10:14, 14 seconds after it, and the page answered at 14:10:30, against the bar of 2 minutes.
- **SFTP: passed, live 55 seconds after its time,** on `jeremybise/vesper-sftp-test` with the `sftp` workflow from `vesper deploy init`, to a Hostinger site (lightskyblue-curlew-732024.hostingersite.com). Its cloud site, "Playground on SFTP", starts the workflow.
  - **The run:** at 14:51:19 UTC a duplicated event was scheduled for 10:56 AM Eastern (14:56:00 UTC). The scheduling commit's own deploy ran from 14:51:16 to 14:52:06 and left the address showing a missing page.
  - **At the time:** the cloud's `repository_dispatch` run was queued at 14:56:06, 6 seconds after it; its build began at 14:56:25, and the page answered at 14:56:56, against the bar of 2 minutes.
  - **Found and fixed: the host key check refused Hostinger.** The first upload failed "Host key verification failed", with a secret holding all three of the server's plain keys for the right port. The server offers an RSA host certificate first, which no authority in the file vouches for. The template now leaves certificates out (`HostKeyAlgorithms=-*-cert-v01@openssh.com`) and strips CRs from the key secrets, two of whose lines came from Windows ending in CR (DECISIONS.md, "`vesper deploy init` writes SFTP, FTP and build-hook workflows"). The copy's workflow, rewritten with `--force` from the fixed template, uploaded in 49 seconds from queued: install 12, build 14, lftp 8, upload 9.
  - **The folder:** `VESPER_SFTP_PATH` was `public_html`, which on this account is a folder in the login's home, not the site's root (Hostinger keeps sites under `websites/`), so the first good upload went there and the site still answered 404. With the site's own folder, the next deploy took 64 seconds from queued, 7 of them uploading.
  - **Deletions: passed.** The event was given a "Comes down" time of 11:05 AM Eastern (15:05:00 UTC), published 17 seconds after it. That publish's own deploy (15:05:19 to 15:06:12) built without the event, and lftp's mirror deleted its page from the server: its address went back to the host's missing page. The cloud's trigger had nothing left to do, since the time had passed when it heard of it; its unpublish alarm is tested in `vesper-cloud`.
  - **Hostinger, as found (not Vesper's to change):** a missing page answers 200 with the home page, not the site's `404.html`, so an unpublished event's address shows the home page there, never a 404. And HTML and `schedule.json` are sent with `Cache-Control: max-age=31536000`, so a returning visitor's browser can keep a page for a year. Timing counted the page live only once its title wasn't a missing page's.

## Phase 4.5: Scheduled publish and unpublish (design)

Scope is the §11 Phase 4.5 entry and §6.17, under D18: scheduling is time-correct at build. Any rebuild at or after the time gives the right site, on any host, with or without the cloud, and the cloud's only job is to trigger a rebuild at the exact time. The free half lives here, under MIT: build-time filtering, the studio's Schedule dialog and Scheduled view, unpublish redirects, and the deploy templates' scheduled rebuild. The paid half lives in `vesper-cloud`: exact times through Durable Object alarms, `holdScheduledDrafts`, and each scheduled event's result. This section describes that half at the boundary; its detailed design goes in that repository's PLAN.md. Written 2026-10-21, ahead of time, and Jeremy confirmed its calls that day. Building waited for Phase 4's acceptance criteria (CLAUDE.md, "Build in the phase order"), which it met on 2026-10-26.

**Done when** (§11):
1. A post scheduled for a time 5 minutes ahead goes live on a Netlify site and on an SFTP-template site within 2 minutes of that time (cloud).
2. On a free-tier site, it appears at the first scheduled rebuild after that time.
3. An expired event 404s or redirects as configured.
4. Times display correctly in the site time zone across a daylight-saving change.

**Before it can start:**
- Phase 4 is done: the `Co-authored-by` lists, and the studio against the real API under `wrangler dev` (above).
- **For the real-world check** (Jeremy, when it arrives): a Netlify site for a copy of the playground, and a host reached by SFTP, with its credentials in the test repository's secrets. A shared-hosting account is the realistic case. Call 6(a) also needs push webhooks turned on for VesperCMS.

**What was found first.** In the code:
- **The window exists.** `publishWindow` and `isPublished` in `@vespercms/core` (`schedule/window.ts`) read an entry's two times through the field names its collection's `schedule` gives. An entry is live from `publishAt` and gone at `unpublishAt`. The search index already leaves out entries outside the window with them (DECISIONS.md, 2026-10-19).
- **The manifest carries the schedule.** `presentation.schedule` is `{ unpublish, publishAt, unpublishAt }`, from `schedule: true`, `{ unpublish: false }` or mapped names in `vesper.config.ts`. The editor already puts both fields in Details.
- **`vesper:content` is a plain re-export in builds,** plus the site helpers, which read through its `getCollection`. In dev it wraps the loaders to note what a page reads. Filtering in builds therefore changes CLAUDE.md's "Production `vesper:content` stays a plain re-export".
- **Build redirects are worked out at config setup** (`buildRedirects`), with `ContentService` and `PageService` over the site's files, before Astro loads content. Entries' fields can be read there.
- **Times.** `vesper.config.ts` has `timeZone`, and the studio's `app/time.ts` shows and takes wall time in that zone and writes that day's offset. A time skipped by a DST change moves forward, and a repeated one takes the first (DECISIONS.md, "Times are entered in the site's time zone").
- **The playground's events cover each case:**
  - unpublished with a redirect: `fall-open-house` and `summer-orientation`;
  - unpublished with none, both times in the hour that repeats on 1 November 2026: `night-owl-study-hall`, live from 1:30 AM EDT to 1:30 AM EST;
  - published later: `harvest-concert`, on 31 October;
  - coming down with a redirect: `nursing-info-session`;
  - unscheduled: `spring-commencement`.

  Their dates pass within weeks, so every test pins the build's time.
- **No deploy templates exist yet.** `templates/` holds only the OAuth relay, and the `vesper` command has only `agents`. §6.16's `vesper deploy init` was never placed in a phase, and criterion 1 needs an SFTP-template site (call 3).
- **Other pieces in place:**
  - the entry list's status filter (All, Drafts, Needs a developer) and Home's cloud "drafts waiting" line;
  - the cloud protocol: drafts, publishing, reviews and deploy status, with nothing for schedules;
  - `dist/_vesper/redirects.json`, written for the S3 template.

**To check at the start of the phase.** These are from memory, not checked today:
- **GitHub Actions' `schedule`:** runs from the default branch, at most every 5 minutes, often minutes late under load, and is switched off in a public repository after 60 days without activity.
- **`repository_dispatch`:** needs Contents write, which the app has. It starts only default-branch workflows, and it does start them when sent with an installation token, unlike `GITHUB_TOKEN`.
- **Durable Object alarms:** checked on 2026-10-21 (DECISIONS.md, "The cloud learns the times from the files and fires at them with an alarm"). Their precision isn't documented, so the real-world check measures it.
- **Hosts' own builds:** Netlify, Cloudflare Pages and Vercel have no scheduled builds of their own, only build or deploy hooks. Their free plans' build limits decide what an hourly rebuild costs (call 2).

### What lives where

| Here (MIT, free) | `vesper-cloud` (private, paid) |
|---|---|
| **`@vespercms/core`:** the window (as now) and `scheduledEvents`, every upcoming change in a site's files, used by the studio, the build and the cloud. Also the schedule's words ("Scheduled · Sat, Oct 31, 8:00 AM"), and the protocol's schedule types with their `runCloudContract` cases. | **The SiteDO:** upcoming times, one alarm for the earliest, held drafts, and each event's result. |
| **`vespercms`:** filtering in `vesper:content`, unpublish redirects, `_vesper/schedule.json`, the dev marker, the build's warnings, and `vesper deploy init`. | **The trigger:** a deploy hook stored as a secret, or `repository_dispatch` through the GitHub App. |
| **`@vespercms/admin`:** Publish ▾ with Schedule…, the dialog, the schedule in Details, status words, the Scheduled view and the public-repository line. Connected to the cloud, also held drafts and each event's state. | **The dashboard:** the site's scheduled publishing settings (the trigger and `holdScheduledDrafts`), and recent results. |
| **The workflows** `vesper deploy init` writes. `scripts/cloud-fake.mjs` gains schedules, a clock the tests move and a recorded trigger. The fake GitHub gains `POST /dispatches`. | **Tests:** alarms in the Workers pool, the new `runCloudContract` cases against the real API, and the real-world check. |

### How it works

**Opting in** stays as §6.17 has it: `schedule: true` on a collection, `{ unpublish: false }`, or mapped names (`{ publishAt: 'publishedAt' }`).
- It gains one optional name, `unpublishRedirect`, which is also the default.
- The fields must be in the collection's schema, since Astro strips unknown keys before the site's code sees them. A scheduled collection without them gets one warning in dev and at build, naming the lines to add (`publishAt: fields.datetime().optional(),`).

**Build-time filtering** (D18; free, every host):
- **One instant per build.** The build reads the time once, at `astro:config:setup`. Every check in it uses that instant: `vesper:content`, redirects, search, the accessibility check and `schedule.json`. `VESPER_BUILD_TIME` (an ISO time) sets it, for tests and for seeing the site as it will be.
- **Three loaders are wrapped.** In builds, `vesper:content` still re-exports `astro:content`. For scheduled collections only, with the instant and each schedule embedded as JSON, it also wraps three loaders:
  - `getCollection(name, filter?)` leaves out entries outside the window, after the site's own filter;
  - `getEntry(…)` returns `undefined` for one, as Astro does for an entry that doesn't exist;
  - `getEntries(refs)` leaves them out.

  Other collections and `render` are untouched. `getTree`, `getChildren` and `getBreadcrumbs` read through `getCollection`, so they follow. A scheduled section page's folder shows as a folder with no page (`url: null`).
- **Still nothing recorded.** CLAUDE.md's rule becomes: production `vesper:content` re-exports `astro:content`, filters only scheduled collections, and never records reads.
- **Sites that read `astro:content` directly** aren't filtered. The build finds them through the URL tracing the accessibility check uses. A built page whose URL belongs to an entry outside its window gets a warning: "/events/harvest-concert/ was built, but it's scheduled for Sat, Oct 31, 8:00 AM. The page reads astro:content; import from vesper:content instead."
- **Sitemaps and feeds.** Vesper builds neither; both are on the not-adopted list. `@astrojs/sitemap` lists the pages Astro built, and a feed made with `vesper:content` reads the filtered list, so both follow without work.
- **References** to a scheduled entry resolve to nothing until it's live, as they would to a missing entry. The docs say so, and the playground's event page already copes with a missing location.
- **Search keeps its own check.** Pages outside the window aren't built now, but the check still covers a site that reads `astro:content`.

**In dev**, scheduled entries stay in `vesper:content` so editors can work on them, and they're marked (call 10). Dev and builds then differ for scheduled collections only. The tree parity test (`/site-tree.json`) uses `pages`, which isn't scheduled.

**When the site next changes.** Every build writes `dist/_vesper/schedule.json`: `{ "version": 1, "builtAt": "…", "next": "…" }`. `next` is the earliest publish or unpublish time after the build's instant, or `null`. It says only when, never what.
- The free tier's scheduled rebuild reads it (call 2).
- The cloud reads `builtAt` on the live site to tell when a scheduled change is live, on any host.

**Unpublishing.** An entry past its `unpublishAt` isn't built, so its URL 404s.
- Hosts that deploy atomically (Netlify, Cloudflare, Vercel, GitHub Pages) drop the old page with the new deploy.
- The SFTP and FTP templates must delete what the build no longer has, or the old page stays on the server (call 4).

**The unpublish redirect** (call 1, as recommended):
- **From the entry's field.** At config setup, the build lists the entries past their `unpublishAt` that have a redirect set. It adds a temporary (302) redirect from each one's URL into the same `cleanRedirects` pass as the redirects file. Chains then collapse, and host rules (`_redirects`, `.htaccess`, nginx) carry it.
- **Nothing in the file.** Nothing is written into `vesper.redirects.yaml`, so there's nothing to undo if the entry comes back.
- **Cleaned against live pages only.** The page keys the pass cleans against leave out unpublished entries; otherwise the redirect would be dropped as "the page wins".
- **On Vercel** it's Astro's HTML redirect page, the universal fallback, because Vercel reads `vercel.json` before the build.
- **The file wins.** A redirect for the same address in `vesper.redirects.yaml` takes priority, with a warning.
- **The field** uses the page picker and stores the page's exact URL. Link rewriting on moves already covers `url`-widget fields.

**The free tier's scheduled rebuild** (calls 2 to 5). `vesper deploy init --target sftp|ftp|hook` writes one GitHub Actions workflow into the repository and lists the secrets to add.
- **Targets.** `sftp` and `ftp` build on push and upload, as §6.16 says. `hook` is for git-connected hosts, which already build on push: it only calls the site's build hook, kept in a repository secret.
- **The scheduled run.** With `--rebuild-every 60` (minutes, at least 5), the workflow also runs on `schedule:`.
  - Its first step fetches the live site's `/_vesper/schedule.json`. It goes on only when `next` has passed. (Also when the file can't be read, as designed; since 2026-10-27, that run fails without building instead. See "Phase 4.5: progress".)
  - A site then rebuilds once per scheduled change, not every hour.
- **Other triggers.** Every workflow also listens for `repository_dispatch` (type `vesper-rebuild`), the cloud's trigger, and has `workflow_dispatch`, a button for people.
- **Telling the studio.** `deploy init` prints a `rebuildEvery` line for `vesper.config.ts`, which the studio's accuracy line reads (call 5).

**Exact times in the cloud** (paid; described here, designed in `vesper-cloud`):
- **Where the times come from** (call 6): the site's files, read with core's `scheduledEvents` and the manifest. A time set in local mode or by a developer's commit then gets its exact rebuild too. The SiteDO reads them after every publish through the cloud and on GitHub's push webhook, and keeps them with each event's state.
- **The alarm.** The SiteDO keeps one alarm, for the earliest pending time. When it fires, the SiteDO:
  1. publishes any held drafts due then (below);
  2. triggers one rebuild for everything due;
  3. records the result and sets the next alarm.
- **The trigger** is chosen in the dashboard, per site:
  - a deploy hook URL (Netlify, Cloudflare Pages or Vercel), stored encrypted and never shown again in full;
  - or `repository_dispatch` through the GitHub App, which the templates listen for.

  A site with neither gets no exact times, and the studio's line says it goes live at the next build.
- **Results.** An event goes from waiting to rebuild started, and then to one of:
  - live, when the live site's `schedule.json` shows a build after the time;
  - failed, when the host reports a failure or there's no such build within 30 minutes.

  The dashboard lists recent results, and the studio's Scheduled view shows the upcoming events' state.
- **`holdScheduledDrafts`** (call 7) is a site setting in the dashboard. It's for public repositories, where a future post committed to git can be read early.
  - Scheduling then keeps the drafts in the SiteDO instead of publishing them.
  - At the time, the alarm publishes them as Publish does (one commit, by the app's bot, crediting every author) and triggers the rebuild.
  - Nothing is published if a held file changed in git since, or if the person who scheduled it can no longer publish there. The Scheduled view says why, and that person gets an email.
  - Only the publish waits. An unpublish time is a plain field, filtered at build.
- **Protocol,** in core, with the fake and `runCloudContract`:
  - `GET /sites/{site}/schedule`: the trigger's kind, whether drafts are held, whether the repository is public, and each upcoming event's state;
  - `POST /sites/{site}/schedule` with `{ drafts, at }`: holds drafts until a time, with Publish's grants and checks;
  - `DELETE /sites/{site}/schedule/{id}`: a held draft goes back to being a draft.

**In the studio:**
- **Publish ▾.** In a scheduled collection, the editor's primary button becomes a split button: Publish (Save in local mode), with a menu that follows the menu button pattern.
  - The menu holds "Schedule…", plus "Publish now" and "Cancel schedule" for an entry that's already scheduled.
  - It's still one primary button.
  - Contributors keep Request review and set a time through Details; their approver's Publish then schedules it.
- **Schedule…** opens a small dialog:
  - **"Goes live":** date and time, with the zone in text ("Times are in Eastern Time, the site's time zone."). It's left out for an entry that's already live (call 8).
  - **"Comes down"** (optional, when the collection unpublishes), and **"Then send visitors to"** (optional, the page picker, when the schema has the redirect field).
  - **One line on accuracy,** under the times:
    - "Goes live at 8:00 AM." (cloud, with a trigger);
    - "Goes live at the first rebuild after 8:00 AM. This site rebuilds every hour." (with `rebuildEvery`);
    - "Goes live the next time the site is built after 8:00 AM." (otherwise).
  - **A public repository** without held drafts gets a line: "This site's repository is public, so anyone can read this there before it goes live." In GitHub mode that's all it says. Connected to the cloud, a site admin can hold scheduled changes, and the line says so.
  - **The primary button, Schedule,** sets the fields and publishes (saves, in local mode), or holds the drafts.
  - **Checks:**
    - "That time has passed. Publish now instead?";
    - an unpublish time before the publish time;
    - a time the clocks skip: "2:30 AM doesn't happen on Sun, Mar 14; this is 3:30 AM.";
    - the hour that repeats: "1:30 AM happens twice that night; this is the first, EDT."
- **Details** shows the schedule as text, in place of the two raw date fields: "Goes live Sat, Oct 31, 8:00 AM · Comes down Sun, Nov 8, 12:00 AM". "Change schedule…" opens the same dialog to change the fields. The redirect field joins them.
- **Status words,** in the editor's bar and the entry list's Status column:
  - "Scheduled · Sat, Oct 31, 8:00 AM";
  - "Live until Fri, Nov 13, 12:00 AM";
  - "Unpublished · Sun, Oct 25".

  In the repeated hour, the zone's short name follows ("1:30 AM EDT"). They come from core, so the view, the list and the toolbar agree.
- **The entry list's filter** gains "Scheduled" (upcoming publishes and unpublishes). It appears when a collection has any, as Drafts does.
- **The Scheduled view** (call 11), at `#/scheduled`, is one table of upcoming changes across the site, soonest first:
  - the time, in the site's zone;
  - the entry, linked to its editor;
  - the change: "Goes live" or "Comes down";
  - its collection;
  - connected to the cloud, its state in words ("Rebuild at 8:00 AM", "Waiting in Vesper until 8:00 AM").

  Each row's "…" menu has Reschedule… (the dialog) and Cancel (call 9). With nothing scheduled, it says "Nothing is scheduled." It reads the files in every mode, through the same services as the entry lists, plus `GET /schedule` when connected.

**Cancelling** (call 9, as recommended):
- **An unpublish:** cancelling removes the time and the redirect, in every mode.
- **A publish, in the cloud:** the entry becomes a draft again. One publish takes its file out of the site and keeps the content as a draft. A held draft simply stops waiting.
- **A publish, in local and GitHub mode:** they have no drafts, so the view offers Reschedule only, and the entry's own Delete stays where it is.

**The dev marker** (call 10, as recommended):
- **The toolbar.** Vesper's toolbar app shows each entry the page reads with its status words. Its icon carries the toolbar's notification dot when any of them is outside its window.
- **The page.** A page that shows a scheduled entry (its own page, from `render` or `getEntry`) also gets a small fixed note from the dev middleware: "Scheduled · Sat, Oct 31, 8:00 AM. Visitors won't see this page until then." Dev only, like the page-entries script.

### In the interface (§10.4)

- **One primary button.** Publish ▾ is one split button, and the dialog's only primary is Schedule.
- **The split button's chevron** is an icon-only button, named "More ways to publish". §6.17 asks for the split button itself. It joins CLAUDE.md's list of allowed icon-only buttons, with a dated DECISIONS.md note, and the budget test learns it.
- **No new navigation level.** The Scheduled view is a screen reached from Home's line ("3 scheduled changes"), never a sidebar item (call 11).
- **Status is text,** never a badge, and the zone is text too.
- **No tabs and no panel.** The schedule lives in Details and in the dialog.
- **Absent, not disabled.** Held drafts, trigger state and results appear only when the studio is connected to the cloud. In GitHub and local mode, the dialog never mentions the cloud.
- **No new colours.**

### Tests, mapped to "Done when"

1. **Exact times, on Netlify and SFTP (cloud).**
   - **Here:**
     - core's `scheduledEvents` and the protocol's types;
     - the fake cloud's schedule, with a clock the tests move, recording a build-hook call or a dispatch to the fake GitHub;
     - the new `runCloudContract` cases: holding, cancelling, grants and the publish gate on scheduling, and a held draft's conflict;
     - the `cloud` e2e project: it schedules a post, moves the clock, and finds one dispatch. With holding on, it finds one commit at the time.
   - **In `vesper-cloud`:** the alarm in the Workers pool, where alarms run on demand; deploy-hook and dispatch calls against fakes; results from `schedule.json`.
   - **The real-world check:** a copy of the playground on Netlify (build hook) and on an SFTP host with the `sftp` template (`repository_dispatch`). A post is scheduled 5 minutes ahead, and the time from its moment until the page answers is measured on each. The bar is 2 minutes.
2. **Free tier, at the first scheduled rebuild.**
   - **Integration:** the playground built with `VESPER_BUILD_TIME` a minute before and a minute after `harvest-concert`'s time, checking its page, its place in `/events/`, the tree, search, and `schedule.json`'s `next`.
   - **The workflow's due step,** on its own: a script with fixtures for `next` passed, not passed, null and unreadable.
   - **The real-world check:** `vesper-github-test` with the `hook` template every 15 minutes. A post scheduled in GitHub mode appears at the first run after its time.
3. **An expired event 404s or redirects.**
   - **Static e2e** on `scripts/static-server.mjs`, with the build pinned: `fall-open-house` redirects to `/events/`, `night-owl-study-hall` 404s, and `harvest-concert` 404s before its time.
   - **Host rules:** unit tests, like the move redirects', show Netlify's and Apache's rules carry the unpublish redirects.
   - **Deletions:** in the real-world check, an event unpublished between two deploys disappears from the SFTP host.
4. **Times across a daylight-saving change.**
   - **Core:** words and parsing in America/New_York across 1 November 2026 and 14 March 2027.
     - A time chosen in October for November keeps `-05:00`.
     - The repeated hour's two 1:30s show EDT and EST.
     - A skipped 2:30 becomes 3:30.
   - **The studio,** in Playwright with the browser's zone set elsewhere (`timezoneId: 'Asia/Tokyo'`): the dialog, Details, the list and the view show Eastern times.
   - **The build** compares instants only: `night-owl-study-hall` is live for exactly the hour between its two 1:30s.

**The studio's screens.** The `studio` e2e project schedules, reschedules and cancels an unpublish through the dialog and the view, with axe on both in both themes, plus a keyboard pass. The `github` project's commit carries the times and nothing else.

**Order of work** (small commits, each repository green):
1. Here: this design, then the decisions once the calls are made.
2. Here: core's `scheduledEvents`, status words and DST tests. Then the build's instant, filtering in `vesper:content`, unpublish redirects, `schedule.json` and the warnings.
3. Here: the studio's split button, dialog, Details, status words, filter and Scheduled view, and the dev marker.
4. Here: `vesper deploy init` and its workflows, with the due step's tests.
5. Here: the protocol's schedule types, the fake cloud's schedule and clock, and `runCloudContract`'s cases. Then the studio's held drafts, states and cancelling when connected.
6. Cloud: the SiteDO's schedule, alarms, triggers and results; the push webhook; the dashboard's settings and results; `runCloudContract` against the real API.
7. The real-world check, then the docs page, since the docs describe only what's built.

### The calls (confirmed 2026-10-21)

Jeremy confirmed every recommendation on 2026-10-21: 1a to 11a, and the smaller defaults. On call 3, he asked first whether Vesper would deploy sites itself. It doesn't: the templates are GitHub Actions workflows the site owner keeps in their repository, and he wants them. DECISIONS.md records each call under "Scheduling", and the spec's §6.16 and §6.17 are changed to match. Spec §13 has no item this phase depends on.

1. **Where an unpublish redirect lives.**
   - (a) In the entry's own field only. Recommended.
     - The build turns it into a redirect once the entry is past its `unpublishAt`, through the same cleaning and host rules as the redirects file.
     - One place holds it, and a republished entry has nothing to undo.
     - The file's "the page wins" cleanup can't drop it while the page is still live.
   - (b) Written into `vesper.redirects.yaml` when the entry is published, with the time it starts, as §6.17 says.
     - The Redirects screen would show it.
     - But the file would then hold redirects that aren't active yet, and cleaning would have to skip them while their page is live.
     - Vercel's `vercel.json` can't hold a redirect that starts later.
2. **How the free tier rebuilds on time.**
   - (a) A scheduled workflow that checks the live site's `/_vesper/schedule.json` and rebuilds only when a time has passed. Recommended. A site builds once per scheduled change, so hourly checks cost nothing on hosts that count builds. The file says when the site next changes, never what.
   - (b) Rebuild on every run, as §6.17's example does. Simplest, but hourly means about 720 builds a month, which may exceed a free plan's build limit (to check).
   - (c) Check the repository's files in the workflow. No public file, but every run installs the site first, which takes a minute or more.
3. **Which deploy templates 4.5 builds.** None exist yet, and criterion 1 needs an SFTP one.
   - (a) `vesper deploy init --target sftp|ftp|hook`. Recommended: it's what the criteria and the free tier need.
     - `sftp` and `ftp` cover traditional hosts.
     - `hook` covers git-connected hosts, which have no scheduled builds of their own (to check).
     - S3 and GitHub Pages stay with Phase 9.
   - (b) All of §6.16's targets now, `s3` and `github-pages` too.
   - (c) The SFTP template only, with a hook recipe in the docs.
4. **How the SFTP and FTP template uploads.**
   - (a) `lftp` on the runner, mirroring `dist/` with deletions and uploading every file each time. Recommended for 4.5.
     - No new dependency.
     - Deletions are what make an expired event 404.
     - §6.16's "only changed files" can follow later with a state file, if uploads prove slow.
   - (b) A `vesper deploy upload` step that keeps a file of hashes on the server and sends only what changed. Faster on large sites, but it adds two dependencies to `vespercms`, an SFTP client and an FTP client.
   - (c) A third-party Action, pinned by commit. Less to build, but someone else's code holds the host's password.
5. **How the studio knows how often a free site rebuilds,** for "This site rebuilds every hour".
   - (a) `rebuildEvery` (in minutes) in `vesper.config.ts`, which `deploy init` prints for the developer to add. Recommended: the line is then true, and with nothing set it says "the next time the site is built".
   - (b) No setting, and the line always says "the next time the site is built after 8:00 AM". Vaguer.
6. **How the cloud learns the times.**
   - (a) From the site's files, with core's `scheduledEvents`, after each publish through the cloud and on GitHub's push webhook. Recommended: a time set in local mode or by a developer's commit is exact too. It turns on the app's push webhook, which needs an endpoint in the cloud and a settings change on VesperCMS (Jeremy's).
   - (b) Only what's scheduled from a studio connected to the cloud. No webhook, but a developer's scheduled commit waits for the next build.
   - (c) From the files, with an hourly sweep instead of the webhook. No webhook, but a time less than an hour after a developer's commit can be missed until the sweep.
7. **`holdScheduledDrafts` for public repositories.**
   - (a) Off unless a site admin turns it on in the dashboard, as §6.17 says, with the studio's line when the repository is public. Recommended: committing at once is what keeps D18 safe when the cloud is down at the time.
   - (b) On by default when the repository is public. An announcement can't leak early, but it goes out late if the cloud is down at its time.
8. **Scheduling changes to a page that's already live.** D18's files hold one version of a page, so a future version can't sit beside the live one in git.
   - (a) Not in 4.5: for a live entry, Schedule… sets only when it comes down. Recommended.
   - (b) In the cloud, hold any scheduled draft until its time, so "update the tuition page on 1 January" works. That's held drafts for every site, not only public ones: a paid feature beyond §6.17, for later if Jeremy wants it.
9. **What cancelling a scheduled publish does.** A scheduled entry is already in the site's files (under call 7a).
   - (a) Recommended.
     - In the cloud, it becomes a draft again: one publish takes its file out, and its content stays as a draft.
     - Local and GitHub mode have no drafts, so they offer Reschedule only, and Delete stays in the entry's own menu.
   - (b) Delete it, in every mode; git's history keeps it.
   - (c) Set the collection's `draft` field, where the schema has one. It only works on sites whose pages leave drafts out.
10. **The "Scheduled" marker in dev** (§6.17).
    - (a) In Vesper's toolbar app, each entry's status words and the toolbar's dot, plus a small fixed note on a scheduled entry's own page. Recommended: it's seen without opening the toolbar, and only in dev.
    - (b) The toolbar only. Quieter, but easy to miss when the toolbar is hidden.
11. **Where the Scheduled view lives.**
    - (a) A screen at `#/scheduled`, reached from a line on Home ("3 scheduled changes") and from each list's Scheduled filter. Recommended: no new navigation item, the same choice as for Changes.
    - (b) An item in the sidebar beside the collections. Easier to find, but it isn't content.
    - (c) Inside the Changes drawer. That's cloud only, and scheduling is free.

**Smaller defaults, confirmed with the calls:**
- **The build's instant:** one per build, and `VESPER_BUILD_TIME` sets it.
- **Loaders:** `getEntries` leaves out entries outside the window, and `getEntry` returns `undefined`.
- **Unpublish redirects are temporary (302),** since an event can come back.
- **Status words** as above, from core, with the zone's short name only in the hour that repeats.
- **One trigger per instant,** however many entries share it.
- **The 2-minute bar.** If the SFTP template misses it in the real-world check, the next step is building a few minutes early, as of the time, and uploading at the time. That comes back to Jeremy first.
- **Failures:**
  - a scheduled rebuild that fails sends no email; the Scheduled view and the dashboard say so;
  - a held draft that can't be published at its time emails whoever scheduled it.
- **The `entry.scheduled` integration event** (§7.13) waits for Phase 7.5 (Integrations, once 6.5).
- **Tier:**
  - free (§13.4, "scheduling via scheduled rebuilds"): the studio's scheduling, filtering, `schedule.json` and the templates;
  - paid ("exact scheduling"): exact times, held drafts and results.

  Nothing is unclear.

**Spec and rule changes, made 2026-10-21:**
- **§6.17:**
  - 1(a) replaces "adds a redirect to `vesper.redirects.yaml` at publish time";
  - 2(a) and 5(a) refine "for example hourly";
  - calls 6 to 11 are added.
- **§6.16:** 3(a) and 4(a) narrow `deploy init`'s targets for now, and its "only changed files".
- **Webhooks:** 6(a) turns them on for VesperCMS (DECISIONS.md, "The app is VesperCMS, with no webhooks yet").
- **CLAUDE.md** lists the split button's chevron among the allowed icon-only buttons.

**Changed when it's built, since they describe the code as it is:**
- CLAUDE.md's rule that production `vesper:content` stays a plain re-export;
- DECISIONS.md's "The index leaves out entries outside their publish window", which says "until Phase 4.5".

**Not in this phase:** scheduled changes to live pages (call 8b); schedules in instant previews (Phase 7, with live collections); `entry.scheduled` events (7.5); the S3 and GitHub Pages templates (Phase 9, unless call 3b); sitemaps and feeds (not adopted); a calendar view.

## Phase 3: GitHub mode (design)

Scope is spec §6.8 (GitHub mode), the GitHub half of §6.9 (signing in), §6.16 (how a published change reaches the site) and the §11 Phase 3 entry: "an editor with a GitHub account can edit and publish, with an image, from a deployed static site." Two calls are already made (2026-10-19): the cloud will run a free relay, and in GitHub mode the site's build is the last check for custom Markdoc validators. Nothing here touches the cloud, and GitHub mode is free (§4).

**What was found first.** In the code:
- **The storage interface was built for this.** A file's version is its git blob SHA in every mode, a `ChangeSet` is applied whole or not at all, a stale `expectedVersion` is a conflict, and `runStorageContract` is the suite every adapter must pass.
- **The dev API is a thin shell over core.** `ContentService`, `PageService` and `MediaService` do the work, over a storage adapter. GitHub mode can run the same services in the browser over a GitHub adapter, so every screen, check and splice stays the same code. Only five inputs are Node-only today: the collections' Zod schemas, the real Markdoc config, declared MDX props, function-form URLs and the site's static routes.
- **The studio already ships `vesper.config.ts` to the browser** (custom widgets, MDX props), so function-form URLs and MDX props are available there. Static routes can be written into the studio at build.
- **Two things would be slow over the API.** `MediaService.list` reads every media file to hash it, which would download every image, and the studio's `fileUrl()` is synchronous, while a private repo's `src/assets` image has no URL a browser can load without a token.

From GitHub's docs and changelog, checked on 2026-10-19 (sources in DECISIONS.md once confirmed):
- **CORS.** `api.github.com` (REST and GraphQL) answers cross-origin requests with an `Authorization` header from any origin. `github.com/login/oauth/access_token` and the device-flow endpoints don't, so **a relay is needed for any sign-in.**
- **PKCE** (S256) works for OAuth Apps and GitHub Apps since July 2025, but the token endpoint **still requires `client_secret`** for the web flow, so **the relay must hold the secret**.
- **An OAuth App can't be limited to one repository.** Writing to a private repo needs the `repo` scope, which reaches every private repo the editor can reach. New organizations also block OAuth Apps until an owner approves them, which colleges will hit.
- **A GitHub App's user token reaches only the repositories the app is installed on, intersected with the editor's own access.** It needs only Contents (read and write) and Metadata (read), and no webhook or server beyond the relay. Tokens last 8 hours; refresh tokens last 6 months, rotate, and need the secret. An app can list 10 callback URLs.
- **Commits.** The Git Data API (blobs, tree, commit, then a ref update with `force: false`) refuses a ref update that isn't a fast-forward, so a race is caught. Text can go inline in the tree; each binary needs its own blob request. `createCommitOnBranch` (GraphQL) is one request with a true compare-and-swap and Verified commits, but its practical request limit is about 16 MB of base64, and a 20 MB upload is about 27 MB.
- **Reading.** One recursive tree call lists every path and blob SHA (up to 100,000 entries). Batched GraphQL `object(expression:)` queries read many text files in one request. `raw.githubusercontent.com` can't be read from a browser for a private repo; the Contents API's raw media type can.
- **Limits.** 5,000 REST requests an hour per editor, and content-creating requests are capped at 80 a minute and 500 an hour.
- **Hosts.** A commit through the API is a push: GitHub Actions and git-connected hosts build on it. But on private repos **Vercel builds only for commit authors on the team, and Netlify holds unknown authors for approval**, and in GitHub mode each editor is the author. No such rule was found for Cloudflare Pages.
- Decap, Sveltia and Keystatic do much the same. Sveltia is closest to this design: browser-only, with a one-file Worker relay holding an OAuth App's secret.

### How it works

**Turning it on.**
- `vesper({ github: { relay: 'https://vesper-auth.example.workers.dev' } })` in `astro.config`, plus optional `repo: 'owner/name'`, `branch` and `apiUrl` (GitHub Enterprise Server, and the tests' fake GitHub).
- Without `repo`, the build reads it from git: `origin`'s URL, the default branch, and the site's folder inside the repository (`git rev-parse --show-prefix`), so a monorepo's site saves to the right paths. With none, the build says so in one line and `/admin` is the "Editing isn't available here yet" screen it is today.
- `astro dev` stays local mode. GitHub mode runs in built sites only, which is also how the tests run it.

**Signing in** (a top-level redirect, no popup, no third-party cookies, as D14 does for the cloud):
1. "Sign in with GitHub" saves a random `state` and a PKCE verifier in `sessionStorage` and goes to the relay's `/authorize`, with the site's origin, the state and the code challenge.
2. The relay checks the origin against its allowlist and sends the browser to GitHub with its own client ID and its `/callback`.
3. GitHub returns to the relay, which sends the browser back to `<site>/admin/?github=<code>&state=…`. The code is useless without the verifier, which never left the studio's tab.
4. The studio checks the state and posts the code and verifier to the relay's `/token`. The relay adds the secret, asks GitHub, and answers with the token (CORS for allowlisted origins only). The studio removes the code from the address with `history.replaceState`.
5. The studio reads the repository's permissions. An editor who can't push sees "Your GitHub account can't change this site. Ask its owner to add you." and Sign out.

**Reading.** `GitHubStorage` implements `StorageAdapter`:
- `head()` is the branch's commit SHA. `list()` comes from one recursive tree at that head.
- `read()` goes through an IndexedDB cache keyed by blob SHA. A SHA always means the same bytes, so the cache never goes stale, and only changed files are fetched again. Misses are fetched in batches, text through GraphQL and binaries one at a time through the Contents API's raw media type.
- A tree GitHub truncates (over 100,000 entries) falls back to one tree per collection folder.

**Saving.** `commit(changeSet)` is one commit on the branch, by the Git Data API (spec §6.8):
- It reads the head's tree and checks every `expectedVersion` against it. A file someone else changed is a conflict, reported as local mode reports it.
- Binaries go up as blobs, one request each. Text goes inline in a tree built on the head's tree. Then it makes the commit and moves the branch with `force: false`.
- If the branch moved in between (GitHub answers 422), it reads the new head, checks the same files again and retries once if none of them changed.
- The editor is the commit's author. The message is plain, from the change set's summary ("Update “Harbor at dawn” in Blog posts"), with its trailers.
- A branch rule that refuses the push (pull requests required, signed commits required, status checks) is said plainly: "This site's GitHub settings don't allow publishing straight to main." Pull-request mode is Phase 9 (§13.5).
- After a publish, the status reads "Published. It will be live after the site is next built." (spec §6.16). Deploy status is cloud-only (§6.16).

**Checks in the browser.**
- **Schemas.** Validation runs the real Zod schemas in GitHub mode too (spec §6.3.1), shipped as a separate bundle (call 3).
- **Bodies.** Markdoc is checked with the manifest's config, as the studio does now; custom attribute types and `validate` functions are left to the site's build (decided 2026-10-19). MDX props use the declared schemas from `vesper.config.ts`, which the studio already loads.
- **Pages.** Moves, route collisions and link rewriting use `PageService` as in local mode. Static routes are written into the studio at build, and function-form URLs come from the bundled `vesper.config.ts`.

**Files in the studio.** `fileUrl(path)` becomes asynchronous, `fileUrl(path): Promise<string>`. In GitHub mode it's an object URL for the blob, cached by SHA and revoked when the screen closes; in local mode it stays the dev API's `/file` URL. Media de-duplication compares git blob SHAs instead of SHA-256, so listing Media reads the tree and downloads nothing.

**Expiry and failures.**
- A token lasts 8 hours and is kept in `sessionStorage` (call 4).
- On a 401 the studio keeps the open entry's unsaved changes in `sessionStorage`, says "Your GitHub sign-in has expired. Sign in again to publish; your changes are kept.", and puts them back after the redirect.
- Rate limits and network failures are said in plain words, with the time to try again.

**The relay** is `templates/oauth-relay/` (spec §5): one dependency-free Worker file, a `wrangler.toml` and a README.
- **Secrets:** `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `ALLOWED_ORIGINS`.
- **Endpoints:** `GET /authorize`, `GET /callback` and `POST /token`.
- **It never stores anything.** The README walks through creating the GitHub App, installing it on the repository and running `wrangler deploy`. A `workers.dev` address works, so no domain is needed.
- **The cloud's free relay** is this same Worker, deployed by Vesper once the §13.1 domain exists. Its own rules (which sites may use it) are a call for then.

**In the interface (spec §10.4).**
- The sign-in screen has one primary button, "Sign in with GitHub", and one line on what that means: "You'll publish to owner/name on GitHub. Changes go live after the site rebuilds."
- Signed in, the top bar gains the design system's user menu (call 6).
- In GitHub mode the editor's main button reads Publish instead of Save (call 5). Nothing else changes, and cloud-only features stay absent (§6.9).

### Tests, mapped to "Done when"

- **The adapter:** `GitHubStorage` passes `runStorageContract` against a fake GitHub: `scripts/github-fake.mjs`, a small server for the endpoints Vesper uses, backed by a real bare git repository through the `git` CLI, so blob SHAs, trees, fast-forward refusals and conflicts are git's own. Unit tests cover the race retry, truncated trees, branch-rule refusals, 401 and rate limits.
- **The relay:** unit tests for the allowlist, state, PKCE pass-through and CORS, with GitHub's token endpoint faked.
- **The studio:** a new e2e project, `github`, serves a GitHub-mode build of the playground on `scripts/static-server.mjs` with the fake GitHub and a fake relay. It signs in, edits a post, uploads an image and publishes, then checks the bare repository for one commit with both files and nothing else changed (byte-for-byte, as local mode's tests do). It also covers a conflict, a move, axe on the sign-in screen and the user menu, and a keyboard pass.
- **The real thing** (the criterion's "deployed static site"): a checklist in the outcome, run once with a real GitHub App, a deployed relay, a test repository and a host. Jeremy signs in to GitHub himself; the rest can be driven from the browser pane.

**Commits, in order:**
1. `docs`: this design.
2. `feat(core)`: blob-SHA media de-duplication, async file reads for the studio, and the change-set message format.
3. `feat(admin)`: GitHub storage, cache and API client (`createGitHubApi`), with the contract suite against the fake.
4. `feat(astro)`: `github` options, repo detection, routes and the schema bundle at build.
5. `feat(admin)`: sign-in, the user menu, Publish, expiry and errors.
6. `feat(templates)`: the OAuth relay.
7. `test`: the fake GitHub, the e2e project and CI.
8. `docs`: decisions, READMEs, deployment notes and the Phase 3 outcome.

### The calls (confirmed 2026-10-19)

Jeremy confirmed every recommendation on 2026-10-19: 1a to 9 as recommended, and the smaller defaults.

1. **GitHub App or OAuth App.**
   - (a) A GitHub App, recommended. Its tokens reach only the repositories it's installed on, it asks for nothing but Contents and Metadata, and organizations install it like any app.
   - (b) An OAuth App, as Decap and Sveltia use. Simpler to create, but `repo` reaches every private repository the editor can, and new organizations block it until an owner approves.
2. **Who makes the app, for self-hosted relays.**
   - (a) Each site owner, or an agency once for all its sites, creates its own GitHub App, deploys the relay, and installs the app on each repository. Recommended: no shared secret, and the consent screen shows the owner's name.
   - (b) Only Vesper's shared app, through the free relay. That needs the domain first, so Phase 3 couldn't ship without it.
3. **Validating with the real schemas in the browser.**
   - (a) A separate build of `content.config.ts` for the browser at `astro build`, with client shims for `astro:content` and `astro/loaders`, written to `_vesper/` and loaded on first save. Recommended. If that build fails (a config that imports Node-only code), the site still builds, the log says why, and the studio falls back to (b).
   - (b) Checks from the manifest's field model only (required, types, patterns, options, lengths), with the site's build as the last check, as for custom Markdoc validators. Simpler, but misses refinements such as the image field's "Describe this image, or mark it decorative."
   - Either way the schemas' code ships with `/admin`, as `vesper.config.ts` already does. Their shapes are already public in `_vesper/manifest.json`.
4. **Where the token is kept.**
   - (a) `sessionStorage`, only the 8-hour access token, recommended. It's gone when the tab closes; signing in again is one redirect, since GitHub remembers the approval. No refresh token is kept, so the relay needs no `/refresh`.
   - (b) `localStorage` with the refresh token, so editors stay signed in for months. Any script on the site's origin could read a long-lived token, and `/admin` shares its origin with the public site and whatever scripts the site loads.
   - (c) Memory only. The safest, but a reload signs the editor out, which breaks deep links after a reload (CLAUDE.md).
5. **The editor's button in GitHub mode.**
   - (a) "Publish", recommended. Saving is publishing here: it commits to the default branch and the site rebuilds. Local mode keeps "Save".
   - (b) "Save" everywhere, with "Published" in the status after it.
6. **Where signed-in state and Sign out live.**
   - (a) The design system's user menu at the right of the top bar: a quiet button with the editor's GitHub login, opening "Signed in to GitHub as @login" and "Sign out". Recommended; it's where the cloud's account will go in Phase 4.
   - (b) Two items at the end of the Site menu. No new control, but signing out sits among site settings.
7. **Editors who can't push.**
   - (a) A plain message and Sign out, recommended.
   - (b) A read-only studio. More to build and test, and roles and review are cloud features (§4).
8. **Commit method.**
   - (a) The Git Data API for every save, as spec §6.8 says, recommended: one path for text and 20 MB uploads alike, with the race retry above.
   - (b) `createCommitOnBranch` for text-only saves (Verified commits, a true compare-and-swap) and the Git Data API when a save carries an upload. Two paths to test. It would matter for repositories that require signed commits, which (a) can't publish to.
9. **The real-world check.** Recommended:
   - a private test repository holding a copy of the playground;
   - a "Vesper (test)" GitHub App you create;
   - the relay on your Cloudflare account at a `workers.dev` address;
   - the site on **Cloudflare Pages**, the one git-connected host with no commit-author rule found.

   Vercel's and Netlify's author rules go in the deployment notes.

**Smaller defaults, built as written unless you say otherwise:**
- Saves go to the repository's default branch; `github.branch` overrides it.
- The editor is the commit author; commit messages are plain and end with a `Vesper-Collection` trailer.
- The relay's allowlist holds whole origins (`https://example.edu`), and preview hosts can be added one by one.
- GitHub Enterprise Server works through `github.apiUrl`.
- Tier: nothing is unclear. GitHub mode is free (§4), and so are the relay template and the free relay.

**Not in this phase:** pull-request mode (Phase 9); deploy status and build logs (cloud, §6.16); cloud sign-in and drafts (Phase 4); the free relay's deployment and rules (when the domain exists); a read-only studio; GitLab or Bitbucket.

## Phase 2.9: outcome

Built 2026-10-19 on the design below, with every call as recommended (Jeremy, 2026-10-19). CI green on GitHub (run 39264241554). The first run (39262767962) failed twice: on Windows, sharp kept the first build's thumbnail open, so the search test's second build couldn't empty `dist/`; and the move test's announcement now counts the new top-level page. Both were test fixes (e955539, 60e6fd8).

| Criterion (spec §11) | How it's met |
|---|---|
| Searching the playground finds pages from every searchable collection, and filtering by collection and tag works | `packages/astro/test/search.integration.test.ts` builds a copy of the playground and reads the index back: blog, pages, docs and events, each with its title, Section, tags, date and a 128px square thumbnail. `e2e/static-search.spec.ts`: a query per collection finds its page; ticking Events, then a tag, narrows the results and the count is announced. |
| Hidden, draft and scheduled entries never appear | The integration test: the hidden `contact-thanks` page, an event scheduled for 2099, the expired `summer-orientation`, the fixtures collection (`search: false`), a `noindex` page, `/search`, `/admin` and `404` are absent; draft files (`_unpublished-idea.md`) are never built. The e2e checks hidden, unpublished and unsearched entries. The playground's own scheduled events go live as the dates pass, so only the 2099 event tests scheduling. |
| Search works from `dist/` on the plain static test host | The e2e runs on `scripts/static-server.mjs` with its default MIME types (DECISIONS.md, "Pagefind needs no MIME type"). The integration test builds again with `base: '/sub/'` and a `site`: every result, thumbnail and the bundle carry the base, the injected `/search` page appears, and so does `opensearch.xml`. |
| The audit is recorded in `DECISIONS.md`, and the shipped UI passes the standing accessibility criteria with keyboard and screen readers | DECISIONS.md, "Site search". axe passes with the dialog closed, open with results, filtered, in dark mode and on `/search`; keys alone open (Ctrl/⌘+K and Enter), type, ArrowDown and Tab through results, close with Escape and return focus; the live region is inside the dialog; matches stay visible in forced colours; nothing scrolls sideways at 640×400 or 320×640; without JavaScript the button is a link and `/search` explains. Manual keyboard pass in the browser pane: the same path, plus a filter ticked by keyboard keeping its focus and "Show more results" moving focus to result 11. **Not done: a pass with a real screen reader** (checklist Part B, below). |

Measured on the playground: "Search: indexed 29 pages in 1 language, 19 KB of index. A first search loads 164 KB." `<Search>`'s own script is 9.9 KB minified (3.7 KB gzipped), so a first search is about 174 KB uncompressed, under the 300 KB budget.

**Built as designed, with these differences:**
- The thumbnail travels as Vesper's own `thumbnail` meta, not Pagefind's `image`, which Pagefind fills from a page's first `<img>`. A `datetime` meta gives `<time>` its machine-readable date.
- Filter counts are Pagefind's `totalFilters` (the query's counts, ignoring filters), so labels don't change under a ticked box, and the filters are drawn again only for a new query. Pagefind returns no counts until its filter index is loaded, so the script calls `filters()` once after `init()`. A filter appears only when it narrows the results.
- `<Search>` takes `lang` and `id` props as well, for a page's language and a second instance. A click on the backdrop closes the dialog.
- Words in other languages come only from `search.strings`; seeding them from Pagefind's translations wasn't done (DECISIONS.md).
- In the studio, the switch is left out where the collection isn't searched when the field is at the top level; a `fields.hideFromSearch()` nested inside an object still shows there.
- `scripts/studio-site.mjs` now passes `--ignore-lock`: under an AI agent on macOS and Linux, Astro 7 backgrounds `astro dev` and Playwright read that as the server exiting (DECISIONS.md).

**After the phase (2026-10-19): the index is written by Vesper, not Pagefind.** Windows CI run 39297706062 failed `search.test.ts` with an empty `pagefind-entry.json`. Pagefind 1.5.2 answers `writeFiles` before its writes reach the disk, and `close()` kills the writes still queued (Pagefind/pagefind#1271, fixed on `main` by #1272 but not released). It isn't Windows-only: on a Mac under load, 4 of 300 runs left files empty for good, so a real build could have deployed broken search. The build now takes the bytes with `getFiles` and writes them itself (DECISIONS.md, "Vesper writes Pagefind's files itself"); `search-write.test.ts` fails the old code with CI's error.

**Also in this stretch (the calls of 2026-10-19):** unknown Markdoc tags block in the dev API; "Save anyway" past the publish gate in local mode; a site's name shows as written; React 19 is required with a plain message.

**Open, for Jeremy:**
- **A screen reader pass** with NVDA and VoiceOver: checklist Part B below. Part A first, if you want to confirm the audit's findings 1 and 2 before the issues go to Pagefind (the audit pages are on the Windows machine, in `C:\tmp\vesper-pagefind-audit`).
- **Filing the audit's findings with Pagefind/pagefind**, drafted below. They're posted only with your OK.
- **Two studio e2e tests fail on this Mac** for macOS keyboard reasons, not this phase's code: `markdoc.spec.ts` (the abbreviation test presses `End`, which doesn't move the caret on macOS) and `pages.spec.ts` (moving Nursing presses `Control+a`, which doesn't select all there). CI runs on Linux and Jeremy on Windows. A follow-up could use `ControlOrMeta` and platform-aware caret keys.

**Drafted for Pagefind/pagefind** (one issue each; reproduction: the audit pages, with axe-core 4.14 in Chromium):
1. *Component UI modal: result counts are never announced.* The announcer's live regions are appended to `<body>`; `showModal()` makes everything outside the `<dialog>` inert, so they're removed from the accessibility tree while it's open. Rendering the live region inside the dialog fixes it (WCAG 4.1.3).
2. *Results are `aria-hidden` until scrolled into view.* Each result is a hidden placeholder until an IntersectionObserver sees it, so screen readers announce N results but reach only the few on screen (WCAG 1.3.1).
3. *Filter group name contrast.* `#767676` on `#eeeeee` is 3.91:1 at 11px; 4.5:1 is needed (WCAG 1.4.3).
4. *Matches vanish in dark forced-colours themes.* `mark { background: transparent }` lets forced colours draw MarkText on Canvas; the search field also loses its border.
5. *Trigger name doesn't contain its visible text.* The button is named "search" while showing "search Ctrl K"; axe `label-content-name-mismatch` (WCAG 2.5.3). The dialog is also named "search" and the mobile close button "close".
6. *Searchbox and filter dropdown variants fail axe.* The searchbox field has only a placeholder; its options are links with `role="option"`; the dropdowns fail `label-content-name-mismatch` and one trigger `button-name`.
7. *Sub-result link names start with "#",* from a CSS `::before`.
8. *Thumbnails repeat the title as alt text;* a result thumbnail beside its title link should be decorative.
9. *No close button above 640px,* so a touch screen reader user on a tablet has no control to close the modal.

**Not built** (as planned): search insights (do-not-build list), search in the studio's ⌘K palette, ranking controls beyond headings, custom result templates, anything in the cloud.

## Phase 2.9: Site search (design)

Scope is spec §6.19 (D23) and the §11 Phase 2.9 entry. Search is free and lives in the open-source integration (D23, §13.4). Nothing here touches the cloud. Search insights stays on the do-not-build list.

**What was found first.** Pagefind 1.5.2 (the current release, MIT) was installed in a scratch folder, not the repo, and measured on a copy of the playground's static build (33 pages):
- **The Node API works as the spec describes:** `createIndex()`, then `addHTMLFile({ url, content })` for each page, then `writeFiles({ outputPath })`. With the service start, 33 pages take 0.1–0.2 s. `addHTMLFile` takes the HTML as a string, so the annotated copy never touches disk and the deployed file is never written.
- **`data-pagefind-body` drops pages silently, as documented.** With the attribute on one page, the index held 1 page of 33. `addHTMLFile` returned no error or warning for the 32 it would leave out, so Vesper has to look for the attribute itself to warn.
- **Without that attribute, Pagefind indexes all of `<body>` except `<nav>` and `<footer>`.** The header stays in, so every playground result began "Skip to contentVesper playground…". With `data-pagefind-body` on `<main>`, results hold only the page's content.
- **`<meta>` tags in the head can carry the annotations.** `<meta data-pagefind-meta="title[content]" content="…">` sets a result's title, date or image. The same form with `data-pagefind-filter` and `data-pagefind-sort` sets filters and sort keys. Values may contain commas, and two tags with one filter name give two values. Without them, Pagefind uses the first `<h1>` as the title and the page's first `<img>` as the image, which gave the blog listing one post's picture.
- **Headings already outrank body text.** For "harbor", the post titled "Harbor at dawn" scored 15.4 and the next page 5.3. When the title is the page's `<h1>` inside `<main>`, no extra weighting is needed.
- **Languages need nothing from Vesper.** Pagefind writes one index per `<html lang>`: a docs page set to `es` got its own `es` index and wasm. The browser loads the index for the page's language.
- **Sorting drops pages that lack the sort key.** "campus" found 10 pages by relevance and 5 sorted by date: the 5 pages without a date were left out.
- **The WebAssembly needs no MIME type.** Pagefind's files are `wasm.<lang>.pagefind`, `*.pf_meta`, `*.pf_index`, `*.pf_fragment` and `*.pf_filter`. Its script fetches each as bytes, gunzips it itself and instantiates the wasm from memory, so `WebAssembly.instantiateStreaming`, the only path that needs `application/wasm`, is never taken. `scripts/static-server.mjs` serves these files as `application/octet-stream`, as a host with no MIME settings would, and search worked. No `.wasm` file exists to map.
- **Size.** The index of 33 pages is 22 KB; the rest is fixed cost. From a page using Component UI, a first query loaded 389 KB uncompressed (about 155 KB with gzip):
  - 219 KB of Component UI's JS and CSS, on every page load, before anyone searches;
  - then `pagefind.js` (46 KB), its worker (41 KB), the English wasm (72 KB, already gzipped), an 8 KB index chunk and the fragments.
  - Without Component UI, Pagefind's part of a first query is about 170 KB uncompressed.
- **Install size.** `pagefind` is 37 KB, plus a 58 MB binary for the build machine's platform (an optional dependency such as `@pagefind/linux-x64`). `writeFiles` also writes Pagefind's three bundled UIs and its highlighter into the output: about 420 KB that a site using none of them doesn't need.

### Audit of Pagefind's Component UI (the gate)

The audit ran in Chromium through Playwright, with axe-core 4.14 on WCAG 2.0–2.2 A and AA plus best practice. It covered:
- **sizes:** 1280×800; 200% zoom (640×400 CSS pixels); 320×640 and 320×256;
- **modes:** light, dark, forced colours and reduced motion;
- **five pages:** the default modal, the modal with a filter pane and images, the searchbox (combobox) variant, an inline search page, and the filter dropdowns.

Screen readers are Jeremy's (checklist at the end of this section). The audit pages are in `C:\tmp\vesper-pagefind-audit` and the scripts and log in `C:\tmp\vesper-pagefind-audit-scripts`.

What it does well:
- **The modal is a native `<dialog>` opened with `showModal()`.** The page behind is inert, Tab stays inside, Escape closes it from anywhere and focus returns to the trigger. The trigger has `aria-haspopup="dialog"`, `aria-expanded` and `aria-controls`, and Ctrl/⌘+K opens the dialog (`aria-keyshortcuts`).
- **The field is properly labelled.** It's `type="search"`, with a real but visually hidden `<label>` ("Search this site"), inside a `search` landmark and described by "Results will appear as you type".
- **Results are a real list.** They're a `<ul>` named "Search results", the title is each link's text, and sub-results are a nested list.
- **Filters are checkboxes in a `<fieldset>` with a legend,** inside a `<details>` disclosure. Each label includes its count.
- **On the inline page the count is announced,** politely ("10 results for nursing"); "No results for …" is announced assertively.
- **Focus is visible everywhere:** a 2px ring on result cards through `:focus-within`, and a CanvasText outline in forced colours.
- **Nothing scrolls sideways at 200% or 320px.** Below 640px the modal fills the screen and gains a close button.

Where it falls short:

| # | Finding | Where | Measure |
|---|---|---|---|
| 1 | **The modal never announces result counts.** The announcer's live regions are appended to `<body>`, outside the `<dialog>`, and `showModal()` makes them inert. Chromium's accessibility tree has four status regions while the modal is closed and none while it's open. Filter changes in the modal go unannounced too. | The modal, which is what `<Search />` opens | WCAG 4.1.3 (AA); the spec's "polite live announcement of the result count" |
| 2 | **Screen readers can't reach most results until they scroll into view.** Each result is an `aria-hidden` placeholder until an IntersectionObserver sees it. For "the", 27 results were announced and 20 of the 27 list items were hidden, so the list a screen reader reports doesn't match the count. | Results, every variant | WCAG 1.3.1 (A) (to confirm with the checklist) |
| 3 | The filter group's name fails contrast: #767676 on #eeeeee is 3.91:1, at 11px (4.5:1 is needed). | Filter pane | WCAG 1.4.3 (AA) |
| 4 | **In dark high-contrast themes, matched words vanish from excerpts.** `mark` has `background: transparent`, and forced colours then draw its text in MarkText, the same colour as the Canvas. The search field loses its border too. | Excerpts, every variant | No WCAG criterion; a real barrier with Windows contrast themes |
| 5 | The trigger is named "search" in lower case (from the shortcut hints' strings), and axe fails it on `label-content-name-mismatch` (serious) because the visible text is "search Ctrl K". The dialog is also named "search", and the mobile close button "close". | Trigger, modal | WCAG 2.5.3 (A), per axe |
| 6 | **The other two variants fail axe.** The searchbox's field has only a placeholder for a label. Its options are links with `role="option"`, so screen readers no longer treat them as links, and axe fails every one on `label-content-name-mismatch`. The filter dropdowns fail that rule on every option, and `button-name` (critical) on one trigger. | Searchbox, dropdowns | WCAG 1.3.1, 2.5.3, 4.1.2 |
| 7 | Sub-result links' names start with "#", which comes from a CSS `::before` ("#In this section"). | Sub-results | Quality |
| 8 | Thumbnails repeat the page's alt text, or the title when it's empty, right beside the title link. A result thumbnail should be decorative. | Results with images | Quality |
| 9 | Above 640px the modal has no close button, only Escape or a click on the backdrop. A touch screen reader user on a tablet has no control to close it. | Modal | Quality (the spec only asks for Escape) |
| 10 | Smaller issues. The hint says "esc clear" while Escape closes the dialog. A query of spaces announces "No results for" assertively. Focus-ring transitions still run under reduced motion. Excerpts are cut to one line at every width: about four words at 320px, though screen readers get the whole excerpt. The theme ignores `prefers-color-scheme`; dark needs `data-pf-theme="dark"`. | Various | Quality |

**Findings 1 to 3 fail the criteria the spec sets for search.** Findings 1 and 2 sit in Pagefind's own code: where the announcer is placed, and how results load. They're not in its CSS or templates, so a site can't fix them from outside without depending on Pagefind's internals.

**Recommendation: build `<Search>` on Pagefind's JS API, as the gate prescribes,** and file findings 1 to 9 upstream at Pagefind/pagefind. Filing is outward-facing: the issues get drafted with the audit page as a reproduction, and they're posted only with Jeremy's OK. Which UI to build is the first call below.

### What gets indexed

Indexing lives in `packages/astro/src/integration/search.ts` and runs in `astro:build:done`, after the accessibility check.

**Pages.** The indexer walks the same HTML files as the build's accessibility check (`builtPages`). It leaves out:
- Astro's redirect pages, `/admin`, `404.html` and Vesper's `/search` page;
- pages with `<meta name="robots" content="noindex">` (a default below);
- URL patterns in `vesper({ search: { exclude: ['/tags/**'] } })`;
- entry pages, traced through the collection's `url` exactly as the accessibility report does (`PageService.pageEntries`, `urlKey`), when:
  - the collection has `search: false`; or
  - the entry is hidden from search; or
  - the entry is outside its publish window. Until Phase 4.5 filters the build itself, this check keeps scheduled and unpublished entries out (a call below).

Static pages in `src/pages` are indexed (spec §6.19).

**When indexing is skipped.** With no built page using `<Search>` (the component renders a `data-vesper-search` marker), the integration skips indexing and logs one line saying so. `vesper({ search: false })` turns search off.

**The annotated copy.** It's what Vesper hands `addHTMLFile`; the file in `dist/` is never written.
- **Content area.**
  - If no page in the build has `data-pagefind-body`, the copy adds it to each page's first `<main>`, or to `<body>` for a page with no `<main>`. One build note lists those pages.
  - If any page has the attribute, the site's own markup rules. The build then warns when that leaves out pages Vesper would otherwise index: "Search: /landing/ uses data-pagefind-body, so Pagefind leaves out the 31 pages without it: /about/, /blog/welcome/ and 29 more. Add data-pagefind-body to their layout, or leave pages out with search: { exclude }."
  - `data-pagefind-ignore` is Pagefind's and works as documented.
- **Meta, in `<head>`.**
  - `title` is the entry's title (`titleOf`); a static page gets Pagefind's own default, its first `<h1>`.
  - `date` is the entry's first `search.sort` field, or else its first date field. It's formatted in the page's language and the site's `timeZone`.
  - `image` is the search thumbnail, with `image_alt` empty. The UI renders thumbnails with `alt=""`.
- **Filters.**
  - `Section` is always set to the collection's label.
  - Then each field in `search.filters[collection]`:
    - strings and lists of strings as they are;
    - `fields.select` values by their labels;
    - references by the referenced entry's title.
  - Other kinds warn once and are skipped.
- **Sort keys.** Each field in `search.sort[collection]` becomes a key of the same name, written as an ISO date and time so the keys sort correctly as text.
- **Thumbnails.**
  - Each comes from the entry's first `fields.image()` value, cut with the **square** crop through `cropForRatio` and `pixelRect`: the stored crop when there is one, otherwise the focal crop. That's how focal points carry through.
  - Sharp writes it as a 128px WebP (shown at 64px) to `dist/_vesper/search/images/<hash>.webp`. The hash covers the source file and the rectangle, so unchanged images keep their names across builds.
  - Without Sharp there are no thumbnails, and one log line says why.

**Output.**
- `writeFiles` writes into `dist/_vesper/search/`. Pagefind's bundled UIs and highlighter are then removed.
- The build logs one line, for example: "Search: indexed 31 pages in 2 languages, 48 KB of index. A first search loads 214 KB."
- It warns above the 300 KB first-query budget. That's measured as the uncompressed bytes of the script, the worker, the largest language's wasm, its meta and its largest index chunk.

### `<Search>` and the pages around it

**`<Search>`** ships in `vespercms/components` as source `.astro`, like `<Img>`. It comes with a small, framework-free script (the design for call 1a).
- **`<Search />`** renders a "Search" button.
  - Without JavaScript, the button is a link to `/search/`.
  - With JavaScript, it opens a native `<dialog>` with `showModal()`.
- **The dialog** holds, in order: a visible close button "Close"; a labelled `type="search"` field ("Search this site"); the filters; and the results.
  - Its polite live region sits **inside the dialog**. It says "12 results for “nursing”" or "No results for “nursing”" once typing pauses, never on every keystroke.
  - Escape closes it from anywhere and returns focus to the button; the query is kept for the next opening. There are no keyboard traps.
- **Results** are a `<ul>` of links: the title as the link's text, a `<time>` with the date, the excerpt with `<mark>`, and the thumbnail with `alt=""`.
  - The first 10 results are real list items. "Show more results" adds 10 more and moves focus to the first new one; nothing is `aria-hidden`.
  - ArrowDown from the field moves to the first result, and Tab goes through the results in order.
  - `mark` keeps the system's Mark colours in forced colours.
- **Filters** are a `<fieldset>` with a legend per filter ("Section", "Tags"). They're checkboxes whose labels hold their counts ("Events (5)"), and each change re-announces the count.
- **Sort** is a `<select>` named "Sort", offered once a section with a sort field is chosen (a default below).
- **`<Search variant="inline" />`** puts the same field, filters and results in the page, with no dialog.
- **Look.** The UI inherits the site's font and colours (`font: inherit`, `currentColor` borders, `Canvas` and `CanvasText` fallbacks, so dark sites stay dark). A few custom properties cover the rest: `--vesper-search-accent`, `-surface`, `-border` and `-radius`. The README shows the lines that theme it.
- **Loading.** Pagefind's `pagefind.js` loads only when the dialog first opens or the inline field first gets focus, from `<base>_vesper/search/`.
- **In `astro dev`**, Vesper's dev middleware serves the last build's `dist/_vesper/search/`. With no build yet, the dialog says "Search works after `astro build`."
- **Strings.** English is built in. Other languages come from `vesper({ search: { strings: { fr: {…} } } })`, keyed by the page's `lang` and seeded from Pagefind's MIT-licensed translations where the messages match, with credit.

**`/search`** is injected with `injectRoute` and prerendered, respecting `base`, `trailingSlash` and `build.format`. It holds `<Search variant="inline" />`, reads `?q=` and runs the query on load. A site's own `src/pages/search.astro` wins (call 7).

**`opensearch.xml`** goes at the site root. Its template URL must be absolute, so it needs Astro's `site`; without one it's skipped with one log line. `<SearchHead />` goes in the layout's `<head>` and emits the `<link rel="search">`, because that link type isn't allowed in `<body>`.

**Without JavaScript,** `/search` is a plain form that submits `?q=` to itself, and a `<noscript>` explains that search needs JavaScript (call 8). `search: { noJsFallback: 'duckduckgo' }` makes the form's action DuckDuckGo, with `sites=<host>` (which needs `site`). The script takes the form over when it runs, so only visitors without JavaScript send their queries to DuckDuckGo.

**Static hosts (D16).**
- The static e2e runs search against `scripts/static-server.mjs`, which already serves `.pagefind` files as `application/octet-stream`.
- `static-server.test.mjs` pins that.
- No `.htaccess` line is added, because Pagefind needs no MIME type. DECISIONS.md records why, so nobody adds one later.

### Hide from site search, and the studio

**The studio's only search control is a "Hide from site search" switch in Details.**
- Its description: "The page stays on the site. It just won't show up in the site's own search."
- It's the existing switch widget over a boolean field (call 4). The manifest gains `presentation.searchHidden` with the field's path.
- The switch is absent, not disabled, when the collection has no `url`, has `search: false`, or has no such field.

Nothing else: no search screen, no index status, no badge, and the one primary button is still Save. The spec's ⌘K palette (§10.3) is a different feature and isn't built here.

### Config, playground and dependency

**Config:**

```js
vesper({
  search: {
    filters: { blog: ['tags', 'author'] },
    sort: { blog: ['publishedAt'] },
    exclude: ['/tags/**'],
    noJsFallback: 'duckduckgo',
  },
});
```

- `search: false` turns it all off.
- Unknown collections and fields warn at build.
- `collections.<name>.search: false` in `vesper.config.ts` already exists (Phase 1), and the playground's fixtures use it.

**Playground:**
- `<Search />` replaces the header's reserved slot.
- Search settings:
  - `filters.blog: ['tags']`, which addendum §7 asks for;
  - `sort.blog: ['publishedAt']` and `sort.events: ['startsAt']`.
- The hide field goes on blog and pages, with one new page hidden as a fixture.
- The playground gets its own `src/pages/search.astro` in `BaseLayout`. The injected page is tested on a copy without it.

**Dependency:** `pagefind` (MIT) in `vespercms`, since it's the indexer D23 names. It's imported only inside `astro:build:done`. Call 9 covers its install size.

### Tests, mapped to the "Done when" criteria

**Searching the playground finds pages from every searchable collection, and filtering by collection and tag works:**
- unit tests for the annotations (each field kind as a filter, sort keys, meta, the content-area choice, every exclusion rule), thumbnails (the cut rectangle equals `cropForRatio`'s), and result URLs under `base`, both `trailingSlash` settings and `build.format: 'file'`;
- `packages/astro/test/search.integration.test.ts`, which builds a copy of the playground and reads the index back (Pagefind's fragments are gzipped JSON). It checks the pages from blog, pages, docs and events, each with its title, Section, tags and thumbnail;
- `e2e/static-search.spec.ts` on the static server: a query for each collection finds its page, and the Section and Tags filters narrow the results.

**Hidden, draft and scheduled entries never appear:** the integration test and the e2e both check that these are absent:
- the hidden fixture page;
- `_unpublished-idea.md` (never built);
- `harvest-concert` (publishes on 31 October);
- `summer-orientation` (unpublished in July);
- the fixtures collection (`search: false`).

**Search works from `dist/` on the plain static test host:** the e2e above runs on `scripts/static-server.mjs` with its default MIME types. The integration test also builds once with `base: '/sub/'` and checks that the bundle path and every result URL carry it.

**The audit is recorded in `DECISIONS.md`, and the shipped UI passes the standing accessibility criteria with keyboard and screen readers:**
- The `DECISIONS.md` entry, once Jeremy confirms.
- In `e2e/static-search.spec.ts`:
  - axe on the dialog closed, open with results, and with a filter checked, plus the `/search` page;
  - keys only: open, type, ArrowDown, Tab through results and filters, Escape, and focus back on the button;
  - the count's text in the dialog's own live region;
  - 640×400 and 320×640 with no sideways scrolling;
  - `/search/?q=nursing` running on load;
  - JavaScript off showing the form and the message.
- A manual keyboard pass, noted.
- Jeremy's pass with NVDA and VoiceOver, using Part B of the checklist.

**Also tested:** the `data-pagefind-body` warning, skipping indexing when no page uses `<Search>`, the size warning, and the dev note.

**Commits, in order:**
1. `docs`: this design and the audit.
2. `feat(core)`: search annotations from an entry and its manifest (meta, filters, sort keys), and the publish-window check that Phase 4.5 will share.
3. `feat(astro)`: the `search` options, the hide field and the manifest's `searchHidden`.
4. `feat(astro)`: the Pagefind index at build, with thumbnails, warnings and the size line.
5. `feat(astro)`: `<Search>`, `<SearchHead>`, the `/search` page, `opensearch.xml` and the no-JavaScript fallback.
6. `feat(astro)`: the last build's index in `astro dev`.
7. `feat(admin)`: "Hide from site search" in Details.
8. `feat(playground)`: search in the header, filters and sort, a hidden page, and its own `/search` page.
9. `test`: the integration test and the static e2e.
10. `docs`: decisions (the audit), READMEs, the drafted upstream issues and the Phase 2.9 outcome.

### The calls (confirmed 2026-10-19)

Jeremy confirmed every recommendation on 2026-10-19: 1a to 10a, and the smaller defaults.

1. **The search UI (the audit's result).**
   - (a) Vesper's own small script on Pagefind's JS API, recommended: a native `<dialog>`, a list of links, fieldsets and a live region inside the dialog. It would be about 8 KB gzipped (an estimate), and every behaviour is tested here. A first query would be about 200 KB uncompressed, 170 KB of it Pagefind's.
   - (b) The ui kit's React Aria Dialog, ComboBox and ListBox, compiled into a bundle loaded on first open. That brings the studio's tested behaviour, but puts React on public pages. Measured, React 19.3 alone is 75 KB gzipped and 149 KB with those components, about 600 KB uncompressed. That alone breaks the 300 KB budget on a host without compression.
   - (c) Component UI, themed, with Vesper's workarounds for findings 1 to 3 and custom templates for 7 and 8. It's the least code now, but the fixes for 1 and 2 reach into Pagefind's internals and could break with any release.
2. **A list of links, or a combobox.** The spec asks for "results as a real list of links", and for the fallback "the combobox/listbox pattern". The two conflict, because a listbox's options can't be links.
   - (a) A labelled search field and a list of links, with ArrowDown from the field to the first result. Recommended.
   - (b) A combobox whose options are links with `role="option"`, as Pagefind's searchbox does. Screen readers then don't treat them as links, so they leave the links list and lose "open in new tab".
3. **The "/" shortcut.** WCAG 2.1.4 (A) requires that a visitor can turn a one-character shortcut off, remap it, or have it work only on focus. A setting the site's developer controls doesn't count.
   - (a) Ctrl/⌘+K, recommended. It has a modifier, so 2.1.4 doesn't apply. It's in the button's `aria-keyshortcuts` and description, and `<Search shortcut={false}>` turns it off. No "/" in v1.
   - (b) "/" as the spec says, plus a "Use / to open search" switch in the dialog, remembered in the visitor's browser.
   - (c) Both, with (b)'s switch for "/".
4. **Where "Hide from site search" is stored.**
   - (a) In a field the schema declares, recommended: `fields.hideFromSearch()` (a boolean, default false), or a boolean SEO field named `noindex` (at the top level or under `seo`), found by name. Astro validates it, and the site's layout can use the same value for `<meta name="robots">`. With neither field, there's no switch.
   - (b) In a key Vesper writes into the frontmatter without a schema field. That needs no setup, but Zod strips unknown keys, so the site's code never sees it, and `.strict()` schemas fail the build.
   - (c) In a list of hidden entries in a file of Vesper's. That needs no schema change, but it's a second place to keep in step when entries move.
5. **Scheduled entries before Phase 4.5.** Builds still produce them today: the playground's `harvest-concert` publishes on 31 October and showed up in the probe's results.
   - (a) The indexer leaves out entries outside their publish window, using a check in core that 4.5's filtering will reuse. Recommended.
   - (b) Bring 4.5's build-time filtering forward into this phase.
   - (c) Move "scheduled entries never appear" to 4.5's criteria.
6. **`data-pagefind-body` on some pages.**
   - (a) Respect Pagefind's rule, and warn with the pages it leaves out. Recommended: it's Pagefind's documented behaviour, and some sites use it to choose their pages.
   - (b) Use the site's attribute where a page has it and `<main>` everywhere else, so no page drops. That's friendlier, but it differs from Pagefind's docs.
7. **The `/search` page.**
   - (a) Inject a plain page unless the site has `src/pages/search.astro`, which then wins. Recommended; the playground has its own page.
   - (b) Inject it inside a layout named in the config. The layout would have to take a `title` prop and a slot.
   - (c) Never inject it, and have the docs show the five-line page.
8. **Where `/search` sends visitors without JavaScript.** Generating a sitemap is on the do-not-build list.
   - (a) "Search needs JavaScript." with a link to the home page, or to a page the site names (`search: { noJsLink: '/site-map/' }`), plus `sitemap-index.xml` when the build has one. Recommended.
   - (b) Only the message, plus the DuckDuckGo option.
9. **Pagefind's install size:** a 58 MB binary for the build machine's platform.
   - (a) A dependency of `vespercms`, as D23's "on by default" implies. Recommended; Starlight does the same.
   - (b) An optional peer, which the build asks for when a page uses `<Search>`.
10. **The first-query budget.**
    - (a) Count uncompressed bytes, what a host without compression sends, and warn above 300 KB. Recommended; call 1a comes to about 200 KB.
    - (b) Count gzip-estimated bytes.

**Smaller defaults, built as written unless you say otherwise:**
- The collection filter is called "Section" ("Blog posts", "Events", "Pages", "Docs"). Static pages have no section.
- Sorting is offered only once a section with a sort field is chosen, because Pagefind drops pages without the key.
- `filters` and `sort` live in `vesper({ search })` as the spec shows, not in `vesper.config.ts` beside `search: false`.
- Pages with `<meta name="robots" content="noindex">` are left out.
- A site's own `draft: true` field is just data: Vesper indexes what the build produces. The playground builds `notes-from-the-field` and shows "Draft" on it.
- Pagefind's unused bundled UIs (about 420 KB) are removed from the output.
- Tier: nothing is unclear. §13.4 lists site search as free, and search insights stays on the do-not-build list.

**Not in this phase:** search insights (do-not-build); search in the studio's ⌘K palette (§10.3); ranking controls beyond headings (`data-pagefind-weight` is Pagefind's and still works); custom result templates; anything in the cloud.

### Screen reader checklist (for Jeremy)

Use NVDA with Firefox and with Chrome on Windows, VoiceOver with Safari on macOS, and VoiceOver on an iPhone or iPad.

**Part A, now (optional):** confirms the audit's screen reader findings before you choose. Serve the audit pages from the repo root, then open `http://127.0.0.1:4412/pf-audit/modal/`:

```bash
npm exec -- node scripts/static-server.mjs C:/tmp/vesper-pagefind-audit --port 4412
```

1. **Tab to the header's search button.** Expected: "search, button, collapsed", in lower case. Note whether Ctrl+K is announced.
2. **Press Enter, type "nursing" and wait.** Finding 1 predicts that no count is announced; the page shows "10 results for nursing".
3. **Go to the results list (NVDA: L; VoiceOver: the rotor's lists).** Note the item count. Then search for "the": the page says 27 results. Finding 2 predicts a list of about 7 that grows only as you move down, if at all.
4. **Open `/pf-audit/page/` and repeat step 2.** Here the count should be announced, since there's no dialog.
5. **Press Escape in the modal.** The dialog should close, with focus back on the button and the button announced.
6. **On an iPad in landscape (wider than 640px), with VoiceOver,** open the modal. Try to close it without a keyboard; finding 9 predicts no close button. Note whether the two-finger scrub closes it.

**Part B, once `<Search>` is built:** the phase's screen reader criterion. Expected announcements are approximate; what matters is the content and that each comes once.

1. **Tab to Search.** Expected: "Search, button, has pop-up dialog", with "Ctrl+K" (or ⌘K) in its description.
2. **Press Enter.** Expected: "Search this site, dialog", then the field: "Search this site, search edit".
3. **Type "nursing" and pause.** Expected: "10 results for “nursing”", announced once, not per keystroke. Type more letters and confirm it updates once each pause.
4. **ArrowDown, or Tab to the results.** Expected: "list, 10 items", "Nursing information session, link", then the date and the excerpt as text. Every result reachable in browse mode matches the count.
5. **Press "Show more results".** Expected: focus moves to result 11, and the list is now 20 items, or the rest.
6. **Filters: Tab to "Section, grouping", then "Events (5), checkbox, not checked".** Press Space. Expected: "checked", then "5 results for “nursing”".
7. **Press Escape from any result.** Expected: the dialog closes and "Search, button" is announced. Reopening keeps the query.
8. **Open `/search/?q=nursing` directly.** Expected: the heading, the search landmark, and the count once results load.
9. **At 200% zoom and on a phone:** the close button is reachable and named "Close", and the VoiceOver rotor lists the result links.
10. **In a Windows contrast theme (Night sky):** matched words stay visible in excerpts, and the focus ring shows on every control.

## Studio design pass (plan)

Jeremy moved this pass ahead of 2.9 on 2026-10-18 and made the direction himself: Vesper's design system (a claude.ai artifact, the Pine direction). His decisions on where it departs from the spec are in DECISIONS.md, "Studio design": the accent is Pine and fixed, four named glows and glass on what floats, and Figtree self-hosted.

**Scope:** one visual pass over every studio screen, light and dark, inside the §10.4 budget. Token names stay; values change.
- `tokens.css`: Pine's colours, radii 6/10/16/full, the type scale (title, heading 1–3, body 16/24, label, small, caption), the spacing steps, the glows, glass and the scrim. `npm run a11y:contrast` covers both themes, plus new pairs such as text on glass.
- Figtree 400 and 600 from `@fontsource/figtree`, latin subset, in `dist/studio.css`.
- The top bar (glass, sticky), Home and empty states (the afterglow wash), the entry list, the page outline, the editor column (720px) and Details, every widget, the body editor (protected blocks, toolbar), the map, the media browser and picker, the dialogs (link, crop, leave), the notes drawer, Redirects, NotFound and Unavailable.
- The 2.8 follow-up: headings inside the body editor join the studio page's heading outline.
- `budget.test.ts` allows the four named effects and no other shadow.

**Order:** tokens, fonts, the top bar, Home and the entry editor first, then a checkpoint with Jeremy (before and after, light and dark), then the remaining screens.

**Not built in this pass** (the design system shows them; the studio doesn't have them yet):
- the ⌘K search and command palette, the site switcher and the user menu in the top bar (spec §10.3);
- the Preview toggle (Phase 7), and history, duplicate and copy link in the editor's "…" menu;
- a light/dark override for the studio (it follows the system);
- the home screen's greeting and "drafts waiting" line, and a sign-in screen (cloud, Phase 4);
- keyboard shortcuts shown in menus;
- choosing an accent (white-label, Phase 9).

## Phase 2.8: Accessibility checks (design)

Scope is spec §6.18 layers 1 and 2 and the §11 Phase 2.8 entry. Layer 3 (cloud history, full rendered scans, exports, the agency view) is paid and belongs to Phase 8.5 (dropped 2026-10-26): nothing of it is built here. Both layers report problems; neither claims compliance, and nothing is injected into the site (D19).

**What was found first** (measured on the playground's static build, 38 HTML files, before writing any code):
- axe-core 4.14 runs in **jsdom** 30 and **happy-dom** 21. Over the same 60 structure rules (below), both gave exactly the violations real Chromium gives on every one of the 38 pages. jsdom needs one shim: it has no `document.elementFromPoint`, and without it the page-level rules (`landmark-one-main`, `page-has-heading-one`) error out and land in "incomplete". **linkedom** 0.18 can't run axe at all (no `screen`, no `getComputedStyle`), not without shimming half a browser.
- Time per page: jsdom about 100 ms (construction 21 ms, loading axe 14 ms with one compiled `vm.Script`, the run 66 ms), happy-dom about 60 ms. Loading the module once: jsdom 2.7 s, happy-dom 1.1 s. Installed: jsdom 25 MB in 30 packages, happy-dom 20 MB in 7, axe-core 3.4 MB.
- jsdom with `runScripts: 'outside-only'` never runs the page's own scripts while still letting axe in. happy-dom needs JavaScript evaluation on to load axe the same way, which runs the page's inline scripts too.
- Astro's static redirect pages (a meta refresh, no `lang`, no `main`) fail `html-has-lang`, `landmark-one-main`, `page-has-heading-one` and `region`. That's Astro's template, not the site's content, so the build check skips them, as the e2e gate already does. The `/admin` shell fails the same landmark rules before its script runs; the studio has its own axe checks in e2e, so it's skipped too.
- Of the fixture page's mistakes, axe sees only `empty-heading` and `heading-order` at build (plus `color-contrast` in a real browser, which layer 2 doesn't check). The rest are content problems only the studio can see, which is why layer 1 exists.
- PDF.js 6.4 (`pdfjs-dist`, Apache-2.0) reads the fixture PDF in 76 ms: `getMarkInfo()` is null (untagged), `getMetadata()` has no `Title` and `Language: null`. Its modern build needs `Uint8Array.prototype.toHex` (Chrome 140, Firefox 133, Safari 18.2 and later); the legacy build doesn't. Minified, the legacy build is 524 KB plus a 1,321 KB worker.
- Markdoc with `allowHTML` gives inline and block HTML as `html_inline` / `html_block` nodes with line ranges and no content, so HTML is read from those lines of the source.

**Rules** (`packages/core/src/a11y/`, no dependencies, so the studio, the dev API and the cloud can share them). Each rule has an ID, a plain-language message, one sentence on why it matters, and a docs slug for the link the docs will hold (spec §6.18: "a link to a short explanation in the docs"). The spec's twelve rows become seventeen IDs, so `blockPublishOn` can name exactly what it blocks:

| ID | Fires on | Message (example) | Shown beside |
|---|---|---|---|
| `missing-alt` | An image field with no alt text and not `decorative`; an HTML or JSX `<img>` with no `alt` | "Describe this image, or mark it decorative." | The image field (Go to: its alt text), or the body |
| `alt-file-name` | Alt text that is a file name (`IMG_2041.jpg`, `DSC0042`, `photo-1.png`) | "Alt text looks like a file name." | Same |
| `alt-redundant` | Alt text starting "image of", "picture of", "photo of", "graphic of" | "Leave out “Image of”: screen readers already say it’s an image." | Same |
| `alt-too-long` | Alt text over 150 characters | "This alt text is 214 characters long. Keep it under 150 and put the rest in the text." | Same |
| `heading-skip` | A heading more than one level below the previous one, or a first heading below the start level | "Heading jumps from level 2 to level 4." | The body |
| `heading-extra-top` | A heading above the collection's start level (an `h1` when the title is the page's `h1`), or a second `h1` when the start is 1 | "The title is already the page’s main heading. Use level 2 here." | The body |
| `heading-empty` | A heading with no text | "This heading is empty." | The body |
| `link-vague` | Link text such as "click here", "here", "read more", "more", "learn more", "this link", or the bare address | "Link text should say where it goes." | The body, a Markdown field |
| `link-new-window` | `target="_blank"` with no "new tab" or "new window" in the link's text, `aria-label` or `title` | "Tell readers this opens in a new tab." | Same |
| `table-header` | An HTML or JSX table with no `<th>` (Markdown and Markdoc tables always have a header row in their syntax) | "Add a header row so screen readers can announce columns." | The body |
| `color-contrast` | A `fields.color({ contrast: 'text' })` value under 4.5:1 (`'large-text'` and `'graphic'`: 3:1) against any background the site declares | "Contrast 2.3:1 against Page, light is below 4.5:1." | The colour field |
| `tag-name-empty` | A Markdoc tag or declared MDX component whose required name attribute (`title`, `alt`, `label`, `aria-label`) is empty text. A missing one is already a validation error | "YouTube video needs a title." | The body |
| `fake-list` | A paragraph with two or more lines that start like list items (`-`, `*`, `•`, `1.`, `1)`, escaped or not) | "This looks like a list. Format it as one." | The body, a Markdown field |
| `pdf-untagged` | A PDF in a file field, or linked from the body, with no structure tags (`MarkInfo` / `StructTreeRoot`) | "This PDF isn’t tagged, so screen readers can’t read its structure. Consider an HTML page instead, or tag the PDF." | The file field, or the body |
| `pdf-no-title` | Such a PDF with no document title (Info or XMP) | "This PDF has no title, so screen readers announce its file name instead." | Same |
| `pdf-no-language` | Such a PDF with no language set | "This PDF doesn’t say what language it’s in." | Same |
| `video-captions` | A tag or component whose schema has a `captions` attribute, used without it or with it off | "Confirm this video has captions." | The body |

- Body checks read each format with the parser the site renders with: micromark (GFM, plus MDX) for `.md` and `.mdx`, Markdoc with Astro's tokenizer options for `.mdoc`. HTML (and lowercase JSX in MDX) is read with a small tag scanner over the block's own text. Each note carries the body offsets and line of what it's about, and a short subject ("Image “IMG_2041.jpg”", "Heading “A heading that skips level 3”").
- `fields.markdown()` values get the image, link and fake-list rules, not the heading rules.
- PDFs: core only turns facts (`tagged`, `title`, `language`) into notes. Reading the file is the studio's job, with PDF.js, loaded the first time an entry has a PDF to check, and its result cached per file version.
- Contrast is the WCAG 2.1 relative-luminance ratio, rounded down to one decimal for the message, so a value never reads as passing when it doesn't.

**Settings** (spec §6.18 names `a11y.blockPublishOn` a site setting):
- `vesper.config.ts`: `a11y: { blockPublishOn?: RuleId[]; backgrounds?: Record<string, string> }`. Unknown rule IDs warn when the config loads. With no backgrounds declared, contrast isn't checked, and the manifest warns once if a colour field asks for it.
- `collections.<name>.headingStart`: the level the body's top headings should have, 2 by default (the layout's `<h1>` is usually the title).
- `fields.color({ contrast: 'text' | 'large-text' | 'graphic' })` in `vespercms/fields`; raw Zod: `.meta({ widget: 'color', widgetOptions: { contrast: 'text' } })`.
- The manifest gains `site.a11y` (`blockPublishOn`, `backgrounds`) and `presentation.headingStart`.

**Studio** (`packages/admin`):
- `a11y/useNotes.ts`: runs the core checks on the entry's values and body a moment after typing stops (the same 300 ms as body validation), then the PDF checks as their files load. Body checks load with the body checks' chunk; PDF.js loads on first use (`a11y/pdf.ts`, `pdfjs-dist/legacy`, worker through a Vite `?url` import, as the map's worker is).
- Beside each field: notes go under the field's help and error text, as "Accessibility note: …" in body text with a hairline warning border on the left, and are joined into the control's `aria-describedby`. A note inside a field (an image's alt text) shows under that field; Go to focuses the alt text.
- Beside the body: a list "Accessibility notes in the body" under the editor's help line. Each item names its subject and has a "Show" button that puts the cursor on that block in the writing view (or selects its text in the source view) and scrolls it into view.
- The top bar's status gains the count ("Draft · Saved just now", then a quiet text button "2 accessibility notes"). It opens the kit's `Drawer`, titled "Accessibility notes": one sentence that automated checks find some problems, not all (D19), then the notes in form order, grouped under their field's name, each with its message, why it matters, and "Go to field" (described by its note). Go to field closes the drawer and moves focus to the field, opening Details first when the field is there. The count sits outside the live status, so typing doesn't announce every change.
- **Publish gate.** With `blockPublishOn`, a note on a listed rule refuses the save the way a body the build would fail on is refused (Phase 2.5): Save stays focusable, the error summary takes focus and lists each blocking note with a link to its field, and the count reads "2 accessibility notes, 1 blocks saving". A disabled button would hide its own reason from keyboard users, and Ctrl+S would fail silently. The gate is checked in the studio; the dev API doesn't repeat it (the PDF rules need PDF.js, and the gate is a site policy rather than a file the build can't read).

**Build** (`packages/astro/src/integration/a11y.ts`):
- In `astro:build:done`, unless `vesper({ a11y: false })`: every HTML file in `dir` except Astro's redirect pages and `/admin` is loaded into jsdom (`runScripts: 'outside-only'`, the `elementFromPoint` shim), axe-core is run in it from one compiled script, and only the structure rules run: `lang` (`html-has-lang`, `html-lang-valid`, `valid-lang`, `html-xml-lang-mismatch`), `document-title`, landmarks (`landmark-*`, `region`, `bypass`), headings (`heading-order`, `page-has-heading-one`, `empty-heading`), images (`image-alt` and its relatives), form labels and names (`label`, `select-name`, `button-name`, `link-name`, `frame-title`, …), duplicate IDs (`duplicate-id`, `duplicate-id-aria`), basic ARIA (`aria-*` validity, required attributes, parents and children, hidden focus) and list and table structure. No colour or visual rules (layer 3). The full list is a constant, with the test that pins it.
- Each issue gets the same message style as layer 1 (a plain message and why for every rule in the list, in core), axe's impact as `error` (critical, serious) or `warning` (moderate, minor), the element's selector and a short HTML snippet.
- **Page to entry:** every built page's URL is matched to the entry whose URL pattern produces it, through `PageService` and `entryUrlKey`, the same code the studio's "View on site" and the redirects use (spec §6.15.1). Function-form URLs work because the build loads `vesper.config.ts`. Pages no entry produced (listings, the 404 page) are reported with `entry: null`. Each mapped page carries the entry's collection, id, file and its studio link (`<base>admin/#/c/<collection>/e/<id>`), for "fix in studio". This needs no runtime recording, so production `vesper:content` stays a plain re-export (spec §6.10, §6.11).
- `.vesper/a11y-report.json` in the project root, with a `.vesper/.gitignore` of `*` so it never reaches git by accident. It never goes into `dist/`: if `outDir` contains the project root's `.vesper` folder, the report isn't written and the build says why. No timestamps, so the same build writes the same bytes.
- The log says what was checked and found ("Accessibility: checked 35 pages, 2 issues on 1 page (1 error). Report: .vesper/a11y-report.json"). `vesper({ a11y: { failBuildOn: 'error' | 'warning' } })` fails the build when there's an issue at that level or above; off by default.

**Where each feature lives in the UI** (§10.4): notes sit under the field they're about, the body's under the body. The count is part of the top bar's status text, and the full list hides behind it, in a drawer. No new screen, no tabs, no coloured badges (the note's border is the warning token, the text says "Accessibility note"), no icon-only buttons, and the one primary button is still Save.

**Playground:**
- The fixture keeps every mistake it has, and gains what's missing: an HTML `<img>` with no `alt` (`missing-alt`; an empty Markdown alt is decorative, see the open questions), and `textColor` becomes `fields.color({ contrast: 'text' })`.
- `vesper.config.ts`: `a11y.backgrounds` with the site's two page backgrounds (`#ffffff` and `#12151f`).
- `.vesper/` joins `.gitignore`. The playground doesn't set `failBuildOn`, since its fixture page fails on purpose; the report lists it.

**Dependencies, each with its reason:**
- `axe-core` (MPL-2.0, used unmodified) in `vespercms`: the rule engine the spec names, and the one the e2e suite already uses, so layer 2 and the browser checks agree.
- `jsdom` (MIT) in `vespercms`: the DOM axe runs in at build, chosen above. Imported only inside `astro:build:done`.
- `pdfjs-dist` (Apache-2.0) in `@vespercms/admin`: the PDF checks the spec names. Left external in the studio's build like MapLibre, and loaded only when a PDF is checked.

**Tests mapped to the "Done when" criteria:**
- **Every layer-1 rule fires on the playground's deliberately flawed fixtures, beside the right field:**
  - Core unit tests per rule, each with cases that must and must not fire, in all three formats.
  - A core test over the real fixture file and the playground's manifest: every one of the seventeen rule IDs fires, each on its field (`textColor`, `brochure`) or the body, at the right line. A real-content test runs the same checks over every other playground entry, which must have no notes (their pages already pass axe).
  - Admin jsdom tests: notes under the right field and joined to its control's description, the body list and Show, the count, the drawer and its Go to field, the refused save.
  - `e2e/studio/a11y.spec.ts` opens the fixture in Chromium and checks each rule's message beside its field, including both PDF notes from PDF.js.
- **The layer-2 report maps issues to entries:** unit tests for the page-to-entry mapping (directory and file formats, `base`, trailing slashes, unmapped pages, redirect pages); `packages/astro/test/a11y.integration.test.ts` builds a copy of the playground and checks the report: the fixture page's issues (`image-alt`, `heading-order`, `empty-heading`) under the `fixtures` entry with its file and studio link, a listing page with `entry: null`, no other issues; then builds again with `failBuildOn: 'error'` and expects the build to fail with the report written.
- **No report file appears in `dist/`:** the same test walks `dist/` for any `a11y-report` file or `.vesper` folder; the static e2e suite checks the playground build the same way and reads `apps/playground/.vesper/a11y-report.json`.
- **The notes drawer can be fully operated by keyboard and screen reader:** `a11y.spec.ts`, keys only: Tab to the count, Enter opens the drawer with focus inside, Tab through every Go to field, Enter on one lands focus on the field, Escape from a reopened drawer returns focus to the count; axe passes with the drawer open and with the refused-save summary. Manual keyboard pass in the browser pane. **A screen reader pass is Jeremy's**, as in earlier phases.

**Commits, in order:**
1. `docs`: this design, and Phase 2.6's CI run.
2. `feat(core)`: accessibility rules for entries: alt text, headings, links, tables, fake lists, tags, contrast and PDF facts.
3. `feat(core)`: the manifest's `site.a11y` and `headingStart`, and plain messages for the build's axe rules.
4. `feat(astro)`: `a11y` and `headingStart` in vesper.config.ts, and `fields.color({ contrast })`.
5. `feat(admin)`: accessibility notes beside each field and under the body.
6. `feat(admin)`: PDF checks with PDF.js, loaded on first use.
7. `feat(admin)`: the notes drawer from the top bar, and the publish gate.
8. `feat(astro)`: build checks with axe-core in jsdom, mapped to entries, into `.vesper/a11y-report.json`.
9. `feat(playground)`: fixture additions, declared backgrounds, `.vesper` ignored.
10. `test`: the build integration test and the e2e specs.
11. `docs`: decisions, READMEs and the Phase 2.8 outcome.

**Open, for Jeremy** (built with the recommendation, each easy to change; decided 2026-10-19, see "Calls of 2026-10-19"):
- **What the publish gate does in local mode, where the button is Save.** (a) Refuse the save, as a body the build would fail on is refused (built: one rule in every mode, and the gate is opt-in); (b) warn only in local mode and block only where saving publishes (GitHub, cloud); (c) refuse with a "Save anyway" for local mode.
- **The DOM for axe at build.** (a) jsdom (built: matched Chromium on every page, never runs the page's scripts, axe's documented environment, already the repo's test DOM; 25 MB, about 100 ms a page); (b) happy-dom (also matched Chromium, about 60 ms a page and 1.6 s faster to load, 20 MB, but runs the page's inline scripts to load axe); (c) linkedom (can't run axe).
- **Where the per-collection heading start is set.** (a) `collections.<name>.headingStart` in vesper.config.ts, default 2 (built); (b) a site-wide `a11y.headingStart` with per-collection overrides; (c) a `.meta()` hint on the title field saying it's the page's `h1`.
- **PDF.js: lazy, and its weight.** (a) `pdfjs-dist`'s legacy build, loaded the first time a PDF is checked: 524 KB plus a 1,321 KB worker, minified, never in the first load (built); (b) the modern build (459 KB plus 1,264 KB) if the studio may require Chrome 140, Firefox 133 or Safari 18.2; (c) a small reader of Vesper's own for the three facts (a few KB, but a hand-written parser of an untrusted binary format, and the spec names PDF.js).
- **An empty alt in a body image.** Markdown has no "decorative" mark: `![](photo.jpg)` is `alt=""`, which is HTML's decorative image, and the studio's own image dialog writes exactly that for "Decorative image" (Phase 2). (a) Treat it as decorative, and flag images with no `alt` at all (HTML or JSX) and image fields (built); (b) note every empty alt, which also flags images marked decorative on purpose, with no way to clear the note; (c) add a decorative marker to the body syntax (only Markdoc and MDX could carry one).
- **Which colours are text, and where backgrounds are declared.** (a) `fields.color({ contrast })` per field and `a11y.backgrounds` in vesper.config.ts (built); (b) check every colour field at 3:1; (c) read the backgrounds from the site's CSS custom properties (fragile: values can be computed, themed or `light-dark()`).
- **Layer 2 runs by default.** The spec has the check run at every build, with only failing off by default. That adds jsdom (25 MB installed) and about 0.1 s a page (100 s for a thousand pages); `vesper({ a11y: false })` turns it off. Alternatives: off by default, or jsdom as an optional peer that the build asks for.
- **Docs links.** Each rule carries a docs slug, but no link is shown until the docs site exists (Phase 9) and has a domain (§13.1).
- Tier: none unclear. Spec §13.4 lists studio accessibility checks and build checks as free; layer 3 stays paid (Phase 8.5, dropped 2026-10-26). Spec §13.10 (machine-suggested alt text) and §13.13 (scan engine) stay open and untouched.

**Not in this phase:**
- Layer 3: report uploads with `VESPER_BUILD_TOKEN`, history, full rendered scans, exports, the agency view (Phase 8.5, dropped 2026-10-26).
- Dismissing a note: there's nowhere to store it in local mode yet. Notes go away when the content changes.
- Running the gate in the dev API, and layer 2 in `astro dev`.
- Broken-link checks of any kind (do-not-build list).

## Phase 2.7: Focal points, crops and `<Img>` (design)

Scope is spec §6.6.2 to §6.6.5 and the §11 Phase 2.7 entry. Body images keep Astro's own processing and get no focal point or crops in v1 (§6.6.5).

**What was found first** (DECISIONS.md, "Astro hands `position` to Sharp unchanged"), measured with real builds on Astro 7.4.0 and the fixture's 6.4.8, which agree:
- `position` and `fit` reach Sharp untouched, and Sharp takes only its own keywords. `"62% 35%"` and CSS-order `"top right"` fail the build (and are a 500 from `/_image` in dev). With `layout`, every `srcset` width sends `position` to Sharp.
- Astro's CSS for `data-astro-image-pos` covers keyword pairs only. An inline `object-position` style passes through and wins.
- A transform key Astro doesn't know (`crop`) reaches the service but isn't hashed, so two crops shared one file, and it leaked into the `<img>` as an attribute.
- Astro 7.4 can configure separate `build` and `runtime` services; `imageConfig.service` in `astro:assets` is the one for the current environment, on both majors.
- Sharp's `.rotate().extract()` rotates first, so a crop measured on the upright image (what browsers show) is cut correctly from an EXIF-rotated file.

**Geometry** (`packages/core/src/images/`, exported as `@vespercms/core/images` and from the main entry; no dependencies, so the studio, the build and `<Img>` share it):
- Types: `FocalPoint { x, y }` and `CropRect { x, y, w, h }`, both 0–1 from the top left (§6.6.2); `ImageSize { width, height }`.
- `siteRatios(declared)`: the declared ratios plus the built-in `og` (1.91:1) unless the site redefines it. `ratioLabel(1.777…)` is "16:9" (the nearest fraction with a denominator up to 20, else "1.91:1").
- `focalCrop(size, ratio, focus)`: the largest rectangle of that ratio, centred on the focus (the centre when there's none), kept inside the image.
- `cropForRatio(value, name, ratio, size)` → `{ rect, custom }`: the stored crop for that ratio name, else the focal crop. A stored crop whose pixel shape no longer matches its ratio (the image was replaced) is trimmed to the ratio around its own centre.
- `pixelRect(rect, size)`: whole pixels, clamped, the one rounding rule the wrapper and the studio both use.
- `moveRect`, `scaleRect` (fixed ratio, around the centre or a corner), `clampRect`, `focusWithin(rect, focus)`, `objectPosition(focus)` ("62% 35%"), `sharpAnchor(rect)` (the nearest of Sharp's nine anchors, and the rectangle Sharp would cut there), `roundFocus` (two decimals: the 1% steps the control makes) and `roundRect` (four decimals).
- `imageValueOf(value)`: reads `focus` and `crops` defensively from an entry's value, ignoring anything malformed.

**Schema and config** (`packages/astro`, `packages/core`):
- `fields.image(image, { ratios? })` in `vespercms/fields`, typed so `src` keeps Astro's `ImageMetadata`:
  `z.object({ src: image(), alt: z.string(), decorative: z.boolean().optional(), focus: z.object({ x, y }).optional(), crops: z.record(z.string(), rect).optional() })`, with the playground's existing refinement (alt text, or decorative with `alt: ""`), rectangles that stay inside the image, and `.meta({ widget: 'image', widgetOptions: { ratios } })`. The README shows the raw Zod.
- `vesper.config.ts` `images: { ratios, maxUploadEdge }` is checked when it loads: ratio names are words, values are positive numbers, `maxUploadEdge` is a whole number of pixels.
- The manifest gains `site.images` (`ratios` with `og` included, and `maxUploadEdge` when set), and a warning when an image field lists a ratio the site doesn't declare. The studio's upload hygiene starts using `maxUploadEdge` (it was fixed at 3000).

**The crop step** (`vespercms/image-service`, `src/images/service.ts`): Astro's Sharp service with one more transform option, `crop` (a normalized rectangle):
- `propertiesToHash` adds `crop` to Astro's own list, so each crop gets its own file.
- `validateOptions` checks the rectangle (a plain-language error names the image) and drops it for SVG and GIF sources, which Sharp passes through or animates.
- `getURL` and `parseURL` carry it as `crop=x,y,w,h` on `/_image`, so dev crops too; `getHTMLAttributes` keeps it out of the page.
- `transform` cuts the rectangle out of the upright image (`rotate().extract()`), as a lossless PNG, then hands that to Astro's own Sharp transform for resizing and formats. Without `crop` it's Astro's transform, untouched.
- The integration registers it in `astro:config:setup` only where the site uses Astro's Sharp service (the flat form, or either target of Astro 7.4's `{ build, runtime }`), keeping the service's `config`. `vesper({ imageService: false })` turns it off. The build log says it's on and how to turn it off.
- `sharp` becomes an optional peer dependency of `vespercms`: the wrapper loads the copy Astro already depends on, and a strict installer (pnpm) has to let it resolve.

**`<Img>`** (`vespercms/components`: `components/Img.astro` and `getImg()`, shipped as source like the `/admin` page; the planning is `src/images/plan.ts`, exported as `vespercms/images` so it's unit-tested and Node-loadable):
- `virtual:vesper/images` gives the site's ratios. Which service is active comes from `imageConfig.service.entrypoint`: Vesper's wrapper, Astro's Sharp, or anything else.
- `ratio` (a declared name or a number), or `width` and `height` together (a ratio of their own): the crop from `cropForRatio`. With the wrapper, Astro's `<Image>` (`<Picture>` when `formats` is given) gets the exact width and height plus `crop`. Without it, the same width and height (Astro's own server crop), `position` set to the nearest Sharp anchor when the service is Astro's Sharp, and nothing for other services. Either way the focal point, relative to what was cut, goes into `style` as `object-position`.
- Widths are capped at the crop's own pixel width, as Astro caps them at the original's, so a 720-pixel crop is never labelled 1440w. With a `layout` and no `widths`, the widths are worked out the way Astro does from its breakpoints, against the crop's width.
- No ratio and no fixed size (fluid layouts): the original, no server crop, the focal point as `object-position`.
- `art={{ base: 'square', '(min-width: 48rem)': 'wide' }}`: a `<picture>` built with `getImage()`. For each breakpoint in the order given, one `<source media>` per format (`formats`, default WebP) with that ratio's own crop, `srcset`, `sizes`, and its own `width` and `height`; then the base ratio's sources without `media`, then the `<img>` in the fallback format (the original's for JPEG and GIF, else PNG, as Astro's `<Picture>` chooses).
- Always: `alt` from the field, `alt=""` when `decorative`. Every other Astro prop passes through. A ratio name the site doesn't declare fails the build with the declared names listed.
- `getImg(props)`: the same crop for one image, returning Astro's `getImage()` result (for `og:image` and the like).

**Studio** (`packages/admin`, `packages/ui`):
- The image field shows its image, the alt text and one more control: a "Focal point & crops" disclosure (the kit's `Disclosure`), only for fields that store `focus` or `crops`, and only once an image is chosen (§6.6.4 "calm by default"). A plain `image()` field never shows it.
- Focal point (`widgets/focal-point.tsx`): the image is one button, named "Focal point" and described by its position ("62% across, 35% down") and how to move it. A click or tap sets the point, and the marker can be dragged. With focus on it, the arrow keys move the point 1%, Shift+arrows 10%. Beside it, "Across (%)" and "Down (%)" number fields (0–100) set it without seeing or pointing. Each keyboard or pointer move is announced in a polite live region: "Focal point 62% across, 35% down." "Use the center" removes `focus`.
- Crop previews (`widgets/crops.tsx`): a strip of small figures, one per ratio the field lists (or every site ratio), each the image cropped by CSS from the same `cropForRatio`, captioned with its name and ratio ("Wide · 16:9") and "Custom crop" in text when overridden. They follow the focal point live. Each has an "Adjust crop" button (named "Adjust crop for Wide").
- The crop dialog (the kit's `Dialog`, in a new wide size): the image with a fixed-ratio crop box over it, and the area outside dimmed. Drag the box to move it, drag a corner to resize it. The box is one focusable element (`role="application"`, named "Crop box for Wide (16:9)" and described by its keys), so screen readers pass the arrow keys through: arrows move it 1%, Shift+arrows resize it (Shift+→ and Shift+↓ grow, Shift+← and Shift+↑ shrink, around its centre), Enter applies, Escape cancels. Moves are announced: "Crop 40% from the left, 10% from the top, 45% of the width." Buttons: "Reset to focal point" (only when the ratio has a custom crop; it removes the override and closes), "Cancel", and "Apply crop" (the dialog's one primary). Applying an untouched box over a ratio with no override writes nothing.
- Values: focal points with two decimals, crops with four. Removing the last crop removes `crops`. Nothing but the entry is written: the image file is never touched.

**Where each feature lives in the UI** (§10.4): inside the image field, behind the "Focal point & crops" disclosure. The crop tools hide behind each preview's "Adjust crop" button, in a dialog. No new screens, panels or navigation.

**Playground:**
- `vesper.config.ts`: `images.ratios` `{ wide: 16/9, square: 1, portrait: 4/5 }` (plus the built-in `og`).
- The blog hero becomes `fields.image(image, { ratios: ['wide', 'square'] })`; its stored focal point and square crop stay as they are.
- A post's page shows the hero art-directed (`base: 'square'`, `wide` from 48rem), with `og:image` from `getImg({ ratio: 'og' })`. The blog list shows square thumbnails (`ratio`).
- `src/pages/images.astro` ("Image crops") shows every post's hero at every site ratio, art-directed and fluid, for the e2e checks and for people.

**Dependencies:** none new. `sharp` is already Astro's own (optional) dependency; it's declared as an optional peer for the reason above.

**Tests mapped to the "Done when" criteria:**
- **The playground hero renders correct crops at every declared ratio; a manual crop overrides the focal point only for its own ratio:**
  - `images/*.test.ts` in core: focal crops at every edge and ratio, trimming a stale crop, `cropForRatio` using the square crop for `square` only.
  - `plan.test.ts`: what `<Img>` asks Astro for in each mode.
  - The static e2e reads `/images/` from the built playground, and for every ratio compares the served file, pixel by pixel, with the same rectangle cut independently from the original by Sharp in the test; `square` must match the stored crop and differ from the focal one, every other ratio the focal crop.
- **Art direction outputs a valid `<picture>` with per-breakpoint sources, each correctly cropped:** `plan.test.ts` for the structure; the static e2e checks the post page's `<picture>` (each `<source>` has `media`, `type`, `srcset` and its ratio's `width` and `height`, `<img>` last with the alt text), compares every source's files with their crops, and loads the page at 375 and 1280 pixels wide to see the browser pick the square and the wide crop.
- **The focal point and crop box can be set fully by keyboard, with values announced:** jsdom tests (`focal-point.test.tsx`, `crops.test.tsx`) for every key, the number fields, the announcements and axe; `e2e/studio/images.spec.ts` does the whole flow with keys only in Chromium, saves, checks the file, and runs axe with the disclosure and the dialog open; a manual keyboard pass is noted.
- **Original image files are byte-identical before and after any focal-point or crop edit:** `images.spec.ts` hashes every file under the site's `src/assets` before and after setting a focal point, applying a crop and resetting one, and requires the entry to be the only file changed. The integration test hashes the playground's originals before and after a build.
- **Disabling the wrapper leaves the site building, with crops falling back to Astro's server crop plus focal `object-position`:** `packages/astro/test/images.integration.test.ts` builds a copy of the playground with `vesper({ imageService: false })`: the build passes, every ratio's file has the ratio's exact size and Sharp's anchored crop, each `<img>` carries the `object-position` style, and no `crop` reaches the page. `register.test.ts` covers when the wrapper is installed (Astro's Sharp in either form, not a custom or host service, not when turned off). The same test builds the Astro 6 fixture, which gains a hero image and `<Img>`, with the wrapper on.

**Commits, in order:**
1. `docs`: this design.
2. `feat(core)`: image ratios and crop geometry, as `@vespercms/core/images`.
3. `feat(core)`: the manifest's `site.images`, and a warning for undeclared ratios.
4. `feat(astro)`: `fields.image()` and `images` in `vesper.config.ts`.
5. `feat(astro)`: the crop step around Astro's Sharp service, registered when the site uses it.
6. `feat(astro)`: `<Img>` and `getImg()`.
7. `feat(ui)`: a wide dialog.
8. `feat(admin)`: the focal point control, and `maxUploadEdge` for uploads.
9. `feat(admin)`: crop previews and the crop dialog.
10. `feat(playground)`: the blog hero on `fields.image()`, rendered with `<Img>`.
11. `test`: the fallback build, the Astro 6 fixture, and the e2e specs.
12. `docs`: decisions, READMEs and the Phase 2.7 outcome.

**Not in this phase:**
- Focal points and crops for body images (§6.6.5: not in v1).
- R2 media (cloud, §6.6.1). `<Img>` takes a remote `src` as Astro does, with `object-position` only.
- Manual crops through a host's image service: `<Img>` falls back as described, and the docs say so (§6.6.5).

## Phase 2.6: URLs, hierarchy and redirects (design)

Scope is spec §6.15 and the §11 Phase 2.6 entry. Confirmed before starting (DECISIONS.md, 2026-10-18): `vesper.redirects.yaml` sits at the site root, and `maxDepth` is optional with no default.

**What was found first** (measured on Astro 7.4, React Aria Components 1.22 and the playground):
- Astro's glob loader drops a trailing `/index` from IDs but keeps a top-level `index.md` as `index`. Vesper's `defaultEntryId` already matches, so `:path` only has to turn `index` into the root.
- `astro:routes:resolved` (Astro 6 and 7) gives every route with its `pattern`, `patternRegex`, `params`, `type`, `origin` and `entrypoint`, before the build starts and when dev starts. That's enough for the route check and the static-route collision check.
- Astro's static redirect page is a meta refresh (`redirectTemplate`): no delay for 301, two seconds for 302. On the plain static host, `/old` first gets the host's own slash redirect to `/old/`, then the meta refresh. So redirect targets must be written in the page's canonical form (`/academics/nursing/`), or every redirect gains a second hop.
- The YAML writer appends flow maps shaped like their neighbours and writes new dates date-only, so redirects can go through `writeDataFile`. Inserting into the middle of a scalar sequence (reordering `_order.yaml`) replaced the whole sequence and dropped the file's leading comment: fixed in the writer, not worked around.
- React Aria's `Tree` is a single-column `treegrid` with `aria-level`, `aria-expanded`, arrow keys, Home/End, type-ahead, rows with interactive content, and keyboard-accessible drag and drop. WAI-ARIA's own guidance is a treegrid when rows hold buttons (each page has a "…" menu), so that's what the outline is.
- Vercel reads `vercel.json` before the build runs, so redirects merged into it at build time would never apply. They're merged when the studio writes the redirects file instead.

**URLs** (`packages/core/src/urls/`, exported as `@vespercms/core/urls`: no Markdoc, no YAML, small enough for a site's own pages):
- `pattern.ts`:
  - `UrlSettings` (`base`, `trailingSlash`, `buildFormat`, `timeZone`) come from Astro's config and `vesper.config.ts`, into the manifest's `site.urls`.
  - `expandUrlPattern(pattern, { id, data })` handles `:id`, `:path`, `:slug`, `:<field>` and `:<dateField>|yyyy|mm|dd`. Date parts are read in the site's time zone, else UTC, so the studio, dev and build agree.
  - `formatUrl(path, settings)` adds `base` and the trailing slash Astro's settings imply (`always` or `never`; `ignore` follows `build.format`). `urlKey(url, settings)` is the comparable form: no base, query, hash or trailing slash.
  - The function form `url: (entry) => string` runs where vesper.config.ts is loaded (dev API, build, `vesper:content`). In the studio's own bundle it loads lazily, as custom widgets do.
- `tree.ts`: `buildTree(entries, orders)`. Folders are the hierarchy and `foo/index` is foo's section page. A folder without one is still a node (no entry, no URL), so the studio can flag it. Children follow `_order.yaml` first, then unlisted ones by title (`Intl.Collator('en', { numeric: true })`, the same everywhere). Also `childrenOf`, `breadcrumbsOf` and `pathDepth`.
- `redirects.ts`: `cleanRedirects(list, pages)`, run every time the file is written and at every build:
  - loops are removed (self-redirects, cycles, and chains that run into a cycle);
  - chains collapse (A→B→C becomes A→C); the result is temporary if any hop was;
  - a redirect whose `from` is now a real page is dropped, with a warning: the page wins;
  - a repeated `from` keeps the later entry;
  - a `to` that's neither a page, a redirect nor an external URL is flagged (warning), never removed.
- `hosts.ts`: rules per host, as pure functions:
  - `_redirects` for Netlify (forced `301!`) and Cloudflare Pages;
  - `.htaccess` `RedirectMatch` lines between `# BEGIN vesper` / `# END vesper`;
  - nginx `location =` blocks;
  - Vercel `redirects` entries.
  - `mergeMarkedBlock` replaces Vesper's block and leaves the rest of the file alone.
- `csv.ts`: `parseRedirectsCsv(text)`. It reads `from,to[,status]` with or without a header, the WordPress Redirection plugin's export (`source,target,regex,code,…`) and Drupal's Redirect import (`source,destination,…,status_code`). It turns absolute old-site URLs into paths, skips regex rows with a reason, and reports each problem row in words.

**Content operations** (`packages/core/src/studio/`):
- `order.ts`: reads `_order.yaml` and writes it through `writeDataFile`, so comments survive.
- `links.ts`: `rewriteLinks(file, moves)` finds links to the old URLs and changes only those bytes:
  - Markdown links, images and reference definitions (micromark positions; `.mdoc` bodies use the same Markdown reader for links);
  - Markdoc tag attributes and MDX JSX attributes whose string value is an old URL (the tag scanners' spans, `editMarkdocTag` / `editJsxTag`);
  - frontmatter fields with `widget: 'url'`, through `writeEntryFile`.
  - Old URLs match with or without `base`, a trailing slash, `?query` or `#hash`. The replacement keeps the original's shape.
  - Moved files keep pointing at the same files: relative links, images and `{% partial file %}` paths to anything outside the moved folder are recomputed from the new location.
- `pages.ts`: `PageService`, beside `ContentService` (which gains `locateEntries`):
  - `pages()` lists every entry in a collection with a URL (`collection`, `id`, `title`, `url`), for the link picker and duplicate checks;
  - `tree(collection)`;
  - `planMove({ collection, id, parent, slug })` validates and returns the whole change set with a summary (pages, links, redirects);
  - `move` commits that plan with expected versions;
  - `reorder` writes the parent's `_order.yaml`;
  - `createSection(folder)` creates the missing section page;
  - `redirects()` / `saveRedirects()` read the file, and write it after cleanup.
- `ContentService` changes: creating an entry under a parent (a leaf parent becomes `parent/index.md` in the same change set, at the same URL), and deleting a page also removes its `_order.yaml` line.

**Validation before a move, create or rename**, each refused in words before anything is written:
- a valid slug;
- not onto its own subtree;
- no duplicate URL in any collection;
- no static route from `src/pages`, e.g. "/contact/ is already a page on this site that isn't edited here (src/pages/contact.astro). Choose a different address.";
- no reserved path (`/admin`, `/_vesper`);
- `maxDepth`;
- not a page whose frontmatter sets its own `slug` (its ID doesn't follow its file).

**One move is one change set:**
- a `move` for every file in the subtree (pages, `_order.yaml`, images, `_` files), with new bytes where links or relative paths changed;
- `put`s for the two parents' `_order.yaml`;
- `vesper.redirects.yaml` with a redirect for every page in the subtree, then cleanup;
- every other file whose links changed;
- `vercel.json` when the site has one.

**Integration** (`packages/astro`):
- `vesper.config.ts`:
  - `collections.<name>.maxDepth`;
  - top-level `redirects: { native?: ('netlify' | 'cloudflare' | 'vercel' | 'apache' | 'nginx')[] }`.
- The manifest gains `site.urls` and `presentation.maxDepth`. A warning when a collection's pattern would pick up `_order.yaml`.
- `integration/routes.ts`, from `astro:routes:resolved`:
  - the static routes (no params, from the project), for collisions;
  - for each collection with a URL, the route that renders its entries, recorded in the manifest (`route`), or a warning naming the URLs no route can produce;
  - a hint, logged in dev, when a flat collection has nested folders (spec: "suggests `tree: true`").
- `integration/redirects.ts`, at build:
  - reads the file, cleans it against every content URL and static route, and merges the result into Astro's `redirects` (without overriding the site's own);
  - native rules are on when detected (`NETLIFY`, `CF_PAGES`, `VERCEL`) or set in `redirects.native`. `astro:build:done` writes `_redirects`, `.htaccess` or `_vesper/nginx-redirects.conf` into `dist`. URLs a native rule covers get no HTML page; Vercel's are covered only when `vercel.json` already holds them;
  - `_vesper/redirects.json` (the cleaned list) is written for the S3 deploy template (Phase 9) and the e2e test;
  - warns about redirects to URLs that no longer exist.
- `vesper:content` gains `getTree`, `getChildren`, `getBreadcrumbs` and `getUrl` (`runtime/helpers.ts` over `@vespercms/core/urls`). The module embeds the URL settings, each collection's pattern and its parsed `_order.yaml` files, and imports vesper.config.ts only for function-form URLs. In dev, a change to an `_order.yaml` invalidates the module and reloads site pages, not the studio. The same code runs in dev and build.
- Dev API:
  - `GET pages`, `GET tree`;
  - `POST move` (`dryRun` gives the plan for the confirmation), `POST reorder`, `POST section`;
  - `GET redirects`, `PUT redirects` (with the file's version);
  - `PUT entry` accepts `parent` for a new child page.

**Studio** (`packages/admin`, `packages/ui`):
- `ui`: `Tree`, a styled wrapper of React Aria's Tree, plus a file-picking button for CSV.
- `screens/PageTree.tsx` replaces the flat list for `tree: true` collections (spec §6.15.2, §10.3):
  - one row per page: title, muted path, status in words ("No section page", "Draft");
  - collapsed beyond the first level;
  - Enter opens the page; arrows, Home/End and type-ahead come from React Aria;
  - each row's "…" menu: Add child page, Move to…, Move up, Move down, Create section page (folders without one), Delete;
  - Alt+↑/↓ move the focused page, as blocks do in the body editor;
  - drag and drop (React Aria's, with its keyboard mode) is offered on top and never needed;
  - moves are announced politely: "Nursing moved under Academics, position 1 of 3."
- `MoveDialog`: a searchable parent picker (React Aria's ComboBox), the page's address, then a plain-language confirmation from the dry run: "Move Nursing and its 3 pages to the top level? 4 links on other pages will be updated, and visitors to the old addresses will be sent to the new ones." Refusals show in the dialog in words.
- `screens/Redirects.tsx`, reached from the top bar's Site menu (beside Media):
  - a table (From, To, Kind as words: Permanent or Temporary, Reason, Added) with one search box;
  - "Add redirect" is the one primary action; edit and delete sit in each row's "…" menu;
  - "Import from CSV…" opens a dialog that previews what will be added, replaced or skipped and why, before anything is written.
- Link picker: the body editor's link dialog and URL fields search pages by title (React Aria's ComboBox, custom values allowed) and insert the page's current path. A field whose schema requires a full URL (`z.url()`) gets the site's address in front when Astro's `site` is set, and no picker otherwise.
- "View on site" uses the shared URL code instead of the editor's own token replacement.

**Where each feature lives in the UI** (spec §10.4): the outline replaces the entry list for tree collections. Page actions hide behind each row's "…" menu. Redirects sit behind the Site menu. CSV import hides behind a secondary button on the Redirects screen. The link picker is inside the existing link dialog and URL fields.

**Playground:**
- `src/lib/pages.ts` gives way to the helpers. Section pages list their children with `getChildren`, and breadcrumbs come from `getBreadcrumbs`.
- `src/pages/site-tree.json.ts` prints the helpers' output for the parity test.
- Internal links are added so a move has something to rewrite: Markdown links in `.md`, `.mdx` and `.mdoc` bodies, and an event's `unpublishRedirect` (a URL field).

**Dependencies:** none new. React Aria (Tree, ComboBox, drag and drop), micromark/mdast, Markdoc, `yaml` and `jsonc-parser` are already in.

**Tests mapped to the "Done when" criteria:**
- **Moving a playground section with descendants produces one change set with the moved files, the updated `_order.yaml` files, a redirect for every old URL and every internal link updated:**
  - `pages.test.ts` moves Nursing (four pages) over a memory copy of the playground through a storage adapter that records commits. It asserts exactly one commit and its exact contents: each `move`, both `_order.yaml` files, the redirects file (four new entries and the old chain collapsed onto the new URL), and each rewritten link, byte for byte.
  - `links.test.ts` covers every link form.
  - `e2e/studio/tree.spec.ts` does the same move by keyboard and checks the files on disk.
- **The built site serves every old URL as a redirect to the new one, with no chains:**
  - `packages/astro/test/redirects.integration.test.ts` copies the playground, moves Nursing through `PageService` and `LocalStorage` as the studio does, runs `astro build`, and serves `dist/` with `scripts/static-server.mjs`. Every old URL (the four moved pages and the file's original chain) must reach its final page in one Vesper hop, and the target must be a real page, not another redirect page.
  - The static e2e suite checks the same for the committed playground's redirects, from `_vesper/redirects.json`.
  - Unit tests cover the cleanup and every host's rules.
- **The tree can be fully operated by keyboard and screen reader: expand, collapse, move, reorder, add a child:**
  - `tree.spec.ts` in Chromium, keys only: arrows to expand and collapse, type-ahead, the "…" menu, Move up/down and Alt+↑/↓ (with the live-region announcement), Move to… through the combobox, Add child page, Create section page.
  - axe runs with the outline, the menu and each dialog open.
  - `PageTree.test.tsx` covers the same in jsdom. A manual pass with a screen reader is noted.
- **A path colliding with a static route in `src/pages` is blocked with a plain-language message:**
  - `pages.test.ts`: moving, renaming or creating `contact` is refused with the message, and nothing is written;
  - `routes.test.ts` derives the static routes from `astro:routes:resolved` data;
  - `tree.spec.ts` tries to rename a page to "contact" in the studio and sees the message.
- **`getTree()`, `getChildren()`, `getBreadcrumbs()` and `getUrl()` return identical results in dev and in a production build:**
  - `helpers.test.ts` unit-tests the runtime;
  - an e2e test fetches `/site-tree.json` from the static build (port 4400) and from `astro dev` (port 4401) and requires identical JSON;
  - the static e2e also checks the rendered breadcrumbs on a four-level page.

**Commits, in order:**
1. `docs`: this design.
2. `fix(core)`: keep comments when a scalar sequence gains or loses items in the middle.
3. `feat(core)`: URL patterns and site URL settings, as `@vespercms/core/urls`.
4. `feat(core)`: page trees and `_order.yaml`.
5. `feat(core)`: redirect cleanup, per-host rules and CSV import.
6. `feat(core)`: rewrite links to moved pages, and relative paths in moved files.
7. `feat(core)`: `PageService`: tree, reorder, child and section pages, moves as one change set, the redirects file.
8. `feat(astro)`: config, manifest URL settings, the route check and the page API.
9. `feat(astro)`: redirects at build, with native rules per host.
10. `feat(astro)`: `getTree`, `getChildren`, `getBreadcrumbs` and `getUrl`; the playground uses them.
11. `feat(ui)`: `Tree` and a file button.
12. `feat(admin)`: the page outline with moves, reordering, child and section pages.
13. `feat(admin)`: the Redirects screen with CSV import.
14. `feat(admin)`: the link picker.
15. `test`: the move-and-build integration test and the e2e specs.
16. `docs`: decisions, READMEs and the Phase 2.6 outcome.

**Not in this phase:**
- **Edit grants on both ends of a move** (spec §6.15.4) are cloud roles, Phase 4.
- **The S3 redirect metadata** is the deploy template's job (Phase 9). `_vesper/redirects.json` is its input.
- **The optional build check for internal links** (§6.15.6) overlaps "broken-link checks" on the do-not-build list. It isn't built: a question for Jeremy.
- **Redirects aren't served by `astro dev`.** Merging them into Astro's config there would restart the dev server on every move.

## Phase 2.5: Markdoc tags and MDX components (design)

Scope is spec §6.5.1, §6.5.2 and the §11 Phase 2.5 entry. §13.6 is decided: an MDX component is editable only when `vesper.config.ts` declares it with a Zod props schema. Rendering real components inside the editor is v2 and stays out.

**What was found first** (measured on the playground and the jazzy-astro5 corpus):
- Markdoc nodes record line ranges only, never character offsets. Inline tags, variables and annotations have to be located in the text by Vesper's own scanner, and each scan is checked against Markdoc's tree.
- Astro parses Markdoc with its own tokenizer options: `allowComments` always, plus `html` and `allowIndentation` when the integration has `allowHTML` (or `allowIndentation` alone with `ignoreIndentation`). Phase 2 parsed with Markdoc's defaults, so in jazzy the four `{% comment %}` tags inside `<!-- -->` looked like real (undefined) tags, and the playground's inline HTML looked like text. The options live only in the integration's closure, so they are read by loading `astro.config` with `@astrojs/markdoc` wrapped to record them.
- Astro's build fails on any Markdoc error at `error` or `critical` level, except `variable-undefined` and "Partial … not found" (it resolves partial files itself and fails when one is missing).
- Markdoc strings are double-quoted, with only `\"`, `\\`, `\n`, `\r` and `\t` as escapes.
- mdast records positions for MDX JSX elements and for each attribute.
- jazzy uses `affiliateLink` 69 times, almost always inline inside paragraphs and list items, and `faq` with multi-line array attributes. Inline tags matter as much as block tags.

**Module layout.**
- `packages/core/src/body/` (the Phase 2 `files/body.ts` moves here):
  - `blocks.ts`: `parseBody` and `assembleBody`. Blocks can now be containers (a tag or component with content): an opening, child blocks, a closing. A container item keeps or replaces its opening and assembles its children with the same spacing rules as the body, recursively.
  - `markdoc.ts`: parsing with Astro's tokenizer options, top-level and nested tag structure, inline chips.
  - `markdoc-tag.ts`: a scanner for one tag's text (`{% name key=value … %}`) that records each attribute's span; Markdoc value serialization; editing an opening tag in place; new tags in house style.
  - `mdx.ts`: JSX flow elements as containers, inline JSX and expressions as chips, attribute editing from mdast's positions, a JS-literal reader for `{…}` values.
  - `inline.ts`: chips inside a Markdown block (offsets relative to the block), shared by both syntaxes.
  - `validate.ts`: Markdoc validation with Astro's filter, mapped to plain-language messages and lines; MDX props validation through an injected function.
- `packages/core/src/markdoc/`: the manifest's `markdoc` section (types), `extractMarkdocSchema(config)` (structural: reads constructors and classes by name, never imports Astro), `markdocConfigFromManifest()` for validating in the browser, and tag attributes as `FieldModel`s for the settings form.
- `packages/core/src/manifest/`: optional `markdoc` and `mdx` sections. `mdx.components[]` carries field models from `walkSchema(props)`.
- `packages/core/src/studio/`: `ContentService.listPartials()`, and body validation on save (`BodyValidator`, injected like `Validator`), returning `bodyIssues`.
- `packages/astro/src/node/load-site.ts`: loads `markdoc.config.*` (Astro's four names) through the isolated server, merges it the way Astro does (`setupConfig` from `@astrojs/markdoc/runtime`), and reads the integration's options from `astro.config`. `vesper.config.ts` gains checked `markdoc.tags` hints and `mdx.components`.
- `packages/astro/src/integration/`: the dev API validates bodies on save with the site's real Markdoc config and real Zod props schemas, and serves `GET partials`. `virtual:vesper/widgets` also exports the declared components' props schemas, so the studio validates MDX props with the real Zod schema in every mode.
- `packages/admin/src/body/`:
  - `nodes.ts`: Tiptap node types made from the manifest: one container type per tag or component with content (its content expression comes from Markdoc's `children`, so only allowed node types fit), one block card type for tags without content, one inline chip type, and the existing source block.
  - `document.ts`: builds the editor document from the nested blocks and writes it back as nested items. Inline chips become private-use placeholders (`U+E000`, hex of the source, `U+E001`) for the Markdown parser and serializer, so marks can span chips and nothing escapes them.
  - `views.tsx`: the frame, card and chip node views, each a labelled group with a Settings button.
  - `settings.tsx`: the settings dialog, built from field models and rendered with the frontmatter widgets (`Field` gets an id prefix so ids can't collide with the entry's own fields). It also has Move up, Move down and Remove, so one dialog reaches every action.
  - `insert.tsx`: the toolbar's Insert menu and the "/" plugin and listbox.
  - `issues.ts`: per-block validation for inline errors.

**How each construct appears** (the §6.5.1 table, made concrete):

| Construct | Writing view | Saved as |
|---|---|---|
| Declared tag with content, opening and closing on their own lines (callout) | Frame: "Callout · Tip", Settings, "…" menu; content editable, limited to its `children` | Opening re-written only if attributes changed; children spliced block by block; closing kept |
| Tag without content, or content on the opening's line (youtube) | Card with a one-line summary | The tag's text, attributes spliced |
| Inline tag (abbr, jazzy's affiliateLink) | Chip inside the paragraph; its text content (if plain) is a field in Settings | The paragraph is re-serialized only if it changed; each chip writes its own source |
| `{% partial file /%}` | Card with a file picker (`.mdoc` files whose name starts with `_` or that sit in a `partials` folder), stored relative to the entry | As a card |
| `{% if %}` | Frame "Shown when …", condition edited as raw text; content editable | As a container |
| `{% else /%}`, variables, functions, annotations, `{% table %}`, unknown tags, undeclared components, expressions, imports | Protected chips, block or inline, each editable as raw text in a small dialog | Byte-identical unless that chip's text is edited |
| Declared MDX component | Frame (with `children: true`) or card; props from the Zod schema; spreads and non-literal expressions kept verbatim and shown read-only | Attributes spliced from mdast positions |

**House style for new tags:** attributes in schema order, defaults and empty values omitted. Markdoc: `{% name a="x" /%}`, or `{% name a="x" %}` / content / `{% /name %}` on separate lines. MDX: `<Name a="x" />` or an opening and closing on their own lines. JSX strings use `"…"`, then `'…'`, then `{"…"}` when the value contains both quotes; other values are `{…}`.

**Editing an existing tag:** a changed attribute replaces its value's span; an attribute set back to its default or cleared is removed with its leading space; a new attribute is inserted after the nearest earlier attribute in schema order (or before the first later one). Everything else in the tag, including quoting, spacing, attribute order and multi-line values, stays byte-identical.

**Keyboard** (spec §6.5.1 accessibility):
- Arrow keys move through content as ProseMirror does: into and out of a frame's content, and onto a card or chip as a node selection, which is announced ("YouTube video selected. Press Enter for settings.").
- Escape inside a frame selects the frame; Escape on a selected block moves to the toolbar (Phase 2's way out).
- On a selected tag: Enter opens Settings, Alt+↑/↓ move it, Delete removes it. Settings has the same actions as buttons.
- Tab from inside a frame reaches that frame's Settings button only (the others are `tabIndex=-1`), so 69 chips never become 69 Tab stops.
- "/" at the start of a line or after a space opens a listbox of what fits at the cursor (combobox pattern: the editor gets `role=combobox`, `aria-expanded`, `aria-controls` and `aria-activedescendant` while it's open). The toolbar's Insert button offers the same list as a menu.
- A new tag with attributes opens its Settings straight away.

**Validation:**
- In the browser: `Markdoc.validate()` with a config rebuilt from the manifest (types, `matches`, `required`, `children`, `selfClosing`, `inline`, partial names), on the whole body (debounced, for the summary and the save gate) and on each block's own text (for its inline message). MDX props go through the real Zod schema from `virtual:vesper/widgets`.
- On save, the dev API validates again with the site's real Markdoc config, so custom attribute classes and `validate` functions run, and refuses to write a body with blocking issues.
- Blocking, as Astro's build does: Markdoc `error` and `critical`, except `variable-undefined` (Astro ignores it), Markdoc's own partial check (replaced by a check that the file exists relative to the entry), and `tag-undefined` / `function-undefined`, which are warnings because the studio may know less of the config than the build does (spec: "unknown tags: … a validation warning"). Zod props issues block.
- Messages are plain language and name the block: "YouTube video: add a title. It's required."

**Dependencies:** none new. Markdoc, mdast, Tiptap and React Aria are already in. The "/" menu is a small ProseMirror plugin, not `@tiptap/suggestion`.

**Tests mapped to the "Done when" criteria:**
- **Insert, configure, move and remove every playground tag by keyboard alone:** `e2e/studio/markdoc.spec.ts` drives callout, youtube, abbr and partial with the keyboard only (insert via "/" and via the Insert menu, Settings, Alt+↑/↓, Delete, cut and paste for the inline chip) and checks the file after each save. Unit tests in `packages/admin/src/body/*.test.tsx` cover the same commands in jsdom. axe runs with the menu and the dialog open.
- **Editing one tag changes only that tag's text (snapshot tests):** core unit tests per edit kind (attribute changed, removed, added, default restored, content edited, moved, removed, inserted) assert the exact output; `body/markdoc.snapshot.test.ts` snapshots one edit per tag in the playground's docs; the admin document tests do the same through Tiptap.
- **Variables, conditionals, functions and annotations survive any edit byte-identical:** for every playground and corpus `.mdoc`, every block is edited in turn (text appended, or an attribute changed), and every protected chip's bytes must appear unchanged, at the same relative place, in the result.
- **A missing required attribute shows inline and blocks publish:** admin tests (inline message on the card, the error summary, `saveEntry` never called), a dev API test (the server refuses the body too) and an e2e test (insert a YouTube video, skip its title, Save is refused, add the title, Save works).
- **A real Markdoc site's content passes the round-trip suite:** `packages/core/test/markdoc.corpus.test.ts` over jazzy-astro5's 108 files (committed and CRLF/mixed variants) with jazzy's tag definitions (copied, with their commit, into `test/helpers/jazzy-markdoc.ts`): keeping everything reproduces each file; replacing any block or chip changes nothing else; editing each tag's first attribute changes only that tag's opening; the inline scanner agrees with Markdoc's tree in every block; and validation finds no blocking issue in content the real site builds.

**Commits, in order:**
1. `docs`: this design.
2. `refactor(core)`: move body parsing to `body/`; parse Markdoc with Astro's tokenizer options.
3. `feat(core)`: Markdoc tag scanner, value serializer and in-place attribute edits.
4. `feat(core)`: nested tag blocks and inline chips; containers in `assembleBody`.
5. `feat(core)`: MDX components as nested blocks with attribute splicing.
6. `feat(core)`: the manifest's `markdoc` and `mdx` sections, schema extraction and body validation.
7. `feat(astro)`: load `markdoc.config` and the Markdoc options; declared MDX components; validate bodies on save; list partials.
8. `feat(admin)`: tag and component blocks in the writing view.
9. `feat(admin)`: settings forms and the Insert and "/" menus.
10. `feat(admin)`: live body validation that blocks saving.
11. `test`: the jazzy Markdoc corpus suite and the e2e keyboard specs.
12. `docs`: decisions, READMEs and the Phase 2.5 outcome.

## Phase 1: Core (design)

**Module layout.**
- `packages/core/src`:
  - `schema/`: the Zod 4 walker (structural, no zod import).
  - `widgets/`: inference and resolution.
  - `manifest/`: types, a pure builder, and a SHA-256 hash via Web Crypto.
  - `collections/`: glob matching and Astro-identical IDs.
  - `files/`: text codec, frontmatter split, value diff to patches, YAML read/locate/edit, JSON edit, write verification.
  - `storage/`: the interface, git blob SHA, a memory adapter, and a contract suite that takes the test framework as a parameter.
- `packages/astro/src`:
  - `fields/`: the nine helpers, importing only `astro/zod`. `fields.image` waits for Phase 2.7.
  - `config/`: `defineConfig`, which accepts the documented keys including addendum ones such as `schedule` and `search`, and warns on unknown keys.
  - `node/`: config loading, introspection, manifest writing and the local fs adapter.
  - `cli.ts`: `vesper manifest`.

**Loading the site's configs.**
- Use the site's own Vite, in an isolated `createServer`, and import through `environments.ssr.runner.import()`.
- A pre-enforced shim plugin handles the Astro modules:
  - `astro:content` re-exports Astro's real `defineCollection` and `createReference` from `astro/content/runtime`, plus `z`. Runtime-only functions throw.
  - `astro/loaders` is wrapped so the real `glob()` and `file()` still run, with their options attached under a symbol.
  - Any other `astro:*` module makes the collection read-only with a plain message.
- Function schemas are called with a marked `image`.
- A contract test per Astro major checks that the shim's exports are a superset of `templates/content/module.mjs`. It runs against Astro 7 at the root and against `fixtures/astro6-site`.
- The same loader later reads `vesper.config.ts`, `markdoc.config.mjs` and `forms.config.ts`.
- Validation always uses the user's real Zod objects.

**The walker.**
- Peel `optional`, `nullable`, `default`, `prefault`, `catch`, `readonly` and `lazy`, merging `.meta()` from inner to outer so the outermost layer wins.
- Detect image by its marker. Detect `reference` with a behavioural probe (`safeParse('x')` returns `{id, collection}`), which works on Astro 6 and 7 even though their union shapes differ.
- Map types per the §6.2 table and extract constraints.
- Refinements keep their base kind (in Zod 4 they are checks). Transforms, unions, records and tuples become `unknown`, shown as raw YAML.
- It never throws: each field is wrapped in try/catch and failures become diagnostics.

**Widget resolution.**
- Runs at manifest build, in Node, where the `match` and `accepts` functions from `vesper.config.ts` can be called.
- The manifest stores both the resolved and the inferred widget, plus warnings. The browser only looks components up by name.

**Manifest.**
- Versioned and deterministic: POSIX paths, no timestamps.
- Includes collections (source, editable or read-only with a reason, fields, presentation), forms, and diagnostics.
- Phase 1 emits it from the CLI. Phase 2 adds `astro sync` and `dist/_vesper/manifest.json`.

**Serializers.**
- Split frontmatter with Astro's exact regex, keeping BOM and EOL.
- Read values with js-yaml.
- Locate nodes with `yaml` (`keepSourceTokens`), but only when it parses with no errors and its values deep-equal js-yaml's. Otherwise the block is source-only.
- **Splice minimal edits into the original text:**
  - scalars keep their style;
  - dates keep their shape and offset;
  - added and deleted keys are line-based;
  - each line keeps its own line ending.
- The Document API is a flagged fallback, used only for anchors, aliases and tags.
- Every write is re-read and deep-compared before it is stored.
- JSON is edited with `jsonc-parser` `modify`/`applyEdits`.
- `file()` entries are located by id at write time.
- A no-op save returns the original bytes. TOML is read-only in v1.

**Storage adapter.**
- Methods: `head`, `list`, `read`, and `commit(ChangeSet)`, where a ChangeSet holds `put`, `delete` and `move` changes with `expectedVersion`.
- `version` is the git blob SHA-1, so memory, local, GitHub and cloud adapters all agree, and Phase 4's `base_sha` works unchanged.

**Dependencies, each with its reason:**
- `js-yaml`: Astro's own parser.
- `yaml`: the lossless CST.
- `jsonc-parser`: formatting-preserving JSON edits.
- `github-slugger`: ID parity with Astro.
- `picomatch`: the matcher Astro uses.

**Tests mapped to the "Done when" criteria:**
- **Manifest snapshots** for every playground collection and the Astro 6 fixture, cross-checked against `.astro/data-store.json`.
- **Corpus:** `sources.json` records repo, commit and path for files from Jeremy's three own sites, about 120 in total (well over 30), plus synthetic gaps: JSON indents, anchors, BOM, TOML, MDX imports, CRLF and mixed EOL. `VESPER_PRIVATE_CORPUS` adds the client sites, locally only.
- **"No unrelated diff"** has two parts:
  - a no-op save is byte-identical;
  - editing path P changes only P's byte range, keeps untouched lines' EOLs, and re-reads to the expected value.
- **Raw-field fallbacks:** a table of unmappable schema types, each expected to fall back.
- **Meta placement:** every wrapper order and every meta position produces the same field model.
- **Widgets:** an unknown widget, or one whose `accepts` rejects the field, falls back with a warning that names the field and the widget.

**Commits, in order:**
1. Corpus and import script.
2. Text codec and frontmatter split.
3. YAML reader and locator with the parity gate.
4. Value diff to patches.
5. YAML splice editor.
6. YAML Document fallback and write verification.
7. JSON editor.
8. Entry and data-file serializers.
9. Storage interface, memory adapter and contract suite.
10. Walker.
11. Image and reference detection.
12. Widgets.
13. Glob matching and IDs.
14. Manifest.
15. `vespercms` with the `fields` helpers.
16. Isolated Vite loader with shims and fixtures.
17. `defineConfig`.
18. Manifest CLI and snapshots.
19. Local fs adapter.
20. Playground adopts the helpers and `vesper.config.ts`.

---

## Roadmap after Phase 1 (milestones, plus what to confirm first)

| Phase | Confirm before starting | Milestones |
|---|---|---|
| 2 Integration + local mode | §13.2 Radix vs React Aria; body-editor fidelity (whether Tiptap markdown output must be spliced per block); map tiles for `fields.geo` in free modes (§13.9 is needed this early); whether `/admin` is built by the site's Vite | integration and manifest virtual module; localhost-only dev middleware; ui kit (~15 components with axe and keyboard tests); shell, list and editor with Details; widgets; upload hygiene and media browser; references and repeater; body editor; custom widgets; dev toolbar; fresh-site `astro add` in under 2 minutes; Astro 6 CI job |
| 2.5 Markdoc/MDX | §13.6 | tag blocks, "/" menu, settings forms, source chips, live validation, tag-level splicing |
| 2.6 URLs/tree/redirects | Confirmed 2026-10-18: the redirects file at the site root; no default `maxDepth` (DECISIONS.md) | URL patterns, route check, tree, `_order.yaml`, subtree moves as one ChangeSet, redirect cleanup and per-host output, link rewriting, site helpers |
| 2.7 Images | Start by verifying how Astro forwards `position`/`fit` | `fields.image`, focal point and crops, `<Img>`, Sharp wrapper |
| **2.8 A11y checks** (new) | — (design above; its product calls are listed for Jeremy there) | layer-1 studio rules and notes drawer; publish gate; layer-2 axe at `astro:build:done` writing `.vesper/a11y-report.json`, never into `dist` |
| **Studio design pass** (added 2026-10-18; moved ahead of 2.9; done 2026-10-18, CI green in run 39169607328) | Done: Jeremy made the direction himself, as Vesper's design system (Pine), and decided its conflicts with the spec (DECISIONS.md, "Studio design") | One visual pass over every studio screen, inside the §10.4 budget: type scale, spacing and density, empty and loading states, the top bar, lists, the editor column, dialogs, light and dark. Before 2.9 and Phase 3, so GitHub mode and the Phase 4 dashboard build on the result instead of being restyled later. Phase 9 keeps final polish. |
| **2.9 Search** (new) | Pagefind Component UI accessibility audit: done 2026-10-19, and it falls short (design above). Calls confirmed 2026-10-19 | Pagefind Node API index into `dist/_vesper/search/`; `<Search>`; `/search`; `opensearch.xml`; wasm MIME type on the static test host |
| 3 GitHub mode | Decided 2026-10-19: the cloud runs a free relay (needs the §13.1 domain), and the site's build is the last check for custom Markdoc validators. Design and outcome above (2026-10-19) | GitHub adapter passing the storage contract suite; OAuth relay template |
| 4 Cloud foundation | D13 and D15 confirmed; §13.3 decided 2026-10-19 (closed, so `cloud-api` and `cloud-app` live in a separate private repository); OpenCage's terms and price checked 2026-10-20 (they pass); the §13.1 domain, vespercms.com, registered 2026-10-20. Design above (2026-10-20) | D1 control plane, auth (reusing Taproot's session and throttle ideas), GitHub App, SiteDO drafts, PKCE studio connection, roles and grants, dashboard v1 |
| **4.5 Scheduling** (new) | Calls confirmed 2026-10-21 (design above) | build-time filtering, scheduled-rebuild templates, DO alarms with deploy hooks or `repository_dispatch`, Schedule dialog |
| 5 Billing + ops | §13.4: final numbers from measured cost (the addendum's are placeholders); §13.7 decided 2026-10-19 (no Git Gateway API) | Stripe, entitlement keys from addendum §8, operator console |
| 6 Forms (expanded) | — | routing rules, private R2 uploads (D21), confirmation emails with the D20 protections |
| 7 Previews | accounts on at least two SSR hosts | per spec |
| **7.5 Integrations** (new; moved after previews 2026-10-26, was 6.5) | — | event and delivery system, Queues with DLQ, five destinations |
| 8 Comments | — | per spec |
| 9 Polish | §13.5 decided 2026-10-19 (pull-request mode here, unless a paying agency asks sooner) | per spec |

## Risks and early spikes
- **S0:** the source-condition dev loop on Windows (Phase 0). Fallback: tsc watch.
- **Astro internals drift.** Mitigation: use only public exports, plus a shim contract test per major.
- **The `@vesper` npm scope may be taken (§13.1).** Packages stay private and unpublished through Phase 1, so a rename then is cheap. On 2026-10-19 no package was published under `@vesper`; Jeremy claims the org.
- **Sample-file licensing.** Only CC0, public-domain or MIT-compatible files, with provenance recorded in the README.

