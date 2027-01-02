# DECISIONS.md

The long form of `CLAUDE.md`. That file states each rule in one sentence; this one records why: what was measured, what was rejected, and what would make us revisit. It isn't loaded automatically. Read the relevant section before relaxing a rule. The two files must never disagree, and the spec's decision table (D1–D23 in `vesper-spec.md` §3) outranks both.

Entries are dated, newest last within each section, and headed `### YYYY-MM-DD: Title`.

---

## Product decisions from the spec

The spec's D1–D17 are recorded in `vesper-spec.md` §3 and aren't repeated here. Addendum 1 asked for one dated entry per new decision.

### 2026-10-17: D18, scheduling is time-correct at build

**Entries carry `publishAt` / `unpublishAt`, and the `vesper:content` helpers filter by them during every build.** So any rebuild at or after the scheduled time produces the right site, on any host, with or without the cloud. The cloud's only job is to trigger a rebuild at the exact time (Durable Object alarms, then a deploy hook or `repository_dispatch`). The rejected alternative, the cloud committing content at the scheduled time, fails silently if the cloud is unreachable at that moment. Commit-now-filter-at-build degrades to "live at the next rebuild." Public repositories can opt into `holdScheduledDrafts` because a future post committed to a public repo is visible early.

### 2026-10-17: D19, report accessibility, never claim compliance, never ship an overlay

**Vesper's checks (studio and build; cloud scans were dropped on 2026-10-26) report problems in plain language, with one sentence on why each matters.** Automated checks find a fraction of real issues, so the UI and docs say manual testing is still needed. Vesper never injects a front-end accessibility widget or overlay: they don't fix underlying problems and often add new ones.

### 2026-10-17: D20, confirmation emails can't become a spam cannon

**A form with confirmation emails requires Turnstile, rate-limits each recipient address, uses a template fixed by the site owner, and by default never echoes the submitter's free-text fields.** Otherwise anyone could use a client's form to send arbitrary text to arbitrary addresses from our sending domain. Only fields marked `safeToEcho` (by default, name fields) can be merged into the template. **Amended 2026-11-15:** confirmations go only through the site's own sending key, with a daily cap per site, instead of requiring Turnstile (below, "Forms send with the site's own Resend key and check spam with its own Akismet key").

### 2026-10-17: D21, uploaded files are private

**Form uploads live in R2 under per-site keys, are never publicly reachable, and are downloaded only through 15-minute signed links from the dashboard.** Retention follows the form's submission retention. Uploads often hold personal documents such as résumés and transcripts. There's no antivirus scanning at launch, which is why the allowed types are a safe list and executables and archives are always rejected.

### 2026-10-17: D22, one event-and-delivery system for integrations

**Forms, comments and publishing all emit events into one queued, retried, logged delivery system.** (Accessibility reports did too, until cloud history was dropped on 2026-10-26.) Each integration is an event, a destination, a field mapping and a delivery log. One system means one place to see failures, and nothing fails silently.

### 2026-10-17: D23, site search is free and static

**The integration builds a Pagefind index at build time into `dist/_vesper/search/`.** Search is plain static files that work on any host (D16), with no service to pay for or run. The cloud adds nothing required for search. A paid "search insights" extra is on the do-not-build list until Jeremy chooses it.

### 2026-10-17: D13 and D15 are confirmed

**Jeremy confirmed both decisions on October 17, 2026, ahead of Phase 4:**
- D13: drafts live in the cloud, and git receives only published changes.
- D15: per-site cloud data lives in a Durable Object per site, using its built-in SQLite.

Phase 1's storage design already assumes D13: a draft records the git blob SHA it was based on, and conflicts are a version comparison.

### 2026-10-19: Jeremy's calls on the open product decisions (spec §13)

**Jeremy took the recommendation on every open item on October 19, 2026. `vesper-spec.md` §13 records each one; the reasons are here.**
- **§13.3, the cloud's license: closed, in a separate private repository.** A closed license can be opened later and an open one can't be closed. It also settles Phase 4's question: `cloud-api` and `cloud-app` never enter this MIT repository, which goes public at launch.
- **§13.4, plans and prices: the addendum's numbers stay placeholders.** Entitlements are built on them, pricing stays per site with the Agency bundle (10 sites, then per site), and the final numbers come in Phase 5 from measured cost.
- **§13.5, pull-request mode: Phase 9,** or sooner only for a paying agency that asks. D13's cloud drafts and review cover most teams.
- **§13.7, a Git Gateway–compatible API: no.** An Astro site on Decap already keeps its content as files, so it switches by installing Vesper. The API would be maintenance for a wedge that's already open.
- **§13.8, self-hosting the cloud: no.** At most an Institution contract term later.
- **§13.9, geocoding: OpenCage, proxied and cached by the cloud,** once its current terms and price are checked before Phase 4. Coordinates are saved into the site's files, which is permanent storage, so the provider's terms must allow keeping results. Rejected: Nominatim's public server (its usage policy forbids autocomplete) and geocoders whose terms limit storing results. **Checked on 2026-10-20, and it passes.** OpenCage's terms let a customer store results permanently, even after cancelling, with OpenStreetMap's attribution (opencagedata.com/terms, /faq). It recommends calling the API from a server. The free trial is for testing only; production starts at $50 a month for 10,000 requests a day (opencagedata.com/pricing). Geocoding isn't in Phase 4's build list, so the plan is bought when a client needs address search.
- **§13.10, machine-suggested alt text: not for now.** It sits close to "AI writing" on the not-adopted list, and D19's posture favours human judgement. Revisit after launch.
- **§13.11, cloud-rendered previews: after launch,** as D17 already says.
- **§13.12, conditional form fields: not adopted.** Forms stay static and routing covers the cases. Show/hide logic would need its own accessibility work (announcing fields that appear) for little gain.
- **§13.13, the scan engine: measure Cloudflare Browser Rendering first** (it fits D7), and set page caps from that cost in Phase 8.5. Withdrawn on 2026-10-26 with cloud scans ("No accessibility history or cloud scans", below).
- **§13.14, custom sending domains: Agency and Institution.** The Site plan sends from Vesper's domain, with reply-to set to the site owner. A sending domain means DNS records (SPF, DKIM) per customer, which is support work.
- **Still Jeremy's to do (§13.1):** claim the `@vesper` org on npmjs.com. On October 19, 2026 no package was published under `@vesper`; whether the scope itself is held couldn't be checked from here. The cloud's domain, vespercms.com, was registered at Cloudflare on 2026-10-20.

### 2026-10-19: GitHub mode gets a free relay, and the site's build checks custom validators

**Jeremy confirmed both on October 19, 2026, ahead of Phase 3.**
- **The cloud runs a free OAuth relay for GitHub mode (spec §6.8), and `templates/oauth-relay` stays for sites that want their own.** The relay turns GitHub mode's setup into minutes instead of deploying a Worker first, and a token exchange costs next to nothing on Workers. It needs the §13.1 domain.
- **In GitHub mode, the site's build is the last check for Markdoc's custom attribute types and `validate` functions.** They're code, so only the dev API can run them (2026-10-17, "The browser checks Markdoc with the manifest"). A save that fails them fails the deploy, and the live site stays as it was.

### 2026-10-26: No accessibility history or cloud scans, and integrations follow previews

**Jeremy's call on October 26, 2026: layer 3 of spec §6.18 (Phase 8.5) is dropped, and Integrations move after Instant previews, as Phase 7.5.**
- **What goes:** build report uploads with `VESPER_BUILD_TOKEN`, history and trends, scheduled rendered scans, CSV and summary exports, and the agency cross-site view. With them go the `a11y.report.ready` event (§7.13), the `a11yScanPages` and `a11yScanFrequency` entitlements, scanned pages as a usage limit, and §13.13's scan engine. The spec lists it under "Considered, not adopted", so it isn't built unless Jeremy asks.
- **What stays:** layers 1 and 2, free and unchanged, and D19: Vesper reports problems and never claims compliance. Contrast and the other visual rules stay unchecked at build, since only a rendered page can answer them (2026-10-18, "The build checks with axe-core in jsdom").
- **The order after Phase 4.5:** 5 Billing and the operator console, 6 Forms, 7 Instant previews and click-to-edit, 7.5 Integrations, 8 Comments, 9 Polish. Comments already came after previews and stay there. Integrations take 7.5 rather than a renumbering, so the numbers still read in build order and the other phases keep theirs.

### 2026-12-10: Vesper goes cloud-first, and D14 is amended

**Jeremy's call on December 10, 2026: Vesper becomes first a hosted, git-backed CMS for Astro. Someone signs up, connects a GitHub repository and edits at the cloud's address; the studio at the site's own `/admin` stays as an option. D14, "the studio always runs from the site itself at `/admin`", is amended to allow it.** Setting a site up today takes environment variables and, in GitHub mode, a GitHub App, a relay Worker and its secret of the site owner's own; he wants it to be easy for clients and others to get going.
- **What it costs, as put to him:** anything that runs the site's own code (custom widgets, function-form `url`s, the real schemas) needs an origin that only that site uses; the site still installs `vespercms` and deploys once so the cloud has its manifest (D9 stands: the cloud never builds a site); and self-serve sign-up waits on Phase 5's billing and tiering.
- **The order he agreed:** the design and its calls (PLAN.md, "Phase 4.6: The hosted studio (design)"), then the hosted studio, then self-serve sign-up and onboarding, then forms' 6b. This puts Phase 4.6 ahead of Phase 5, at his request, as 6a was.
- **D14's dashboard half stands:** `app.{{domain}}` still never hosts the editor. Where the hosted studio lives, and what it runs, are the design's calls 1 and 2.
- **He asked whether a client's own domain can point at the hosted studio.** It can, through Cloudflare for SaaS custom hostnames; which tier gets it is call 5.

### 2026-12-23: A key draws again only the field it's typed in

**The entry's values are in a context of their own (`ValuesContext`), each `Field` reads its own value out of it, and what draws the field is memoized on that value, its problems and its notes. List rows are memoized on what they show.** Jeremy tried the preview on December 23 and found typing "extremely slow".

- **Measured** on vespercms.com's home page (142 list rows), with the preview open, in `astro dev` from source: a key took about 530 ms to show in the field and on the page, and now takes about 40. The first key after a click went from about 310 ms, once the rest was fixed, to about 115.
- **The cause was older than the preview:** every field read one context that changed on every key, so every key drew the whole form. The preview made it worse, because the form also subscribed to the text it was sending, and so was drawn twice.
- **The preview's text goes to the page straight from its store,** and the page reads only the places whose text changed.
- **A row's drag is set up in its handle:** React Aria draws whatever uses `useDrag` again when someone goes from the pointer to the keyboard, which was every row at the first key after each click.

Rejected: sending text to the page only once typing pauses, which would hide the delay on the page and leave it in the field; and React's deferred values, which keep the field quick but still draw the whole form behind it.

### 2026-12-30: The published page stands in while the preview starts

**Pressing Preview in the hosted studio shows the site's published page at once. The running copy's page loads behind it and takes its place, scrolled to where someone had read to.** Jeremy found the start "painfully slow" on December 30, 2026: that day's four starts took 52 to 76 seconds, with nothing to see but a line of text.

- **The published page, not a picture or a saved copy of the last preview:** it's there for every page of every site, costs nothing to keep and is never older than the site. What it lacks, drafts and click to edit, the pane says is coming. A page that isn't published yet says so in the frame.
- **In a second frame, on the preview's own origin.** The cloud passes the site's pages through there, since many hosts' headers refuse a frame, and adds one small script (`preview/published.ts`). The script tells the studio which page a link led to, and scrolls the copy's page when it takes over. Being on one origin, it can do that for a site on any version of Vesper.
- **The copy's page is swapped in once it has loaded,** or two seconds after it says it's ready, whichever is first. Keyboard focus moves with it.
- **The studio only looks while it waits.** Asking to open again each second started a copy that had failed over and over, each time at a cost. It asks once more when the copy is ready, for the way in.
- **In the cloud, Preview is off until someone presses it in this visit.** The browser remembered it, so opening an entry the next day started a copy by itself, which Jeremy had said no to (2026-12-29). Local mode still remembers, since nothing is started there.
- **In the interface (§10.4):** the pane's one line of text, and nothing else new.

Rejected: a picture of the page, which can't be scrolled, read by a screen reader or followed to another page; and typing the drafts' words into the published page, which has no marks to say where they go.

### 2026-12-29: The hosted preview is a running copy of the site (a trial)

**Preview in the hosted studio shows a private copy of the site that Vesper's cloud runs: the site's own `astro dev`, in a container, with the site's drafts in place. The studio frames it on an origin of its own and speaks to it as it does to the page in local mode.** Jeremy agreed to a trial on vespercms.com alone on December 29, 2026, to learn how fast it starts and what it costs. D9 and D17 stand for every other site until he decides from that.

- **Why `astro dev`, not a preview build on the customer's host (spec §6.11, tier 4):** it needs nothing from the client, it's exact, and click-to-edit already works in it. The cost is Vesper's: a container for as long as someone is previewing.
- **One variable says it's for a hosted studio: `VESPER_PREVIEW_STUDIO`, the studio's origin.** The dev server then has no `/admin` and no dev API, since those write files and nobody here signs in to them; it marks text for a frame from any site; and its page listens only to that studio and answers only it.
- **The studio asks, the cloud answers with a state** (`PreviewResponse`: off, starting, ready or failed), once a second while it starts (since 2026-12-30 it asks to open once, and then only looks). A stream would say the same few words sooner by less than a second.
- **The way in is a one-time address** (`enter`), so the frame can be signed in on its own origin without the studio's token ever leaving the studio.
- **A site without previews has no Preview button,** not a disabled one (§6.9).
- **In the interface (§10.4):** the same Preview button and pane as local mode. What it hides behind is the pane's one line of text while the copy starts, and a plain button to start it again once it has stopped.

What the cloud does with it (the container, its isolation and its cost) is in vespercms-cloud's DECISIONS.md.

### 2026-12-22: The preview marks text, not templates

**In `astro dev`, a page drawn for the studio's preview has invisible characters around each of its entries' plain-text fields, which carry the field's number. `vesper:content` puts them there as a template reads the text, and the server turns them into comments (`<!--vesper:3-->…<!--/vesper:3-->`) before the page is sent. A click finds the comments around it and opens that field.** Jeremy asked for click-to-edit ahead of Phase 7 on December 22, 2026; this is its first slice, in local mode.

- **Why not `editable(entry, 'field')`, as spec §6.12 had it:** every template of every site would need it before anything could be clicked. Sanity marks text the same way ("stega"). On vespercms.com's own home page, which was written with no thought of this, 75 pieces of text and 12 pictures could be clicked with no change to it. The helper may still come, for what marks can't reach.
- **Why comments, and not the characters in the page:** Sanity leaves them for the browser to find. Here they'd break the site's own scripts, its copied text and its search, so they're gone before the page is sent. Where a comment can't go (attributes, the title, scripts) they're dropped, and an `<img>` whose alt text held one is named by an attribute.
- **What's marked comes from the schema** (`mark-plan.ts`): text, long text and Markdown fields, with no format or pattern. Dates, choices, addresses, slugs, icons, colours, references and lists of words aren't. Text that looks like an address, a path or a time zone isn't either.
- **As it's read, by a proxy, not once:** Astro keeps what `getStaticPaths` returned from one request to the next, so an entry marked for a preview would show its marks to a plain visit. Entries aren't wrapped at all until the first preview is asked for.
- **A page whose code can't take marked text is drawn again without marks,** and the studio says it can't be clicked. A comparison that goes quietly wrong (`title === 'About'`) isn't caught; that's the main risk, and only in the preview.
- **How a page knows it's for the preview:** `Sec-Fetch-Dest: iframe` from the same site, passed through the async context, since Astro hides a request's headers and query from prerendered pages.
- **Where pages are drawn away from the dev server, the page's middleware opens the store itself (2026-12-30).** Cloudflare's adapter draws in workerd, which the dev server's async context can't reach, so nothing was marked. The middleware asks the same headers there, and entries are wrapped from the start.
- **The marks stop at the last letter, and the page knows it (2026-12-27).** A title's "!" is outside its marks, so Markdown stays Markdown. The page compares texts without those edges (`mark-edges.ts`, shared with the server), and takes them in on the first change, so what's typed replaces the whole text.
- **In a body, a click means the closest paragraph, heading, list item or table row (2026-12-27),** or else the outermost element inside whatever wraps the body. Markdoc draws every body in one `<article>`, which the first version took for a single block: on wcpl.net every click went to the top.
- **The form keeps the editing.** Typing on the page itself would need its own validation, undo and accessibility for every kind of field.

Rejected: reading the page's text and matching it to values, which can't tell two equal titles apart; and marking the whole site in dev all the time, which would change what every developer's page does.

### 2026-12-10: Phase 4.6's calls

**Jeremy answered the hosted studio's six calls on December 10, 2026 (PLAN.md, "Phase 4.6: The hosted studio (design)").**
- **1. Each site's hosted studio is its own origin, on a domain registered only for studios,** apart from vespercms.com, so a site's own code runs there as safely as at its `/admin`. A subdomain of vespercms.com won't do: a site's script could set cookies for the whole of vespercms.com, the dashboard's included. The name needn't be short or say "vesper", since editors follow links to it and paid sites can use their own domain; Jeremy is choosing it. Until then it's a setting.
- **2. The studio there is the cloud's own current build,** with each site's code from `_vesper/studio.js`, so every hosted site has the latest studio.
- **3. A site installs `vespercms` and deploys once** before its hosted studio opens; the dashboard waits and says how. D9 stands.
- **4. A deployed site has no `/admin` at all** (Jeremy's later call the same day, replacing "leads to the hosted studio, with `cloud: { studio: 'here' }`"). The studio runs in `astro dev`, for local editing with no account, and at the hosted studio; nowhere else.
- **5. Custom domains for every paid site,** not only Agency. White-label branding (name, logo, accent) stays the higher tier.
- **6. GitHub mode stays as the free way, in the hosted studio.** With no deployed `/admin`, free sites are edited at the hosted studio too: editors sign in with GitHub through Vesper's own GitHub App, and each publish is their own commit, as in GitHub mode today. The cloud is then the relay, so a free site needs no relay, app or secret of its own; `templates/oauth-relay` retires once the hosted studio serves GitHub mode. Drafts, review, forms and custom domains stay paid. This is a free hosted tier, which costs the cloud the studio's requests and the manifest fetches; its limits are Phase 5's call.

### 2026-12-10: The build has no `/admin`, and the old options warn

**Call 4 as built: `/admin` is injected only by `astro dev`, and a build writes what the hosted studio reads instead (`_vesper/manifest.json`, `routes.json`, `schemas.js` and `studio.js`).** The studio's virtual module is then local mode only, so the dev API is its one back end.
- **`github` and `studio.deploy` stay in the options' type, marked deprecated, and a build that sets either warns once, by name, and does nothing else.** Failing the build would take a site down on its next `npm update` for an option that only ever affected editors; ignoring it silently would leave owners running a relay nobody calls.
- **`cloud` stays, for the site's own pages.** `<Form>` needs the project ID at build; editors don't.
- **The accessibility check, search and the schedule no longer skip `admin/index.html`.** With no studio shell in the build, a page there is the site's own.
- **The end-to-end tests run GitHub mode and the cloud in a stand-in for the hosted studio** (`scripts/hosted-studio.mjs`): `studio.localhost` beside each test site, serving core's page, `@vespercms/admin`'s hosted build and the site's `_vesper/` files, as the cloud does. Chromium maps `studio.localhost` to 127.0.0.1 through a launch argument, and the relay template accepts plain http from `*.localhost`, which browsers keep on this machine.
- **It shipped with the hosted studio, on 2026-12-11.** Jeremy chose to go live without a staging check, since no one edits through Vesper yet, and vespercms.com moved to its hosted studio the same day. The docs moved with it: they describe only what's built and live.

### 2026-11-15: Phase 6a is pulled ahead of Phase 5, for wcpl.net

**Jeremy's call on November 15, 2026: forms are built now, as Phase 6a, ahead of Phase 5 (billing) and while Phase 4.5's last item, the free tier's real-world check, is still open.** wcpl.net (Washington County Public Library) is moving from WordPress to Vesper, and its six Gravity Forms are the one thing it can't launch without. Jeremy chose to build Vesper's own forms rather than a form Worker of the site's own, so the work lands in the product. This breaks CLAUDE.md's phase-order rule on purpose, at his request.
- **6a is Phase 6 without uploads:** `defineForm`, `<Form>`, the cloud endpoint, spam checks, the inbox, notifications, routing with the test panel, confirmation emails with D20's protections, the detail view, and the pause and kill switches. **6b** is file uploads (R2 and signed links, D21). Phase 6 is marked done only once 6b lands, since two of its "Done when" criteria are about uploads. WCPL's forms have no uploads, so 6a alone gates its launch.
- **Webhooks move to Phase 7.5,** where the delivery queue, retries and log they need are built (D22). In 6a a form's actions are emails only.
- **A forms access level.** A site membership can carry forms access, to every form or only some, apart from its content role. A librarian can then handle the Ask a Librarian inbox without being a site admin or editing pages. Site admins have every form.
- **Submissions live in the site's Durable Object,** where spec §7.6 and §8.2 already put them (D15). One library's patron records stay in its own store, deleting a site deletes them, retention sweeps run on that object's alarm, and no customer shares D1's one writer or its 10 GB. The dashboard reads them through a narrow `Dashboard` RPC entrypoint on the API Worker, over a service binding. That revisits the cloud's "no binding between the Workers" for this one interface, recorded in the cloud's DECISIONS.md.

### 2026-11-15: Forms send with the site's own Resend key and check spam with its own Akismet key, and D20 is amended

**Jeremy's call on November 15, 2026, for now: Vesper neither sends a site's form emails nor runs a challenge on its pages. Each site brings its own keys, set in the dashboard and sealed under the cloud's `SECRETS_KEY`: a Resend API key with a From address on a domain verified in that Resend account, and an Akismet API key. Keys are per site, never per account.** Jeremy didn't want to tie the cloud to extra costs of its own, or to run Turnstile on sites that aren't his, before Phase 5 prices any of it. Later the cloud may send and check spam itself, as other options beside these.
- **Sending.** Notifications and confirmations go through the site's Resend key, from its own address and sender name, with reply-to set to the submitter on notifications. Mail then comes from the library's own domain, and the sending reputation at stake is the site's, not `mail.vespercms.com`'s. A site without a key gets no form emails: its submissions still reach the inbox, and the dashboard says why. Sign-in, invite and review emails stay on Vesper's own mailer, which also tells a site's admins, at most once a day, when their key stops working.
- **Spam.** Akismet is a content check on the server (`comment-check`, `comment_type=contact-form`, with the honeypot's name), so a post without JavaScript is checked exactly as one with it, and nothing loads a challenge script on the site's pages. The inbox's Spam and Not spam report back to Akismet, and to do so the cloud keeps what each check sent, the IP address included, with the submission until it's deleted (Jeremy's call, 2026-11-16). Each form can turn it off, since it sends the submission's text, name, email address and IP to Automattic, which a site's privacy notice must say. The honeypot, the origin check and the per-IP limit apply whether or not there's a key.
- **D20, amended.** It required Turnstile for confirmations, against a script sending harmless text with strangers' addresses from Vesper's domain. Akismet judges content and doesn't stop that, so instead: confirmations go only through the site's own key, never Vesper's domain; at most 3 a day to one address and 50 a day per site; never to a submission Akismet called spam, or couldn't check, where the site has a key; the template stays the site owner's, merging only fields safe to echo. A site whose own form is abused then harms only its own domain, and only within those caps.
- **Tier.** Sending from the site's own domain was §13.14's custom sending domain, Agency and Institution only. For now every site has it; which tiers keep it, and whether Vesper sends for sites with no key, is Phase 5's call.
- **The key and its plan are the site's.** Akismet's pricing puts personal sites on its Personal plan (pay what you can) and commercial ones on Pro ($9.95 a month for 500 checks on one site, billed yearly, on 2026-11-15). Each site enters its own key, so each client signs up for its own.
- **Vesper's own mail stays on Cloudflare.** The cloud's account is on Workers Paid, and Jeremy is happy for sign-in, invite and review emails to use Email Service there (spec §7.8). What he didn't want is anything added per site in that account, such as a Turnstile widget or a site's form mail.
- **Rejected for now:** Turnstile, one widget per site made through Cloudflare's API (20 widgets per account on the Free plan, a Cloudflare token for the cloud, and a script on every site's forms); and Email Service for every site's mail (Vesper's domain carrying every client's reputation).

### 2026-11-15: Phase 6a's calls

**Jeremy confirmed the design's other nine calls as recommended on November 15, 2026 (PLAN.md, "Phase 6: Forms (design)"; 2, 3 and 5 are the entry above).**
- **1. A failed post without JavaScript** is answered with a plain page from the cloud: an error summary, then the form drawn again by core's `formHtml` with the person's values and each error linked. Nothing typed is lost, and it's the markup `<Form>` draws.
- **4. Emails are sent in `waitUntil`** once the submission is stored, and a failure is retried on the site object's alarm (after 1, 5 and 30 minutes, then 2 and 12 hours), then marked failed. Queues wait for Phase 7.5, which needs them for every integration.
- **6. Submissions are kept 6 months by default, spam 30 days,** changeable per form. Libraries keep as little about patrons as they can.
- **7. A paused form refuses,** with words, rather than holding submissions nobody sees.
- **8. Safe to echo by default:** fields whose `autocomplete` is a name; any other only with `safeToEcho: true`.
- **9. `<Form>` on a site with no cloud project** warns at build and draws "This form isn't connected yet." in place of its fields.
- **10. In `astro dev`, the dev API takes the post,** checks it with core's `readSubmission`, says which rule would fire and keeps it in `.vesper/forms/`; nothing is sent. Forms stay a cloud feature on a built site.
- **11. The kill switch is a D1 flag set by `forms off|on`;** the per-IP limit is the `ratelimits` binding with an hourly count in D1 beside it.
- **12. Usage is counted, not limited, until Phase 5,** and WCPL is marked comped.

### 2026-11-15: A form is drawn by core's `formHtml`, and read by core's `readSubmission`, everywhere

**`<Form>` at build and the cloud's page after a failed post without JavaScript draw a form with `formHtml`; the cloud, the fake cloud, the dev API and `<Form>`'s script read a post with `readSubmission` and route it with `routeSubmission`.** A page drawn again by the cloud is then the markup the site's page had, and the browser, the dev server and the cloud refuse the same answers in the same words. The checks work from the field models alone, without Zod, since the cloud has only the manifest; refinements are warned about at build.

### 2026-11-15: One body format for posts, form-encoded

**`<Form>`'s script posts the same `application/x-www-form-urlencoded` body a plain form does, with `Accept: application/json`, and the cloud answers it in JSON.** It's a simple request, so there's no CORS preflight, and the endpoint has one parser. The plan's JSON submit would have needed a preflight on every post.

### 2026-12-29: An editor puts a form on a page by choosing it from the site's forms

**A field that names a form is a string in the file and a choice in the studio. `fields.form()` makes one in a schema (a page section, an MDX prop), and `form()` from `vespercms/markdoc` is a ready `{% form name="contact" /%}` tag, which puts Form in the Insert menu. Jeremy asked for a way to insert a form on 2026-12-29, as the first of three steps: this, a form builder, then the inbox in the studio.**
- **The manifest makes it an `enum`,** its options the forms' names with their titles (`resolveWidgets`). The studio's radio buttons and lists, its checks before a save and `vesper agents` then need nothing of their own, and the preview never puts a mark in a form's name. The site's schema stays `z.string()`, since `content.config.ts` can't see the manifest.
- **A form that doesn't exist stops the save,** because `<Form>` stops the build. In Markdoc the tag's `matches` lists the forms, in the manifest only.
- **The tag is one line in `markdoc.config`, not added by the integration.** @astrojs/markdoc reads that file itself, and a tag nobody declared would surprise a site that has a `form` tag already.
- **Not in plain Markdown,** which has no way to hold a component. The Insert menu doesn't offer it there.
- **A site with no forms** gets a text field and a warning, not an empty list nobody can choose from.
- Decided with it (Jeremy, 2026-12-29), for the builder: its forms are saved as files in the site's repository, like other content, and go live with a publish; only site admins build forms at first.

### 2026-12-29: A form made in the studio is a file in the site's repository

**The builder writes `src/forms/<name>.yaml`: a title, the words after sending, the button, the confirmation's question, and a list of questions, each with a name, its words and a kind of answer. Jeremy chose files over the cloud's own store, so a form has drafts, history and a publish like any content, and goes with the site if it leaves.**
- **One more source of `FormManifest`, and nothing after it changes.** `buildManifest` turns each file into the same field models a schema gives, so `<Form>`, its script, the cloud's checks, routing and the inbox don't know which made a form. `fromFile` marks them for the studio.
- **Eleven kinds, not every widget.** A question is one of the things people ask. A schema stays the way to a group, a web address, a length or a pattern.
- **A question's name is settled once and never follows its words again.** Answers, routing rules and the confirmation are stored under it. A new question's name comes from its words when the editor leaves them, or saves.
- **Code wins.** A form in `forms.config.ts` with a file's name is the one drawn, and the build stops with an error that names both. A site whose own collection reads `src/forms` keeps it: `formsFolder` is then absent, and the studio makes no forms there.
- **`site.formsFolder` says the site's Vesper can read them.** The hosted studio is newer than the sites it edits, and a form saved for a Vesper that ignores it would never appear.
- **Rejected: writing `forms.config.ts`.** It's TypeScript a developer wrote, and the studio never edits code. **Rejected: a collection.** A site would have to declare it, and its schema would be Vesper's to change.

### 2026-12-29: Site admins build forms

**In the cloud, only a site's admins have the Forms screen, and core's grants refuse anyone else's change to a form's file, whatever folders they were given.** A form asks the public for personal details, and what's asked is a decision for whoever answers for the site. Jeremy chose admins to start with; a forms access level that builds can follow. The check is in `fileAccess`, so the API, the fake and the studio say the same. On your own computer, whoever has the site has the screen. GitHub mode has none: its sites have no cloud for a form to post to.

### 2026-12-29: The Forms screen

**Forms is a line under Site in the structure pane (and in the Site menu on a phone), then a list and an editor in the panes entries use. Its editor has two tabs, Questions and Details, and a preview beside it. Jeremy approved the design as a clickable page first (2026-12-29).**
- **It saves, drafts and publishes with the entry editor's own words and pieces.** A form is one more thing with a draft, and a second vocabulary for it would be one to learn. A new form waits for its first save by hand, since its file is named from its title.
- **Questions are rows that open in place, one at a time,** as list items do, with the same handle (`widgets/row-drag.tsx`), Alt+↑/↓ and "…". One open question is what the preview marks.
- **The preview is core's `formHtml` in a frame with no scripts,** so it's the site's own markup. It can't have the site's styles without running the site, and says so. It's a picture: its controls take no focus, and a click on a question opens it, which the rows do for the keyboard. Below 72rem it's a third tab.
- **Removing a question people were asked says what happens to its answers.** They stay with their submissions, in the inbox and the export, marked "No longer asked" (`droppedAnswers`). A question never published goes at once. A routing rule about a removed question never fires (`routeSubmission` takes the form), since "is not" and "is empty" would match every submission.
- **A form on a page can't be deleted,** because the site's build would stop. The pages are listed. Pages in the site's code can't be looked through, and the words say so.
- **Notifications, routing and who sees submissions stay in the dashboard,** one link away: they change at once and hold addresses, which don't belong in a repository.
- **Each choice has an icon-only "x" to remove it (an exception to spec §10.4),** named "Remove choice 2". The words beside every choice would be louder than the choices.
- **In `astro dev`, saving a form doesn't wait for the site's config to load again.** The Forms screen's API uses the last model (`SiteModelCache.beforeForms`), since it reads the files itself; loading takes seconds. The studio's page loads again on the way out of Forms, so Insert offers the new form.

### 2026-12-29: Submissions in the studio

**What people send is read and handled in the studio, in the panes its entries use: a form's Submissions tab lists them, and one opens beside the list. Jeremy approved the design as a clickable page first (2026-12-29). The dashboard's inbox stays.**
- **Someone who only handles forms can sign in to the studio, and it's their forms and nothing else.** A librarian who answers one form had to use the dashboard, which is the admins' place. Their sign-in names no role on the site (`Member.role` is `'forms'`), and the API refuses them everything but `/forms`: no pages, drafts, preview or live connection. Losing their last form ends the sign-in, as losing a role does.
- **Submissions is the first of a form's tabs in the cloud,** then Questions and Details. People come to a form daily to read it and rarely to change it. A form that's still a draft opens on its questions, and says submissions come once it's published. Someone who doesn't build forms gets the list with no tabs.
- **A submission takes the preview's place beside the form.** On another tab it's out of sight and the preview is back, and the builder stays mounted throughout, so unsaved questions survive reading one (`PaneSpec.kept`, `forms/store.ts`'s tabs). The leave guard asks only when the form itself would go.
- **New is what the list shows first,** with Handled, Spam and All one menu away, and a search over every answer. An inbox is for what's left to do.
- **Choosing rows puts what can be done with them where Show was,** so the rows don't move under the pointer. Deleting always asks, since nothing can bring a submission back.
- **Reading a list is on the site's record, so the studio reads it only while it shows, and again only when something changed.** The counts, asked for once a minute, hold no answers and aren't recorded.
- **How a submission is told is core's (`forms/inbox.ts`):** its rows, the words for a rule, what a search looks in and the export. The dashboard, the API and the fake use the same, so none of them can leave out a "No longer asked" answer.
- **Who sees what, notifications and the test panel stay in the dashboard,** one link away for admins, as before.

### 2026-12-30: A form that's gone leaves its submissions in reach

**A form the site no longer has is still listed while it holds submissions, marked "deleted", in the studio and the dashboard, and they're read, exported and deleted as ever. This replaces the first version, where a deleted form took its submissions out of the inbox.** They were never deleted, so people's answers were kept with nobody able to read them or clear them out.
- **It's core's `removedForm`:** a form that asks nothing, so every answer shows through `droppedAnswers`. Its title went with its file, so it's named from its name.
- **Only what it left is there.** It has no questions, emails or settings, and once its last submission is deleted it's gone from the list.
- **A site whose manifest has never been read lists none,** or every form would look deleted.
- Rejected: deleting submissions with their form. A form can go by mistake, or for a day while a developer moves it, and a deletion can't be undone.

### 2026-12-29: Questions can depend on an answer, and check one

**A form's question can show only after a certain answer to an earlier one, and can say what an answer must be. Jeremy asked for both (2026-12-29), which reverses spec §13.12's "forms stay static", and approved the design as a clickable page first.** wcpl.net's live forms use both: an interlibrary loan asks a book's title or a journal's, and takes only a card number starting 21991.
- **It's `showWhen`, the condition content fields already have,** read by core's `conditionMet`, so the page, the cloud and the builder agree. It gains `answered`, for a question that waits for any answer at all.
- **A hidden question is never required, sent or kept.** An answer typed before a choice changed isn't one the person meant to send, and the site shouldn't hold it.
- **Without JavaScript every question shows, with a line saying when it applies,** and the cloud drops what doesn't. The page can't change as someone types, and a question left out would be one they couldn't answer.
- **A question waits only for one above it.** The form is read from the top, and nothing can then wait in a circle.
- **Checks are a few named rules (length, digits, a start, a range, dates), never a pattern to type.** An admin can't be asked for a regular expression. Each rule writes its own message, which the admin can replace. A form in code still has `pattern`.
- **The builder's preview can be filled in,** so an admin sees what a visitor would before publishing.

### 2026-12-29: A form's emails are set in the studio

**A form has an Emails tab beside Questions: who's notified, the rules, the confirmation and a preview of each email. It's the fourth tab of a form (an exception to spec §10.4's tabs), approved with the design (2026-12-29).** They were only in the dashboard, where an admin who had just made a form didn't think to look.
- **They stay in the cloud, never in the form's file.** They hold people's addresses, and the repository may be public. So they're saved apart from the form and used at once, which the tab says.
- **A rule can be about any question, with every comparison, and can mark what it catches as spam** (2026-12-30; those only linked to the dashboard at first). What a question can't answer isn't offered: a tick box is only ticked or not, a file only sent or not. "When more than one rule applies" shows once there are two. A rule about a question that's gone is only shown, to be removed.
- **A save names the version it began from,** so two admins, or the studio and the dashboard, can't undo each other's change unseen. The version is the emails' own, so pausing the form or changing its storage meanwhile is no conflict.

### 2026-12-30: What was left in the dashboard has a place in the studio

**"Test the rules…" is under the rules on a form's Emails tab, and "Recent scheduled changes" under the settings in Admin → Scheduled publishing. The dashboard's own pages for a site's settings then go, and their old addresses lead to the studio** (the site settings design Jeremy approved, 2026-12-30).
- **The test tries the rules as they're written now, saved or not,** in the browser, with core's `readSubmission` and `routeSubmission`, which the cloud runs. Finding a mistake before it's saved is the point of a test.
- **It asks only what the rules look at,** and the questions that decide whether one of those is asked. The dashboard asked for every answer, and said that most didn't matter.
- **It's there once there's a rule.** With none, everything goes to the one list of addresses beside it.
- **Recent results are for admins, beside the setting they judge:** whether the way chosen to rebuild the site works. The Scheduled view stays about what's still to come.
- **"Your sites" replaces "Open dashboard" in the user menu.** What's left there is the list of sites, adding one, and a plain setup page for each.

### 2026-12-30: A form is paused, and its storage set, from its menu

**"Pause this form…" and "Storage and spam…" are in the "…" menu of a form's Submissions tab, for site admins, and each is used at once. They were the last of the form tools only the dashboard had, but for testing a submission** (since then the next section; the site settings design Jeremy approved, 2026-12-30).
- **A menu and a small dialog, not a tab or a panel.** They're changed once in a form's life, and a form already has four tabs. Details names them too, since that's where someone looks for a form's settings.
- **Pausing asks first, and starting again doesn't.** Pausing stops people sending something; starting again costs nothing. While a form is paused, a note over the list says so to everyone who handles it, with the way back for an admin.
- **A form Vesper itself has stopped says so** when an admin tries to start it again, since their own switch can't.
- **A new time to keep submissions is for what's sent from then on.** What's already there keeps the day it was given, so nobody loses answers by choosing from a list.
- **The API answers for them apart from the emails (`/storage` and `/pause`),** so a save of one never carries an old copy of the other.

### 2026-12-29: A confirmation can carry a copy of the answers

**A site admin can add the person's answers to a form's confirmation: never, always, or when they tick a box. Jeremy's call (2026-12-29), and it amends D20,** which let a confirmation repeat only fields safe to echo. Patrons expect a copy of what they asked for, and wcpl.net's forms send one today.
- **It starts at never, form by form,** and the setting says why: anyone can type someone else's address, so a copy can carry a stranger's words to them.
- **What still holds:** the site's own key and domain, 3 a day to one address and 50 a day a site, nothing for a submission Akismet called spam or couldn't check, and the message itself still merges only safe fields.
- **A copy carries no working link,** and says it came because someone gave this address. A message a stranger can write is then no use for phishing.
- **Files are named in it, never attached.**

### 2026-12-29: People can send files with a form

**Phase 6b. A question can take pictures, PDFs, Office documents and plain text, up to 10 files of 25 MB and 50 MB in all. They're kept in a private R2 bucket and leave it only through a link that lasts 15 minutes (D21).**
- **What a file is comes from its own bytes (`sniffType`), against a short list.** Its name and the type a browser claims are only claims. HTML, SVG, scripts, programs and archives are on no list. An Office file is a zip whose own contents say it's one.
- **A post is read as it streams (`receiveForm`), and never held whole.** A Worker has 128 MB for everything it's doing. Every limit counts bytes as they come, since `Content-Length` is another claim.
- **Files go with the form's one post, not ahead of it.** It works without JavaScript, and no address takes a file on its own. The cost is that a person whose answers need another look chooses their files again, since a browser never refills a file field. `<Form>`'s script checks names and sizes first, so that's rare.
- **An answer holds the file's ID, name, size and type.** The ID is random and is where it's stored; the name a stranger gave it is only ever text.
- **A link is made for someone who may read the submission, and the asking is recorded.** The link itself asks nobody, so it's short. The export holds the dashboard's own address for each file, which asks who's there: spreadsheets get passed around.
- **A download is always an attachment, with `nosniff` and a sandbox policy,** so nothing in it runs where it's served.
- **No virus check (spec §7.6), and the screen says so** beside every download.
- **Rejected:** attaching files to notifications (the files would sit in inboxes past the submission's time), and upload addresses signed for the browser (they need JavaScript, and a bucket's own credentials in the Worker).

### 2026-11-15: <Form>'s script redraws nothing as a field is left

**Errors are added, and the summary changes, only when the form is sent; a field's error goes as soon as its answer is fixed, while it's typed or chosen.** The first version checked each field on blur. Fixing the last answer and clicking Send moved focus off the field on mousedown, the redraw shifted the page, and the mouseup landed beside the button: the click never happened and nothing was sent (the e2e tests found it, 2026-11-15). A screen reader user meets the same problems from the summary either way.

### 2026-11-15: A post from the cloud's own page goes back to the site's page

**The page the cloud draws after a problem carries the site's page as an absolute `_vesper_page`. A post comes from one of the site's registered origins, or from the cloud's own with a page on one of them (core's `pageOrigin`); anything else goes back to the site's production address.** That page posts from the cloud's origin, which the origin check would otherwise refuse, and `sentAddress` must never send a browser to another site.

## Process

### 2026-10-17: The repo starts private and goes public at launch

**The GitHub repository is private until launch, then made public.** The open-source packages are MIT from the first commit, so nothing committed may be unfit for publication: no client content, no secrets, no unlicensed media.

### 2026-10-17: Only Jeremy's own sites go into the committed test corpus

**The serializer round-trip corpus commits files from jazzy-astro5, thosegeeks-astro and cookingnerdy-astro only. Client sites (domsys, washcofair, vhcc-catalog) run from a local private path (`VESPER_PRIVATE_CORPUS`) that CI never sees.** Client content can't go into a repo that will be public. The three own sites give about 120 files, well over the 30 that Phase 1 requires. Synthetic fixtures cover what the real corpus lacks: JSON content, YAML anchors, BOM, TOML, MDX import lines, mixed line endings.

### 2026-10-17: Sample media must be redistributable

**Every committed photo, PDF or sample upload is CC0, public domain or MIT-compatible, with its source and license recorded next to it.** The repo is MIT and will be public. Hygiene samples (a HEIC with GPS data, an EXIF-rotated JPEG) come from openly licensed test sets, and each download is approved first.

### 2026-10-25: The repositories live in the vespercms organization

**Jeremy chose on 2026-10-25 to call the project vespercms in every URL. This repository moved from `jeremybise/vesper` to `vespercms/vespercms`, and the cloud's from `jeremybise/vesper-cloud` to `vespercms/vespercms-cloud`, in the organization that already owns the VesperCMS GitHub App.** GitHub redirects the old names, so links and clones keep working, and dated entries here and in PLAN.md keep the names they had at the time.
- `vesper-github-test` stays on Jeremy's own account: it stands in for a customer's repository, and customers aren't in the organization.
- What moved with it: the cloud's submodule URL, its CI checkouts and its README (vespercms-cloud f4fcbd4), and both local remotes. The submodule's folder stays `vesper/`, and the local checkouts keep their folders.
- What the move broke until it's reconnected by hand: the cloud's CI token (`VESPER_READ_TOKEN`, scoped to the old owner), the VesperCMS app's access to this repository (installed on Jeremy's account, not the organization), and Cloudflare Pages' access for vespercms.com.
- The npm scope is still `@vesper`, and unclaimed. Whether it becomes `@vespercms` too is open (spec §13.1).

### 2026-10-27: CI skips prose, and the Windows tests run weekly

**Jeremy chose on 2026-10-27, with the organization's free minutes nearly spent for October: CI doesn't run for a push or pull request whose every changed file is prose (the Markdown files at the root, and the READMEs of `packages/*`, `apps/*` and `templates/*`), and the Windows unit tests moved out of CI into `.github/workflows/windows.yml`, which runs on Mondays and by hand.** By 27 October the month had used 970 Linux and 530 Windows minutes of the free plan's 2,000. A full run had grown to about 27 Linux minutes plus a Windows job of 16 to 18, which count double, so the Windows job was about half of every run. This extends the content skip ("CI skips pushes that only change the site's content").
- Prose: 25 of October's 79 pushes to `main` changed only those files, including the notes that record a green run, and each ran everything. Nothing builds, lints or formats them. Markdown elsewhere still runs CI, since the playground's and the corpus's `.md` files are test data.
- Windows: `npm test` already runs on Windows on Jeremy's machine, so the job on every push mostly repeated it. What's given up: a Windows-only break can sit on `main` until the next Monday, or until someone runs `gh workflow run windows.yml`. A phase isn't done until that run has passed (CLAUDE.md, "Definition of done for a phase").
- Rejected for now: making the repository public early (Actions is free for public repositories, but going public is the launch's call), a self-hosted runner on Jeremy's PC (its e2e would compete with local runs for ports 4400–4410), and paying for minutes past the allowance, about $0.33 a full run.

## Packages and tooling

### 2026-10-17: Workspace packages resolve to source through a custom export condition

**Every package's `exports` lists `"@vesper/source": "./src/index.ts"` first. Node gets the condition from `.npmrc` (`node-options=--conditions=@vesper/source`), Vite and Vitest from `scripts/vite-source-conditions.mjs`, and TypeScript from `customConditions`.** Nothing in the dev loop reads `dist/`, so it can never be stale. Taproot's `pre*` build hooks exist because of exactly that staleness.

Node 22.18+ strips types from `.ts` files whose real path is outside `node_modules`. Workspace symlinks resolve to `packages/*/src`, so this works without a build step. Astro loads `astro.config.mjs` with a plain Node `import()` first, so a site config in this workspace can import `vespercms` from source. `scripts/source-condition.test.mjs` keeps this proven.

What it costs:
- Only erasable TypeScript syntax (`erasableSyntaxOnly`).
- Relative imports use `.ts` (`rewriteRelativeImportExtensions` emits `.js`).
- Tools must run through `npm run`, because a bare `npx` outside npm scripts doesn't see `.npmrc`'s node-options.

`scripts/check-dist.mjs` covers the published path by importing every entry point with `NODE_OPTIONS` cleared.

The Vite side is a plugin using `configEnvironment`, not plain `resolve.conditions`:
- Astro loads `content.config.ts` in its own Vite environments (`astro` for dev and sync, `prerender` for builds), which top-level and `ssr` settings never reach.
- Vesper's isolated config loader also adds the Node process's own custom `--conditions` to each of its environments. A real site has none, so nothing changes there.

Found when CI's test job, which doesn't build first, failed to resolve `vespercms/fields`. Locally a `dist/` left over from earlier builds had hidden it, so the loop is now verified with every `dist/` deleted.

Rejected:
- `tsc --watch` beside dev: a second process, and still racy.
- Shipping TypeScript source to npm, as Taproot's Astro packages do: Node refuses to strip types under `node_modules`, and Astro imports integrations through Node.

### 2026-10-17: TypeScript 6.0, not 7

**Pin `typescript` to 6.0.3.** TypeScript 7.0 is out, but typescript-eslint 8.71 supports `>=4.8.4 <6.1.0`, and `@astrojs/check` supports `^5 || ^6`. Revisit when both support 7.

### 2026-10-17: ESLint 9, with the package boundaries as lint rules

**Use ESLint 9.39 with typescript-eslint `strictTypeChecked`, not ESLint 10.** `eslint-plugin-jsx-a11y` 6.10 (needed from Phase 2 for the React packages) supports ESLint up to 9 only. The boundaries in spec §5 and §12 are enforced as lint rules: no Node, framework, Zod or other Vesper package imports in core; Zod only from `astro/zod` in `vespercms`. Patterns use `regex` rather than gitignore-style globs, because a glob like `vite` would also match a relative `./vite` path. `scripts/eslint-boundaries.test.mjs` proves each rule fires: a typo in a rule name or glob would otherwise disable the guard silently.

### 2026-10-17: Prettier formats code, never prose or content

**`.prettierignore` excludes every `.md`, `.mdx` and `.mdoc` file, the content and fixture folders, and the redirects file.** Content files are test data, and the serializer's job is to preserve their exact bytes, so formatting them would destroy the evidence. Prose (spec, CLAUDE.md, READMEs) keeps its authored formatting, because Prettier re-pads every table and makes doc diffs unreadable.

### 2026-10-17: `@vespercms/core` builds without `@types/node`

**Core's tsconfig sets `lib: ["ES2023", "DOM"]` and `types: []`.** `DOM` provides the platform APIs shared by browsers, Workers and Node (`TextDecoder`, `crypto.subtle`, `URL`). With no Node types, any use of `process`, `Buffer` or `node:*` fails typecheck, which enforces spec §12's "runs in Node, Workers and the browser" before review has to. The build uses `tsconfig.build.json` (no Node types, tests excluded). The package's `tsconfig.json` covers tests too and adds Node types, since tests read fixtures from disk; editors, ESLint and `npm run typecheck` use it.

### 2026-10-17: End-to-end tests use a deliberately dumb static server

**`scripts/static-server.mjs` is a dependency-free `node:http` server, and it's the only host the e2e suite uses.** It mimics Apache with no `.htaccess`, S3 website hosting and `python -m http.server`:
- `/x/` serves `x/index.html`;
- `/x` 301s to `/x/` only when `x` is a folder with an index;
- every other path is a 404, served with the site's own `404.html`;
- there are no rewrites, no SPA fallback, no clean-URL guessing, and no headers beyond Content-Type and Content-Length.

`serve` and `sirv` were rejected because their clean-URL and single-page-app modes would hide exactly the bugs D16 forbids. The same server becomes the spec §6.16 test-matrix host: later phases add `/admin` deep links, redirects, forms and search to the suite. The e2e run also blocks every request that isn't to the local site, so a page that only renders correctly with network access fails the test.

### 2026-10-18: The studio e2e tests run in one worker, and fail loudly when the studio reloads

**The `studio` Playwright project sets `workers: 1` as well as `fullyParallel: false`. `markdoc.spec.ts` fails a test whose page reloaded after it opened the guide, with "The studio reloaded mid-test".** Every studio test shares one copy of the playground (`e2e/.studio-site`) and one `astro dev`. `fullyParallel: false` only keeps a file's own tests in order. `studio.spec.ts` and `markdoc.spec.ts` still ran side by side in two workers, and `--repeat-each 6` ran its six copies in six workers, each one appending "Last line." to the same guide and restoring it. The YouTube test failed 6 of 6 that way. With one worker it passes 10 of 10.

The other cause came from outside the tests. `astro dev` serves the studio from `packages/*/src`, so an edit there during a run makes Vite reload `/admin`, which throws the editor's unsaved edits away. In the one full-run failure captured, another session had edited `BodyEditor.tsx` 30 ms before the reload. The test then failed on whatever it checked next, a save that never landed or a block no longer selected, so the new check names the real cause instead.

Longer timeouts were rejected because slowness wasn't the cause. With nothing edited during the run, the full suite passed ten times in a row before this change. The YouTube test also passed 5 of 5 with Chromium's CPU slowed sixfold, as long as it ran in one worker.

### 2026-10-18: Builds started from Vitest drop Vitest's environment

**The image integration tests run `astro build` without `NODE_ENV`, `DEV`, `PROD`, `MODE`, `SSR`, `BASE_URL`, `TEST` and `VITEST*` in the child's environment.** Vitest sets them, and Astro 6 read them as a development build: its `<Image>` wrote the dev-only `data-image-component` into the fixture's HTML. Without them the build is the one a site runs.

### 2026-10-19: The studio test server stays attached under an AI agent

**`scripts/studio-site.mjs` starts `astro dev` with `--ignore-lock`.** Astro 7 detects an AI agent (through `am-i-vibing`) and, on macOS and Linux, starts `astro dev` in the background and returns at once. Playwright then reads its web server as having exited, and the detached server keeps port 4401. `--ignore-lock` is Astro's documented way to run a one-off foreground server; it's the same server for a person in a terminal, where nothing backgrounds. Windows never backgrounds (Astro skips it there), which is why it didn't show before.

### 2026-10-17: axe gates on WCAG 2.1 A/AA and reports 2.2

**Every built page must have zero axe violations for `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa`. `wcag22aa` findings are attached to the test as annotations but don't fail it.** D11 makes 2.1 AA the floor and 2.2 AA a goal "where it's cheap." Pages that are deliberately broken test fixtures are listed, with the reason, in `AXE_EXCLUDED` in `e2e/static-site.spec.ts`. They still have to load.

### 2026-10-28: Vesper publishes as `vespercms` and `@vespercms/*`, with prereleases under `next`

**Sites install the integration as `vespercms` (`npx astro add vespercms`), and its subpaths are `vespercms/fields`, `vespercms/config`, `vespercms/components` and so on. Core and the studio are `@vespercms/core` and `@vespercms/admin`; the kit (`@vespercms/ui`, bundled into the studio) and the two apps are private. Jeremy registered the `vespercms` npm org and chose the names (2026-10-28).** Entries above this one were written with the old names (`@vesper/core`, `@vesper/astro`); read them as these.
- One unscoped name for what sites install: it's what `astro add`, the docs and a package.json show. The org holds the rest. The unscoped name isn't the org's, so the first publish is what claims it.
- The source condition keeps its name, `@vesper/source`. It's internal, and the repositories that run Vesper from source (`vesper-cloud`, thosegeeks.com) set it in their `.npmrc`; renaming it would break them for no reader's gain.
- **Prereleases before Phase 9 (Jeremy, 2026-10-28):** changesets' prerelease mode with the `next` tag, from `0.1.0-next.0`. Porting thosegeeks.com showed what the submodule costs every site before then: workspaces, the source condition, a read-only token in CI, and no host-side git builds, which can't read a private submodule. This reverses the 2026-10-21 call against prereleases for `vesper-cloud` ("The cloud"), whose reasons were the unclaimed org and a release per studio change; the cloud can keep its submodule.
- **The Release workflow runs by hand from `main`** (`release.yml`): typecheck, unit tests, `check:dist`, then `changeset publish`, which publishes the versions npm doesn't have. Versions are made locally with `npm run changeset -- version` and committed, so a release is always a reviewed commit. Rejected: changesets' own Action (a third-party Action with write access, opening version PRs) and publishing on every push to `main`.
- **npm's trusted publishing (OIDC), no stored token**, as `.changeset/README.md` planned. npm can't trust a package that doesn't exist yet, so the first publish of each takes an `NPM_TOKEN` secret, deleted once each package has its trusted publisher. No `--provenance` while the repository is private: npm makes attestations only for public ones.
- Before the first publish, the three packages were packed and installed into a fresh Astro 7.4 site outside the repository. It built, its studio ran in `astro dev`, and a move in the list wrote its file. That found the crop step's second Sharp ("The crop step loads the sharp Astro loads", Images) and test snapshots and helpers shipped in `src/`, now left out by `files`.

## Studio

### 2026-10-17: The UI kit is built on React Aria Components (spec §13.2)

**`packages/ui` wraps React Aria Components (Apache-2.0), not Radix.**
- The kit (spec §10.5) needs primitives Radix doesn't have:
  - a combobox (reference and tag pickers);
  - a tree (the WAI-ARIA tree with type-ahead, §6.15.2);
  - a keyboard-navigable table;
  - time-zone-aware date and time fields (scheduling, D18);
  - drag and drop with keyboard alternatives.
- With Radix, Vesper would hand-build exactly the hardest accessibility pieces.
- Little Taproot reuse is lost: Taproot only imports Radix Dialog and Tabs.
- The cost is a larger bundle and a more verbose API. Both are acceptable in a studio that loads only at `/admin`. It's styled with Tailwind 4 through React Aria's data attributes and our own tokens, never a kit's default look (D12).

### 2026-10-17: The body editor splices changed blocks into the original text

**Bodies are parsed with the parser the site renders with: remark/micromark (GFM) for `.md`, plus the MDX extensions for `.mdx`, and Markdoc's parser for `.mdoc`. Each top-level block keeps its source range.**
- Tiptap 3 edits the document, and every block remembers the content it was loaded with.
- On save, unchanged blocks copy their original bytes, and the whitespace between two untouched neighbors is kept too.
- Only changed or new blocks are serialized, in one house style.
- Blocks the writing view can't represent faithfully (undeclared JSX, raw HTML, front-loaded imports, tables) are protected source blocks, edited as raw text. Since Phase 2.5, Markdoc tags and declared MDX components are blocks of their own (see "Markdoc tags and declared MDX components are nested blocks").

Rejected:
- Tiptap's Markdown serializer for the whole body: it normalizes list markers, emphasis, escaping and wrapping, which spec §6.5 forbids.
- Source-only editing: it fails the non-technical editors Vesper is for.

This is the same rule §6.5.1 already sets for Markdoc tags, so `.md`, `.mdx` and `.mdoc` share one mechanism. The cost: an edit inside a long list re-serializes that whole list. It can be made finer later.

### 2026-10-17: Map tiles come from MapLibre with OpenFreeMap by default (spec §13.9, tiles only)

**`fields.geo` renders its map with MapLibre GL JS (BSD-3-Clause). The default style is OpenFreeMap: free, no API key, OpenStreetMap data. A `vesper.config.ts` option points it at MapTiler, Stadia or self-hosted tiles instead.**
- OpenStreetMap's own tile servers forbid this use, and keyed providers don't suit free GitHub-mode sites.
- The map loads lazily, only when a geo field is on screen.
- The lat/lng number inputs stay the real controls, so a failed or blocked map never stops editing (§6.3.2).
- OpenStreetMap attribution is shown.
- OpenFreeMap is a community service without an SLA, which is why the style can be overridden.

Geocoding (cloud address search) is still open. It is decided before Phase 4.

### 2026-10-17: `/admin` is built by the site's Vite from a precompiled studio

**`@vespercms/admin` ships compiled JavaScript and CSS. The integration injects one prerendered `/admin` page whose client script the site's own Vite bundles, together with the site's custom widgets (through a virtual module) and the manifest.**
- Custom widgets are the site's own components (spec §6.3.3), so only the site's build can bundle them.
- A studio compiled per site from TypeScript and Tailwind would be slow and fragile, so the heavy part ships ready-made.
- The site needs no `@astrojs/react` and no Tailwind, and Astro's `base` and `studio.deploy: false` keep working.

A site on React 18 can't run the studio: it resolves the site's React. Jeremy chose on 2026-10-19 to require React 19 rather than ship the studio its own copy (see "The studio needs React 19").

### 2026-10-17: MDX components need a declared schema (spec §13.6)

**An MDX component gets an editable block only when `vesper.config.ts` declares it with a Zod props schema. Undeclared components stay protected source chips.** Guessing props from TypeScript types is brittle. A wrong guess would show the wrong controls and could drop data on save.

### 2026-10-17: The studio's content operations live in core, over the storage adapter

**`ContentService` (`@vespercms/core`) lists, reads, creates, saves and deletes entries over any `StorageAdapter`, exactly as Astro's `glob()` and `file()` loaders see them.** Local mode runs it in the dev server. GitHub mode (Phase 3) can run the same code in the browser over the GitHub adapter, so entry IDs, conflict checks and file fidelity can't differ between modes. Validation is injected (`Validator`), because only the site's own Zod schemas can validate, and they live wherever the site's config was loaded.

### 2026-10-17: The local dev API answers only the studio, on this machine

**The middleware at `<base>_vesper/api/` refuses a request unless:**
- its Host is localhost, `127.0.0.1` or `::1` (this also defeats DNS rebinding);
- `Sec-Fetch-Site`, when present, is `same-origin` or `none`, and any `Origin` matches the Host;
- it carries `X-Vesper: 1`, which forces a CORS preflight on any cross-origin attempt.

Why all three: Vite's default CORS policy allows every localhost origin, so another dev server open in the same browser (a different port on localhost is same-site) could otherwise read and write this site's files. The one exception to the header rule is `GET /file`, because `<img src>` can't send headers. It serves media types only (images, PDF, video), never escapes the site root, and still refuses cross-site requests.

### 2026-10-17: Save errors are plain language; the schema author's own messages win

**`issuesFromZod` rewrites Zod's built-in messages ("Invalid input: expected string, received undefined" becomes "This is required.") and keeps any message the schema's author wrote, such as a `.refine()` message.** It reads issues structurally, so core still never imports Zod. Saves validate with `reportInput: true` so a missing value can be told from a wrong one.

### 2026-10-17: Local mode saves when you press Save

**In local mode the editor writes to disk only on Save (or Ctrl/⌘+S). It shows "Unsaved changes" in the top bar, asks before you leave with unsaved changes, and warns on reload.** Autosave to disk would write half-finished values that the schema rejects, and every write makes Astro reload the site. Autosave belongs to cloud drafts (Phase 4), where a draft isn't the published file.

### 2026-10-17: The studio page ignores Astro's reload after content changes

**After any content file changes, Astro tells every open page to reload. The studio page skips that one reload (a `full-reload` with path `*`, or with no path at all, which is what a Markdoc entry's change sends, and no `triggeredBy`) through Vite's `vite:beforeFullReload` hook, because the studio made the change and reloading would throw away its state.** Code changes and manifest changes still reload it. This relies on Vite's client reading the payload after its listeners run (true in Vite 5 to 8). If that ever changes, the studio simply reloads after a save, as it did before. A file changed by someone else while it's open is caught at save time as a conflict.

### 2026-10-17: Times are entered in the site's time zone and written with that day's offset

**`vesper.config.ts` takes a `timeZone` (an IANA name, checked when the config loads). Date-time fields show and accept wall time in that zone, name the zone in text ("Times are in Eastern Time, the site's time zone."), and fall back to the editor's own zone, saying so, when none is set.** A value carries the offset the editor meant: the studio sends `{ "$date": "2026-11-07T10:00:00-05:00" }`, core keeps the offset as a hidden property on the Date, and the YAML writer uses it in place of the old value's offset. So a time moved across a DST change is written `-05:00`, not October's `-04:00`. A file that stores UTC (`Z`) keeps UTC. Plain `Intl`, no time zone library.

Since 2026-10-26 the conversions live in core (`schedule/time.ts`), for Phase 4.5's status words, the build and the cloud. Moving them, the DST tests found that a time the clocks skip moved back by the gap, not forward: 2:30 AM on 14 March 2027 was saved as 1:30 AM EST. It moves forward now, to 3:30 AM EDT, as the clocks do, and a repeated time takes the first in zones east of Greenwich too, where it had taken the second. Each is read against the zone's offsets a day either side of the time.

### 2026-12-29: A long list draws only the rows in view

In the list beside the editor, a collection of more than 60 entries is drawn by React Aria's `Virtualizer`: only the rows in view are in the page. Drawing wcpl.net's 346 events took about a second on a processor slowed four times, on opening the list and again for a key in its search box.

- **Everything still reaches every row:** arrows, Home, End, Page Down and type-ahead work on the whole list, and each row says its place in it ("294 of 346"). The browser's own Find sees only the rows drawn; the list's search box covers the rest.
- **By the collection's size, not what a search leaves,** so the rows aren't remounted as a search narrows them.
- **An ordered list (`orderBy`) still draws every row.** Dragging needs its neighbours, and lists put in order by hand are short.
- **A list opens where it was left.** The virtualizer has no height until its first layout, so the list holds one open for it, and a pane's heading takes focus without scrolling (it's always in view), which had undone the scroll.
- **Left:** the table shown when the window is too narrow for panes, and the page outline, still draw every row.

### 2026-12-27: Pictures in the text show in the writing view

**A picture in the body is drawn from its file, through `resolveMediaPath` and `useFileUrl` as an image field's is; one that can't be shown is a chip with its alt text or file name.** The body stores a path relative to the entry, and the writing view had given that to the browser as an address, so no picture in any body loaded, and one with no alt text was invisible: an editor could type around it, or delete it, without knowing. wcpl.net has 23 bodies with one. What's saved is unchanged. A picture alone on its line is a paragraph too: Tiptap reads it as a bare picture, which the writing view had kept as source.

### 2026-10-17: The body editor loads on first use

**Tiptap, its Markdown support and the body editor load as a separate chunk the first time an entry with a body (or a Markdown field) is opened, behind a short "Loading the body editor…" status.** They were over half of the `/admin` script: the first load went from 1,818 KB to 843 KB minified. The home screen, lists and data-only entries never need them.

Amended in Phase 2.5: body checks (Markdoc, micromark and the validation around them) and `vesper.config.ts` (with the Zod it brings for MDX props schemas) load the same way, on first use. Imported eagerly, they took the first load to 1,480 KB. Now it is 846 KB, with the checks in a 513 KB chunk and `vesper.config` in an 85 KB one. The entry editor imports the checks the first time a body needs validating; `virtual:vesper/widgets` imports `vesper.config.ts` the first time a custom widget renders or an MDX body needs its components' props schemas.

### 2026-10-17: The geo field's map loads only when asked for

**Latitude and longitude are two always-visible number fields, the real controls (spec §6.3.2). "Show on a map" loads MapLibre and OpenFreeMap tiles on demand.** The map is about 1 MB of code and fetches tiles from the internet, so it shouldn't load for every location entry, and the studio works offline without it. The pin is a real button: arrow keys move it (Shift for ten times as far) and each move is announced. MapLibre's worker is passed in with `setWorkerUrl` and a Vite `?url` import, so it works in dev and in a site's build.

### 2026-10-17: References keep their stored shape, and lists of them keep their order

**A reference field stores an entry ID, and a value already stored as `{ collection, id }` keeps that shape. A list of references is an ordered list with Move up, Move down and Remove buttons and a search box to add more,** because order usually matters (related posts) and must not depend on drag-and-drop. An entry is never offered as a reference to itself.

### 2026-10-17: The integration compiles custom widgets as React, and nothing else

**Astro sites default to `"jsx": "preserve"`, and a site needn't have `@astrojs/react`. So a `pre` Vite plugin compiles the files `vesper.config.ts` imports lazily as widgets, and any JSX files those import in turn, with React's automatic runtime (Oxc on Vite 8, esbuild on Vite 7).** No other file in the site is touched, so sites using Preact, Solid or Astro's own JSX are unaffected. `WidgetProps` lives in `@vespercms/core` (it has no React in it), re-exported from `vespercms/config` for sites and from `@vespercms/admin`. A widget that throws or fails to load falls back to the built-in control for its field, with a one-line note.

### 2026-10-17: "Edit this page" separates entries a page shows from ones it lists

**In `astro dev`, `vesper:content` notes each entry a page reads, into a per-request store opened by a dev-only middleware (`AsyncLocalStorage`), and the middleware appends the list to the page as JSON for the toolbar app.** `render()` and `getEntry()` mark an entry as shown; `getCollection()` and `getEntries()` mark it as listed, because `getStaticPaths` calls `getCollection()` for every page of a route. The toolbar app shows the shown entries first and the listed ones behind a disclosure. Builds don't include the middleware or the toolbar app, and `vesper:content` is a plain `export * from 'astro:content'` there.

### 2026-10-17: The writing view owns only blocks it can round-trip

**A body block is editable in the writing view only if every node in it is one the editor writes back faithfully (paragraphs, headings, lists, quotes, code, rules, emphasis, strong, code spans, links, images, strikethrough), and parsing what the editor would save gives the same document again. Everything else is a protected source block, named in words ("Component, kept as written") and edited as raw text (in a small dialog since Phase 2.5, or in the source view).** That covers tables, footnotes, reference-style links, task items, links or images with titles, HTML, undeclared JSX, expressions and imports. Markdoc tags and declared MDX components have been blocks since Phase 2.5, and inline tags, variables and annotations are chips inside writable blocks. Each writable block's editor node remembers its block index (not copied when a block is split). On save, a node whose JSON is unchanged copies its original bytes, and `assembleBody` keeps the spacing around untouched neighbours, so typing in one paragraph changes only that paragraph's lines. Tiptap 3 with `@tiptap/markdown` (as in Taproot), StarterKit minus underline (no Markdown for it) and the trailing empty line.

### 2026-10-17: The body editor's keyboard and toolbar

**The formatting toolbar is one Tab stop (React Aria's toolbar pattern) with words, not icons (spec §10.4): Bold, Italic, Heading, Subheading, Bullets, Numbers, Quote, Code, Link, Image. (Since 2026-10-27, Heading and Subheading are one Text style menu: "Headings are one Text style menu, from where the collection's headings start".) Escape moves focus from the text to the toolbar, so leaving the editor never depends on Tab, which indents list items.** Images inserted into the body go through the same picker and hygiene as image fields, and need alt text (or "decorative") before they're inserted.

### 2026-10-17: Upload hygiene strips metadata losslessly unless the pixels must change

**JPEG, PNG and WebP uploads lose their EXIF, XMP, IPTC, text and comment data by dropping those segments or chunks, so the image data is byte-for-byte the original. They're re-encoded through a canvas only when the pixels must change: a photo whose EXIF orientation isn't upright, or one larger than `maxUploadEdge` (3000px by default).** Re-encoding drops all metadata too. Colour profiles (JPEG APP2) are kept. SVG is sanitized with DOMPurify's SVG profile, plus `foreignObject`, `set` or `animate` that rewrite links or handlers, and `javascript:`/`data:` links. Files are typed by their bytes, not their names. Duplicates are found by content hash against the site's files (the git blob SHA since Phase 3, see "Duplicate uploads are found by git blob SHA"), and the editor chooses between reusing the existing file and uploading a copy. Over 5 MB asks first; over 20 MB is refused (the dev API enforces the hard limit too).

### 2026-10-17: HEIC converts only where the browser can decode it, for now

**HEIC photos are converted to JPEG when the browser can decode them (Safari). Elsewhere the studio says plainly to export a JPEG first or to use Safari.** The browser libraries that decode HEIC everywhere (libheif-js, heic-to) are LGPL-3.0. Whether that suits the studio bundle was Jeremy's call, raised at the end of Phase 2. **He kept this for launch on 2026-10-19.** An LGPL library inside an MIT bundle would draw questions from the legal reviews of the colleges and public bodies Vesper sells to. If editors ask for it, `heic-to` loads as a separate, unmodified chunk on the first HEIC upload, with its licence notice.

### 2026-10-17: Images go beside their siblings; other files go to `public/files`

**A new image goes into the folder of the image it replaces, else `<srcDir>/assets/<collection>/`, and the entry stores a path relative to its own file, so Astro's `image()` processes it. A file field (PDFs and so on) uploads to `public/files/` and stores `/files/name.pdf`,** because a file to link to must be served as is, and files under `src/assets` aren't. The media service lists `<srcDir>/assets` and `public`, and computes "Used on" by looking in every entry's file for each of the ways Astro resolves a path to that file.

### 2026-10-17: Secondary fields go to Details by rule, and authors can override

**The editor puts slugs, dates, tags, ordering, SEO and scheduling fields in the Details section (spec §10.3). Everything else stays in the main column, in schema order.** A field's `placement` overrides the rule, set either with `.meta({ placement: 'details' })` or in `vesper.config.ts` as `collections.blog.placement: { summary: 'details' }`.

### 2026-10-17: In this workspace, the integration compiles the studio's CSS from source

**When `@vespercms/admin/studio.css` resolves to `src/` (the `@vesper/source` condition), the integration adds `@tailwindcss/vite` to the site's Vite. Installed from npm, it resolves to the precompiled `dist/studio.css` and Tailwind never loads.** So the playground stays a zero-config site, and the dev loop still never builds `dist/`. `@tailwindcss/vite` is a devDependency of `vespercms` for this reason only.

### 2026-10-17: Markdoc tags and declared MDX components are nested blocks

**A Markdoc tag or MDX element laid out as an opening line, content and a closing line is a container: its opening, its closing and its children are separate parts of the block. A tag without content, or with content on its opening's line, is one piece (a card). Inline tags, variables, annotations, inline JSX and expressions are chips inside Markdown blocks.** A save re-writes a container's opening only when its attributes change, splices its children block by block with the same spacing rules as the body, and never re-writes its closing. Unknown Markdoc tags and undeclared components stay protected source blocks (§13.6, decided: MDX needs a declared schema).
- Markdoc records only line ranges, so offsets come from lines, and every chip found by Markdoc's own `parseTags` (with code spans blanked) must match the tree's count of inline tags and variables. When they disagree, the block is kept as written.
- Containers get one editor node type each, made from the manifest, and their content expression comes from Markdoc's `children`: only allowed node types fit inside, including on paste. Protected blocks always fit.
- Indented content (JSX children, Markdoc with `allowIndentation`) keeps its indentation: new and changed children are indented like the original's first child.

Rejected: one generic container node type with the allowed children checked by a plugin. It can't stop a paste, and an insert would "fit" by splitting the frame.

### 2026-12-29: A new frame starts with what its tag allows

**A new container starts with an empty line only where its tag takes text. One whose `children` is only `tag` starts with its part, found by name: `columns` with two `column`s, `accordion` with one `accordion-item`. Others start with the first block they allow, such as a list. Where nothing is known to fit, the tag is inserted empty, as a card.** Every new block used to start with an empty paragraph, and ProseMirror throws on content its schema doesn't allow, so wcpl.net's Columns and Accordion couldn't be inserted at all.
- A part is the container's name without its "s", or that name followed by `-`, `_` or a capital. Markdoc's `children` can only say "tag", never which one.
- A container with nothing to set opens its first part's settings when that has any, since an accordion section's title is required.
- An empty tag that takes no text is also a card when a body with one is opened: its frame would hold nothing it may hold.

Rejected: allowing an empty line in every frame (text typed there would be saved where the site doesn't expect it), and a new setting naming a tag's parts (every site would need it before Insert worked).

### 2026-12-29: One failure never blanks the studio

**Each pane, the previews, the body's writing view and the studio as a whole have an error boundary (`app/Boundary.tsx`): what failed says so and offers to open again, and the rest keeps working. A menu's action that throws is reported, as an event handler's error is, and nothing else happens.** The kit's `Menu` runs its action in an effect, once it has closed, and React takes the whole page down for an error thrown in an effect. So one item in the Insert menu blanked the studio.
- The writing view's boundary sits inside the entry form, which holds the text, so an error there loses nothing. A pane's boundary draws the form again, from the last save or, in the cloud, from the copy kept on the device.

### 2026-10-17: Inline chips travel through the Markdown serializer as placeholders

**For Tiptap's Markdown parser and serializer, each chip is one private-use placeholder (`U+E000`, the chip's source as hex, `U+E001`). The editor node's only real attribute is that source. After serializing, placeholders become each chip's current source.** Marks can span chips, nothing is ever escaped or rewrapped inside one, and the writing view's round-trip check (parse, serialize, parse again) still applies to the whole block. A block whose only change is inside its chips (an inline tag's settings, a variable edited as text) doesn't go through the serializer at all: the chips' new text is spliced into the block's original text, so Markdown the editor would restyle (`__strong__`) stays as written. Found by the jazzy corpus, where `affiliateLink` sits inline 69 times.

### 2026-10-17: A body blocks saving exactly when Astro's build would fail

**`validateMarkdocBody` blocks on Markdoc errors at `error` or `critical` level, except the ones @astrojs/markdoc ignores: `variable-undefined` (pages can pass variables in) and Markdoc's own "Partial … not found" (Astro resolves partial files itself). In its place, a partial's file must exist relative to the entry, as Astro resolves it. Unknown tags and functions block in the dev API, which validates with the site's own config, and are warnings in the browser.** Measured in @astrojs/markdoc 2.1: `raiseValidationErrors` applies exactly that filter and fails the build. The spec's table says unknown tags get "a validation warning", while Markdoc rates them critical, so a save that keeps one would break the next build. The browser's config is rebuilt from the manifest and can know less than the build (an `extends` it couldn't read), so blocking there would refuse good saves; there they warn, and the dev API refuses the save (`siteConfig`). Jeremy chose this on 2026-10-19 over warning everywhere (Phase 2.5's first build) and blocking everywhere. HTML and comment nodes that Astro turns into its own tags before validating aren't reported. Messages are plain language and name the block ("YouTube video: Title is required."), and each issue records the attribute at fault, so a settings form shows it under that field.

### 2026-10-17: The browser checks Markdoc with the manifest; the dev API with the real config

**In the studio, `Markdoc.validate()` runs with a config rebuilt from the manifest: types, `matches`, `required`, `children`, `selfClosing`, `inline`, slots. On save, the dev API validates again with the site's real config, merged by @astrojs/markdoc's own `setupConfig`, so custom attribute type classes and `validate` functions run too, and it refuses a body with blocking issues.** Custom classes and functions are code: they can't go into a JSON manifest. Bundling `markdoc.config.mjs` into `/admin` instead was rejected: `@astrojs/markdoc/config` imports Astro's server runtime, and a config may `extends` integrations such as Shiki, neither of which belongs in a browser bundle. In GitHub mode (Phase 3), the build is the last check for those custom validators.

### 2026-10-17: MDX props are checked with the real Zod schema, in the browser too

**`virtual:vesper/widgets` also exports a loader for each declared component's props schema, so the studio validates props with the site's own Zod schema in every mode, and the dev API checks them again on save.** `vesper.config.ts` already reaches `/admin` for custom widgets. It loads the first time an MDX body needs the schemas (see "The body editor loads on first use"), so `astro/zod` (about 60 KB) never weighs on the first load. Props that hold code (`on={fn}`) or spreads are shown read-only, kept byte for byte and not validated; a component with a spread isn't checked at all.

### 2026-10-17: One Settings dialog per block, reached by Enter on a selected block

**Each frame and card is a group named after its tag ("Callout · Warning") with one Settings button. The dialog holds the attributes as fields, rendered with the frontmatter widgets, plus Move up, Move down and Remove. On the keyboard: arrow onto a block (ProseMirror selects it), Enter opens its settings, Alt+↑/↓ move it, Delete removes it, and Escape inside a frame selects the frame.** Buttons inside the text are out of the Tab order (jazzy has pages with dozens of chips), except the Settings button of the frame the cursor is in, so Tab from inside a frame reaches it. The dialog focuses its first field (the chosen option, in a radio group), applies changes as they're made so Ctrl+Z undoes them, and returns to the text with the block still selected. A selection change onto a block is announced ("YouTube video selected. Press Enter for its settings."). An inline chip moves with cut and paste, as text does. A new tag with attributes opens its settings straight away. Rejected: a "…" menu on every block, which would add a second button to every frame for actions the dialog already has.

### 2026-10-17: The "/" list is a small ProseMirror plugin, and the text becomes a combobox while it's open

**Typing "/" at the start of a line or after a space opens a listbox of what fits at the cursor, filtered as you type; Enter or Tab inserts, Escape closes. While it's open, the editor element has `role="combobox"`, `aria-expanded`, `aria-controls` and `aria-activedescendant`; otherwise it's `role="textbox"` with `aria-multiline`.** The ARIA attributes come from `editorProps.attributes` as a function of the state, the only place that can replace Tiptap's own `role="textbox"`. What fits is asked of the schema directly (`canReplace`), because inserting through ProseMirror would make a block "fit" by splitting the frame the cursor is in. A tag that doesn't say whether it's inline is offered inline only if it holds no block children and isn't self-closing (a Markdoc tag may go either way). The toolbar's Insert menu offers the same list for people who don't use "/". Rejected: `@tiptap/suggestion`, a dependency for about a hundred lines, whose list isn't a combobox.

### 2026-10-17: Partials are `.mdoc` files named like partials, nearest the entry first

**The partial card's file picker lists `.mdoc` files whose name starts with `_` or that sit in a `partials` folder, ordered by how far they are from the entry, and stores the path relative to the entry, as @astrojs/markdoc resolves it. A new partial starts out pointing at the nearest one.** Astro's glob loader skips `_` files, so they're the usual place for partials; but `_` alone also marks drafts (the playground's `_unpublished-idea.md`), hence `.mdoc` only. Existence is checked against every Markdown and Markdoc file under the source folder, so a partial elsewhere is still valid.

### 2026-10-18: The page outline is a treegrid, and its expand toggle is an icon

**Tree collections open as an outline built on React Aria's `Tree`, a single-column `treegrid`, not WAI-ARIA's plain `tree` (spec §6.15.2 names `tree`/`treeitem`).** Each row holds buttons (its "…" menu, its drag handle), and WAI-ARIA's guidance is a treegrid when rows hold interactive content; a `treeitem` can't. The keyboard model is the tree pattern's: Up/Down move, Right expands then reaches the row's buttons, Left collapses or goes to the parent, Home/End jump, typing finds a row, Enter opens the page. Rows carry `aria-level` and `aria-expanded`.

Two additions on top:
- Alt+↑/↓ move the focused page among its siblings, as blocks move in the body editor, and Shift+F10 (or the menu key) opens its menu.
- Drag and drop is React Aria's, with its keyboard mode (Enter on the handle, arrows to "Insert between…" or "Drop on…", Enter). A drop between pages reorders; a drop onto a page opens the same move dialog as "Move to…", so its effects are confirmed.

Every change is announced in a polite live region: "Nursing moved under Academics, position 1 of 3." React Aria's key handling keeps row key events to itself, so the outline reads them in the capture phase from whichever row has focus.

**Budget note (spec §10.4, icon-only buttons):** the expand toggle is a "▸" button with no visible text. It's React Aria's chevron: named "Expand" or "Collapse", outside the Tab order, and only a mouse affordance, since the arrow keys expand and collapse. It's the one icon-only control beyond close, overflow and drag handles, and it's the convention every outline uses. Confirmed by Jeremy, 2026-10-19.

### 2026-10-18: The Redirects screen lives behind the Site menu

**Redirects are a site setting (spec §6.15.5: "a small Redirects screen in site settings"), so the screen is the top bar's Site menu's second item, beside Media.** One primary action, "Add redirect". Edit and delete sit in each row's "…" menu. "Import from CSV…" is a secondary button that opens a preview: what's added, what replaces an existing redirect, and each skipped row with its reason (pattern redirects, `?query` addresses a static site can't tell apart, status codes that aren't redirects, rows turned off in a WordPress export). Nothing is saved until the import is confirmed. Every save goes through the same cleanup as the build, so the screen also lists what needs a look. Kinds are words: Permanent (301, 308) and Temporary.

### 2026-10-18: The link picker writes the page's address

**The body editor's link dialog is a text field that suggests pages by title (React Aria's ComboBox with custom values), and choosing one writes the page's current address, base and trailing slash included.** The content stays plain and portable, and a later move rewrites it. URL fields get a "Choose a page…" button beside the native URL input, since the widget contract has the editor own the field's label. A field whose schema takes only full URLs (`z.url()`, as `fields.url()` makes) gets the site's address in front when Astro's `site` is set, and no picker when it isn't: a path would fail its own validation.

### 2026-10-18: The focal point is the image as a button; the crop box is an application

**The image field's focal point is one native button holding the image: a click or tap sets the point, the marker drags, and the arrow keys move it 1% (Shift, 10%). "Across (%)" and "Down (%)" number fields beside it are the way in without seeing or pointing, as the geo field's latitude and longitude are (spec §6.3.2). Every move made with the keys or the pointer is announced politely: "Focal point 62% across, 35% down."** A screen reader in browse mode keeps the arrow keys for itself on a button, which is why the number fields exist; the button is still one Tab stop, with its position in its description.

**The crop dialog's box is one focusable element with `role="application"`, named "Crop box for Wide (16:9)" and described by its position and its keys.** A two-way box has no ARIA widget role, and `application` is the role that makes screen readers pass the arrow keys through to it. jsx-a11y counts it as non-interactive, so that one element carries a lint exception with the reason (confirmed by Jeremy, 2026-10-19; his screen reader pass can still send it back to number fields). The box takes focus as the dialog opens, in a layout effect: React's `autoFocus` works only on form controls, and React Aria's dialog focuses itself unless focus is already inside. Arrows move it 1%, Shift+→ and Shift+↓ grow it and Shift+← and Shift+↑ shrink it around its centre, Enter applies and Escape cancels; each change is announced. The corner handles are for the pointer and hidden from assistive technology.

**Where it lives (spec §10.4):** inside the image field, behind one "Focal point & crops" disclosure, and only for fields that store a focal point or crops. The crop tools are behind each preview's "Adjust crop" button, in a dialog in a new wide size whose one primary action is "Apply crop". No icon-only buttons, no tabs, hairline borders; the image outside the crop is dimmed with the `content` token at half strength.

### 2026-10-19: The studio needs React 19

**When `/admin` is part of the build (always in `astro dev`, and in builds unless `studio.deploy: false`), the integration reads the version of `react` that `@vespercms/admin` resolves, and stops with a plain message if it's older than 19 or missing: "Vesper's studio needs React 19, and this site has React 18.3.1. Install React 19 with `npm install react@19 react-dom@19`, then restart."** The studio is bundled by the site's Vite with the site's custom widgets, so it runs on the site's React, and React 18 would fail in the browser instead of at build. npm already refuses the peer conflict at install; pnpm and Yarn only warn, so this is the backstop. Rejected: loading the studio's own React beside the site's. Two Reacts on one page break hooks in custom widgets, which must share the studio's React, and React 19 is nearly two years old.

### 2026-10-19: A chip is non-editable once, on its own element

**The chip's React view sets no `contentEditable`. The `contenteditable="false"` that keeps the caret out of a chip is the one ProseMirror puts on every leaf node view's own element.** On a Mac, with the caret right after a chip that starts a line, ⌘← left it there, and ⌘→ did the same right before a chip that ends a line. Reproduced on 2026-10-19 in Playwright's Chromium and in Chrome 155 on macOS, with keys sent through the Claude in Chrome extension (⌘← on a plain line moved there as it should). Before the browser moves the caret, prosemirror-view 1.42.6 runs `skipIgnoredNodesBefore` (or `After`), which steps over DOM it can ignore: zero-size hack nodes, and non-editable elements with no view of their own. It walked into the chip's element, took our inner `contentEditable={false}` span for such an element, then crossed the zero-size `ProseMirror-separator` image beside the chip. 1.42.6 puts one before an atom that starts a line, and Chrome and Safari have long had one after an atom that ends a line. That left the caret at the line's edge, exactly where the browser's own `moveToLeftEndOfLine:` lands next, so ProseMirror saw no change, and 50ms later it put the caret back. Without the inner attribute the walk stops at the chip, and the browser's move is the only one. It struck only when the browser's caret sat inside the text beside the chip, as after arrowing or clicking there; where ProseMirror places the caret itself (between elements) the walk never starts.

Rejected: binding ⌘← to `selectTextblockStart`, which goes to the paragraph's start, not the visual line's, and so breaks wrapped lines; and a keymap that runs only after a leading chip, which is more code and fixed only one of the two keys. ProseMirror's main branch had no fix as of 2026-10-19. The e2e test presses the keys on macOS only, since Linux has no ⌘←. A unit test checks the attribute stays gone on every platform. ⇧⌘← right after a chip, and ⇧⌘→ before one, selected just that chip for a different reason; see the next entry.

### 2026-10-19: ⇧⌘← and ⇧⌘→ beside a chip are the browser's

**On a Mac, when ⇧⌘← or ⇧⌘→ would extend the selection over a chip, or any other leaf such as a line break, right beside the caret, the studio's `handleDOMEvents.keydown` returns true. ProseMirror then leaves the key alone, and the browser extends the selection to the visual line's end.** prosemirror-view 1.42.6's `selectHorizontally` has a Shift branch that, with a leaf beside the head, extends the selection over that one node whatever other modifiers are held, and prevents the default, so the browser's `moveToLeftEndOfLineAndModifySelection:` never ran. Seen in Chrome 155 on macOS (caret after a mid-line chip at 338, line start 329: head 337), and confirmed on 2026-10-19 in the Claude app's Chromium 152 (head 266 against a line start of 262). With the handler, in Playwright's Chromium, ⇧⌘← after a mid-line chip, after two chips that start a line, and after a chip on a later visual line of a wrapped paragraph lands exactly where it does from plain text on that line, and ⇧⌘→ before one likewise. That holds with the caret arrowed there through the text and with ProseMirror putting it there (→ from a selected chip).

`handleDOMEvents` is ProseMirror's documented way to leave an event's default to the browser. `handleKeyDown` can't, because ProseMirror prevents the default whenever it returns true. Skipping ProseMirror's keydown also skips `skipIgnoredNodes`, but in exactly these cases its Shift branch had already returned before that ran, so nothing is lost. The handler reads the key's side as ProseMirror does in Chrome (← is backward unless the text runs right to left) and takes ⇧⌘ with no other modifier, so ⇧← still selects just the chip.

Rejected: binding Shift-Mod-ArrowLeft and -Right to commands that select to the textblock's ends, which are the paragraph's ends, not the visual line's, and break wrapped lines (as with ⌘← above); and preventing the default, then copying the browser's move with `Selection.modify('extend', 'left', 'lineboundary')`, which is non-standard and only imitates what the browser does itself. The e2e test types over each selection and checks the saved line, on macOS only. A unit test with the platform set to a Mac checks that the key is left to the browser, on every platform CI runs. Still open: with the chip itself selected, ⇧⌘← leaves a caret before it, as ← does, because ProseMirror's branch for a selected inline node ignores modifiers.

### 2026-10-21: Studio additions from dogfooding are built between phases

**Building vespercms.com and editing it through the cloud showed six gaps in the studio: tables, history, inline code in one-line Markdown fields, duplicate and copy links, the ⌘K palette, and the tab title. None is in a phase of spec §11. Jeremy approved all six on 2026-10-21 and took every recommendation in PLAN.md's "Studio additions from dogfooding (design)". They're built between phases, in that section's order, not held for Phase 9's polish.** Each lands as its own step with an outcome note, as the icons did after the design pass. The entries below record each call. Step 1, the tab title and code in one-line Markdown fields, was built the same day; CLAUDE.md's rules change as each step lands.

### 2026-10-21: Tables are edited as a grid, and a save splices cells

**A pipe table whose cells are each one line of inline Markdown the writing view writes back becomes a grid in the body editor: the WAI-ARIA data grid pattern, with arrow keys between cells, Enter or F2 to edit one in the one-line Markdown editor, and row and column actions behind a "Table actions" overflow button and Shift+F10. Saving changes only the cells, rows and columns that changed, through a core writer beside `editMarkdocTag`, and refuses a result that doesn't read back as intended. Everything else stays a protected block, as now (calls T1 to T4).**
- **Padding (T1).** In an aligned table, a changed cell is padded to its column's width when it fits. When it's longer, it gets one space on each side and that row stops lining up. No other row changes, so one edit is one line, as "No unrelated diff" defines it. GFM ignores padding, so the page is the same. Rejected: re-aligning the column, which rewrites every row for one changed price; and never padding, which makes an aligned table ragged on its first edit. Of the 48 tables in vespercms.com and the corpus, 47 are compact and one is aligned, so this rarely shows.
- **A grid (T2).** The keys are predictable, and screen readers treat a grid as one thing. Rejected: a ProseMirror table in the text (`prosemirror-tables`), where arrows move through text rather than cells, screen readers' table commands are unreliable inside an editable region, and cell-by-cell splicing would have to map ProseMirror's table model back to the source.
- **Pipe tables first (T3).** Every table in this repository's content is a pipe table, and none uses `{% table %}`. A `{% table %}` stays a protected block until a site uses one; the design already covers it (a cell is its `* ` line).
- **Inserting (T4).** "Table" in the Insert menu and the "/" list inserts a compact pipe table, in every format.
- **Built 2026-10-26, and what building it decided.** Core reads a table as a block of kind `table` (`scanTable`, then `editTable` to write), and the studio's grid is `TableView`. Where the design left room:
  - **Two scanners, one per parser.** micromark pairs a backslash with the next backslash or pipe, so `a\\|b` ends a cell; markdown-it inside Markdoc drops a backslash before any pipe, so it doesn't. The scanner follows the format's parser, and its cells must then agree: micromark's own cell ranges in Markdown and MDX, and in Markdoc the cell read back in a one-row table of its own, since Markdoc keeps only lines. Of the 48 tables in vespercms.com's docs and the corpus, all 48 are writable.
  - **What keeps a cell as written,** beyond the design's list: a `<br>` (Tiptap reads it as a hard break, which a one-line cell can't hold), a named character reference Tiptap doesn't decode (`&nbsp;`, saved as `&amp;nbsp;` after an edit, as in the compact Markdown editor), and a Markdoc annotation. A cell starting like a block (`2. Second`, `# 1`, `- none`) is escaped before Tiptap parses it on its own, since in a table it's text; Tiptap writes it back unescaped, which is right inside a cell.
  - **Padding follows the column's alignment.** In an aligned table a changed or new cell is padded on the left in a right-aligned column, on both sides in a centred one, and on the right otherwise, so a price column stays flush. A cell already rewritten is padded again as its column aligns now; untouched cells keep their bytes.
  - **Each change is checked before it's made.** The grid runs `editTable` against the table as loaded before it dispatches anything, and says why when it refuses, so the save can't fail later. Each change is one transaction closed off in the history: Ctrl+Z undoes a cell, a row or a column at a time, never merged with typing before it.
  - **The cell's editor has the body's marks, not a toolbar.** Bold, italic, strikethrough, code, links (⌘K), images and chips, on their shortcuts; Enter, Escape and leaving the cell keep the change. A toolbar per cell would crowd the grid, and the body's toolbar acts on the text. Whether mouse users need one is open in PLAN.md.
  - **A second polite status for the table's messages.** A change in the grid also changes what the text's selection says, and with one region either could hide the other; the table's region is a `div`, so locators for the selection's `p` stay unique.
  - **While a cell has focus, the text's DOM selection is dropped.** The caret stayed in the page's selection, and text inserted without keys (dictation, an input method, Chromium's `insertText`) landed in the paragraph above, unseen. Found in the app's browser pane.
  - **Leaving a cell is judged a tick after blur.** In development the studio runs under StrictMode, which takes the cell's editor down and puts it back as it first shows; that blur ended editing at once. jsdom renders without StrictMode, so only the browser showed it.
  - **The e2e fixture nests a table in `{% if %}`, not a callout.** The playground's callout allows only paragraphs and lists, so a table there would be invalid Markdoc; a conditional is a frame the same way.

### 2026-10-21: History comes from git in every mode, and is free outside the cloud

**Jeremy chose on 2026-10-21 (call H1): an entry's history, viewing an earlier version and restoring it are free in local and GitHub modes, and part of the cloud. In the cloud a restore becomes a draft, as spec §7.4 says. In local and GitHub modes it loads the earlier values as unsaved changes, and Save or Publish writes them through the usual splice and checks. Spec §4 and §7.4 are changed to match.** It's git's own data, read with the editor's own sign-in or the developer's own git, and costs the cloud nothing in those modes. What only the cloud does stays paid: restoring as a draft, and review. Rejected: history in the cloud only, as §7.4 first placed it.
- **Local mode without git (H2)** has no History item. An Astro site without git is rare, and git is the history. Rejected: copies of each save in `.vesper/history/`, which would duplicate git and need pruning.
- **An earlier version is shown (H3)** in the entry's own form, read-only, with the fields that differ from now named and marked in words. Editors see content, not file syntax. Rejected: the two files' text side by side, as the cloud's conflict compare shows it (YAML and Markdown source).
- **The cloud's API** gains a history list and a version's bytes, in `@vespercms/core`'s contract first. The API resolves a version's blob itself, from that commit's tree, and refuses a path outside the site's folder. `POST /blobs` is never widened to every blob in the repository.

### 2026-10-21: One-line Markdown fields have code

**The compact Markdown editor turns on code, in inline and multi-line fields alike, with a Code tool and ⌘E, as the body editor has (call C1). The round-trip check stays, so a value it can't write back as it is still falls back to plain text.** Backticks are core Markdown, and every common renderer handles them. vespercms.com's home page avoided code formatting only because the editor couldn't show it. Rejected: an opt-in `fields.markdown({ code: true })`, which every site that wants code would have to find. Built 2026-10-21. A code span holding a backtick (``` ``a`b`` ```) round-trips too, so it opens in the editor rather than as text.

### 2026-10-21: The compact Markdown editor checks marked's tokens before the round trip

**A Markdown field opens in the compact editor only when every token marked reads from its value is one the editor holds: paragraphs, text, escapes, bold, italic, code, links, hard breaks, and lists outside one-line fields. Anything else (a strikethrough, an image, a quote, a rule, a table, a code block, a task list, a link definition, HTML), a GFM footnote, or a named character reference Tiptap doesn't decode (`&nbsp;`) opens as plain text. The round-trip check stays after it.** The round trip compared `parse(serialize(parse(value)))` with `parse(value)`, so whatever Tiptap's parser dropped on the first parse was missing from both sides and passed. `Was ~~$40~~ now $30.` opened as "Was $40 now $30.", and the first edit saved that; a rule, a table or (in a one-line field) a list opened as an empty field. Before code was on, a code span vanished the same way, text and all. marked is the lexer Tiptap parses with (`MarkdownManager.instance`), so the walk reads exactly the tokens the parser does, with no new dependency, and a code span or an escape is never mistaken for what it holds. That replaced the raw `<` test, which also sent code holding `<` (`` `<Search>` ``) to plain text, and an autolink (`<https://…>`) now opens in the editor too. Footnotes and entities are text to marked, so they're matched in its text tokens, where an escaped `\[` or `\&` is already a token of its own. Rejected: turning on the dropped extensions, which widens the editor and still leaves tables, footnotes and definitions; comparing the doc's text with the value's, which misses dropped marks (the strikethrough's text survives); a second parser such as micromark, a dependency that reads a different dialect from Tiptap's; and comparing `serialize(parse(value))` with the value byte for byte, which falls back on every harmless difference (`_a_` and `*a*`, an autolink written out).

### 2026-10-21: Duplicate starts an unsaved copy that keeps the original's text

**"Duplicate" in the editor's "…" menu (and the outline's row menu) opens an unsaved new entry with every value copied, " (copy)" after the title, and fields holding the entry's own address cleared (call D1). Saving reads the original and splices the copy's changes into its text, so comments, key order and body bytes carry over. In a tree, the copy goes right after its original among its siblings, and a page is copied without its subpages (D2).** Nothing is written until the editor saves, as with any new entry. Rejected: marking the copy `draft: true` (a copy saved on purpose wouldn't appear), and saving it at once (abandoned copies fill the folder). "Copy page address" and "Copy editing link" sit in the same menu; where the Clipboard API isn't available (a site on plain `http`), a dialog shows the link selected instead.

Built 2026-10-26, at `#/c/<collection>/e/<id>/copy`, with these differences from the design:
- **`copyOf` names the original's ID only, not a version.** The copy's values and body are complete, so splicing them into whatever the original's text is now gives the same values, in the original's layout. An original deleted since the copy was opened leaves the copy to be saved as any new entry. Asking for the version would only have refused a copy for a change it can't see.
- **A copy keeps its original's extension,** so a copy of an `.mdx` page is `.mdx` in a collection whose first format is `.md`.
- **A copy that lands in another folder has its file-relative paths rewritten** (images, imports, partials; `rewriteValues` and `rewriteBody`, as a move does). In a flat collection a copy is saved by its title at the collection's top, so a copy of `2026/winter-market/index.md` would otherwise point its `./stalls.jpg` at nothing.
- **In a tree,** the copy goes right after its original only when the folder's `_order.yaml` lists the original. An original the order leaves out sorts by title, and the copy, also left out, sorts beside it; listing only the copy would put it before its original.
- **Only entries edited as fields can be duplicated.** One edited as raw frontmatter has no menu item, and its `/copy` address says it can't be.
- **The copy's heading,** which takes focus, reads "New entry, a copy of Harbor at dawn", or "New page, …" in a tree: collections have no singular name to say "New blog post". Its unsaved changes are kept apart from the original's and from a new entry's.
- **"Copy page address"** writes the address on Astro's `site` when the site sets one, else on the studio's origin. In a hosted studio (amended 2026-12-29) it and View on site use the site's registered address instead: the studio is on another origin, and `site` can name a domain the site hasn't moved to yet, as wcpl.net's demo does. A function-form `url` gets View on site and Copy page address from the site's page list.

### 2026-10-21: ⌘K opens the palette, except inside text

**⌘K (Ctrl+K) opens the command palette on every screen, except when focus is in a text editor (the body or a Markdown field), where it stays Link; Escape moves focus to the editor's toolbar, and ⌘K works from there (call P1). The palette finds entries by title, address and file name, plus places to go, new entries, and the open entry's actions. It doesn't search body text (P2).** Both are the common conventions, and neither moves. Rejected: moving Link to another key, and giving the palette another key (⌘/). Body search would mean reading every body on first open in GitHub mode and the cloud.

### 2026-10-21: The studio's tab title is always the screen, then the site

**The `/admin` page's own title becomes "Studio · {siteName}", the same pattern every screen already sets ("Content · {siteName}"), instead of "{siteName} · Vesper" (call N1).** On vespercms.com the old title read "Vesper · Vesper". Vesper's name was in the tab only until the first screen opened anyway, and the favicon is Vesper's mark. One pattern everywhere is also one less thing for white-label to replace. Rejected: dropping the suffix only when the site is called Vesper, and changing vespercms.com's `siteName`, which would work around the studio instead of fixing it. Built 2026-10-21.

### 2026-10-25: Studio layout and fields are built between phases

**After editing vespercms.com, Jeremy found the studio stark, with a lot of clicking back and forth between a list and its entries, and long forms with lists hard to scan. On 2026-10-25 he took every recommendation in PLAN.md's "Studio layout and fields (design)": sections and list rows in the form, the entry list beside the editor on wide screens, Appearance and pictures in the user menu, and list attributes for Markdoc tags. They're built between phases, in that section's order, as the dogfooding additions are.** The entries below record each call. Two are exceptions, recorded under "Studio design": the list pane departs from spec §10.3, and GitHub's pictures narrow the rule from "The studio self-hosts Figtree". Built 2026-10-25, the same day, but for the cloud's own half of pictures (in vespercms-cloud) and the caret fix; PLAN.md's outcome note has the details. CLAUDE.md's rules changed with them: the narrowed font rule, labels that mark what's optional, and `focusWhenShown`.

### 2026-10-25: Top-level groups are sections, and list items are rows that open in place

**In the editor, a top-level object or list is a section: a hairline above it, its legend holding an `h2` in `text-heading-3`, and more space above it than between plain fields. Objects inside the form lose their frames and get an indent guide instead. The image and geo widgets keep their frames, which hold a preview or a map.**

**A list of objects or images shows each item as one row:**
- **Its name** comes from the item's content: the field a `summary` hint names, else `title`, `name`, `label`, `heading` or `text`.
- **A muted detail** follows the name.
- **A "…" menu** holds Move up, Move down, Duplicate and Remove. Alt+↑/↓ on the row also moves the item.

**Rows open in place, as the kit's `Disclosure` (call F1). They're closed when an entry opens, except a new item and any item holding a field that a refused save or Go to field leads to. Closed items stay mounted, `hidden="until-found"`, so the browser's find still reaches them. No drag handles yet (F3).** (Amended 2026-10-26: rows drag by a handle too; "List rows drag by a handle", below.)

Why: on vespercms.com's home page the form was 9,628px tall, with 66 move and remove buttons. 22 of its 30 groups were named "Item N (required)", and a group's legend looked exactly like a field's label. Spec §10.2 asks for typography and space, not boxes.

Rejected:
- Opening an item in a view of its own with a trail, as Sanity now does. The rest of the entry goes out of sight, Back means two things, and a refused save has to send people into the right view.
- A dialog or drawer per item, since nested lists then stack dialogs.
- Only restyling, with every item open, which leaves the page several screens long.
- Drag handles now. Drop targets inside open, nested lists are hard to get right, and §10.6 asks for the keyboard way first. Drag can follow with React Aria's drag and drop, as the outline has it.

Built 2026-10-25. Two details settled while building:
- A row with no title-like field is named by its first text field ("Parking?"), before the numbered fallback ("Question 2"); a FAQ's rows read badly otherwise. A row's name and its detail are separated by a spoken comma ("No second schema, 3 points"), since they're apart on screen but would otherwise run together for a screen reader.
- Item ids live in the widget's state, not a ref, and a refused save opens items by comparing issues with the last ones seen, during render; the React Compiler's lint refuses refs read during render and state set in effects.

### 2026-12-30: An optional choice can be left empty again

**Radio buttons, lists and palettes on an optional field offer "None" first, which removes the key (`clearableChoice`), as a choice of kind already did.** Once something was chosen there was no way back but the file.
- **Not where the field has a default,** since the site then uses it: "None" would promise what the page doesn't do.
- "Not set" where the site has a choice of its own named None.

### 2026-10-25: The studio marks what's optional

**Studio labels say "(optional)" on fields that aren't required, and nothing on required ones. Required controls carry `aria-required`, so screen readers still say it. List items say neither (call F2). Public forms (`<Form>`, spec §6.13) keep "(required)", where visitors expect it.** In a Zod schema a field is required unless it says otherwise, so most forms have far more required fields than optional ones. vespercms.com's home page had 65 "(required)" labels, and would have 13 "(optional)" ones. Spec §6.5.1's line for `required: true` is changed to match. Rejected: keeping "(required)", which stays on 43 labels of that page even without list items; and marking whichever is rarer per form, where a label with no mark would mean different things in different entries.

Built 2026-10-25. `aria-required` is on the controls the studio draws itself (text, numbers, dates, the Markdown fields, raw YAML, an image's alt text) and on the title. The kit's Select, tag and reference comboboxes don't take it yet: passing `isRequired` turns on React Aria's native validation, which would show an empty required field as invalid as soon as it's committed, before any save.

### 2026-10-25: Appearance is in the user menu, and local mode has a user menu

**The user menu gains "Appearance": System, Light and Dark, as a single-choice section. The choice sets `data-theme` on `<html>`, or removes it for System. It's kept per viewer in `localStorage` (`vesper:appearance`), and an inline script in `admin.astro` applies it before the page paints. Local mode gets a user menu too, named by git's `user.name` (else "You"), holding only Appearance (call A1). The editor's bar still doesn't carry the user menu.** The tokens already switched on `html[data-theme]`, but nothing set it. Rejected: Appearance in the Site menu in local mode only, which would move it between modes; and a separate "Appearance" menu in local mode. Built 2026-10-25. The menu opens on Appearance's first option, so Sign out is now its last item (End reaches it).

### 2026-10-25: The user menu shows the person's picture, or their initials

**The user menu's button shows a picture beside the name, never alone.**
- **GitHub mode** uses `avatar_url` from the `/user` call it already makes. The request is covered under "Studio design", "GitHub mode loads the editor's picture from GitHub".
- **The cloud:** `CloudUser` gains `avatar`, an address on the API's own domain (call A3). The cloud stores the GitHub picture of people who sign in with GitHub, and an upload from the dashboard's account page for anyone. Uploads are resized, re-encoded and stripped of metadata.
- **Everyone else, and any picture that fails to load,** gets initials in `accent` on `accent-subtle`.

The cloud's contract changes first, one change at a time with History's and Phase 4.5's. Account settings stay in the dashboard, so the studio never uploads a picture. Built here 2026-10-25: `CloudUser.avatar`, the contract's check that a picture comes from the API's own origin and loads without a token, the fake cloud serving one, and the studio showing it. Storing and serving pictures, and the dashboard's upload, are vespercms-cloud's to build; until then the cloud's members get initials.

Built in the cloud 2026-12-30, at Jeremy's request ("We need profile pics"). The user menu gained **Your account**, which opens that page of the dashboard: without it, nobody in the studio would find where to add a picture. "Changed this just now" beside a field shows the person's picture too, taken from the live connection, since a draft names its author without one. GitHub's picture isn't stored for anyone yet, because the cloud has no sign-in with GitHub: people sign in by email.

Rejected:
- Gravatar, which would send a hash of the person's email address from `/admin` to a third party.
- Initials only in the cloud.
- An upload from the studio's own menu, which would put account settings in two places and give the studio an upload to the cloud that isn't content.

### 2026-10-25: Markdoc list and object attributes take a shape from `vesper.config.ts`

**A Markdoc attribute of type `Array` or `Object` can take a Zod `schema` hint among `vesper.config.ts`'s Markdoc hints. Its Settings dialog then renders it with the frontmatter's widgets, rows included. Without a hint it stays the raw YAML field. Markdoc's own validation stays the authority when saving (call M1). Variables and conditions stay protected chips until a site uses them (M3).**

Why: Markdoc can't describe what's inside an `Array`. MDX components' `props` (spec §6.5.2) are the precedent for giving a component a shape in `vesper.config.ts`. Jazzy's `faq` tag, a list of questions on 9 pages, is the real case. Spec §6.5.1's table and its list of hints are changed to match.

Rejected: guessing the shape from the values in the file. A new tag has nothing to guess from, and one odd item changes the form.

Built 2026-10-25. The settings form had only ever set whole attributes, so a field inside a list attribute replaced the list with its own value; it now applies a nested change to the attribute's value.

### 2026-10-26: Blocks are a discriminated union of objects

**A `z.discriminatedUnion` whose options are objects, each holding the key as one string literal, gets a control: a list of them is blocks, and one on its own is a choice of kind. Jeremy took (a) on calls B1 to B6 in PLAN.md ("Blocks: lists of different kinds"):**
- **B1.** Only `z.discriminatedUnion`. A plain `z.union` of objects that share a string-literal key stays raw, and the terminal says to write it as a discriminated union.
- **B2.** Single fields as well as lists.
- **B3.** A block is added at the end from Add, or below any row from its "…" menu.
- **B4.** "Change to" in a row's menu keeps the fields both kinds have, under the same key and of the same kind, and confirms before it drops anything with content.
- **B5.** Kinds are words and a description, from `.meta({ label, description })` on each object; no icons.
- **B6.** Sites render blocks themselves, with a map from kind to component; Vesper ships no `<Blocks>`.

How it works:
- **Rows.** A row is named by its kind, then the kind's `summary` field, a title-like field or its first text, muted ("Card grid · This industry has rules"). On a page, the order of kinds is what someone scans for. The row's "…" menu is named with both, since several rows can share a kind.
- **Unknown kinds.** An item whose key the schema doesn't list, or that has none, is a row named "Unknown kind: hero" holding the raw YAML field for the item, with every kind under "Change to". The save is still refused by the schema; the message for a key that matches no kind is "Choose one of the kinds the site has."
- **Set aside.** What an item held as each kind it left is kept for the visit, so changing back before saving brings it back. The single choice doesn't confirm a change: its radio buttons change as the arrow keys move, so a dialog there would fire on every step, and changing back undoes it.
- **At most.** At a list's `max`, Add, Add below and Duplicate are disabled, and a line says "At most 20 sections." This is every list's, which didn't check `max` before.
- **New blocks** hold their key first, then their fields' own defaults, as a new entry gets them.

Why: page builders are lists of different kinds (thosegeeks.com's sections have 11), and a raw YAML box was the only control. Markdoc tags in the body don't fit pages made of structured sections: every field sits behind a Settings dialog, a tag attribute gets no image picker and skips Astro's image pipeline, the build checks only that a list attribute is a list, and a template can't place one block elsewhere or read another's fields. Tags stay the way to put components inside prose.

Rejected: a picker dialog with previews (heavier than a menu, and §10.4 asks for quiet); guessing kinds from a plain union (its errors can't point at a field); a `<Blocks>` component (a map is four lines a site can read).

The kit's `Menu` gained a description line under an item's name, submenus (React Aria's `SubmenuTrigger`) and a caller's own trigger button. `change-kind` (Lucide's Replace) joins the icons that sit beside words.

### 2026-10-26: List rows drag by a handle

**Each row of a list of objects or images has a drag handle before its name, as the outline's pages do. Jeremy asked for it on 2026-10-26. A drop is the same move as the "…" menu's and Alt+↑/↓: the same announcement ("Moved Our mission to position 2 of 2."), focus on the moved row, and a save that moves the item's text as it is ("A moved list item moves its text as it is"). Jeremy took the recommendation on each call, 2026-10-26:**
- **The handle is the pointer's alone (call D1).** It isn't a Tab stop, and screen readers don't see it (`aria-hidden`). Keyboards and screen readers move items with Alt+↑/↓ and the menu, which say where an item lands, and the menu is the single-pointer way that WCAG 2.2's 2.5.7 asks for. Rejected: a button with React Aria's keyboard drag (Enter, Tab to a row, Enter), as the outline's handle has. Rows aren't a grid, so it would add a third Tab stop to every row.
- **Lists of objects and lists of images (call D2).** Rejected: objects only; and every list, which would give handles to lists of plain items, which are inline fields, not rows.
- **Open or closed (call D3).** Only the row's header follows the pointer, and an open row stays open where it lands. Rejected: closed rows only.

How it works:
- React Aria's `useDrag` and `useDrop`, from `react-aria-components`, so no new dependency. Not the outline's `useDragAndDrop`: that needs a collection (a GridList or Tree), and a row holds a whole form, whose fields a grid's arrow keys and focus handling would fight.
- Only the list a row is dragged from takes the drop. Every list's drop target is off until one of its own rows is dragged, so a list inside an open row lets the drag through to the list it came from, and a row never lands in another list, whose items have another shape.
- A row lands before the first row whose middle is below the pointer, shown by a 2px `accent` line in the gap between them: a mark, not a border, so §10.4's hairlines don't apply. Either side of the dragged row is where it already is, so there's no line there and a drop does nothing. The line sits beside the `<ol>`, never in it, since a list holds only its items (axe's `list` rule).
- A drag carries only its own type, `application/x-vesper-list-item`, so a Markdown field it crosses can't take it as text.
- The page outline now drags pages as `application/x-vesper-page` and accepts only that type. Among panes it sits beside the entry: a page dropped on a Markdown field typed its key there ("campus-life"), and the outline marked a page as the target for a list's row.
- Blocks' rows are rows too, so a block drags the same way, whatever its kind.
- A Markdoc tag's settings dialog draws list attributes with the same rows, so they drag too, and the attribute's items move as written ("A list attribute written one item per line changes item by item").

Built 2026-10-26. jsdom has no drag and drop and no layout, so the widget tests stand in a DataTransfer and lay rows out 40px tall, 8px apart (`packages/admin/src/test/drag.ts`); the studio e2e test drags in Chromium and compares the file byte for byte. That test found a bug from the rows' first build: React Aria stops every key at a button unless its handler lets the key go on, so with focus on a row (where a drop or Alt+↑/↓ leaves it) Ctrl+S never reached the editor's shortcut on the window, and Escape never reached a tag's settings dialog. Keys the row doesn't use now go on.

### 2026-12-29: A menu with little room scrolls, and never covers its button

**The kit's menus, selects and comboboxes are flex columns whose list scrolls (`listPopoverClass`, with `overflow-y-auto` on the list).** Jeremy found that clicking Insert added a notice at once. React Aria opens a menu as the mouse goes down, and lets a press be dragged onto an item and released there. It caps the popover's height to the room above or below the button, but the list inside didn't shrink, so in a site with many tags, or a short window, its items spilled out over the button and the release chose the one beneath the pointer. The Chromium e2e test holds the press in a short window, because jsdom has no layout. Rejected: ignoring a release soon after the press, which would hide the overlap rather than remove it and break dragging onto an item.

### 2026-10-26: A menu's action runs once the menu has closed, from its button

**The kit's `Menu` holds the chosen item until the menu has closed, then puts focus on the menu's own button and runs the action. A dialog the action opens then gives focus back to that button when it closes.** Found in a keyboard pass of Duplicate: after Delete… was cancelled, or the copy-by-hand dialog closed, focus fell to the page, and a keyboard or screen reader user started again from the top. The action had run while focus was on the chosen item, so the dialog took that item, gone with the menu by then, as the place to return to. React Aria puts focus back on a menu's button only a frame after the menu closes, by when the dialog had opened. Every dialog opened from a "…" menu had this, Delete… and Discard draft… included. jsdom's frames don't run that way, so the check is in Chromium: the studio e2e test closes both dialogs and expects the "…" button focused, and fails without this. Rejected: focusing the button from inside the action, which does nothing while the menu is open, since the page outside it can't take focus; running the action after a timer, which races React Aria's frame; and returning focus by hand in each dialog, which every new one would have to remember.

### 2026-10-28: Flat collections are put in order by a number

**`orderBy: 'order'` in vesper.config.ts names a collection's top-level number field. The list is sorted by it (lowest first, entries with no number last, ties by title), Order is first in its Sort menu, and while the list is shown that way, whole (no search, no filter, every entry visible to the member), a row drags to a new place, moves with Alt+↑ and Alt+↓, or takes Move up and Move down from its "…" menu. A move writes the numbers through core's `ContentService.reorderEntry`: one change set, each file spliced and checked against the schema as a save is.** Porting thosegeeks.com found services and client quotes shown in a set order kept in a number editors typed, while the list sorted by title and showed the bare number. Jeremy chose dragging (2026-10-28) over a default sort with labelled values.
- **A move writes as few numbers as it can** (`placeAfter`, `studio/order.ts`): usually only the moved entry's, halfway between its new neighbours (between 10 and 20 it's 15), 10 past the last, and below the first without going under 0. Only when the neighbours leave no room or share a number do the entries from there down move up one, until the order holds again. Rejected: renumbering the whole collection on every move, which would rewrite every file and throw away numbers chosen by hand, such as thosegeeks.com's 420 for a service meant to stay last.
- **Whole numbers only.** People type them, and a schema may say `.int()`. A value the schema refuses (`.max(100)`, say) refuses the move, in words, before anything is written.
- **The request says where, not what** (`{ id, after }`): the server reads the collection and works out the numbers, so a list loaded a moment ago can't write stale ones. An entry it can't find is a conflict, said as "The list changed since it was loaded".
- **An editor open on a rewritten entry reads it again** (`entriesRewritten`), or its next save would find a version it didn't start from. So a move waits, with a message, while the open entry has unsaved changes.
- **In the cloud, a move is one draft save**, its files together, like any save; a member who can't see every entry of the collection gets no dragging there, since the numbers of entries out of sight would decide where things land.
- A name that isn't a top-level number field, or `orderBy` on a tree or a singleton, is dropped with a manifest warning saying why. Trees keep `_order.yaml`.
- The interface budget: the "…" menu on rows is the same overflow the outline has, there only while rows can move, and the drag handle is the outline's.

### 2026-10-28: The title wraps

**The title is a textarea that grows with its text and with the pane, at title size; Enter adds no line break, and a pasted break becomes a space.** As a one-line box it cut "What website accessibility actually means, and who it's for" off at "who it'" in a 718px column, with no sign there was more (found porting thosegeeks.com). Rejected: CSS `field-sizing: content`, which Firefox doesn't support yet; the height is measured in a layout effect, and a `ResizeObserver` on its parent follows the pane's width.

### 2026-11-09: Fields can show only when a sibling has a value

**`.meta({ showWhen: { field, equals } })` shows a field only while a field beside it, in the same object, holds that value or one of a list (text, numbers, booleans, null). Hidden, the field keeps its value: the editor never deletes what it doesn't show, as `hidden` fields already work. The studio's `Field` draws it or not (so top-level fields, objects, union kinds, list items and tag settings all follow), and a status beside it, always in the page, says "Custom location is shown" or "… is hidden". A sibling the file leaves out counts as its schema default, as Astro reads it (the walker records it as the condition's `absent`), so `showWhen: { field: 'noPage', equals: false }` shows on an entry with no `noPage` at all. The walker drops a condition it can't follow (a malformed one, or one naming a field that isn't a sibling) with a `show-when` warning, so the field always shows, and warns about a required field a condition can hide, which would refuse every save with nothing on screen to fix.** Jeremy's call, 2026-11-09, porting washcofair.com, whose Sanity schema showed Custom location only for "Other" (gap 1). Of keeping or clearing a hidden value he chose keeping: switching Location away and back mustn't lose the custom text, and the site decides what to read.

Spec §13.12 ("Product decisions from the spec", above) turned down conditional fields in public `<Form>`s, partly for the accessibility work of announcing fields that appear. This is the studio's own form, not a public one; the status above is that announcement, and forms are unchanged.

### 2026-11-09: Lists show a select's label, and `listSort` sets a list's first sort

**A list column shows a select (or a multiselect's items) by its label, and sorts by it: "Fair Fun", not "fair-fun". `listSort: { field, direction }` in vesper.config.ts sorts a collection's list as it opens, by `title` or one of its `listFields`, `ascending` by default; the pane's sort menu keeps that direction for that field. Without it, the first date among `listFields` still sorts newest first. The manifest warns about and ignores a field that isn't listed (the column it sorts by must be on screen), and `orderBy` wins, since the list must show the order the site uses.** Gaps 9 and 12 from washcofair.com, whose events and entertainers read better soonest first.

### 2026-11-09: List rows can be named by several fields

**A list's `summary` may name several item fields, `['date', 'start', 'title']`, joined with " · ", leaving out empty ones; the hint is read from the list or its item object. A row shows a calendar date as "Mon, Sep 14", a time of day as the editor's clock reads it, and a select by its label, both in its name and in the muted words after it, so a schedule row with no title of its own no longer reads "4:00 PM" and nothing else. A name built from several fields has no muted words after it.** Gap 7 from washcofair.com, where Gates Open's six rows read "4:00 PM" three times.

### 2026-12-30: History comes from git in every mode

Jeremy approved the clickable design the same day ("yes, love it"). It keeps PLAN.md's October design ("History for an entry", calls H1 to H3) but for four things: a pane beside the entry instead of a drawer, what each field says now under it, deleted entries, and forms made in the studio.

**An entry's versions are the commits that changed its file, read from git by whichever storage the studio runs on. Nothing is stored beside them, so the history reaches back to before the site used Vesper, and a version is what was published: a draft isn't one.**
- **Reading.** `StorageAdapter` has optional `history`, `readAt` and `removed`, which `runStorageContract` tests for every adapter that has them. Local mode runs `git log` and `git show` (no shell), and has no History outside a repository. GitHub's REST list doesn't give a file's blob, so GitHub mode and the cloud use one GraphQL `history(path:)` with each commit's `file(path:)`; REST's `GET /commits/{sha}` only follows a move, which GraphQL doesn't report, and finds deleted files. A commit asked for by ID is checked to be on the branch (`compare`), or anyone's fork could be read through the site.
- **The cloud** answers `/history`, `/history/{commit}` and `/removed` through core's `readHistory`, `readVersion` and `readRemoved`, so the fake and the real one allow the same: what `mayRead` allows, and nothing else. `POST /blobs` isn't widened to every blob in the repository.
- **Who** is the commit's author, or for a cloud publish the people in its trailers. Drafts published together are one commit, so each of its entries names everyone in it. Naming one draft's authors would need the trailers to say whose was whose.
- **"Restored the version of December 12"** is worked out by comparing contents, not from a trailer: it's then also true of a restore made with git, and a version that was changed before it was published isn't called one.

**A restore changes what an entry says, never where it is.** Its address (`slug`, and the file's own path), its place in a list (`orderBy`), its times and, where the collection has one, `draft` stay as they are now, and aren't counted as differences (`placeKeys`). Restoring old words must not take a page down, move it or publish it a second time.

**A restore is an edit like any other.** It's unsaved changes in local and GitHub mode, a draft in the cloud, with Undo in the notice; it goes through the usual splice, checks and publish gate. The next save carries `restoredFrom`, and pictures the version used that are gone come back in the same change set; `brought` lists them, so Undo takes them away again. Rejected: restoring straight to the site, which skips the reading over, and refusing a version whose picture is gone (October's design), which leaves an editor stuck.

**A version is shown in the entry's own form, all its fields on one page rather than behind tabs,** so nothing that differs is out of sight. Its text isn't dimmed, though its fields are disabled: it's there to be read, and dimmed text fails contrast. Each field that differs says so with what it says now, in words, with no colour.

**The pane takes the preview's place while it's open, and isn't in the address.** Two extra panes beside a form leave no room for the form. At 58rem and wider the list stays beside the version, with focus kept in it so the arrow from one version to the next is one Tab; narrower, each takes the screen in turn and its heading takes focus.

**Deleted entries are the last choice in the list's Show menu, and have an address** (`#/c/<collection>/deleted/<id>`), since a deleted entry has no other place to be. Finding them means reading every commit that removed something, so the list goes back a stretch at a time and offers "Look further back". In GitHub mode, where there are no drafts, a restore publishes at once and the notice says so. Outside the cloud, one the schema refuses now is refused with the fields named; the cloud keeps it as an unfinished draft. A singleton has no list, so nothing of it is listed.

**A form's history is in the builder's "…" menu, for people who build forms,** and not on Submissions, whose menu is the inbox's. A version is shown as its preview, with the parts that differ named. A restored form keeps its file's name and its questions' names, so stored answers stay with their questions.

**Removing something from history for good stays a job for the repository.** It rewrites history for every copy of it, which a button must not do. The docs say so, because text removed from a page can still be read in its history.

## Schema introspection

### 2026-10-17: Walk the Zod schema; don't build the manifest from Astro's JSON Schemas

**The manifest comes from walking the site's Zod 4 schemas directly, not from `.astro/collections/*.schema.json`.** Spec §6.2 asked us to check the JSON Schema route first. Astro 7.3's `generateJSONSchema` uses `z.toJSONSchema(…, { io: 'input' })`, and `.meta()` keys do survive it. But `image()` comes out as a plain string, and `reference()` as an anonymous union with the collection name gone (it lives only in a closure). Both have to be special-cased (spec §6.2), so the JSON Schema route can't produce a correct manifest on its own. Phase 2 may still cross-check collection names against those files.

### 2026-10-17: Site configs are read by the site's own Vite, in an isolated server, with two shims

**`vespercms/node` loads `content.config.ts`, `vesper.config.ts` and `forms.config.ts` through `server.ssrLoadModule` on a throwaway Vite server.**
- It uses the site's own Vite, resolved from the site (falling back through its Astro), so it is Vite 8 on Astro 7 and Vite 7 on Astro 6.
- The server runs with no config file, no env loading, no file watching and no dependency optimization.
- Vite is needed because content configs use path aliases and extensionless imports that Node's type stripping can't handle.
- Running inside Astro was rejected, because introspection must not change how Astro loads the same file.

The two shims only add information:
- **`astro:content`** re-exports Astro's own `defineCollection`, `createReference()` and `z` (from the public `astro/content/runtime` and `astro/zod`). Runtime-only functions throw if a config calls them.
- **`astro/loaders`** wraps the real `glob()` and `file()`, so Astro's own option checks still run, and attaches their options under `Symbol.for('vesper.loader')`.

Measured on Vite 8 SSR: Vite externalizes bare `astro/*` imports before any plugin's `resolveId` runs. So the loaders shim is wired in with a `resolve.alias` to a virtual module, and that module imports Astro's real loaders by absolute path. `astro:content` reaches the plugin normally, because it isn't a package name.

Any other `astro:*` module (for example `astro:env/server`) throws a plain-language error. The manifest then reports `content-config` and lists no collections; nothing crashes.

Schema functions are called with an `image()` that returns `z.string().meta({ vesper: { kind: 'image' } })`, made with the site's own `astro/zod`. Astro's real `image()` is an unmarked string transform.

Validation never uses these shims. Studio and cloud validation run the real schema (Phase 2 and later).

A test runs `astro sync` on the playground and checks Vesper's entry IDs and file paths against `.astro/data-store.json` for every collection. Generating the playground manifest takes about a second.

### 2026-10-17: Markdoc's config and options are read as Astro reads them

**The isolated loader reads `markdoc.config.*` (Astro's four names, in its order) and merges it with @astrojs/markdoc's own exported `setupConfig`, so Astro's heading node, `extends` and the HTML tag are included. The integration's options live only in its closure, so `astro.config` is loaded too, with `@astrojs/markdoc` aliased to a wrapper that records the options it's called with (`allowHTML`, `ignoreIndentation`).** Those options decide Astro's Markdoc tokenizer (`allowComments` always; `html` and `allowIndentation` with `allowHTML`), which Vesper then parses with. Parsing with Markdoc's defaults was wrong in both directions: jazzy's `{% comment %}` text inside `<!-- -->` became four undefined tags, and the playground's inline HTML became text the editor could retype. When `astro.config` can't be loaded on its own, Astro's defaults are assumed and an info diagnostic says so. The manifest keeps only schema parts: render targets by name, variables by their keys, never their values.

### 2026-10-17: Detect `reference()` by behavior, not shape

**A schema counts as an Astro reference when it is a pipe from a string-or-object union into a transform, and a probe parse of a string returns `{ id, collection }`.** Astro 6.4's union has three options; 7.x adds a number option. Matching the exact shape would break between majors, but the probe works on both.

### 2026-10-17: Refinements keep their base kind; transforms become raw fields

**`.refine()` and `.check()` don't change a field's kind or widget. `.transform()` and `z.preprocess()` make the field `unknown`, edited as raw YAML.** The spec's "custom transforms, refinements, unions → raw YAML" was written with Zod 3 in mind, where refinements created a separate effects wrapper. In Zod 4, a refinement is a check on the same schema, so its type is still known. Validation still runs the refinement (the blog hero's "alt text or decorative" rule, for example), and the editor shows the real control. A transform changes what the file holds into something else, so editing the parsed form would write the wrong value back.

### 2026-10-17: The field model extends the spec's shape with optional keys only

**`FieldModel` keeps every key from spec §6.3.1, and adds only optional ones:**
- `nullable`, `format`, `coerce`, `defaultDynamic`;
- `inferredWidget`, `unknownReason`, `extraKeys`;
- `hidden`, `readOnly`, `placeholder`, `autocomplete`, `safeToEcho`;
- `search` (Phase 2.9): `'hide'` marks the boolean from `fields.hideFromSearch()`;
- `discriminator` and `variants` (2026-10-26), for the one kind added since, `union`: a discriminated union of objects ("Blocks are a discriminated union of objects"). A union has no `children`; core's `childrenFor` picks a value's kind and `fieldChildren` lists every kind's, so a walker that doesn't know kinds skips them rather than misreading them. The manifest's version stays 1: the change only adds, and a studio only ever reads the manifest built with it;
- constraint details: `patternFlags`, `step`, `integer` and inclusive bounds.

The studio needs each of them to render the right control or message. They stay optional, so the spec's shape is still a valid model.
- **Date defaults** are almost always "now", so they get `defaultDynamic` and no stored value: a value frozen at build time would be wrong.
- **Meta** is copied only for known keys, and only if it's plain JSON. Functions in `widgetOptions` are dropped with a warning, and Vesper's internal `vesper` marker key never reaches the manifest.

### 2026-10-17: Widgets are resolved when the manifest is built

**The spec §6.3 resolution order (explicit widget, custom `match`, inference, raw) runs in Node while the manifest is built. The manifest stores the resolved widget and the inferred fallback.** Custom widgets' `accepts` and `match` are functions in `vesper.config.ts`, and functions can't go into a JSON manifest. Resolving at build means the studio only looks components up by name, and falls back to `inferredWidget` if a component fails to load. A check that throws counts as a rejection with a warning; it never crashes the build.

### 2026-10-17: The manifest is deterministic and hashed by content

**The manifest has no timestamps. It keeps the configs' own order, uses POSIX paths, and carries a SHA-256 of its canonical JSON (sorted keys), excluding the generator version.** The same site must produce the same bytes on Windows and Linux, so the snapshot test is meaningful and the cloud can tell a schema change from a Vesper upgrade. The playground's manifest is committed as a snapshot (`packages/astro/test/__snapshots__/playground.manifest.json`), so schema-mapping changes show up in review as a readable diff.

### 2026-10-28: Icon fields show their icons

**`fields.icon(names)` is `z.enum(names)` with the `icon` widget, and takes `select()`'s label forms. The file stores the name, and the site draws it. When the manifest is built, `vespercms` hands core a lookup into the site's own `lucide`, and the manifest's top-level `icons` holds the drawing of each name an icon field offers, once each, never all of Lucide. In the studio, the field is the kit's searchable Combobox, each icon beside its name, and the chosen icon in the field.** Both of Jeremy's Vesper sites picked Lucide icons from a select of names with no picture (60 on thosegeeks.com, 24 on vespercms.com). Jeremy chose a list with each icon beside its name (2026-10-28) over a grid of icons.
- One table for the manifest rather than drawings per field: thosegeeks.com offers the same 60 names in more than one field.
- Only core's walk of the schemas, after widgets are resolved and including forms, Markdoc hints and MDX props, knows which names are offered, so the integration loads `lucide` whenever it's installed (about 40 ms) and core looks names up. Collection icons are looked up there too, with their old messages.
- A name Lucide doesn't have is still offered by name, with one warning per field listing every such name; no `lucide` at all gives one warning saying to install it.
- Each picture is `aria-hidden`, and an option's accessible name is its words, so no option is an icon alone (spec §10.4). The kit's Combobox now validates with `aria-required` instead of the browser's own check, which marked a required field invalid on blur.
- Typing finds an option by its words: a labelled icon ("Code" for `code-xml`) isn't found by its Lucide name.

### 2026-11-09: `fields.time()` stores 24-hour `HH:MM`

**`fields.time()` is `z.iso.time({ precision: -1 })` with widget `time`: a time of day with no date, stored as `"18:00"`. The studio shows the browser's time picker (`<input type="time">`, blank until used, as dates are), which reads the editor's own clock, 6:00 PM in the US. Zod's `time` format infers the widget.** Jeremy's call, 2026-11-09 (gap 2): 24-hour text sorts as text, is the time input's own value, and means the same anywhere; the site formats it for visitors. Rejected: storing "6:00 PM" as people write it, which needs parsing to sort and is US-only. washcofair.com's schedule rows had been text checked against a pattern, since `fields.datetime()` would have asked for the same date twice per row.

### 2026-11-09: `fields.image()` with no helper, and `fields.reference()`, for tag and component schemas

**A Markdoc tag's `schema` hint in vesper.config.ts can hold a picture and another entry. vesper.config.ts has no `image` helper (only a collection's schema function gets one), and importing `astro:content` there breaks the studio's browser build, so `fields.image()` called with no helper marks `src` with Vesper's image marker and `widgetOptions.path: 'root'`, and `fields.reference(collection)` is a string with a reference marker the walker reads. Astro's own `image()` and `reference()` stay the way in content.config.ts, where Astro checks them.** Gaps 3 and 4 from washcofair.com (a gallery's photos, a sponsor block's sponsors). How such an image is stored: "A tag's image is a path from the site's root", under Images.

### 2027-01-01: A list's items are named as Astro names them

A `file()` list can name its items by `slug` instead of `id`. Two faults showed on jazzycabbages.com's affiliate list. Its four blank rows, kept to fill in later, all had the ID `""`, and the studio's list and the reference field stopped on the repeated key; Astro leaves such rows out, so `entryIdOf` now does too, and a save keeps them in the file. And a new item got an `id` made from its title beside the `slug` typed for it: Astro takes `id` first, so the two could differ and a reference would hold the wrong one. An item that says its own ID now gets no other.

### 2027-01-01: A tag's text attribute can be a reference

**A Markdoc `String` attribute whose `schema` hint is `fields.reference(collection)` is edited as a search of that collection's entries.** The hint was read only for `Array` and `Object` attributes, so an inline tag that names one entry, such as jazzycabbages.com's `{% affiliateLink slug="…" /%}`, showed a text box for an ID nobody remembers. Jeremy asked for it on 2026-12-31. The file keeps the plain ID, so no content or component changes, and the attribute follows an entry whose ID changes as any declared reference does. Any other schema on a `String` is still ignored: Markdoc's `type` and `matches` are what the site checks, and a second opinion could offer what the build refuses. `matches` with a list of values wins over the hint for the same reason.

The dialog puts the cursor in the search at once, before the entries have loaded, and React Aria closes a list for good if it's empty while someone types. So a list of entries now stays open while it's empty and says "Loading…" or "Nothing matches." (`Combobox`'s `emptyText`). For the same reason the field takes the chosen entry's name once it arrives even while it has the cursor (`FollowName`): it said "ada-moreno (not found)" otherwise.

### 2026-12-30: Starlight's docs are edited like any `glob()` collection

**Vesper stands in for `@astrojs/starlight/loaders` while it reads a site's content config, as it does for `astro/loaders`, and describes `docsLoader()` and `i18nLoader()` as the `glob()` they are: `src/content/docs` and `src/content/i18n`, with Starlight's patterns. `docsLoader()` also says where its pages are (`/:path`), which a `url` in vesper.config.ts overrides.** On a new Starlight site (0.43, Astro 7.5) with `vespercms@next` added as the docs say, the studio said "No docs yet." of a site with three pages: both loaders make their `glob()` only when Astro runs them, so Vesper saw a loader it didn't know. The route check now also counts a page an integration brought, since Starlight's own route draws every page; it warned that none could.

- Rejected: running the loader to see what it asks `glob()` for. It needs Astro's loader context, and its import of `astro/loaders` is outside the reach of Vesper's stand-in.
- Rejected: telling people to write `glob()` instead. A stock site should work as it is.
- `.mdoc` counts only where the site has Markdoc, as in Starlight. `.mdown`, `.mkdn`, `.mkd` and `.mdwn` are left out: Vesper doesn't edit them.
- A collection whose loader Vesper can't read now says so where its list would be, never that it's empty.
- Starlight's settings that most pages never touch (`sidebar`, `hero`, `editUrl` and so on) are on Details, since its `docsSchema()` can't say so. A site's own `placement`, in vesper.config.ts or on the field, comes first.

### 2026-12-30: A field with several kinds of answer is a choice

**A union whose value alone says which option it is (`z.union([z.boolean(), z.url()])`) is edited with a chooser of its kinds, "Yes", "No", "Web address", and then that kind's own control. The manifest keeps the field `unknown`, with `choices` beside it.** Starlight's schema has seven of these, and each was a box of raw YAML above the page's text; the playground's `series` was one too.
- The kinds are Yes, No, text, number, date and object. Several objects each need a required key no other has, which also names them ("Dark and light"). Several texts are one text, and where that leaves only one kind the field is simply that kind.
- A list, a record or a nested union among the options leaves the field raw: there's no short, true name to offer. So does a union of objects that share a literal key, which still gets its hint to become `z.discriminatedUnion`.
- A union that's then transformed is read by what goes in, since that's what the file holds.
- A kind chosen and left empty writes nothing. With a schema default, the default shows as chosen and there's no "Not set", as elsewhere. A switch whose key is left out now shows its default too: it showed Off where the site read On.
- A value of no kind on offer is edited as YAML, and stays so until the form is opened again, so the control doesn't change under someone's typing.
- Rejected: a new field kind. Every reader of the manifest would have had to learn it, and `unknown` is still true of one that hasn't.

### 2026-12-30: A new entry can go in a folder that's there

**In a flat `glob()` collection whose entries already sit in folders, a new entry's form asks for its folder: "Top level", or one that holds an entry. A copy starts in its original's.** Every new page was saved at the top of the collection, where Starlight's sidebar, built from folders, doesn't show it.
- It isn't asked where something else decides: a tree puts a page under its parent, and `newEntryPath` is the site saying where. It doesn't make folders; a new one is the site's structure, not one page's.
- An entry kept as `post/index.md` is in the folder above, so its own folder isn't offered.
- The API takes only a folder that holds an entry, and grants are asked of the folder chosen.
- Paths in a new entry are written from the collection's own folder until it's saved, then rewritten for where it lands, as a copy's are. A new child page in a tree had the same need and didn't have it: its pictures pointed one folder too high.

### 2026-12-30: A content config gets what Astro gives it

**Vesper reads `content.config.ts` in a Vite of its own, which now has the site's `vite.resolve.alias`, its `.env` values and `astro:env` (`node/astro-setup.ts`). What's built for the browser gets the aliases and public values only.** A site that used any of them built fine while its studio had no collections, or read the wrong folder without a word (tested on Astro 7.5.5).

- The integration hands over Astro's resolved config. The `vesper` command has none, so it reads `astro.config` first, through the same kind of server.
- `_vesper/schemas.js` and `_vesper/studio.js` are files anyone can read, so they get `PUBLIC_` names and `astro:env/client`. A config that imports `astro:env/server` gets no browser schemas: the hosted studio checks from the manifest, as it does whenever they can't be built, and the build says why.
- Known limit: Astro's `--mode` isn't in what an integration is given, so `.env.production` is read in a build and `.env.development` in `astro dev`.

### 2026-12-30: Starlight's asides are one block with a kind

**In a collection that uses Starlight's `docsLoader()`, `:::note`, `:::tip`, `:::caution` and `:::danger` are one block, "Note or tip", with a kind and a title. Any other site's `:::` stays text.** They're in most Starlight docs, and the studio showed the colons as words, where a new line in the wrong place would undo the box.
- Core reads them with micromark's directive extension, from the parser family it already uses, and only the `:::` container: Starlight prints a stray `:word` as written. Other names, and boxes nothing closes, are kept as written.
- One block, not four, so a note can become a warning. The kind is always written, and its settings change only the opening line. An `{icon="…"}` is kept but not offered: a name Starlight doesn't know fails the build.
- A box needs more colons than any inside it, so a save lengthens the outer one's when an aside, or a line of colons, goes in.
- Inside a list or a quote an aside in the file is still text, so the list stays editable as a list. Insert puts a new one after it ("A block goes after a list, never inside it").
- Rejected: asides everywhere. `:::` means nothing to Astro alone, so the box would show in the studio and not on the site.

### 2026-12-30: A block goes after a list, never inside it

**The writing view's lists and quotes hold only plain Markdown (`body/plain-blocks.ts`), and Insert puts a frame, card or table after the whole list or quote the cursor is in.** A list is saved whole, as Markdown, which has no words for a frame: one inserted in a list item was left out of the file, with everything written in it, and the studio said it was saved. The schema keeps them out, so pasting can't put one there either.
- An inline tag still goes where the cursor is.
- After an empty frame's settings close, the cursor is inside it. The frame used to be selected, so the first key typed replaced it. Escape selects it, to move or delete, and one with something in it is still selected when its settings close.
- Rejected: writing frames inside list items. The list would have to be spliced item by item, and Markdoc and MDX each indent theirs differently.

## Content files

### 2026-10-17: Saves splice edits into the original text

**A save changes only the bytes of the values that changed. Whole-block re-stringifying is a flagged fallback for constructs we can't splice (anchors, aliases, tags).** Measured on 988 real YAML frontmatter blocks from seven local sites: `yaml`'s `parseDocument(…).toString({ lineWidth: 0 })` changed 73 of them (unfolded `>-` strings, re-spaced flow sequences, re-quoting). The `yaml` CST round-tripped all 988 byte-for-byte. Spec §6.5 names the Document API, but its acceptance criterion is "no unrelated diffs," and only splicing meets it.

### 2026-10-17: Values are read the way Astro 7.4 reads them, and js-yaml must agree

**The editor reads YAML with `yaml`'s `parseDocument` using Astro 7.4's exact options (`customTags: ['timestamp'], merge: true, schema: 'core'`). A block is editable structurally only when js-yaml reads the same values. Otherwise it is source-only, edited as raw text.**

- Astro changed parsers in 7.4: `@astrojs/internal-helpers` 0.13 uses `yaml`, while Astro 6.x through 7.3 (0.10, 0.11) use js-yaml. The two disagree on real files:
  - Two domsys files with multi-line single-quoted inline SVG at column 0 parse in js-yaml and fail in `yaml`.
  - `!!float 1` reads as `1` in js-yaml and `"1"` in `yaml`.
- If the editor read with one parser while the site built with the other, a save could change what visitors see in a field nobody touched. Requiring agreement makes every structural edit safe on both Astro majors.
- The real cost is small: every block in the committed corpus is editable, and its values match Astro's own `parseFrontmatter` exactly (`test/yaml-read.corpus.test.ts`).
- The design first assumed js-yaml was the reader, because the Astro 7.3 install it was checked against still used js-yaml. The parity test against the installed Astro caught the change.

### 2026-10-17: "No unrelated diff" has a precise, tested meaning

**A save has no unrelated diff when:**
1. an unchanged save returns the input bytes exactly;
2. after trimming the common prefix and suffix, the bytes that changed for an edit at path P all lie within the lines holding P's key and value;
3. a frontmatter edit leaves every body byte alone, and a body edit leaves every frontmatter byte alone.

`packages/core/test/yaml-write.corpus.test.ts` and `entry-file.corpus.test.ts` check this:
- for every editable YAML block and entry in the corpus (165 real files from four sites, plus CRLF and mixed-EOL variants) and the fixtures;
- with one type-appropriate edit per top-level field, or its first nested leaf;
- re-reading every result to the intended value.

The anchors fixture is the one allowed exception, because it takes the flagged re-render fallback.

### 2026-10-17: TOML is read-only in v1

**Files with `+++` TOML frontmatter, and `.toml` data files, are read and shown but not edited.** No formatting-preserving TOML editor exists, and re-serializing would break round-trip fidelity. None of the sites in the corpus uses TOML. Revisit if a customer site needs it.

### 2026-10-17: A file's version is its git blob SHA, in every storage mode

**`StorageAdapter` versions are git blob SHA-1s, computed with Web Crypto.** Local, GitHub and cloud modes then agree on what "this exact file" means. A cloud draft's `base_sha` (spec §8.2) is just a version, and conflict checks are a string comparison. One shared validator (`storage/validate.ts`) applies the same rules in every adapter, and the contract suite (`@vespercms/core/testing`) proves each adapter follows them.

### 2026-10-17: A `file()` entry's version is its own, not the file's

**Entries of a `file()` collection share one file, so each entry's version is the git blob SHA of its canonical JSON (prefixed `entry:`), not the file's SHA.** Two people editing different authors in `authors.json` don't conflict. The save still re-reads the file, checks the entry's version, locates the entry by id and commits with the file's current SHA as the expected version, so a write can't race another one.

### 2026-10-17: Appending to a JSON array splices the item in, shaped like its neighbours

**jsonc-parser reformats the previous item when it inserts into a multi-line array, which is an unrelated diff. The writer now inserts the new item itself, on its own line at the last item's indent: one line if the last item is one line (keeping `{ "a": 1 }` or `{"a":1}` spacing), indented over several lines otherwise.** Found by the first `file()` collection create test; covered in `json/write.test.ts`.

### 2026-10-17: Local saves are best-effort atomic

**`LocalStorage.commit` checks every change first, writes new contents to temporary files and renames them into place, and restores the originals if any step fails.** Filesystems have no multi-file transactions, so a crash in the middle of a save can still leave part of it applied. Git shows exactly what happened, and local mode is a developer's own machine. It never lists or writes `node_modules`, `dist`, `.git`, `.astro` or `.vesper`.

Amended in Phase 2.5: on Windows a rename over a file fails with `EPERM` for a few milliseconds while anything else has the file open, and right after a save the dev server's watcher reads it (antivirus does the same). In repeated studio e2e runs, a few saves in a hundred failed this way. The rename is now retried on `EPERM`, `EACCES` and `EBUSY` for about a second and a quarter, as graceful-fs does, and a temporary file is removed if the save fails anyway, so none is left in the content folder.

### 2026-10-17: Line endings are pinned to LF, and fixtures are byte-exact

**`.gitattributes` sets `* text=auto eol=lf` and marks fixture folders `-text`.** Git for Windows ships `core.autocrlf=true`, which rewrites every working-tree file as CRLF. Real sites contain CRLF and mixed-EOL files (domsys has 56 files committed as CRLF), and the serializer must preserve whatever it finds. So test data has to reach the tests exactly as committed, on Windows and Linux alike.

### 2026-10-17: A tag is edited one attribute at a time; new tags use one house style

**`editMarkdocTag` and `editJsxTag` change one attribute's value bytes, remove an attribute with the whitespace before it, or insert a new one after the nearest earlier attribute in schema order. Everything else in the tag (other values, quoting, spacing, order, multi-line arrays) stays byte-identical. A value set back to its default is removed. New tags put attributes in schema order and leave out defaults and empty values.** Markdoc records no attribute positions, so a scanner finds each span, and its reading must agree with Markdoc's `parseTags` before anything is changed; MDX openings are read by micromark, which records positions. Markdoc strings are double-quoted with Markdoc's only escapes (`\"`, `\\`, `\n`, `\r`, `\t`). JSX strings are `"…"`, then `'…'`, then `{"…"}` when they hold both quotes or an `&` (JSX decodes character references in quoted attributes); other values go in braces. Brace values are read as plain JavaScript literals; anything else is code, kept and never edited. Rejected: `Markdoc.format()` on a changed tag, which normalizes the whole tag and, run on the file, the whole document (spec §6.5.1).

### 2026-10-17: Trailing whitespace belongs to the gap after a block

**A Markdoc block's range stops at its last non-whitespace character. Trailing spaces on its last line, and the blank line Markdoc counts into a list, belong to the gap after it, which a save keeps.** Rewriting a block used to drop them (the serializer trims), an unrelated diff the jazzy corpus suite found in seven files. mdast already ended blocks there.

### 2026-10-18: Lists that are edited and resized change item by item

**When a list is reordered, or edited and resized at once, the writer now compares the items both versions share by position, then pushes or deletes at the end. It used to replace the whole list.** (Amended 2026-10-25: items that moved now move their text as it is, and comparing by position is the fallback; "A moved list item moves its text as it is", below.) Replacing re-renders it, and at a file's root that dropped `_order.yaml`'s comment and turned `vesper.redirects.yaml`'s one-line flow maps into block maps. A new item after one-line flow maps is written as one too (`- { from: /a, to: /b, status: 301 }`), as JSON arrays already shaped new items like their neighbours. The corpus suites pass unchanged: every changed byte still lies within the lines of the values that changed.

### 2026-10-18: A new key beside one-line flow maps is one too

**When a key is added to a block map whose last value is a one-line flow map (or flow list), the new value is written the same way.** Adding a wide crop beside `square: { x: 0.40, y: 0.10, w: 0.45, h: 0.675 }` used to write a five-line block map. It's the map counterpart of Phase 2.6's rule for list items after one-line flow maps. Beside block maps nothing changes, and the corpus suites pass unchanged.

### 2026-10-25: A moved list item moves its text as it is

**In a YAML or JSON data list, an item that moved takes its own text with it. The list diff matches items up: unchanged ones where they are, then unchanged ones wherever they went, then each changed one as an edit of the unused old item it most resembles. Old items left over are deleted, and new ones are pushed. Then a new `order` patch rearranges the list, applied after all the others: each item's text goes into the slot it belongs in, so its quoting, block scalars and inner comments move with it. Comments between items stay where they were, as before. A list that can't be moved that way (a flow list, anchors), or a result that wouldn't read back exactly, falls back to comparing by position, as before.** This amends "Lists that are edited and resized change item by item".

Why: rows made moving an item one key press (Alt+↑/↓). Compared by position, every item a move passed was rewritten with its neighbour's value in its own style. Moving the playground About page's first section down turned the second section's `|-` block scalar into a quoted string. Matching by resemblance also edits the right item when one item is removed and another edited in the same save.

Rejected:
- Leaving positional diffs for reorders, with their noisy changes.
- Moving whole line ranges, comments between items included: a comment above an item can as easily be about the list's position as about the item.

### 2026-10-25: A list attribute written one item per line changes item by item

**When a Markdoc attribute's list was written one item per line:**
- a changed item rewrites only its own line;
- a new item is written in the same layout after the last;
- a removed item goes with its line;
- a moved item moves its line as it is.

**Any other layout is written whole, as now. The result must read back as intended, or the save is refused. `editJsxTag` does the same for array props (call M2).**

Why: `editMarkdocTag` writes a changed value with `markdocValue`, on one line. Changing one answer in Jazzy's seven-question `faq` would rewrite about 2,200 characters as a single line, against "No unrelated diff". `editJsxTag`'s `JSON.stringify` does the same. It's the attribute counterpart of "Lists that are edited and resized change item by item".

Rejected: always writing the whole value.

Built 2026-10-25. Two of Jazzy's nine FAQs write each question over several lines, one key per line, so that layout is handled too: a changed object rewrites only its changed keys' lines, and a new one is written one key per line like its neighbours. All nine now change by one line for one changed answer.

### 2026-11-09: A line break is written as a backslash

**Every hard break the writing view writes, in the body and in Markdown fields, is `\` and a newline (`LineBreak`, `body/hard-break.ts`), never Tiptap's two trailing spaces, and a break at the very end of a block is dropped. Markdown, MDX and Markdoc all read a backslash line as a break.** Two breaks in a row as spaces left a line of nothing but spaces, which Markdown reads as a blank line: the paragraph came back as two, so the writing view kept it as "Formatted text, kept as written", and a save from the editor split it (gap 8, washcofair.com's ticket prices). A break at a block's end shows nothing, and as a backslash it would read back as a literal `\`. Rejected: a backslash only for the second of two breaks, which would mix two spellings in one file; trailing spaces also don't survive editors that trim them.

### 2026-12-30: Typing in a wrapped paragraph keeps its newlines

**`LineBreak` gives ProseMirror a `domParser` that reads typed text with its newlines (`KeepNewlines`).** Tiptap marks its hard break as `linebreakReplacement`, and ProseMirror then reads a newline in a paragraph as a hard break whenever it reads a change back from the page. One key in a paragraph wrapped at 80 columns, as most docs are, wrote a `\` at the end of a line, and the site showed a break nobody typed. Rejected: turning `linebreakReplacement` off, which unwraps the line on the first key and loses the breaks when a paragraph becomes a code block or back. Pasting reads through `parseSlice`, which is unchanged.

### 2026-11-09: Links to other sites open in a new tab, site-wide

**`links()` from `vespercms/markdoc` replaces Markdoc's `link` node in a site's markdoc.config.mjs: a link to another host opens in a new tab (`target="_blank"`, `rel="noopener noreferrer"`) and ends with a visually hidden "(opens in a new tab)" for screen readers. `site` keeps full links to the site's own host in the tab; `newTabLabel` changes the words. Links within the site, email and phone links stay in the tab. The studio reads only a node's attributes, so the transform is invisible to it.** Jeremy's call, 2026-11-09 (gap 13): Markdoc can't carry an attribute on one link (an annotation attaches to the paragraph around it), so per-link "open in a new tab" would have needed an inline tag Vesper defines or raw HTML the writing view keeps as written. A rule for the site needs nothing per link, and says so to screen readers, which a per-link option left to editors often doesn't.

## URLs, hierarchy and redirects

### 2026-10-18: The redirects file lives at the site root

**`vesper.redirects.yaml` sits next to the site's `astro.config`, not at the repository root (spec §6.15.5 says "repo root").** For a normal site they're the same folder. In a monorepo or an agency repository holding several sites they aren't, and redirects belong to one site: its URLs, its build, its host's output. The integration knows the site root and has no reliable way to find the repository's. The playground already keeps the file there. Confirmed with Jeremy.

### 2026-10-18: Page trees have no default depth limit

**`maxDepth` is an optional per-collection setting in `vesper.config.ts` (`pages: { tree: true, maxDepth: 4 }`), with no default.** A built-in limit would refuse legitimate moves on sites nested deeper than we guessed: the playground is four levels deep, and university sites often go further. When a site sets it, a move or new page beyond it is refused before anything is written, with a plain message ("Pages can be at most 4 levels deep here"). Confirmed with Jeremy.

### 2026-10-18: One URL module, keys inside, Astro's URLs outside

**Every URL-aware feature goes through `@vespercms/core/urls`: "View on site", the link picker, moves, redirects, breadcrumbs and the `vesper:content` helpers, in the studio, the dev server and the build alike.** Inside, a page's address is a *key*: a site path with no base, query, hash or trailing slash (`/academics/nursing`, and `/` for the home page). The redirects file stores keys. Outside, `formatUrl` writes what a browser asks for: Astro's `base` in front, and a trailing slash when `trailingSlash` is `always`, or `ignore` with `build.format: 'directory'` (Astro's defaults).
- `:path` drops a trailing `/index`, and a top-level `index` is the root. Astro's glob loader already gives `foo/index.md` the ID `foo` but keeps a top-level `index.md` as `index`, so both spellings land on the same page (spec §6.15.1, "Index IDs").
- Date tokens read a date at midnight UTC (YAML's `2026-10-17`) as that calendar day everywhere, and other times in the site's `timeZone`, else UTC, so the studio and the build can't disagree about a post's year.
- A function-form `url` runs where `vesper.config.ts` is loaded (the dev API, the build, `vesper:content`, and since Phase 3 the browser's services in GitHub mode and the cloud). The studio's own bundle doesn't run it, so until 2026-10-26 those entries had no "View on site" there. Since then the editor finds such an entry's address in the site's page list (`listPages`), which each mode already works out with the site's functions for the link picker ("Duplicate starts an unsaved copy that keeps the original's text").

### 2026-10-18: Redirects point at the page's exact URL

**A redirect's target is written in the page's canonical form, `/academics/nursing/`, never the bare key.** Measured on `scripts/static-server.mjs`, the plain host: `/programs/nursing` first gets the host's own slash redirect to `/programs/nursing/`, then Astro's meta refresh. If the refresh pointed at `/academics/nursing`, the host would add a third hop. Astro passes a string destination through untouched (it adds no base), so Vesper adds the base itself.

### 2026-10-18: Cleaning the redirects file

**`cleanRedirects` runs every time the file is written and at every build:**
- an entry that isn't a redirect is kept in the file untouched but not used, with a warning, so a hand edit is never silently lost;
- a repeated `from` keeps the later entry;
- a redirect whose `from` is a real page again is dropped, with a warning: the page wins;
- a cycle is removed whole, including a redirect to itself;
- chains collapse onto their final address, and the result is temporary (302, or 307 after a 308) if any hop was, because the final address isn't permanent then;
- a target on the site that's neither a page nor a redirect is flagged, never removed: it may be a file or a route Vesper can't see.

The build cleans against every content URL and every static route in `src/pages`. Routes aren't resolved yet when Astro's config is set up, so at that point the static routes are read from the files in `src/pages` (no `[params]`, no `_` names, as Astro does). The dev API uses Astro's resolved list.

### 2026-10-18: Host rules, and when HTML redirect pages are skipped

**Astro's HTML redirect pages are the universal default (D16). Native rules are added when the host is detected (`NETLIFY`, `CF_PAGES`, `VERCEL`) or named in `redirects.native` (`apache`, `nginx`), and URLs a native rule covers get no HTML page.**
- Netlify's `_redirects` uses the forced form (`301!`), and Vesper's block goes first, since the first matching rule wins.
- Cloudflare Pages has no forced form, so each old URL gets a rule with and without the slash.
- Apache gets `RedirectMatch` (mod_alias, so no mod_rewrite), matching with or without a slash, between `# BEGIN vesper` and `# END vesper` in `dist/.htaccess`, after whatever `public/.htaccess` held.
- nginx gets `location =` blocks in `dist/_vesper/nginx-redirects.conf`.

Vercel is the exception. It reads `vercel.json` before the build runs, so rules written during the build never apply (reported in Vercel's community forum and a Vercel-hosted write-up; Vercel's own docs don't say). So the studio keeps the site's `vercel.json` in step whenever it writes the redirects file, in the same change set, replacing only the entries whose `source` is one of Vesper's old or new addresses. At build, only redirects already in `vercel.json` count as covered; the rest keep their HTML page. Confirmed by Jeremy, 2026-10-19.

`dist/_vesper/redirects.json` lists the cleaned redirects: the input for the S3 deploy template (Phase 9, spec §6.16), which sets each redirect page's website-redirect metadata.

Rejected: serving redirects in `astro dev`. Merging them into Astro's config there means watching the redirects file, and Astro restarts the dev server when a watched file changes, which would reload the studio after every move.

### 2026-10-18: A move is one change set, validated first

**Moving or renaming a page moves its whole folder (or its one file) with every file in it, in one change set: the moves, both parents' `_order.yaml`, the redirects file with a redirect for every page that moved, every file whose links changed, and `vercel.json` when the site has one.** In local mode that's one set of renames; in GitHub mode it will be one tree.

Before anything is written, a move is refused in plain words for:
- a bad address segment;
- a move into its own subtree;
- an address another page in any collection has;
- an address a static route in `src/pages` owns ("/contact/ is already a page on this site that isn't edited here (src/pages/contact.astro).");
- `/admin` or `/_vesper`;
- `maxDepth`;
- a page whose frontmatter sets its own `slug` (its ID doesn't follow its file, so moving the file wouldn't move the page).

A page with no folder that gains a child becomes `page/index.md` in the same change set, at the same URL. New pages in a tree go through the same address checks. A new or moved page goes at the end of its new parent's `_order.yaml` when the folder has one; folders without one keep sorting by title.

### 2026-10-18: Which links a move rewrites

**A move rewrites links to the old addresses in every content file on the site, entries and non-entries (partials, drafts) alike:**
- Markdown links, images and reference definitions;
- `href` and `src` in raw HTML;
- Markdoc and MDX attributes whose string value is an old page URL;
- frontmatter fields shown with the URL widget, at any depth.

Each change replaces only that address's bytes and keeps its shape: base or not, trailing slash or not, `?query` and `#hash`, angle brackets. Links relative to the page's URL (`nursing/`, `../apply/`) become root-relative when either end moves, the one form that can't be misread from the new place. References relative to the *file* keep pointing at the same files when the file moves or its target does: images, MDX `import` paths, Markdoc `{% partial file %}`, and frontmatter values starting with `./` or `../`. Links inside code are left alone, and a destination with escapes or entities is skipped (it would need decoding to compare). The confirmation counts links on other pages only. Attributes are matched by value, not by declared type: a tag attribute holding exactly an old page URL is a link in all but name.

Not built: §6.15.6's optional build check for internal links that resolve to nothing. It overlaps "weekly broken-link checks" on the do-not-build list, and moves already rewrite the links they break, so Jeremy decided on 2026-10-19 not to build it.

### 2026-12-31: A change of address takes its links along in every collection

**When a save gives an entry another address (its own `slug`, or a field its collection's `url` names), the same change set rewrites every link to the old address and adds a redirect, exactly as a page's move does.** Only moves in a page tree did before, so a post's new slug broke every link to it, and visitors with the old address got a 404. `ContentService` finds the change through `TreeHooks.addressChange`, and `PageService.followAddress` works out the rest over the site with the entry's new file already in place, because its own text, or its neighbours' in a `file()` collection, may link to it. An address another page has is refused, as a move to one is.

- **The editor asks first, in the words a move uses:** the old and new address, how many links on other pages change, and that visitors are sent on (`SaveRequest.address`: `ask`, then `follow`). With no links to change and nothing public, there's nothing to ask.
- **A cloud draft doesn't save itself with a new address.** Saved as it's typed, a slug would write a redirect for every pause. The status says "Not saved yet: its address changes", and "Save draft" is there until it's saved, or Publish does it. The rest of what's typed waits with it, kept on the device.
- **No redirect from an address that was never public** (`StorageAdapter.neverPublished`, the cloud's only): links in other drafts still follow.
- **Someone who can't edit the whole site saves only the entry,** and is told that links to the old address will stop working (the redirects file is the whole site's: "Page moves stay with whole-site editors"). Refusing would take away a change they could make until now.
- An entry that loses its page, or gets its first, changes nothing else.
- **Links inside Markdown fields follow too (2027-01-02),** such as a recipe's notes or a block's text: the same dialog writes them as in the body, and until then a page's move left them leading to its old address. Only page links change there. What a picture's path is relative to is the site's own code's business.

### 2026-12-31: References follow an entry whose ID changes

**When an entry's ID changes, because its page moves or its `slug` is edited, the same change set gives every reference to it the new ID.** A reference field holds an ID, so a renamed author or a moved page dropped out of every entry that named it, and Astro only warns in the build's log. `rewriteValues` and `rewriteBody` carry it (`LinkContext.ids`), beside the links they already rewrote: reference fields at any depth, lists and blocks included, in every collection, and in the settings of Markdoc tags and MDX components whose schemas declare one. Only a declared reference changes. Unlike an address, an ID such as `ada` is also an ordinary word, so it's never matched by value.

- **An entry with no page is asked about too,** since authors and venues are what references name most: "Its slug changes from “ada” to “ada-l”. 3 entries that use it will be updated." (`AddressChange.id` and `references`; `from` and `to` are null when no address changes.) A cloud draft waits for it as it does for an address, and a collection nothing can refer to is never held or asked about.
- **A slug another entry of the collection has is refused** where references can hold it: the two entries' references would become one's, and changing the slug back couldn't part them.
- **A stored reference keeps its shape:** an ID, or an object with `id` or `slug`. A list written over several lines changes one line.
- **A form that's open follows (`entryRenamed`, `followRename`).** An author just picked in a post and renamed in the pane beside it was in no file yet, so the post's save would have named an entry that was gone.
- **Someone who can't edit the whole site** still saves only the entry, and is told that entries that use it will lose it.
- An entry of a `file()` list is named by its own `id`, so a save that changes it now answers with that entry. It answered with the first in the file.
- Not covered: a reference in a field shown as raw YAML, one in a tag's setting that holds a variable or a function, and IDs written in a template (`getEntry('authors', 'ada')`), which only a developer can change. Deleting an entry still leaves references to it.

### 2026-12-31: The link picker shows the site's pages at once

**A text link's dialog and a URL field's "Choose a page…" share one picker (`PageList`, on the kit's `SuggestList`): a field with the site's pages listed under it from the start, each with its address.** The old link dialog listed them only once something was typed, and read as a box for web addresses (Jeremy didn't know it could find pages). A title that matches comes before a page that only has the words in its address. An address that is one of the site's pages is named under the field ("Links to the page “Nursing”."). Typing any address still works, and Enter adds it.

- With nothing selected, the page's title (or the address) goes in as the link's words. It did nothing before, and said nothing.
- The list is in the dialog, not a popover over it, so it never covers "Add link".
- The field is a `combobox` whose list never takes focus; the arrow keys go through it.
- `usePages` reads the pages again after every save and as a picker opens. Read once and kept, the list offered a moved page's old address until the studio was reloaded.

### 2026-10-18: `vesper:content` embeds each folder's order

**The site helpers (`getTree`, `getChildren`, `getBreadcrumbs`, `getUrl`) run the same code as the studio over Astro's entries. The virtual module embeds the URL settings, each collection's pattern and title keys, and its parsed `_order.yaml` files as JSON. It imports `vesper.config.ts` only when a collection uses a function-form `url`.**
- Embedding keeps the helpers free of `node:fs`, so they'll run unchanged where previews render on Workers (Phase 7).
- In `astro dev`, a changed `_order.yaml` invalidates the module and reloads the site's pages, with no `triggeredBy`, so the studio ignores it.
- Titles come from the collection's title-like string field, then `title` and `name`.
- Unlisted children sort with `Intl.Collator('en', { numeric: true })`, fixed so a build server and an editor's browser order alike ("Step 2" before "Step 10").
- Breadcrumbs run from the home page to the entry, both included. A folder with no section page is a crumb with `url: null`.

Parity between dev and build is tested by comparing `/site-tree.json` from both.

### 2026-10-18: Route checks come from Astro's resolved routes

**`astro:routes:resolved` (Astro 5 and later, so 6 and 7) gives each route's pattern, regex, parameters, type and origin. Static routes are the project's own pages and endpoints with no parameters; Vesper's injected `/admin` and redirect routes don't count.** In dev the check runs alongside startup rather than holding it up, and logs each message once. At build it records in the manifest, for each collection, the route that renders most of its URLs (`collections[].route`, for previews), and warns about URLs no route can produce. A flat collection kept in folders gets a hint, in dev only, to set `tree: true` (spec §6.15.2, "the editor suggests").

### 2026-10-28: Cloudflare Workers static assets is a host Vesper knows

**Workers Builds' `WORKERS_CI=1` adds the existing `cloudflare` target, as `CF_PAGES=1` does: Workers static assets read `_redirects` and `_headers` from the assets folder as Pages does. A Workers site built anywhere else names it with `redirects: { native: ['cloudflare'] }`. `site/hosting.mdoc` has a Cloudflare Workers section: a `wrangler.jsonc` with `assets.directory`, `not_found_handling: "404-page"` and the `html_handling` that matches the site's `trailingSlash` and `build.format`.** Porting thosegeeks.com, which runs on Workers static assets, found neither. Checked against Cloudflare's docs (2026-10-28): Workers Builds injects `CI`, `WORKERS_CI=1` and `WORKERS_CI_*` by default, though a project can override them (developers.cloudflare.com/workers/ci-cd/builds/configuration/); `_redirects` and `_headers` go in the assets folder, aren't served, and don't apply to responses from Worker code (…/workers/static-assets/redirects/, …/headers/).
- Rejected: having Vesper's own workflow set `WORKERS_CI`, or a variable of Vesper's, so detection works outside Workers Builds. It would pass for Workers Builds; the config line says what's meant.

### 2026-11-09: A `url` function may return nothing, and `getSingleton` reads a singleton

**A `url` function in vesper.config.ts may return `undefined` or `null` for an entry with no page of its own; core already read anything but a `/` path as no URL, and only the config's type is wider. `getSingleton(collection)` in `vesper:content` returns a singleton's one entry, whatever its file is called, read through `getEntry` so dev records the page as showing it; it throws for a collection without `singleton: true`, and in a build a draft singleton is `undefined`, as `getEntry` would give.** Gaps 11 and 15 from washcofair.com: schedule-only fair events returned `""` to say "no page", and reading Fair settings needed its file name.

## Images

### 2026-10-18: Astro hands `position` to Sharp unchanged, so focal points go into `style`

**`<Img>` never passes a focal point as Astro's `position`. It writes it as an inline `object-position` style, and sends Sharp only one of Sharp's own anchor keywords.** Spec §6.6.5 asked this to be checked first. Measured with real builds on Astro 7.4.0 (Sharp 0.35.5) and on the Astro 6 fixture's 6.4.8 (Sharp 0.34.5), which behave the same:
- `position` and `fit` reach the image service untouched: in the transform at build, and as `position=` and `fit=` query parameters on `/_image` in dev. Sharp uses them only when both `width` and `height` are set, as `resize({ fit, position })`.
- Sharp accepts only its own keywords there: `top`, `right top`, `left`, `centre` and so on, plus `entropy` and `attention`. `position="62% 35%"` fails the build with "Could not transform image" (Sharp: "Expected valid position/gravity/strategy for position but received 62% 35%"), and the same image is a 500 in dev. So does CSS's own keyword order, `"top right"`.
- `layout` makes it worse: Astro then sets `fit: cover` and `position: center` by default, and every `srcset` width carries both a width and a height, so `position` reaches Sharp for every responsive image.
- On the page, `position` becomes `data-astro-image-pos`, and Astro's stylesheet has rules only for keyword pairs. `62%-35%` matches nothing, so a percentage would do nothing in CSS even if Sharp accepted it.
- An inline `style="object-position: 62% 35%"` passes through to the `<img>` and beats Astro's layered rule. It doesn't move a server crop: with `width` and `height` set, Sharp cuts the centre (or the keyword's anchor) first.
- `fit` maps to Sharp's own names (`contain` becomes `inside`, `none` is dropped). `fit="contain"` with 400×400 wrote a 400×267 file into an `<img width="400" height="400">`.
- A transform key Astro doesn't know (`crop`) reaches the service, but it isn't in the hashed properties, so two different crops of one image shared one output file. It also leaked into the page as `crop="[object Object]"`.

What follows for Phase 2.7:
- With the crop wrapper, `<Img>` sends a normalized `crop` rectangle; the wrapper adds `crop` to the hashed properties, to `/_image` URLs and their parsing, and keeps it out of the HTML attributes.
- Without the wrapper (turned off, or a host's image service), `<Img>` asks for the ratio's exact width and height, which is Astro's own server crop. With Astro's Sharp service it also picks the anchor keyword nearest the crop Vesper would have made. The focal point, relative to whatever was cut, goes into `style` as `object-position`.
- A fluid image (no ratio) gets no server crop, only the `object-position` style.

### 2026-10-18: Crops are cut by a step inside Astro's Sharp service

**`vespercms/image-service` is Astro's own Sharp service plus one transform option, `crop`. It cuts the rectangle out of the upright image (`rotate()` then `extract()`), passes the result as a lossless PNG to Astro's own `transform`, and leaves everything else to it: formats, quality, `srcset`, the build's cache. Images without a crop go straight to Astro's transform, byte for byte.**
- Astro hashes only the properties a service names (above), so `propertiesToHash` is Astro's list plus `crop`. `getURL` adds `crop=x,y,w,h` to `/_image` and `parseURL` reads it back, so dev crops too. `getHTMLAttributes` drops it, or it would reach the page as `crop="[object Object]"`.
- The rectangle is measured on the image as browsers show it, which is what the studio's previews and dialog measure. An EXIF-rotated photo is turned upright before the cut (tested with the playground's orientation-6 sample).
- SVG and animated images are never cropped: Astro passes them through or animates them, and Sharp's `extract` would break an animation.
- Cutting into Astro's input rather than reimplementing its transform means a new Astro option or encoder setting keeps working. The cost is one extra decode and a PNG encode (level 0) per cropped size, at build time only.

**The integration installs it only where the site uses Astro's own Sharp service**: the one service, or either target of Astro 7.4's `{ build, runtime }`, keeping the service's `config`. A host's service (Cloudflare, Netlify, Vercel) or a site's own is left alone. The build log says the step is on and how to turn it off, and `vesper({ imageService: false })` turns it off. It's an integration option, not a `vesper.config.ts` key, because it changes Astro's own config in `astro:config:setup`, beside `image.service`, before Vesper reads `vesper.config.ts` at all.

`sharp` is an optional peer dependency of `vespercms`: the step loads the copy Astro's own service loads (Astro lists it as an optional dependency), and a strict installer such as pnpm only lets a package import what it declares. Confirmed by Jeremy, 2026-10-19.

In this workspace the Astro 6 fixture's crop step loads the root's Astro 7 Sharp service, because `vespercms` resolves `astro` from its own folder; a published install resolves the site's own Astro. The fixture test still proves what differs between majors: the service swap, Astro 6's hashing and build step calling `transform` with `crop`, and `<Img>` compiled by Astro 6.

### 2026-10-18: `<Img>` asks Astro for the crop, never for a percentage

**`<Img>` and `getImg()` (`vespercms/components`) hand Astro's own `<Image>`, `<Picture>` and `getImage()` what each mode needs, worked out by `planImg` and `planArt` (`vespercms/images`), which run in Node without Astro and are unit-tested:**
- A ratio comes from `ratio` (a name from `images.ratios`, or a number) or from a fixed `width` and `height`. Only a named ratio can have a manual crop.
- With the crop step: the ratio's exact width and height, and `crop`. Without it, on Astro's Sharp service: the same size (Astro's own server crop) and `position` set to the nearest of Sharp's anchors, which `sharpAnchor` picks from the crop Vesper would have cut. On any other service: the size alone. Which service renders the page comes from `imageConfig.service.entrypoint` in `astro:assets`, per environment on Astro 7.4.
- The focal point always goes into `style` as `object-position`, measured within whatever was actually cut, so a stylesheet that boxes the image differently still keeps the subject in frame. The site's own `style` wins.
- `srcset` widths stop at the crop's own width, as Astro stops at the original's: a 1080-pixel square is never offered as 1440w. With a `layout` and no `widths`, the widths follow Astro's own rule from its breakpoints, against the crop's width.
- Art direction is a `<picture>` built with `getImage()`: a `<source media>` per breakpoint in the order given (one per format), each with its own crop and its own `width` and `height`; then the base ratio's sources and the `<img>` in the fallback format Astro's `<Picture>` would choose.
- A ratio name the site doesn't declare fails the build, naming the ones it does.

The component ships as source (`components/Img.astro`, like the `/admin` page) for the site's own Astro to compile, and `virtual:vesper/images` gives it the site's ratios. `check:dist` can't import an `.astro` file, so its published path is covered only by the fixtures' builds.

### 2026-10-18: Ratios and stored values

**Ratios are declared once in `vesper.config.ts` (`images.ratios`, width / height) and reach the studio and `<Img>` through the manifest's `site.images`, which also lists the built-in `og` (1.91:1) unless the site redefines it.** An image field that lists a ratio the site doesn't declare gets a warning. `images.maxUploadEdge` now reaches the studio's upload hygiene; it was fixed at 3000 pixels.
- A focal point is stored with two decimals, the 1% steps the control moves in; a crop with four, a tenth of a pixel on a 1,000-pixel image. Both are one-line flow maps, as in the spec.
- A stored crop whose shape no longer matches its ratio (the image was replaced by one of another shape) is trimmed to the ratio around its own centre, never grown.
- Applying the crop dialog untouched over a ratio with no manual crop writes nothing, so the focal point's crop isn't frozen by accident. "Reset to focal point" removes the ratio's crop, and removing the last one removes `crops`.

### 2026-10-19: Replacing an image clears its geometry, not its words

**When the image field gets a different image from the picker (chosen or uploaded), it drops `focus` and `crops` and keeps `alt` and `decorative`. A note beside the alt text, or beside the decorative option when that's set, says "You replaced the image. Check that the alt text still describes it." (or "that it's still decorative"). The note goes once the editor changes either one.** Phase 3's real-world check found the problem: replacing changed only `src`, so a new picture went live with the old one's description, focal point and crops, in every mode. No rule caught it, because the alt text wasn't empty. Jeremy chose this on 2026-10-19 over clearing all three (the missing-alt check would then ask for new words) and over leaving it as built.
- A focal point and crops are positions on one picture. On another they point at nothing in particular, and a crop of the wrong shape is trimmed (above). Setting them again takes seconds.
- Alt text is words an editor wrote for this page, and a replacement is often the same subject: a better photo of the same scene. Clearing it would throw good words away. Keeping it silently is how the old description went live, so the note asks for a look.
- The note is text beside its field and part of that control's description, like the rules' notes, but it isn't a rule. No check can tell whether words still describe a picture, so the note isn't counted, never blocks a save, and stays out of the live status. It lives in the studio, not the file, so it's gone after a reload.
- A first image (nothing to clear), the same image again (not even how its path is written) and a plain `image()` field, which stores only a path, change nothing.

### 2026-10-28: `<Img decorative>`, and an `alt` prop fails the build

**`decorative` on `<Img>` and `getImg()` renders `alt=""` whatever the field says. An `alt` prop throws, saying to pass `decorative`; alt text otherwise comes only from the field, as spec §6.6.5 has it.** A picture can be content on its own page and repeat the words beside it elsewhere, such as a cover inside a link card whose title follows. `<Img alt="">` silently rendered the field's alt, so thosegeeks.com had to pass `image={{ ...cover, decorative: true }}`. Jeremy chose this over letting `alt` override the field (2026-10-28): a template's own words would replace the editor's on every page, out of the studio's sight. The prop's type is `never`, so `astro check` catches it before the build does.

### 2026-10-28: The crop step loads the sharp Astro loads

**`loadSharp` in the crop step loads `sharp` from where Astro's own Sharp service module is (`import.meta.resolve('astro/assets/services/sharp')`), with Node's own `require` from there, not from `vespercms`.** Installed from npm into a site whose own `sharp` (0.34) wasn't the one Astro 7.4 brings (0.35, under `astro/node_modules`), the crop step loaded one copy and Astro's service the other, and a second libvips in one process fails to load: every image after the first crop failed with Astro's "Could not find Sharp" (ERR_DLOPEN_FAILED on Windows). The workspace has a single `sharp`, so only an install from packed tarballs showed it. `require`, not an `import()` of the file's path: in `astro dev`, Vite's module runner transforms a path it's given instead of handing it to Node, and the first fix failed there, which the studio e2e's "Edit this page" test now checks by the hero's width. Where Astro can't be resolved that way, it falls back to a plain `import('sharp')`.

### 2026-11-09: A tag's image is a path from the site's root

**An image chosen in a Markdoc tag's settings (`fields.image()` with no helper) is stored as a path from the site's root, `/src/assets/barn.jpg` (`rootReference` in core), not relative to the entry as frontmatter images are. `<Img>` and `getImg()` resolve a `/src/…` path at build through a lazy `import.meta.glob` over the site's `src/` (`components/root-images.ts`), so the picture goes through Astro's pipeline with its crops; a public file keeps its address and is used as it is. `resolveMediaPath` reads `/src/…` as a path from the root.** Jeremy's call, 2026-11-09 (gap 4). Astro resolves only frontmatter images and Markdoc's own `![]()`, never a tag's attributes; a tag's component doesn't know which entry it's in, so a relative path couldn't be found, and a page move would have had to rewrite paths inside tag attributes, which link rewriting doesn't reach. The lazy glob loads only the images a page shows; the playground's build emitted the same files with it as without.

### 2026-12-30: Crops with Cloudflare's adapter are cut at build, in Node

**The crop step also goes around the image service Cloudflare's adapter builds with (`@astrojs/cloudflare/image-service-binding`), as `vespercms/image-service-cloudflare`.** The adapter replaces Astro's Sharp service, so an editor's crop was ignored.

- The adapter's pages are drawn in workerd, which has no `node:module`, and their images are made afterwards in Node. The step's planning half therefore imports nothing of Node's; it loads it only to cut.
- Not covered: `astro dev`, and pages drawn on request. Cloudflare's Images binding resizes those from the image's address, and the adapter's endpoint takes no rectangle. They keep the fallback any host's service has.
- The adapter is an optional peer dependency, so the import finds the site's copy with every package manager.

### 2026-12-30: Under a content security policy, a focal point is two attributes

**With Astro's `security.csp` on, `<Img>` writes `data-vesper-focus-x` and `data-vesper-focus-y` in whole percents, and one stylesheet has a rule for each (`images/focal-css.ts`).** The browser refuses every `style` attribute there, so focal points did nothing. Astro does the same for its own `position`.

- Only with that setting: the style is exact and needs no stylesheet. A policy sent some other way, such as a host's header, isn't something the build can see.
- Rejected: `'unsafe-hashes'` in the site's policy (it loosens what the site asked for), and CSS `attr()` with a type (not in every browser).

## Accessibility checks

### 2026-10-18: One rule set, in core, narrow on purpose

**The studio's accessibility checks (spec §6.18, layer 1) are plain functions in `@vespercms/core` (`entryChecker`, `checkFields`, `checkBody`), so local, GitHub and cloud modes find exactly the same things. The spec's twelve rows became seventeen rule IDs (`A11Y_RULE_IDS`; fourteen since PDFs stopped being checked, 2026-11-09), so `a11y.blockPublishOn` names exactly what it blocks.** Each note has a plain message about this case, one sentence on why it matters, a docs slug for the explanation the docs will hold (Phase 9), and its place: a field's value path, or body offsets and a line.
- Bodies are read with the parser the site renders with (micromark with GFM, plus MDX; Markdoc with Astro's tokenizer options) into a short list of facts with offsets, and every rule runs over the facts, so the three formats share every rule. HTML inside a body (and lowercase JSX in MDX) is read with a small tag scanner: core can't have a DOM, since it runs in Workers.
- The patterns are narrow, because a note that fires on good content teaches people to ignore notes. A file-name alt is an image extension, a camera or screenshot name (`IMG_2041`, `PXL_…`), or one hyphen- or underscore-joined word holding an underscore or a digit. "Image of" counts only at the start. A fake list needs two or more lines starting like list items, so "1999. That was a year." isn't one. A new-tab link is fine when its text, `aria-label` or `title` says "new tab" or "new window".
- The image widget's own alt-text advice from Phase 2 is gone: its notes now come from these rules, beside the alt text box, in the same words as everywhere else.
- Over the playground's real content the rules find one thing, a question: the callouts guide's video doesn't say whether it has captions.

Rejected: running axe in the studio over a rendered preview. Local and GitHub modes have no rendered page of the entry (previews are Phase 7), and the content rules see what a rendered page hides, such as an alt that is a file name.

### 2026-10-18: An empty alt in the body is decorative

**`![](photo.jpg)` in a body is `alt=""`, which is HTML's mark for a decorative image, and it's exactly what the studio's image dialog writes for "Decorative image" (Phase 2). So it gets no note. `missing-alt` fires for an HTML or JSX `<img>` with no `alt` at all, and for an image field with no alt text that isn't marked decorative.** The fixture's empty Markdown alt is the decorative case, and an HTML `<img>` with no alt was added for `missing-alt`. The cost: content imported with forgotten alts written as `alt=""` (WordPress writes those) passes silently. The alternatives are a note on every empty alt (which can't be cleared for images that really are decorative) or a decorative marker in the body syntax (only Markdoc and MDX could carry one). Confirmed by Jeremy, 2026-10-19.

### 2026-10-18: Embed names and captions come from the tag's own schema

**A Markdoc tag or declared MDX component gets `tag-name-empty` when a required attribute named `title`, `alt`, `label` or `aria-label` is empty text, and `video-captions` when its schema has a `captions` attribute and the tag leaves it out or turns it off.** A missing required attribute is already a validation error; Markdoc's `required` accepts `""`, which is the case left. No new hint in vesper.config.ts: a site that names its attributes differently doesn't get these two checks, and an explicit hint can come later if one is asked for. A note's subject carries the block's summary value ("YouTube video “A campus walking tour”"), so two videos' notes can be told apart.

### 2026-10-18: Text colours are opted in, and backgrounds are declared

**`fields.color({ contrast: 'text' | 'large-text' | 'graphic' })` marks a colour for the check, and `vesper.config.ts` `a11y.backgrounds` names the colours the site draws text on. Each marked colour is checked against each background (4.5:1 for text, 3:1 otherwise), and a note names the background it fails on.** Not every colour field is text: the playground's map pin colour isn't. Reading backgrounds from the site's CSS was rejected: custom properties can be computed, themed or `light-dark()` pairs (the playground's are). With no backgrounds declared, nothing is checked, and the manifest warns once per marked field. Ratios are WCAG 2.1's, rounded down to one decimal in messages, so a failing colour never reads as passing ("2.3:1"). Confirmed by Jeremy, 2026-10-19.

### 2026-10-18: Each collection sets where its body's headings start

**`collections.<name>.headingStart` (1 to 6) is the level a body's top headings should have; 2 when absent, because a layout usually renders the title as the page's `h1`.** A heading above it is `heading-extra-top`, a second `h1` when it's 1 is too, and a heading more than one level below the previous (the title counts as `start − 1`) is `heading-skip`. A per-collection key fits sites where docs bodies hold their own `h1` and blog bodies don't. The alternatives are a site-wide `a11y.headingStart` with overrides, or a `.meta()` hint on the title field. Compact Markdown fields get no heading checks. Confirmed by Jeremy, 2026-10-19.

### 2026-10-18: Notes sit under their field; the count opens a drawer

**A field's notes sit under its help and error text as "Accessibility note: …" plus why it matters, and join its control's `aria-describedby`. The body's are listed under the body editor, each with Show. The top bar's status gains a quiet text button, "21 accessibility notes", that opens the kit's `Drawer` with every note grouped by field in form order (title, main fields, body, Details), each with "Go to field".** No tabs and no badges (spec §10.4): the only colour is a hairline warning border, and the words say what it is.
- The count sits outside the live status region, so typing doesn't announce every change in it.
- Show finds the block by parsing the current text again and taking the editor node at the same place (blocks map to nodes one to one, nested only in containers), then selects it: a caret in a text block, a node selection on a card, which the editor already announces. Notes aren't drawn inside the editor's text, where a screen reader would read them as content.
- Go to field closes the drawer and moves focus with a timeout, not an animation frame. React Aria gives focus back to the drawer's trigger in an animation frame, but only if focus fell to the page, so moving it first wins; and animation frames don't run while the window is hidden, which left focus on the page in the app's browser pane. A field inside Details opens Details first and takes focus once it's rendered.
- The drawer's title is an `h2` (React Aria's dialog sets it), so the groups are `h3`.

### 2026-10-18: The publish gate refuses a save, and Save stays focusable

**With `a11y.blockPublishOn`, a note on a listed rule refuses the save the way a body the build would fail on is refused (Phase 2.5): the error summary takes focus and links each blocking note to its field, and the count reads "3 accessibility notes, 1 blocks saving".** The spec says the gate "disables Publish, with the reason in text and a link to the field". A disabled button can't take focus, so a keyboard user couldn't reach it to learn why, and Ctrl+S would do nothing at all. The gate checks the values at the moment of saving, not the last debounced check. It runs in the studio only: the gate is a site's policy, not a file the build can't read. (It also said the PDF rules needed PDF.js; those rules were removed 2026-11-09.) In local mode the gate refuses a save too, and then offers **Save anyway** under the summary, with the reason in words: saving there only changes the file on this computer, and the site still won't publish the entry until the notes are fixed. Jeremy chose this on 2026-10-19 over refusing outright (a developer couldn't keep work in progress) and over warning only (the gate would vanish in the one mode a developer sees it in). The studio asks its storage back end (`publishesOnSave()`), not which mode it's in, so GitHub and cloud modes never offer it. Save anyway is a secondary button beside the summary, which has focus after the refusal; once it saves, focus moves to Save, since the summary and the button are gone.

### 2026-11-09: Vesper doesn't check PDFs

**The studio no longer opens PDFs, and the three PDF rules (`pdf-untagged`, `pdf-no-title`, `pdf-no-language`) are gone, with `pdfNotes`, `PdfFacts`, `PdfTarget` and `isSitePdf` in core and `pdfjs-dist` in `@vespercms/admin`. A PDF still uploads, through `fields.file()` or the Media screen, and is stored as it is. Spec §6.18's PDF row is removed. This supersedes "PDFs are read with PDF.js", below.** Jeremy's call, 2026-11-09, porting washcofair.com: a PDF's accessibility is its author's, made in the program that wrote it, and nothing an editor does in the studio changes it. The checks cost every site 68 MB of `node_modules` (`pdfjs-dist` and its optional `@napi-rs/canvas`), a 15 MB native download on the first install. The rule list is fourteen; a site whose `blockPublishOn` still names a PDF rule gets the config's "isn't a rule" warning.

### 2026-10-18: PDFs are read with PDF.js, in the browser, on first use (superseded 2026-11-09)

**PDFs in file fields, and site PDFs linked from the body, are read with `pdfjs-dist`'s legacy build in the browser, so the check works in every mode. It loads the first time an entry has a PDF to check, its worker through a Vite `?url` import as MapLibre's is, and stays external in the studio's build. Each PDF is read once per session.** Tagged means the document marks itself tagged and its first page has a structure tree; the title comes from the info dictionary, else XMP; the language from the catalog.
- Weight: 524 KB plus a 1,321 KB worker, minified, never in the first load. The modern build (459 KB plus 1,264 KB) needs `Uint8Array.prototype.toHex`, so Chrome 140, Firefox 133 or Safari 18.2. Installed, `pdfjs-dist` is 35 MB, and npm also installs its optional `@napi-rs/canvas` (37 MB on Windows) unless optional dependencies are skipped.
- PDF.js 6 returns `getMarkInfo()` as a `Map`, though its types say an object, and an absent XMP block as `null`; both are read defensively.
- The alternative is a small reader of Vesper's own for the three facts: a few KB, but a hand-written parser of an untrusted binary format (object streams, compression, encryption), and the spec names PDF.js.
- Confirmed by Jeremy, 2026-10-19: the legacy build stays. The modern one saves about 120 KB but would shut out older Safari on locked-down college machines.

### 2026-10-18: The build checks with axe-core in jsdom

**In `astro:build:done`, every built page is loaded into jsdom with `runScripts: 'outside-only'` (the page's own scripts never run), axe-core is compiled once as a `vm.Script` and run in each page's context, and only the structure rules in `BUILD_RULES` run.** Measured on the playground's 38 built files with the same 60 rules, against axe in Chromium:

| DOM | Matches Chromium | Per page | Module load | Installed |
|---|---|---|---|---|
| jsdom 30.1 | Every page, once `document.elementFromPoint` is shimmed | about 100 ms (21 ms to parse, 14 to load axe, 66 to run) | 2.7 s | 25 MB, 30 packages |
| happy-dom 21.0 | Every page | about 60 ms | 1.1 s | 20 MB, 7 packages |
| linkedom 0.18 | Can't run axe (no `screen`, no `getComputedStyle`) | | | 1.8 MB |

Without the shim, jsdom's page-level rules (`landmark-one-main`, `page-has-heading-one`) error out into "incomplete" and miss real problems. jsdom won over happy-dom because it never runs the page's scripts while still letting axe in, it's axe's documented environment, and it's already the repo's test DOM; happy-dom needs JavaScript evaluation on to load axe, which runs the page's inline scripts too.
- The rule list is pinned by a snapshot test: a rule joins only once its result without layout is checked. Contrast, `link-in-text-block`, `target-size` and `scrollable-region-focusable` need a rendered page (once layer 3's, which was dropped on 2026-10-26).
- axe's impact maps to `error` (critical, serious) or `warning` (moderate, minor), which is what `failBuildOn` compares against.
- Astro's redirect pages fail four landmark and language rules by their template, and `/admin` fails landmark rules before its script runs; both are skipped and counted, as the e2e gate skips them.
- The check runs at every build, as the spec has it; only failing is off by default. It adds about a tenth of a second a page plus loading jsdom (since 2026-12-30 only for pages that changed, below), and `vesper({ a11y: false })` turns it off.
- Confirmed by Jeremy, 2026-10-19: jsdom, and the check on by default. Off by default since 2026-12-30 (below).

### 2026-12-30: The build's accessibility check is off unless a site turns it on

**`vesper({ a11y: true })`, or an object with its options, turns on the check at build. Without it no page is checked and no report is written, and one from an earlier build is removed. The studio's notes don't depend on it.** Jeremy asked on December 30, 2026 what the reports at build were for, and chose the setting. It amends the call of 2026-10-19.

- **Little read it.** On a host, the report is lost with the build machine and one line of the log remains. It was to feed the cloud's accessibility history, dropped on 2026-10-26.
- **It cost most of the build:** 70 of 91 seconds on wcpl.net's 503 pages, for every edit. Off, that site builds in about 23 with nothing kept between builds.
- **What's given up:** the studio sees only what editors write, so a mistake in a site's templates goes unnoticed where nobody turns the check on.
- **The playground and vespercms.com keep it on,** since the tests read their reports.

Rejected: removing the check, which finds template mistakes nothing else in Vesper does.

### 2026-12-30: The build checks again only pages that changed

**Each page's issues are kept in Astro's cache folder (`vesper/a11y.json`) under a hash of its address and HTML, and a page is checked only when the hash is new. Thirty or more such pages are shared between up to four threads.** Jeremy asked on December 30, 2026 whether Astro's incremental builds would make sites build faster. On a copy of wcpl.net (503 pages, 4 cores), drawing the pages took 2.5 of the build's 91 seconds and this check took 70. In a trial, with one event edited, 3 pages were checked and the build took 24 seconds; with nothing kept, four threads took it to 54.

- **The report is the same.** It lists every page's issues, kept or new, and `failBuildOn` counts them all. Only the build log says how many pages were unchanged.
- **Vesper's version, the engine's and the rules' words are part of what's kept,** so an update checks every page once.
- **It's only ever a saving.** With no cache folder, or one that can't be read or written, every page is checked. A page whose thread fails is checked again outside it.
- **Four threads at most:** each loads its own jsdom and axe-core.

Rejected for now: Astro's `experimental.incrementalBuild`. A one-event edit saved about half a second, because Astro draws pages quickly. With the key its docs suggest, the entry's digest, a new alert or a menu change left nearly every page out of date, and renaming a venue about 90. It also reuses nothing on a Vesper site as it stands: the build's instant is part of `vesper:content`, so every page's code looks changed. Revisit if a site's pages become slow to draw.

### 2026-10-18: Built pages are traced to entries by URL

**Each built page's URL key is matched to the entry whose collection `url` pattern produces it, through `PageService.pageEntries` and `entryUrlKey`, the same code "View on site", the link picker and the redirects use.** Function-form URLs work because the build loads vesper.config.ts. Recording which entries each page reads during the build was rejected: spec §6.10 has production builds emit no mapping, and §6.11 keeps production `vesper:content` a plain re-export. The cost is that a collection with no `url` can't be traced; its pages report `entry: null`. The playground's fixtures collection got a `url` for this.

### 2026-10-18: The report lives in `.vesper/`, never in `dist/`

**The report is `.vesper/a11y-report.json` in the project root, and the integration writes `.vesper/.gitignore` (`*`) beside it, so it's never deployed and never committed by accident. If the output folder would contain `.vesper/` (an `outDir` of the project root), nothing is written and the build log says why.** It has no timestamp, so the same build writes the same bytes; a cloud upload (Phase 8.5) adds the time. `failBuildOn` throws after the report is written, so its reasons are there to read. CI checks that the report exists beside `dist/` and that nothing in `dist/` looks like one, and passes it to the e2e job as its own artifact.

### 2026-10-28: The notes drawer names a nested field by its path

**In the drawer, a note's heading is the way to its field: "Block 2 (Figure) › Image, alt", a list item by its place and, in blocks, its kind (`issuePlace`, `editor/target.ts`). Beside the field, its own label is still all a note needs.** On thosegeeks.com's 420 page, a screenshot's note read "Image, alt", like every other image's, so with several images in blocks the notes couldn't be told apart without going to each. The list's own label is left out before an item ("Block 2", not "Blocks › Block 2"), since the item's name says it.

## Site search

### 2026-10-19: Site search is Vesper's own UI on Pagefind's JS API

**`<Search>` is a small, framework-free script of Vesper's (`components/search/ui.ts`) on Pagefind's JS API, not Pagefind's Component UI and not the studio's React kit. Jeremy chose this on 2026-10-19 (Phase 2.9, call 1).** Spec §6.19 made Component UI conditional on an accessibility audit. The audit (Chromium through Playwright, axe-core 4.14 on WCAG 2.0–2.2 A/AA, at 1280px, 200% zoom and 320px, in light, dark, forced colours and reduced motion; details in PLAN.md, "Audit of Pagefind's Component UI") found three failures of the spec's own criteria:
- the modal never announces result counts: its live regions are appended to `<body>`, outside the `<dialog>`, and `showModal()` makes them inert (WCAG 4.1.3);
- most results are `aria-hidden` placeholders until an IntersectionObserver sees them, so the list a screen reader reaches doesn't match the count (WCAG 1.3.1);
- the filter group's name is 3.91:1 at 11px (WCAG 1.4.3).

The first two sit in Pagefind's own code, so a theme or template can't fix them. Rejected: Component UI with workarounds (the fixes reach into Pagefind's internals and could break with any release), and the ui kit's React Aria components compiled for the site (React 19 alone is 75 KB gzipped, about 600 KB uncompressed with the components, over the whole 300 KB budget on a host without compression). Findings 1 to 9 are drafted for Pagefind/pagefind and go upstream only with Jeremy's OK, after his screen reader check of findings 1 and 2.

What the script does instead: a native `<dialog>` opened with `showModal()`, whose polite live region is inside it; a labelled `type="search"` field; results as a `<ul>` of real links, ten at a time, with "Show more results" moving focus to the first new one; filters as checkboxes in a `<fieldset>` per filter; Escape closes from anywhere without clearing the field first, and focus returns to the button. Measured on the playground, a first search loads 164 KB of Pagefind, uncompressed.

### 2026-10-19: Results are a list of links, not a combobox

**The field and the results are separate: ArrowDown moves from the field to the first result, and the results are ordinary links. Jeremy chose this on 2026-10-19 (call 2).** Spec §6.19 asks both for "results as a real list of links" and, as a fallback, for "the combobox/listbox pattern", which conflict: a listbox's options can't be links. Pagefind's searchbox gives links `role="option"`, so screen readers stop treating them as links: they leave the links list and lose "open in new tab", and axe fails every one on `label-content-name-mismatch`.

### 2026-10-19: Ctrl/⌘+K opens search, and there's no "/" shortcut

**Ctrl+K (⌘K on a Mac) opens the dialog, named in the button's `aria-keyshortcuts` and its description. `<Search shortcut={false}>` turns it off. Jeremy chose this on 2026-10-19 (call 3).** Spec §6.19 names "/". WCAG 2.1.4 (A) requires a way for the visitor to turn off or remap a single-character shortcut, and a setting the site's developer controls doesn't count. A shortcut with a modifier is outside 2.1.4, so it needs no switch.

### 2026-10-19: Hide from site search is a schema field

**An entry is hidden from site search by a boolean its schema declares: `fields.hideFromSearch()` (marked with `.meta({ search: 'hide' })`), or a boolean named `noindex` at the top level or under `seo`, found by name. The manifest names it as `presentation.searchHidden`, and the studio shows the switch in Details only where the collection has pages and is searched. Jeremy chose this on 2026-10-19 (call 4).** Astro validates the value and the site's layout can reuse it for `<meta name="robots">`. Rejected: a key Vesper writes into frontmatter without a schema field (Zod strips unknown keys, so the site's code never sees it, and `.strict()` schemas fail the build), and a list of hidden entries in a file of Vesper's (a second place to keep in step when pages move).

### 2026-10-19: The index leaves out entries outside their publish window

**Until Phase 4.5 filters the build itself (D18), the indexer leaves out entries whose `publishAt` is in the future or whose `unpublishAt` has passed, with `isPublished` from `@vespercms/core`. Phase 4.5's filtering will use the same function. Jeremy chose this on 2026-10-19 (call 5).** The playground's builds still produce `harvest-concert` before 31 October 2026, and search must never offer it. Because the playground's own dates go by, the integration test adds an event scheduled for 2099, and the e2e tests check only what stays true.

Since 2026-10-26 the build leaves those entries out itself (D18; "Scheduled collections are filtered in `vesper:content`, by one instant per build", below), and the indexer takes the build's instant instead of its own. Its check stays, for sites whose pages read `astro:content`, which isn't filtered.

### 2026-10-19: What the index knows about a page

**The build hands Pagefind an annotated copy of each page; the file in `dist/` is never written.** Pagefind's Node API takes the HTML as a string (`addHTMLFile`), so the copy never touches disk.
- **Content area.** With no `data-pagefind-body` anywhere, the copy marks the first `<main>` (or `<body>`). Without it Pagefind indexes the whole `<body>` except `<nav>` and `<footer>`, and every result began with the header's text. If any page has the attribute, the site's markup rules, and the build warns with the pages Pagefind then leaves out (Jeremy's call 6: it's Pagefind's documented behaviour, and some sites use it to choose their pages).
- **Annotations** are `<meta data-pagefind-…>` tags before `</head>`: the entry's title, a date in words and as ISO for `<time datetime>`, `Section` (the collection's label) and the `search.filters` fields as filters, and the `search.sort` fields as sort keys, dates as ISO in UTC so they sort as text. A date with no time is that day everywhere; a `fields.datetime()` value shows its time in the site's time zone.
- **Thumbnails** use Vesper's own `thumbnail` key, not Pagefind's `image`, which Pagefind fills from a page's first `<img>` and gave the blog listing one post's picture. Each is the first image field's square crop, cut as `<Img>` cuts it (`cropForRatio`, `pixelRect`), 128px WebP, named by a hash of the file and the rectangle.
- **Left out:** Astro's redirect pages, `/admin`, `404`, any page with `<Search variant="inline">` (the search page itself), pages with `<meta name="robots" content="noindex">`, `search.exclude` patterns, and entries of collections with `search: false`, hidden entries and entries outside their publish window. With no page using `<Search>`, no index is built, and Vesper's own `/search` page doesn't count (2026-10-21, below).
- **Filter counts** come from Pagefind's `totalFilters` (counts for the query, ignoring the filters), so a label doesn't change under a checkbox as it's ticked, and the filters are drawn again only for a new query. Pagefind counts nothing until its filter index is loaded, so the script calls `filters()` once after `init()`.

### 2026-10-19: Pagefind needs no MIME type

**No host setting and no `.htaccess` line is needed for search.** Pagefind's files are `wasm.<lang>.pagefind`, `*.pf_meta`, `*.pf_index`, `*.pf_fragment` and `*.pf_filter`. Its script fetches each as bytes, gunzips them itself and instantiates the WebAssembly from memory, so `WebAssembly.instantiateStreaming`, the only path that needs `application/wasm`, is never taken. `scripts/static-server.mjs` serves them as `application/octet-stream`, as a host with no settings would, and the e2e tests search through it.

### 2026-10-19: The /search page, and visitors without JavaScript

**`/search` is injected with `injectRoute` unless the site has its own `src/pages/search.astro`, which wins. The injected page is plain, asks search engines not to index it, and reads `?q=`. Without JavaScript the header's button is a link to it, and its form explains "Search needs JavaScript." with a link to the home page (or `search.noJsLink`), plus the site map when `@astrojs/sitemap` makes one. `noJsFallback: 'duckduckgo'` makes the form search the site on DuckDuckGo instead, saying so. Jeremy chose these on 2026-10-19 (calls 7 and 8).** Generating a sitemap ourselves is on the do-not-build list. `opensearch.xml` needs an absolute URL, so it's written only when Astro's `site` is set, and `<SearchHead />` in the layout's `<head>` links it (`rel="search"` isn't allowed in `<body>`).

### 2026-10-21: Vesper's /search page isn't a use of `<Search>`

**Whether a site uses search is decided from its own pages. With no `<Search>` in them, the build writes no index and removes the injected `/search` page from `dist/`. A site's own `src/pages/search.astro` always counts and is never removed. Jeremy confirmed this on 2026-10-21.** The injected page renders `<Search variant="inline">`, so it passed the build's check on every site: every site was indexed, and the "no page uses `<Search>`" path could never run. A docs writer reported it on 2026-10-21 (the Astro 6 fixture has no `<Search>`, yet its build held a full index). A copy of the playground with `<Search>` taken out of its layout reproduced it: 29 pages indexed, and the injected page was the only one with the marker. The unit test's fixture had no injected page, so it missed this.
- **Found by its route, not its markup.** The integration records whether it injected `/search`, and only then does the build set aside the page whose key is `/search`. A marker in the page's HTML would also be in a site's own page copied from it, which must count and must never be removed.
- **The page goes with the index.** With no index, its search could only say "Search couldn't load." The page is Vesper's, so removing it never touches a page of the site's own.
- **Search runs before the accessibility check**, so the report never counts a page the build then removes.
- **A sitemap may still list `/search/`.** `@astrojs/sitemap` lists the pages Astro reports as built, which includes the injected page. On a site with a sitemap and no `<Search>`, that entry is now a 404 where before it was a `noindex` page. A site that minds can leave it out with the sitemap's `filter`.

Rejected: indexing every site, as the code did (it costs build time for a search no page offers, against the 2026-10-19 rule above); keeping the page with no index (a search page that can't search); and deciding from the site's source before the build (only the built HTML says whether a page renders `<Search>`, and `injectRoute` has to run before that).

### 2026-10-19: Pagefind is a dependency, and the budget counts uncompressed bytes

**`pagefind` is a regular dependency of `vespercms` (call 9), and the build warns when a first search loads more than 300 KB uncompressed (call 10). Jeremy chose both on 2026-10-19.** Search is on by default (D23), so the indexer must be there; it adds a 58 MB binary for the build machine's platform, as it does for Starlight. The budget counts what a host without compression sends: the script, its worker, and the heaviest language's WebAssembly, metadata and largest index chunk. Pagefind's three bundled interfaces and its highlighter (about 420 KB) are never written to the output, since `<Search>` uses none of them.

### 2026-10-19: Vesper writes Pagefind's files itself

**The build takes the index from Pagefind as bytes (`getFiles`) and writes each file itself, synchronously, after `close()`. It never calls `writeFiles`.** In Pagefind 1.5.2 the service answers `WriteFiles` before its writes reach the disk, and the Node API's `close()` then kills the writes still queued, leaving those files empty:
- `write()` in `pagefind/src/output/mod.rs` awaits `write_all` on a `tokio::fs::File` and drops it without `flush()`. Tokio's `poll_write` returns as soon as it has handed the bytes to a blocking-pool task (`tokio/src/fs/file.rs`, 1.50.0, the version Pagefind locks), and only `flush` waits for that task. So `join_all` over the files resolves and the service answers with writes still pending.
- `close()` in `lib/index.js` calls `backend.kill()` (`lib/service.js`) and resolves at once. A queued write never runs, and the file stays as `File::create` left it: empty. Pagefind's CLI is safe, because returning from `main` drops the tokio runtime, which waits for blocking tasks.

Found when Windows CI run 39297706062 failed `search.test.ts` with an empty `pagefind-entry.json` right after `writeFiles`. Reproduced on a 15-core Mac by indexing one page in a loop: some file was still empty when `writeFiles` resolved in 25 of 500 runs idle and 13 of 500 under load (two busy loops per core). With `close()` straight after, as the build did, files stayed empty for good in 0 of 300 runs idle and 4 of 300 under load, `pagefind-entry.json` in three of them. A real build could have deployed an empty `pagefind-entry.json` or `pagefind-worker.js`, so search would fail on the live site with nothing in the build log. Through `getFiles`, 0 of 1,000 runs under load were short.

Upstream knows: Pagefind/pagefind#1271 reports the race, #1272 fixed it on `main` (2026-08-15) by flushing each file, and #1373 asks for a release. 1.5.2 (2026-04-12) is still the latest, so there's nothing new to file. `getFiles` stays after a release too: nothing is in flight when it answers, and Pagefind's own interfaces are never written, where `writeFiles` wrote them for the build to delete.

The cost is memory: the index crosses the service's pipe base64-encoded twice, and Node holds all of it at once. Measured once each on synthetic sites: at 2,000 pages (4.9 MB of index), Node's peak went from 67 MB to 117 MB, in the same 1.2 s; at 10,000 pages (21.6 MB), from 69 MB to 288 MB, and writing took 6.1 s instead of 13.6 s. If a very large site runs short, a Pagefind release with #1272 makes `writeFiles` safe again.

Rejected: waiting before `close()` until no file is empty (Starlight's workaround in #1373). #1271 also saw files cut at a 4 KiB boundary, not only empty ones, and only `getFiles` says what each file's size should be. Not calling `close()` doesn't help either: the service exits on stdin EOF with `process::exit(0)`, which drops the same writes, and a read straight after the answer still races them. `search-write.test.ts` stands in a fake Pagefind with 1.5.2's timing (empty files, bytes after the answer, dropped on `close()`); the old code fails it with CI's `Unexpected end of JSON input`.

### 2026-10-19: Search's words are English, with the site's own for other languages

**`<Search>` ships English words and takes others from `vesper({ search: { strings: { fr: { … } } } })`, keyed by the page's `<html lang>` and filled in one by one.** The design proposed seeding them from Pagefind's MIT-licensed translations where the messages match. That isn't done: Pagefind's translations live inside its bundled interfaces, which aren't shipped, and its messages differ from Vesper's. It's a follow-up if a site asks.

### 2026-12-30: Pages drawn on request aren't searched, and keep `/search`

**A `<Search>` on a page drawn on request counts as using search, found in the server's bundle since the build has no HTML of it. The index holds only pages the build makes, and the log names the rest.** With `output: 'server'` the build took search for unused and removed `/search`, which the button then led to.

- Rejected: indexing such pages from their entries. A page drawn on request may be for signed-in people only, and the index is a public file.
- An index with no page in it answers "No results": Pagefind itself fails to start on one, which read as broken search.

### 2026-12-30: Search and forms start again for each page `<ClientRouter>` brings

**Both scripts also mount on `astro:page-load`.** With Astro's page transitions a script runs once, and each page arrives after it. What a mounted component adds to the document or the window takes itself off once its element is gone.

## The cloud

Phase 4's design is in PLAN.md. Jeremy took every recommendation on 2026-10-20 (calls 1 to 9, and the smaller defaults). The facts behind the calls were checked that day, with the sources below.

### 2026-12-29: Two people's edits to one entry are merged by field

**When a save finds that someone else saved the entry since it was opened, the studio reads it again, puts both people's edits together field by field and saves the result, saying who changed what. Only a field both changed, differently, waits for the editor to choose. Changes kept on this device carry the entry they began from, so putting them back goes through the same merge.** Jeremy agreed to it on 2026-12-29.
- Why: the second of two editors was told to reload, and the reload put their kept copy back over the first one's draft and saved it a second later. The first editor's work was gone, in fields the second never touched, and neither was told. Reproduced with two browsers.
- `mergeValues` in core compares three versions: what the edits began from, mine and theirs. A plain group merges field by field. Everything else is one value: an image's alt text describes its file, a list's rows have no identity to match, a group with a widget of its own (a map's latitude and longitude) means one thing, and so does a group whose fields show only for a sibling's value (a repeat and its days). The body is one value too.
- A clash stops autosave until it's settled, and survives a reload, because the kept copy keeps its old starting point until then. The notice sits where the conflict notice always has, at the top of the form, and doesn't take focus from someone typing.
- A field that takes someone else's value is drawn again, since Markdown, number and YAML controls keep their own text. The cursor goes back where it was.
- It runs in every mode: in local mode the other person is an editor or a git pull, and in GitHub mode someone who published.
- The entry that's gone, or that changed between fields and YAML, keeps the old notice.
- A change published while a draft waits still compares the whole file at Publish (`ConflictCompare`), as before.
- Rejected: locking an entry to one person (a tab left open holds everyone up); merging the body's text by paragraph (a merge that reads wrong is worse than a question); typing together in one paragraph, which waits until a client asks (Jeremy, 2026-12-29).

### 2026-12-29: Who's here comes over one live connection

**In the cloud, each open studio keeps one WebSocket to its site. It says which entry and field the editor is in, and hears two things: who else has an entry open, and that drafts changed. Names show under the entry in the lists, beside Preview in the open entry, and on the field someone is in. Nobody is locked out.** Jeremy agreed to the order on 2026-12-29 (the merge first, this second, typing together only when a client asks), and to its design the same day.
- **Where it lives in the studio:** a third line on a list's row ("Cal is editing", or "Vi is looking at this" for a viewer), "Cal is here too" in the editor's bar, and "Cal is editing this" at the end of a field's label row. Where the bar has no room (a narrow pane, a phone), it's the form's first line, with the field. It hides behind nothing, and shows nothing while nobody else is here. It's text beside a picture, never a badge.
- **Their saves come in as they land.** A draft that changed is read again and goes through the same merge as a save ("Two people's edits to one entry are merged by field"), so the two rarely have to choose. A cursor in the body keeps its place in the text: the writing view is made again with the new text, and the position moves past what changed ahead of it.
- **Announced once.** Someone arriving is a status message; the field they're in isn't, nor is it part of the field's name.
- **With a linked item open beside its entry, the form last used counts.** A person is in one place at a time: opening the item moves them there, and leaving a field doesn't count as using its form, since the cursor is on its way to the other one.
- **A ticket opens it.** A browser can't put headers on a WebSocket, so it can't prove its key there (DPoP). `POST /live` is proven like any request and gives a ticket, good once for 30 seconds, which goes in the WebSocket's subprotocols: an address is kept in logs. The server checks the page's origin, since CORS doesn't cover WebSockets.
- **Membership is read before anything is said**, never taken from the connection (spec §7.2). Someone removed or signed out is closed and hears nothing more.
- **`changed` carries only a version.** The studio reads the drafts through the API as before, so grants and errors have one path. The check once a minute stays, for a network that blocks WebSockets.
- **It tells the site's members names, never email addresses,** and where people are is neither stored nor logged. Someone idle for ten minutes, or with the tab out of sight for one, no longer shows.
- `runCloudContract` covers it (`live-contract.ts`), and the fake cloud answers with `ws`, a dev dependency: Node has a WebSocket client and no server.
- Rejected: asking more often instead (every open tab would keep the site's object awake, and names would still come late); server-sent events (they hold the object awake, where a WebSocket lets it sleep); a lock on the entry or the field (a tab left open holds everyone up); showing people's cursors, which is typing together's half.

### 2026-12-29: A collection's files are read together, and fetched ahead

wcpl.net's 346 events took over a minute to list in the hosted studio. `ContentService` read a collection's files one after another, and `CloudStorage` batches only the reads that are waiting together, so each file was a request of its own (about 165 ms in the Worker, plus the trip). GitHub mode never showed it, because its storage fetches ahead what it lists.

- **A collection's files are asked for all at once.** The storage gathers the reads before it asks the cache: IndexedDB answers each get in a task of its own, so reads that asked it first came back apart and went out one to a request again. Misses go 100 to a request, the most the API answers, four requests at a time.
- **The entries' files are fetched ahead** once the studio is signed in, one batch at a time, up to 64 KB a file and 8 MB a site. A list opened meanwhile waits for the same requests. Bytes are kept by SHA, so a later visit asks only for what changed.
- **Measured** on wcpl.net's content, with 200 ms a request and the processor slowed four times: 78 seconds before, 2.8 after when Events is clicked at once, 1.9 once the files are fetched ahead.
- **Rejected:** a list endpoint in the cloud that reads entries' titles for the studio. It would be a second way to read a list, and drafts, IDs and statuses would have to agree with core's in both.
- **Left then:** drawing. Deferring the rows (`useDeferredValue`) didn't help; see "A long list draws only the rows in view".

### 2026-10-20: The split: the studio's half here, the cloud's in a private repository

**Anything that ships in `/admin` or runs on a customer's site is MIT and lives in this repository. Anything that holds a secret, stores customer data or runs at the cloud's domain lives in a private `vesper-cloud` repository (§13.3).** The studio speaks the cloud's API, so that API's types and its contract suite (`runCloudContract`) live here in `@vespercms/core`, and the studio is built and tested against a fake cloud (`scripts/cloud-fake.mjs`), never against the private code. Grant evaluation lives in core too, as §7.5 asks: the API and the studio use the same function.

### 2026-10-20: The cloud's repository builds on this one as a submodule

**`vesper-cloud` holds this repository as a git submodule and lists its `packages/*` in its own npm workspaces, pinned to one commit (call 1).** Through Phase 4 the studio and the cloud change together, and a submodule needs no release in between. Rejected: prereleases on npm (every studio change would need a release first, and the `@vesper` org isn't claimed yet) and GitHub Packages (the same release step, plus a registry). Until this repository goes public, the cloud's CI reads it with a read-only token.

### 2026-10-20: The studio stays signed in with tokens bound to a key (DPoP)

**The studio makes a non-extractable key pair, keeps it in IndexedDB, and binds every token to it. A 10-minute access token is renewed in the background with a rotating refresh token, bound to the same key, which lapses after 12 hours unused or 7 days at most. Only then does the studio redirect to sign in again (call 2; spec §7.2 changed).** The spec's first version redirected whenever the 10-minute token expired and on every reload, which would send an editor away and back every 10 minutes while working. A copied token is useless without the key, which can't leave the browser. A script on the site's own pages could still use the key while `/admin` is open, so tokens stay short, and the API checks membership and grants again on every write. Rejected: a 1-hour token in `sessionStorage` (a copied token works anywhere for an hour).

### 2026-10-21: A sign-in in progress can finish in any tab

**The studio keeps a cloud sign-in's state, PKCE verifier and route in `localStorage` under that state, for 30 minutes, and takes them out as the callback reads them. Any tab on the site can then finish the sign-in, and a callback whose state no tab began is still refused.** Signing in by email link comes back in the tab the mail client opens, which has its own `sessionStorage`. Kept there, the first real sign-in on vesper-github-test.pages.dev was refused as one that "didn't start here". A script that can read `localStorage` on the site can read `sessionStorage` too, so the verifier is no more exposed; it now waits at most half an hour, which covers a 15-minute sign-in link. GitHub mode keeps its pending sign-in in `sessionStorage`, because GitHub's sign-in never leaves the tab.

### 2026-12-29: A save waits for the one under way, and what's unsaved is asked of the form

**A save asked for while another is under way waits for it, then saves what has changed since. Whether the form holds something unsaved is worked out from the form and the last save at that moment (`unsaved()`), never kept as a flag.** The bug hunt found that a cloud draft saving itself, a second after typing stops, swallowed a press of Publish or Unpublish without a word, and that a flag cleared after each save forgot what was typed meanwhile, so Publish left it out and leaving didn't warn.
- A save starts from what the last one saved (`base`), kept in a ref, since the one waiting begins before React has drawn the first's result.
- **A new entry's form hands over to the one at its address.** The first save gives an entry its address, where its form is made anew. What was typed since the save, and what the save or a publish had to say, go with it. Before, both were lost. A publish or a review goes to the address only once it's done, so its answer and its dialog have a form to show in.
- **Discard draft puts back what's published and nothing else.** The form is set from the published entry in one step. It used to be read as someone else's change, so the studio said "Someone changed Title", or asked which version to keep. An entry that was never published is gone with its draft, so the studio goes back to the list.
- Drafts already being read when a save lands are read again, and a save takes only the uploads that were waiting when it began: one chosen meanwhile goes with the next.
- Rejected: turning Publish off while a draft saves (it saves itself every few seconds of typing, so the button would flicker under the pointer); keeping one form across the new entry's change of address (the route's key, the entry's loading and its file all change with it).

### 2026-12-29: Reviews and schedules follow their drafts

**A save that joins drafts keeps one draft's ID, and the reviews and holds that named the others now name that one (core's `draftsAfter` and `reviewsAfter`, in the contract).** They used to name drafts nobody had: the review could be neither answered nor published, and the schedule failed at its time saying its changes were discarded.
- **A draft is in one review, the one it names.** Asked about again, it leaves the earlier one. Publishing or discarding one of a review's drafts leaves the others waiting: the whole review used to vanish, and nobody was told the rest still needed an answer.
- **Two held drafts joined into one wait for the later time,** so nothing goes out before the time someone chose for it.

### 2026-10-21: Review emails open Changes, and an open studio checks for new drafts and reviews

**`#/changes` is Home with the Changes drawer open; closing it goes back to `#/`. The cloud's review emails ("Review the changes") and changes-requested emails ("See your changes") link there, and a sign-in started there comes back there. A studio connected to the cloud asks for drafts and reviews again whenever its tab comes back into view, and once a minute while it's in view, one check at a time.** In the first real review, the email opened the studio's Home with nothing pointing at the review, and the approver's studio, open since before the request, showed no sign of it until reloaded: it asked once on opening, then only after the approver's own actions. A check is three small requests, and the cloud caches the tree by commit. Rejected: a separate review screen (built after all on 2027-01-02, "A review shows what would change"; Changes already lists reviews for approvers; DECISIONS.md, "Drafts, reviews and Publish live behind a Changes button") and pushing updates over a socket (a Durable Object could, but a minute's delay is fine for reviews). Outside the cloud, `#/changes` is Home: GitHub and local mode have no drafts or reviews.

### 2026-10-20: Grants are set in the dashboard, not in `vesper.config.ts`

**A site admin gives each member a role and, optionally, grants (a collection, an entry glob, and whether publishing needs approval), picked in the dashboard from the site's manifest. The unused `roles` key leaves `vesper.config.ts` (call 3; spec §6.4 and §7.5 changed).** A college's web office changes who can edit what without a developer or a deploy, and the API holds the grants it enforces instead of trusting a deployed file. Rejected: named roles in the config (every change waits for a deploy) and both (two places to look when someone can't edit).

### 2026-10-20: Drafts, reviews and Publish live behind a Changes button

**In cloud mode the top bar gains a Changes button with its count in words ("3 changes"). It opens a drawer listing your drafts, each with a checkbox, and "Publish 3 changes", and for approvers what's waiting for their review. Home's "drafts waiting" line links to it (call 4).** It's one quiet control with no new level of navigation, and the drawer is the pattern Details and the accessibility notes already use. Rejected: a Changes screen in the sidebar, a navigation item that isn't content.

### 2026-10-20: A draft is the file the save would write

**A cloud draft is the bytes a local save would have written, made by the same services, splices and checks, kept with the git version it was based on. Publishing commits those bytes.** Spec §8.2's sketch stored parsed data and a body; the file's own text keeps round-trip fidelity (§6.5) in one place, and publishing is exactly what local mode would have written. Uploads from a field wait in R2 under the site's prefix and go out in the publish's commit, as `ChangeSet.defer` does in GitHub mode.

### 2026-10-20: The app's bot is the author, and its commits are Verified

**Cloud publishes are committed with an installation token and no author, committer or signature of their own, so GitHub signs them and shows them as Verified, and they pass a rule requiring signed commits. The editor is named in `Co-authored-by` (with a no-reply address at the domain, never their email) and `Vesper-Editor` trailers (§7.3).** GitHub signs a bot's commit only when the request "contains no custom author information, custom committer information, and no custom signature information" (docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification#signature-verification-for-bots). A public repository's history is public forever, so an editor's email never goes into it.

Hosts that check authors: Netlify holds a private repository's deploys from authors it doesn't recognize, except GitHub Marketplace bots, auto-approve or a build hook (docs.netlify.com/deploy/deploy-overview/#deploy-permissions). Vercel deploys a private repository's commit only when its author has access to the project, and its docs don't mention app bots (vercel.com/docs/git#deploying-private-git-repositories). Cloud editors have no GitHub accounts, so no author of theirs would pass either rule. The deployment notes cover both hosts, and a Marketplace listing is for launch.

### 2026-10-20: A branch rule that refuses a push is said plainly

**If a branch rule refuses a cloud publish, the studio says so plainly, as GitHub mode does. The dashboard reads the branch's rules when the repository is connected and warns then. Opening a pull request instead waits for pull-request mode in Phase 9 (call 5; spec §7.3 changed).** Rulesets come from `GET /repos/{owner}/{repo}/rules/branches/{branch}` (Metadata read) and classic protection from `GET /repos/{owner}/{repo}/branches/{branch}` (Contents read); a refused push is a 422 whose message isn't documented, so it isn't parsed (docs.github.com/en/rest/repos/rules; docs.github.com/en/rest/branches/branches). A pull-request fallback would add a third state, published but not merged, across the studio, deploy status and drafts.

### 2026-10-20: Connecting a repository confirms who installed the app

**After the app is installed, the person connecting signs in to GitHub once, and the cloud keeps the installation only if `GET /user/installations` lists it for them.** GitHub warns that the `installation_id` returned to the app's setup page can be spoofed, and recommends exactly this check (docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url). The app has "Request user authorization during installation" on, and the install link carries a `state` back (docs.github.com/en/apps/sharing-github-apps/sharing-your-github-app). Only the person connecting needs a GitHub account; editors never do.

### 2026-10-20: A Vesper organization owns the public GitHub App

**A new GitHub organization for Vesper owns the app, which is public and asks for Contents read and write plus Metadata, Commit statuses, Checks and Deployments read-only, with webhooks for installation changes only (call 8).** The app moves with the product rather than with ThoseGeeks or a personal account, and an organization can have several owners. Deploy status reads statuses, check runs and deployments, which hosts use in different mixes (docs.github.com/en/rest/authentication/permissions-required-for-github-apps).

### 2026-10-21: The app is VesperCMS, with no webhooks yet

**The organization and the app are both VesperCMS (`vespercms`, ID 5410635), created by Jeremy on 2026-10-21 with the permissions above, installable on any account, and with webhooks off.** "Vesper" alone is a GitHub user's name, and an app can't take another account's name. Nothing in the cloud receives webhooks yet, so an uninstall goes unnoticed until a publish fails; they come on with an endpoint for them (vesper-cloud PLAN.md). GitHub sends every install back to the app's first callback URL, production's, so staging can't connect a repository with this app.

### 2026-10-21: A site needs only its project ID

**The build's cloud addresses default to `https://app.vespercms.com` and `https://api.vespercms.com`. Staging and tests set both, through `vesper({ cloud: { app, api } })` or `VESPER_CLOUD_APP` and `VESPER_CLOUD_API`; a build that sets only one warns and leaves the cloud off.** One address with the other defaulted would send sign-in to one cloud and saves to another, and the studio would fail at its first request instead of at build.

### 2026-10-20: No sign-up before billing

**In Phase 4 an operator script creates each account, and everyone else joins by invite (call 6).** There's no billing until Phase 5, and the first sites are ThoseGeeks' own. Open sign-up with the 30-day trial (§13.4) comes with billing.

### 2026-10-20: Email Service, with Resend for sign-in links

**Cloudflare Email Service sends the cloud's email, and Resend sends sign-in links as well, as a fallback (call 7, as §7.8 says).** Email Service is still in beta (public since 2026-04-16), needs Workers Paid and the sending domain on Cloudflare's DNS, includes 3,000 emails a month then $0.35 per 1,000, and gives new accounts an unpublished daily quota that grows with reputation (developers.cloudflare.com/email-service/; /platform/pricing/; /platform/limits/). A sign-in link that never arrives locks a client out.

### 2026-10-20: The free relay waits for launch

**The cloud's free relay for GitHub mode (decided 2026-10-19) waits for launch preparation in Phase 9 (call 9).** An open relay would let any website ask for tokens to repositories where Vesper's app is installed, so it needs a list of registered sites, which means deciding whether a free dashboard account exists. That's a tier decision for launch; GitHub mode works today with the template.

### 2026-10-20: Microsoft sign-in checks the tenant, and Vesper gets verified before colleges

**Microsoft sign-in accepts any organization and personal accounts, and checks each token's issuer against its own tenant (`tid`). Vesper's app gets publisher verification before a college is onboarded.** Verification isn't required for sign-in alone, but a tenant that lets people consent only to verified publishers blocks an unverified app (learn.microsoft.com/en-us/entra/identity-platform/access-tokens#validate-the-issuer; /publisher-verification-overview; learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-user-consent).

### 2026-10-20: A draft passes the same checks as a save, and a new entry waits for its first save

(Since 2026-12-30 a draft may lack what the schemas ask for: "A draft can be unfinished", below.)

**A cloud draft is saved only when it passes everything a local save checks: the site's schemas, the body's build checks. Until then the editor's status says "Not saved yet: some fields need attention", and the work stays on this device. A new entry isn't autosaved: its first draft is saved by hand ("Save draft", Ctrl+S, or Publish), and after that it saves itself a moment after typing stops.** A draft is then always a file the site could build, so publishing never has to check again in a place the schemas can't run (the cloud can't run the site's Zod schemas). A new entry's file name comes from its title at the first save, and a half-typed title would make a poor one. The publish gate (§6.18) applies to Publish, never to a draft.

### 2026-12-30: Text that can't be read stops a save

**A field edited as YAML tells the editor when its text can't be read (`EditorState.unreadable`), and nothing is saved until it can: the summary names the field, and the entry counts as unsaved.** Such text never reaches the entry's values, so a save used to go ahead without it and say "Saved", and leaving the page lost it with no question.
- **In the cloud too, where a draft can be unfinished.** An unfinished draft holds what was typed, and this can't be held: there's no value to write. The rest of the entry waits with it on this device rather than look saved.
- **A block's settings stay open while they hold such text** (YAML, or a condition). It's in no tag, so closing the dialog lost it with no word. Done, Close and Escape go to the field instead and say why, and "Close without it" lets it go. Rejected: keeping the text in the tag as it is, which would break the site's build.

### 2026-12-30: A draft can be unfinished

**In the cloud, an entry whose fields don't all pass the site's schemas is kept as a draft marked unfinished, and can't be published, scheduled or sent for review until it's finished. This narrows "A draft passes the same checks as a save" (2026-10-20). Jeremy approved it from the interface review of 2026-12-29.** Someone who had written half an event had it on one device only, with "Not saved yet: some fields need attention", and nobody else could take it up.
- **Only the schemas are let go.** The file must still splice and read back exactly, and a body the build would fail on still blocks. An unfinished draft is a file that lacks something, never a broken one.
- **The studio says so, and the cloud keeps to it.** The site's Zod schemas run only in the studio, so it sends `unfinished` with the draft. The cloud stores the mark and refuses the publish, the hold and the review, for every client. The next save that passes clears it.
- **Publish says what's missing.** It runs the full check, puts the summary at the top of the form ("The entry isn’t finished") and marks the fields. While someone types, nothing turns red: they know they aren't done. The status says ", not finished".
- **Changes lists it without a checkbox,** and "Publish 3 changes" doesn't count it.
- **Previews leave it out,** since the site's own schema would stop the preview's build.
- Outside the cloud nothing changes: a save there goes to the site's files, where an unfinished entry would fail the next build.

### 2026-10-20: Unsaved changes are kept on this device until the cloud has them

**In the cloud, the editor writes its unsaved changes to IndexedDB as they're typed, puts them back when the entry opens again, and clears them once a draft is saved. While the cloud can't be reached, saving tries again, waiting longer each time (5 seconds, doubling, up to a minute).** Spec §6.9: with the cloud unreachable, nothing is lost. Nothing is written or cleared until the kept copy has been looked for: an entry opens clean, and clearing it then deleted what was about to be restored (the browser tests found it).

### 2026-10-20: Token renewals run one tab at a time

**The studio renews its tokens inside a Web Lock named for the project, and first adopts tokens another tab already stored.** Refresh tokens rotate, and a used one coming back ends the whole sign-in, which is what makes a stolen one useless. Two tabs renewing at once would sign each other out.

A renewal the cloud answers with 429 or 408 keeps the sign-in and is tried again later (2026-12-29). Those answers say nothing about the token, and one person's failed attempts could otherwise sign out everyone at the same address.

### 2026-10-20: What a grant shows in the studio

**The studio hides what a member can't change (spec §7.5): their menus and home screen list the collections they edit, lists show the entries their grants cover, and Redirects appear only with the whole site. A folder grant's page tree shows its branches and the pages above them, which open but don't change. Viewers see everything, read-only.** Reordering a page needs its parent's folder too, since the order file lives there. A page move by someone with a folder grant is refused, because a move rewrites the site's redirects file, which needs the whole site (Jeremy kept this on 2026-10-21, below).

### 2026-10-20: The studio is tested against a fake cloud that keeps the contract

**`scripts/cloud-fake.mjs` answers the studio as the cloud does, publishing through `GitHubStorage` to the fake GitHub over real git, and passes `runCloudContract` from `@vespercms/core/cloud-testing`, which the real cloud runs too.** The studio's unit tests (jsdom) and the `cloud` e2e project (Chromium, a built site on the plain static server, ports 4406 and 4407) never touch the private repository. The browser tests found two bugs the jsdom tests didn't: the kept copy cleared before its restore, and a review's confirmation vanishing with it.

### 2026-10-21: Page moves stay with whole-site editors

**Jeremy chose on 2026-10-21 to keep refusing a page move by someone whose grant is a folder.** A move writes a redirect for every page that moved into `vesper.redirects.yaml`, a file of the whole site. Rejected: the API checking each redirect a move adds against the grant. That needs every page's URL on the server, and a function-form `url` from `vesper.config.ts` can't run there. Revisit if an agency's folder editors need to move their own pages.

### 2026-12-29: Editors change content, and site admins the site's code

**Through the cloud, `fileAccess` and `changeAccess` give everyone but a site admin only what the studio writes for them: entries and their order files, media of the types the studio uploads, `vesper.redirects.yaml`, and `vercel.json` for its redirects. Everything else in the repository, and source files inside a collection's folder, is a site admin's. A path is checked as storage will write it, so `./x` and `x` are one file.** The rules said "the whole site" for an editor without grants, which meant every file, though the studio never offers one that isn't content. An MDX collection's entries stay an editor's: MDX is code by nature, so who edits one is the site admin's choice.

**Two rules since 2026-12-30.** In `vercel.json`, everyone but a site admin changes only `redirects`: `settingsRefusal` reads the file as the drafts show it and compares the rest, which `changeAccess` alone can't, as it never sees the file a change replaces. And `mayRead` shows them the content, the media folders and the site's source, but not the rest of the repository, such as notes, scripts and workflows. The source stays readable because the media library searches it for a picture's uses; hiding it too would let someone delete a picture the design needs.

### 2026-12-30: A publish carries what its sender last saw

**Publish and Schedule send `seen`: what each draft held (`draftContents`: its files and the versions they hold and replace) when the studio last showed it. The cloud refuses with `changed` when a draft holds something else, and the studio asks the person to look again.** Drafts belong to the site, so someone else's save can land between reading and pressing. The entry editor compares the draft's file with the version in the form; Changes keeps what each draft was when the drawer first showed it, since its list follows other people's saves.
- Contents rather than a time or a counter: the same words saved again change nothing, so they refuse nothing.
- `seen` is optional, so a studio opened before an update goes on publishing until it's reloaded.

### 2026-10-21: A publish credits every draft's author

**Jeremy chose on 2026-10-21: when one publish carries several people's drafts, its commit names each of them in its own `Co-authored-by` trailer, not only the person who published.** GitHub shows every co-author on the commit, and history then says who wrote what.

**Built here the same day. A draft keeps `authors`: everyone who saved it, each once by ID, in the order they first did, and a save that joins drafts keeps all of theirs. Core's `publishChangeSet` takes the publisher and the no-reply domain and writes the credit itself: the publisher first, then each draft's authors in the order the drafts are published, each person once, with their IDs in `Vesper-Editor` in the same order. A trailer's value can be a list (`CommitTrailers`), written one line per value.**
- The publisher comes first, so a publish by the one person who wrote it is byte for byte what it was, and the first `Vesper-Editor` always says who published, which history can use.
- The credit is built in core, so the fake and the real cloud can't drift, and a draft's own `Vesper-Editor` or `Co-authored-by` trailers are dropped: only the cloud names people. A name goes on one line, without a `<` or `>` that could end its address early, and the address is the member's ID at the no-reply domain, never an email.
- Trailers merge by name, each value once, so a publish across collections names each `Vesper-Collection`; before, the last draft's won. A name with one value stays a string, as the studio sends it and as drafts already stored hold it.
- Rejected: crediting each draft's `updatedBy`. Drafts belong to the site, so a second editor's small fix would have erased the first author.
- The cloud's half went to production on 2026-10-22 (vesper-cloud b900e99, its DECISIONS.md). Drafts saved before it load with whoever saved them last as their only author: the cloud didn't keep more.

`runCloudContract` checks it: each draft lists its authors, and a publish of several people's drafts names each once, in that order, at an address made from their ID, never their email. The cloud's half (its submodule, storing `authors`, passing the publisher) is in PLAN.md, "Phase 4: progress".

### 2026-12-30: Admin is in the studio

**A site's settings move from the cloud's dashboard into its studio, as Admin, under Site in the sidebar, for site admins in the cloud. People is its first part: who's on the site, what they may change and which forms they handle, on one page.** Jeremy asked for it on 2026-12-30 ("so members, form access and the domain sit beside the content") and approved a clickable design the same day. Branding, scheduling, addresses, form keys and the repository followed the same day; next, the dashboard keeps only signing in, the list of sites, adding one, and a plain setup page per site for when a studio can't open.
- It isn't called Settings: many sites, wcpl.net among them, have a Settings or Site settings page of their own content.
- Its parts are a list pane, each with a line on how it stands ("No emails are sent yet"), beside the open one, and Admin opens on People. On a phone the list is a screen of its own, and each part links back to it. The lines make the list worth reading: a key that stopped working shows without opening anything.
- Branding shows on the studio itself as it's chosen, so there's no preview to compare with it. Leaving without saving puts the saved look back.
- Absent in `astro dev` and GitHub mode, where there's nobody to manage (spec §6.9).
- People who only handle forms are on the same list as everyone else. The dashboard had two pages for one question, "what can Sam do here?"
- Nobody changes or removes themselves, so a site can't lose its last admin by accident. The account's admins are named below the list: their access is the account's.
- Rejected: a second pane beside the list of people. Choosing someone is a short visit, and three levels of navigation would be open at once.

### 2026-12-31: A site's Vesper version is in its Admin

**Admin has a part called Updates: which `vespercms` the live site was built with, what a newer one brings, and how to get it.** The hosted studio is one build for every site, so it's never behind; what goes stale is the package each site installs, and nobody was told. Jeremy chose on 2026-12-30 to have Vesper update sites itself, from a clickable design. This is its first step; the button that updates a site is the next entry.
- The version is the live site's own word, `generator.version` in its deployed manifest, not the repository's `package.json`. A site that was updated but never built is still on the old one.
- The notes are the `vespercms` changelog's from the site's version to the new one, and not `@vespercms/admin`'s: changes to the studio are there already.
- A release is offered only once Vesper's operator offers it, to their own sites or to everyone, never because npm has it. A bad release then reaches nobody by itself. That half is in the cloud.
- Versions are compared by semver's rules, in core (`compareVersions`): `next.13` is newer than `next.2`, which text order gets wrong.
- Rejected: npm's dist-tags to say what's newest. `latest` is still `0.1.0-next.0` while Vesper publishes under `next`.

### 2026-12-31: An update is tried on a copy, and publishes itself only when every page reads the same

**Admin's Updates has a button, "Update this site". The cloud builds a private copy of the site with the version it has and with the new one, and compares the words of every page. If they all read the same, it publishes the change by itself. If any reads differently, it shows each difference and an admin decides.** A site's admin can't judge a version number, but can judge "this page would say this instead of that". Jeremy approved it from a clickable design on 2026-12-30.
- It's six steps in a list, in plain words, and it goes on with the studio closed. Only the step it's at is announced, once.
- What took the place of a pressed button gets the focus: the button is gone, and focus would otherwise fall back to the page. Where there's no heading about an update, as after "Don't change it", that's the first line (2027-01-02).
- How an update ended is said above what's on offer, since after going back the newer version is offered again (2027-01-02).
- "Put it live" is the one primary button when it asks. Nothing is live until then, and the text says so.
- When the site doesn't build with the new version, Admin shows what the build said, with a button that copies it for the site's developer. When the host refuses what the copy could build, the old version is put back and Admin says that too.
- "Go back to" the version before is there after an update, checked the same way.
- **It says pages "read the same", never that they are the same.** Only words are compared, and a change of looks alone isn't noticed.
- **No window at Vesper's address asks first,** unlike what gives access. The site's own code could press this button, but it can only choose a version the cloud offers, whose pages are then compared.
- Where the cloud can't do it (`can` is false: no repository, say), the command for the developer stays.
- **Rejected:** a progress bar (the steps differ too much for a percentage to be true); a screen of its own (it's one of the site's settings, and most days there's nothing to do there).

### 2026-12-30: What gives access is confirmed in Vesper's window

**A change that gives someone more access, an invitation included, is only asked for from the studio. It's made once the same person confirms it in a small window at the cloud's own address. What takes access away is made at once.** A studio's origin runs its site's own code: custom widgets, `url` functions and schemas. A request from that code carries the sign-in of whoever is there, and the cloud can't tell it from one a person asked for. Without the window, anyone who can change a site's code could wait for an admin to open the studio, and make themselves one.
- The window is safe because its address isn't the studio's: the site's code can open it, and can neither read it nor press its button. It says who, what and which site, from the cloud's own record, never from anything in its address.
- `givesMore` in `@vespercms/core` decides, on both sides: the studio to open the window as the button is pressed (a browser blocks one that opens later), the cloud to hold the change. It answers yes whenever it can't be sure, such as for two patterns it can't compare. Every role on a site reads the same content, so going from a narrow editor to a viewer gives nothing.
- One change waits per person and site, for 15 minutes. A new one takes its place, so an old window can't make a change nobody remembers asking for.
- The studio only learns how it went by asking (`GET /people/changes/{id}`), every few seconds and when it gets focus back. The window can't answer it directly: it cuts its tie to the studio that opened it.
- If the browser blocks the window, the page has a link to it.
- Rejected: asking for the password or a code in the studio itself (the site's code could read it there); confirming every change (removing someone should be quick, and a window people see for everything is one they stop reading); keeping People in the dashboard for this reason alone.

### 2026-12-30: Keys and addresses are set in Vesper's window

**A key or a deploy hook is never typed in the studio: a button opens Vesper's own page for it, in the same small window. A change to the site's addresses is asked for in the studio and confirmed there. Branding, when a scheduled change goes live and whether drafts are held are saved at once.** The reason is the one above: a studio runs its site's own code, which could read a key as it's typed. The addresses matter as much, since the cloud reads who may change what from the site at its live address, and takes forms from the others: whoever could move them could name their own collections.
- The studio is told whose keys they are, when they were set and which address the email comes from, never the key or the hook's address. `hookMark` changes with each hook saved, and only says that it did: that's how the studio knows its window is finished.
- The deploy hook is kept while another way is chosen, so coming back to it needs no new one, and its button stays so it can be removed.
- Saving a hook chooses it, and removing the one in use goes back to waiting for the next build.
- The repository opens on Vesper's page in a tab: GitHub signs its owner in there.
- What the window shows for addresses is both the new and the present ones, and a warning when no Vesper site answers at the new live address.
- `SiteSettings`, `readAddresses` and the rest are core's (`cloud/settings.ts`), and `runCloudContract` checks them on the fake and the real cloud.
- Rejected: confirming branding too. The worst a site's code can do with it is change the studio's colors, which it can do already.

### 2026-12-30: Only the App with a back end guards navigation

**`useRouter` listens only in an App that has its API. The App around a sign-in doesn't.** In a hosted studio, and in GitHub mode, the signed-in App is inside the one that shows the sign-in, and both listened: the outer one put the address back first and had nowhere to ask, so the inner one saw nothing change, and a link pressed with unsaved changes did nothing. The browser test for it is in `e2e/cloud/people.spec.ts`, since local mode has only one App.

### 2027-01-02: An open studio notices it was updated

**Each hosted build has an ID, a hash of everything in it, in its main script and in `/_studio/build.json`. An open studio compares the two every five minutes, when its tab comes back into view and when its live connection returns, and once they differ says "The studio was updated" with a Refresh button. Nothing ever reloads by itself.** Jeremy asked for it on 2027-01-02: after a deploy, opening a section gave errors or a blank part.

Two things were behind that. A deploy replaces the studio's files, so an open studio that hadn't yet loaded the editor (a chunk of its own) asked for one that's gone, and "Open it again" could never work, because React keeps a failed `lazy` import. And a deploy stops the sites' objects in the cloud, which answered with an error the browser wouldn't let the studio read; that half is fixed in vespercms-cloud ("A deploy interrupts the sites' objects, and reads are asked again").

- **A difference is believed only when it's still there a minute later.** For up to about 50 seconds after a deploy some new files answer 404, so an earlier refresh could open a blank page, and two places can answer with two builds. When a file of the studio's own is gone, the notice comes at once, since that part can't be opened anyway.
- **Refresh keeps what's typed.** A form gives `setLeaveGuard` a second function that writes its unsaved changes to this device and says whether they're really stored; they're put back as after any reload. What can't be kept (Admin's forms, a form's Emails tab, GitHub mode, a linked item, text a field can't read) is asked about first.
- **It floats at the bottom of the window,** clear of every screen's bar, as text and two plain buttons. A line in the top bar was rejected: a 320px phone has no room there. "Not now" puts it off until part of the studio can't be opened.
- **A studio opened mid-deploy says so instead of staying blank:** the page's main script has an `onerror`, in plain script written into the page, since nothing else has loaded.
- Rejected: reloading by itself, which takes the page from under someone; and keeping old builds' files on the server, since an old studio would then go on talking to a newer API.

### 2027-01-02: A review shows what would change

**A review, and any draft, has a screen of its own that says what publishing it would change: each field that differs, "On the site now" and "Will say", with the changed words marked. Reviews are answered there, and no longer from the Changes panel.** Jeremy pointed out on 2027-01-02 that Changes asked an approver to publish or send back something it didn't show: the entry opened as its plain form, with no mark of what was new. Jeremy approved the design the same day. It takes back "There's no separate review screen" ("`#/changes` is Home with the Changes drawer open", and the entry on the Changes button).

- **Where it lives:** `#/changes/r/<review>` and `#/changes/d/<draft>`, reached from Changes and going back to it, where the outcome is said. It's behind the Changes button, so there's no new navigation. The emails still lead to `#/changes`.
- **It compares the draft with the version it began from** (`base`, which every draft's file already names), read by its blob SHA. The cloud's API needed nothing new. Everything that differs is there: address, schedule and order too, which a restore leaves out, because an approver answers for all of it. A file nobody would read, such as a picture or the redirects, is named under "Goes along with it".
- **Only what differs is shown,** and for a long text only its paragraphs that do. A paragraph with less than three words in ten in common is given as replaced, since marking the odd "the" it kept only confuses. Values are said as the form says them: dates in the site's zone, a reference by its entry's title, a picture as a picture. A value the schema has no field for is shown as it's stored, never left out.
- **What's answered is what was read.** The screen holds the drafts as it first showed them and publishes with their `seen`. When someone saves a newer version meanwhile, it says so, Publish waits, and "Show the latest" reads it again.
- **Marks aren't colour alone:** new words are underlined in an `<ins>`, old ones struck through in a `<del>`, each half under its own words.
- **The panel is laid out by what each draft waits for:** your review, changes asked for, ready to publish, waiting for review, not ready yet. The one primary button ends the "ready" list it belongs to. Before, one list held every draft with a checkbox, those in a review included, and the same draft was offered twice.
- **The page is beside it on a wide screen,** in the preview there already is, and only when Preview is pressed (a copy costs money). The approved drawing had a switch there between the page with the change and the page now. That isn't built: a running copy serves only the drafts, and a live site may refuse to be shown in a frame. "See it on the site now" opens the live page in a tab instead.
- Rejected: marking changes inside the entry's own form, where most of what's on screen is what didn't change; and a plain diff of the file, which shows an editor YAML.

Checked with axe at 320 pixels and on a wide screen, and by keyboard: focus starts on the screen's heading, goes to "What should change?" when it's opened and back to "Ask for changes" on Cancel. Not yet with a screen reader.

## Scheduling

Phase 4.5's design is in PLAN.md. Jeremy took every recommendation on 2026-10-21: calls 1 to 11, and the smaller defaults. Building started on 2026-10-26, once Phase 4 was done; PLAN.md's "Phase 4.5: progress" says what's built. The platform facts the design marks "to check" are checked when the deploy templates are built, where they're used, and added here with their sources.

### 2026-10-21: Scheduled collections are filtered in `vesper:content`, by one instant per build

**In builds, `vesper:content` will wrap `getCollection`, `getEntry` and `getEntries` for scheduled collections only, leaving out entries outside their window (`isPublished`). Every check in one build uses one instant, read at `astro:config:setup`, which `VESPER_BUILD_TIME` sets.** This is D18. The site helpers read through `getCollection`, so they follow. Other collections and `render` stay untouched, and nothing is recorded at build. CLAUDE.md's "Production `vesper:content` stays a plain re-export" changes to this when it's built.
- **One instant** means one build can't disagree with itself. A page built a second after the time can't show an entry that another page of the same build left out.
- **Sites that read `astro:content` directly** aren't filtered. The build warns about them through the URL tracing the accessibility check already uses.
- **In dev,** scheduled entries stay in, so editors can work on them.

Rejected: removing entries in the content loader. That would reach `astro:content` as well, but it means wrapping the site's own loaders, and dev must keep the entries.

Built 2026-10-26, as above. How:
- **The instant** is `buildInstant(process.env.VESPER_BUILD_TIME)`, read once in `astro:config:setup`. A value that isn't a time stops the build and says how to write one, since a silently ignored one would publish the wrong site. A pinned build says so in its log.
- **The loaders** come from `runtime/schedule.ts`, on a new narrow entry point, `@vespercms/core/schedule`, so the site's pages don't import the rest of the core, as `@vespercms/core/urls` keeps the helpers light. A site with no scheduled collection still gets the plain re-export.
- **The warning about `astro:content`** compares each built page's URL key with the keys of entries outside their window ("/events/harvest-concert/ was built, but it's scheduled for Sat, Oct 31, 8:00 AM…"), skipping Astro's redirect pages, which an unpublished entry with a redirect is meant to have.
- **A scheduled collection whose schema lacks its time fields** gets one manifest warning naming the lines to add, shown in dev and at build like the manifest's other diagnostics.
- **The playground builds as of noon on 26 October 2026** (`VESPER_BUILD_TIME`, set in its `astro.config.mjs` unless the environment sets it). Its events are fixtures whose dates would pass, and the e2e and integration tests build copies of it; an integration test builds a copy as of four other instants instead (a minute either side of `harvest-concert`, and inside and at the end of `night-owl-study-hall`'s repeated hour).

### 2026-10-21: An unpublish redirect comes from the entry's own field

**Once an entry is past its `unpublishAt`, the build adds a temporary (302) redirect from its URL to its `unpublishRedirect` field. It goes through the same cleaning and host rules as `vesper.redirects.yaml`, and nothing is written into that file (call 1; spec §6.17 changed).**
- One place holds it, and an entry that comes back has nothing to undo.
- It's temporary because an event can come back, and a browser would keep a 301.
- Vercel reads `vercel.json` before the build, so there it's Astro's HTML redirect page.

Rejected: writing it into the redirects file at publish, with the time it starts (§6.17's first version). The file would hold redirects that aren't active yet. Its "the page wins" cleanup would have to skip them while the page is live. And `vercel.json` can't hold a redirect that starts later.

Built 2026-10-26. `PageService.unpublishRedirects(at)` lists them in core; the build puts them before the file's in one `cleanRedirects` pass, against `pageKeys({ at })`, the pages that build will have. A redirect in the file from the same address wins, with a warning that names both, so a developer can override an entry's choice without editing it. The field's name is `unpublishRedirect` unless the collection's `schedule` names another (`SchedulePresentation.unpublishRedirect`, absent in older manifests). A site with no redirects file now gets them too.

### 2026-10-21: A free site rebuilds on a schedule only when something is due

**Every build writes `dist/_vesper/schedule.json` with the next time the site changes, never what changes. The workflows' scheduled run fetches it from the live site and rebuilds only once that time has passed. When the file can't be read, that run fails without building (changed 2026-10-27; it rebuilt, see "A scheduled run that can't read `schedule.json` fails"). `rebuildEvery` (minutes) in `vesper.config.ts` tells the studio how often the run comes, so its line can say "This site rebuilds every hour" (calls 2 and 5; spec §6.17 changed).**
- An hourly rebuild regardless is about 720 builds a month: free plans' build counts and Actions minutes, spent mostly on builds that change nothing.
- The cloud reads the same file's `builtAt` to tell when a scheduled change is live, on any host.

`schedule.json` is built (2026-10-26): every build writes it, from core's `scheduledEvents` over the site's files at the build's instant, and logs the next change. `builtAt` is that instant, so a pinned build says the time it was built as of.

Rejected:
- rebuilding on every run (§6.17's example);
- checking the repository's files in the workflow, which installs the site on every run;
- no `rebuildEvery`, where the studio could only say "the next time the site is built".

### 2026-10-21: `vesper deploy init` writes SFTP, FTP and build-hook workflows

**Phase 4.5 builds `vesper deploy init --target sftp|ftp|hook` (call 3; spec §6.16 changed). Each target writes one GitHub Actions workflow into the site's repository:**
- **`sftp` and `ftp`** build on push and upload. Their upload is `lftp` on the runner, mirroring `dist/` with deletions and uploading the whole site each time (call 4).
- **`hook`** is for git-connected hosts. They build on push already, so it only calls the host's build hook on the scheduled run.

**Every workflow listens for `repository_dispatch` (type `vesper-rebuild`), the cloud's trigger.** `s3` and `github-pages` stay with Phase 9.

Vesper never deploys a site itself. The workflows are plain YAML that run in the site owner's GitHub account with their own secrets, and they can read and change them. Jeremy asked about this, then chose the templates.
- **Deletions** are what make an expired page 404 on a host that keeps old files.
- **"Only changed files"** (§6.16) can follow with a state file if whole uploads prove slow.

Rejected:
- an upload command of Vesper's own, with a file of hashes kept on the server (two client dependencies in `vespercms`);
- a third-party Action, which is someone else's code holding the host's password.

Built 2026-10-26 (Phase 4.5's step 4). The workflow's text comes from `deployWorkflow` (`src/node/deploy.ts`, no file system), and `planDeploy` (`deploy-init.ts`) finds what it needs in the repository: its root (the workflow goes there, with `working-directory` for a site in a subfolder), the default branch (origin's, then the one checked out), the lockfile nearest the site (npm, pnpm or Yarn; Bun is refused for now), `.nvmrc` or `.node-version`, and `site`, `base` and `outDir` from astro.config, read through the site's Vite like the other configs. How:
- **The scheduled run is two jobs.** `due` runs only on the schedule, with the runner's own Node and nothing installed, and the deploy needs it with `!cancelled()`, so a push or a dispatch doesn't wait for a job that's skipped. The due step's script is tested as it ships: the test takes it out of the generated YAML and runs it against a local server.
- **Intervals a schedule keeps exactly:** 5 to 30 minutes when they divide an hour, and 1 to 24 hours when they divide a day. Runs start a few minutes past the hour (`7 * * * *`, `2-59/5 * * * *`), since GitHub delays scheduled runs then. `rebuildEvery` in `vesper.config.ts` still takes any whole number of minutes from 5, since it only words the studio's line.
- **`lftp` is installed by the workflow,** since GitHub's Ubuntu image doesn't have it. It mirrors with `--delete`. The server's `.well-known` and `cgi-bin` folders are excluded unless the build has its own: hosts create them (certificate checks, cPanel), and an exclusion in lftp's mirror protects from deletion but also skips the upload.
- **SFTP checks the server's key** against `VESPER_SFTP_KNOWN_HOSTS` (`StrictHostKeyChecking=yes`), and takes a password or a private key. Accepting whatever key the server offers would hand the host's password to anyone in between. **FTP insists on TLS** (`ftp:ssl-force`), since plain FTP sends the password as text. The workflow's comments say how to relax either.
- **Only plain host keys, and no CRs in the key secrets** (2026-10-29, from step 7's real-world check on Hostinger). The server offered an RSA host certificate first (`rsa-sha2-512-cert-v01@openssh.com`). `ssh-keyscan` lists plain keys, and with no `@cert-authority` line ssh reported the server's key as changed and refused it, though all three of its plain keys were in the secret. ssh now leaves certificates out of what it asks for (`HostKeyAlgorithms=-*-cert-v01@openssh.com`), so the server shows a plain key the secret can check, and the check is as strict as before. The secret had been piped on Windows, so two of its three lines ended in CR; ssh accepted it once certificates were left out, but the workflow strips CRs from `VESPER_SFTP_KNOWN_HOSTS` and `VESPER_SFTP_KEY` anyway, since a key line with a CR is one ssh can't read. Rejected: asking site owners for the host's certificate authority, which a shared host doesn't publish; and `ssh-keyscan -c`, which lists certificates, not an authority a known-hosts file can name.
- **Passwords reach lftp in `LFTP_PASSWORD`** (`open --env-password`), never on its command line. A missing secret fails the step with a message naming it, before anything is uploaded.
- **One deploy at a time** (`concurrency`, never cancelling one in progress), so two uploads never mix. The `hook` workflow has none: it only posts.

Platform facts, checked 2026-10-26:
- **GitHub Actions** (docs.github.com, "Events that trigger workflows"): scheduled workflows run on the default branch's latest commit, at most every 5 minutes. They're delayed at high load, including the start of every hour, and some queued runs may be dropped. In a public repository they're turned off after 60 days without activity. Cron takes `*`, `,`, `-` and `/`. `repository_dispatch` runs only workflows on the default branch, with a 100-character `event_type` and at most 10 top-level `client_payload` properties. Unlike other events, `repository_dispatch` and `workflow_dispatch` start runs even when sent with `GITHUB_TOKEN`. The cloud sends it with the app's installation token anyway.
- **The runner** (actions/runner-images, Ubuntu 24.04): curl, jq, openssh-client and Node 22 are installed; lftp isn't.
- **Hosts.** Netlify, Cloudflare Pages and Vercel build on push and have build or deploy hooks, but no scheduled builds of their own. Netlify's free plan is 300 credits a month at 15 a production deploy: about 20 deploys, so rebuilding only when something is due matters more than the design assumed. Cloudflare Pages' free plan allows 500 builds a month. Vercel's Hobby limit wasn't confirmed from its own docs.

### 2026-10-21: The cloud learns the times from the files and fires at them with an alarm

**The cloud reads upcoming times from the site's files with core's `scheduledEvents`, after every publish through the cloud and on GitHub's push webhook, which VesperCMS turns on for this. Each site's Durable Object keeps one alarm, set for the earliest time. When it fires, the cloud calls the site's deploy hook or sends `repository_dispatch` (call 6).** A time set in local mode, or in a developer's commit, gets its exact rebuild too. This supersedes "The app is VesperCMS, with no webhooks yet" for push events.

Cloudflare's docs, checked on 2026-10-21 (developers.cloudflare.com/durable-objects/api/alarms/):
- an object has one alarm at a time, and `setAlarm()` replaces it;
- alarms have "guaranteed at-least-once execution";
- a handler that throws is retried up to 6 times, with exponential backoff from 2 seconds.

How close to the set time an alarm fires isn't documented, so the real-world check measures it against §11's 2 minutes. Firing more than once is harmless: a rebuild is triggered once per instant, and a held draft is published once.

Rejected:
- only what the studio schedules through the cloud: a developer's scheduled commit would wait for the next build;
- an hourly sweep instead of the webhook: it can miss a time set less than an hour after the commit.

### 2026-10-21: Scheduled drafts are held only when a site admin asks

**`holdScheduledDrafts` is off unless a site admin turns it on in the dashboard. In a public repository, the Schedule dialog says the content can be read there before it goes live, and connected to the cloud it adds that drafts can be held (call 7).** Committing at once is what makes D18 safe when the cloud is down at the time. Holding trades that for privacy, which the site admin chooses. Rejected: holding by default in public repositories, where a post would go out late whenever the cloud was down at its time.

### 2026-10-21: Only an entry that isn't live yet gets a publish time

**For an entry that's already live, Schedule… sets only when it comes down (call 8).** Under D18 a page's file holds one version, so a future version can't sit beside the live one in git. A future publish time on a live page would take the page down until then. Scheduled changes to live pages could come later as a paid feature: the cloud would hold any scheduled draft, not only in public repositories.

### 2026-10-21: Cancelling a scheduled publish makes the entry a draft again, in the cloud

**In the cloud, cancelling a scheduled publish takes the entry's file out of the site in one publish and keeps its content as a draft. A held draft simply stops waiting. Local and GitHub mode have no drafts, so they offer Reschedule only, and the entry's own Delete stays where it is. Cancelling an unpublish removes its time and redirect in every mode (call 9).** A scheduled entry is already in the site's files, so "cancel" has to mean something about the file.

Rejected:
- deleting it in every mode;
- setting the collection's `draft` field, which works only on sites whose pages leave drafts out.

### 2026-10-21: Where scheduling lives in the studio

**Jeremy chose these on 2026-10-21 (calls 10 and 11, and the design's interface):**
- **Publish ▾.** In a scheduled collection, the editor's primary button is a split button, with Schedule… in its menu. It's still one primary button (§6.17). Its menu half is a chevron named "More ways to publish": an icon-only button, now on CLAUDE.md's list of exceptions to §10.4.
- **The schedule in Details** is text, with "Change schedule…" opening the Schedule dialog, in place of two raw date fields.
- **Status is words from core,** the same in the editor, the list and the toolbar: "Scheduled · Sat, Oct 31, 8:00 AM". The zone's short name is added only in the hour a DST change repeats.
- **The Scheduled view** is a screen at `#/scheduled`, reached from a line on Home and from each list's Scheduled filter. It's no navigation item, as was decided for Changes; it works in every mode, and the cloud's state shows only when connected.
- **The "Scheduled" marker in dev** has two parts:
  - Vesper's toolbar app shows each entry's status words, with the toolbar's dot;
  - the dev middleware adds a small fixed note on a scheduled entry's own page, so it's seen with the toolbar hidden.

Rejected:
- a sidebar item for the view, which isn't content;
- the view inside the Changes drawer, which is cloud only, while scheduling is free;
- the marker in the toolbar alone.

Built 2026-10-26 (Phase 4.5's step 3), with these details and differences:
- **The line to the view.** Among panes, Home is the collections pane itself, so "3 scheduled changes" sits at its top, a sentence with a link, absent when nothing is scheduled; on one screen at a time it's on Home. It's no list item, so it isn't the sidebar item call 11 rejected.
- **Publish ▾'s menu** holds Schedule… (for an entry not live yet, or one whose collection unpublishes), "Publish now" (only while a publish time waits; "Make it live now" in local mode, where nothing is published), and "Cancel schedule" (only for a live entry's time to come down, as call 9 leaves a publish time to be rescheduled). Its items carry the kit's new `schedule`, `publish-now` and `unschedule` icons (Lucide's CalendarClock, Send and CalendarX).
- **One dialog, two purposes.** Schedule… from Publish ▾ sets the times and saves (publishes in GitHub mode and the cloud); Change schedule… from Details only sets them, for the next save, and contributors reach it there. The dialog puts focus in its first time field, names the zone once at its top, and its line on accuracy names the day with the time ("Goes live the next time the site is built after Sat, Oct 31, 8:00 AM."), referenced by the time fields rather than a live region, so typing a date isn't read out.
- **`rebuildEvery`** is a `vesper.config.ts` key now (call 5), since the dialog's line reads it; `vesper deploy init` will print the value (step 4).
- **The public-repository line** shows in GitHub mode when there's a time to go live: the gate reads the repository's `private` flag from the call that already checks push access. Connected to the cloud, it comes from `GET /schedule` (step 5).
- **Details** puts the redirect field with the times, and the schedule's summary takes the place of all three fields, where the first of them would be.
- **The Scheduled view** reschedules and cancels by saving the entry, and in the cloud publishes the draft where the member may; otherwise it says it's a draft. An entry that already had a draft waiting keeps it as a draft, with its new time, and the view says so (2026-12-29): publishing it would have sent out words someone hadn't finished. Rows are hidden by the member's grants, as the lists are.
- **In the cloud,** Publish ▾ shows beside Publish, which shows when there's something to publish. Held drafts, the cloud's states and cancelling a publish came with step 5 ("The cloud's schedule in the protocol, the contract and the studio", below).
- **The words change on their own** once a time passes: the editor, the summary, the dialog and the view read the time once a minute (`useNow`), which also keeps their renders pure.
- **The dev marker:** the dev `vesper:content` adds each scheduled entry's words, and whether it's outside its window, to what it notes for the page; the middleware puts the note at the top of the page when the page's own entry is outside, and the toolbar app lists the words and turns on its dot.

### 2026-10-26: The cloud's schedule in the protocol, the contract and the studio

**Phase 4.5's step 5 (calls 6, 7 and 9 at the studio's end). The protocol has three calls: `GET /schedule` (the trigger, `holdScheduledDrafts`, whether the repository is public, and each change's state), `POST /schedule` (holds drafts until a time) and `DELETE /schedule/{id}` (a held change goes back to being a draft). A held draft carries `held` on the wire. `runCloudContract` checks all of it, and the fake keeps it.** What the design left open, and how it went:
- **What `GET /schedule` lists:** held changes always, and times in the files only when there's a trigger, since without one the cloud does nothing at them. Changes of the last day stay listed after their time, with their result (`started`, `live` or `failed`), so a failure can be shown.
- **A held change is one or more drafts and an instant.** Its `path` is the draft's file in a scheduled collection, so the studio matches it to the row the files give. Holding again moves it (a reschedule). Publishing or discarding a held draft takes it out of its hold.
- **Holding is refused on a site that doesn't hold.** There's one way for a scheduled draft to reach the site on each site, so the studio never guesses.
- **The publish gate and grants apply when a draft is held, and again at its time:** a scheduler who can no longer publish there gets a failure in words and an email, and the draft stays a draft. So does a held draft whose file was published elsewhere since (a conflict).
- **One rebuild per instant, and none when a held draft was published at it.** That publish is a commit, which starts the host's build or the workflow's push run, so a rebuild beside it would build the same site twice (on Netlify's free plan, a second deploy of about 20). The design asked for a held publish and then a rebuild; this keeps the publish only.
- **The contract's clock.** `advance(ms)` moves only scheduling's clock: moving the clock tokens and DPoP proofs are checked against would make every proof look stale. The real cloud's fixture has to do the same with its alarm, in step 6.

The studio, connected (absent otherwise, spec §6.9):
- **Publish holds, wherever it's pressed, on a site that holds:** from the editor's Publish, Schedule… and the Scheduled view's Reschedule…, a draft whose time to go live is still to come is held, not published, and the editor says so ("Scheduled. Vesper keeps it as a draft until …, then publishes it."). The dialog's line says Vesper keeps it; with a trigger, or held, the time is said as exact ("Goes live at Sat, Oct 31, 8:00 AM."). A public repository's line adds that a site admin can hold scheduled changes.
- **Cancel schedule** for a publish: a held draft stops waiting (from Publish ▾ and the view). A published entry still to come goes back to a draft from the "…" menu, since with no draft there's no Publish ▾. The studio does that in three calls: save the removal as a draft, publish it, then save the old text as a new draft. If the last one fails, the studio says the text is in the site's history. A call of the cloud's own would make it one step, if it proves fragile.
- **The Scheduled view** gains a State column ("Rebuild at 8:00 AM", "Waiting in Vesper until 8:00 AM", "Next build after 8:00 AM" without a trigger), and above the table, a held change that failed, in words, for whoever may fix it.
- **Changes** leaves held drafts out of its Publish, and says when each goes out.
- **Not held:** a draft published from Changes, or approved from a review, isn't held even when its entry has a time still to come, since neither reads the entry's text. On a public repository that can let it be read early.

### 2026-10-27: A scheduled run that can't read `schedule.json` fails

**When the scheduled run can't read the live site's `_vesper/schedule.json` (no answer, a 404, HTML, a version or a time it doesn't know), its `due` step prints an error naming the address it tried, fails, and writes no `due` output, so the deploy skips the run and nothing is built. The next scheduled run tries again.** Jeremy's call, as recommended in "Phase 4.5: progress". Why:
- Rebuilding instead, as "A free site rebuilds on a schedule only when something is due" first said, builds on every run while the file can't be read. Netlify's free plan is about 20 production deploys a month (300 credits at 15 each), so a wrong address, or a site that has never been built with Vesper, would spend the month's deploys in under a day of hourly runs, and nothing would say why.
- A failed scheduled run notifies the person who last changed the workflow's schedule (by email or on GitHub, as their settings say; docs.github.com, "Events that trigger workflows", checked 2026-10-27), so a wrong address is found at its first run.
- What it costs: while the file can't be read, a scheduled change waits. If the file is briefly unreadable, the change goes out at the next run. If the address is wrong, it waits until someone fixes the workflow. A run the cloud starts (`repository_dispatch`) has no `due` job, so a site on the cloud still gets its changes at their times.

The message is a workflow command (`::error::`), escaped as Actions expects, so it shows on the run's summary, not only in its log. The deploy's condition already skipped a scheduled run whose `due` output wasn't `true`, so no job changed.

Rejected: rebuilding while the file can't be read (the first design); rebuilding only on some failures, such as a timeout, which still spends deploys when a host is down for a day.

### 2026-10-28: `vesper deploy init --target workers` runs the site's own wrangler

**A fourth target beside SFTP, FTP and a build hook: the workflow builds the site and runs `wrangler deploy` through the site's package manager (`npx wrangler deploy`, `pnpm exec`, `yarn`), on the same triggers and scheduled `due` job as the upload targets, with `concurrency` so an older build never replaces a newer one.** Jeremy chose it for this round (2026-10-28), from thosegeeks.com's port.
- Not `cloudflare/wrangler-action`, for the reason a third-party Action holding a host's secret was rejected before, and so the site's lockfile pins wrangler's version.
- `CLOUDFLARE_API_TOKEN` is required: the step fails with a message naming it when it's missing. `CLOUDFLARE_ACCOUNT_ID` is passed through but optional, though Cloudflare's guide lists it: wrangler 4 takes the config's `account_id`, then a non-empty variable, then the token's only account.
- A missing Wrangler config, or wrangler missing from the site's dependencies, gets a printed note with the command to fix it, not a refusal. It also prints the `redirects.native` line, since a build on GitHub can't be detected, and warns that a site Workers Builds already builds should use `--target hook` (Workers Builds' deploy hooks), or every push deploys twice. Rejected: parsing the Wrangler config's JSONC or TOML to check `assets.directory`, which would need a dependency.
- Not yet run for real: no Workers Builds build, Actions run with a real token or deploy hook call. Phase 4.5's docs page (step 7) covers the target.

### 2026-10-29: Unpublishing is `draft: true`

**In a collection whose schema has a top-level true-or-false `draft` field, an entry with `draft: true` is a draft: production `vesper:content` leaves it out of the build (`getCollection`, `getEntry`, `getEntries`), as it leaves out a scheduled entry outside its window, and the search index leaves it out. In dev it stays, and the toolbar's marker says "Draft" and that visitors wouldn't see it. The studio's "…" menu has Unpublish… (after asking, it sets `draft: true` and saves or publishes) and, on a draft, Make it live (`draft: false`), for whoever may publish. In a collection without the field, `draft` means nothing to Vesper. Core's `hasDraftField` and `isDraft` decide, for the build, search, the warning for a page built anyway, and the studio.** A page built for a draft from `astro:content` gets the same warning as one outside its schedule.

Why: Jeremy found no way to take an entry off the site by hand (gap 17). Of three ways put to him on 2026-10-29 he chose this one: `draft` is a field many sites already have, and Astro's own content guides use it. Rejected: "Unpublish now" setting a scheduled collection's `unpublishAt` (only collections with a schedule could unpublish), and a `published: false` key of Vesper's own in every collection (every site's schemas would have to allow it, and the build would filter everything).

What changes for a site: a draft that a site's own templates showed with a marker (the playground's blog said "· Draft") is no longer built, once its pages read `vesper:content`. Such a site wanting drafts on its live pages would read `astro:content` there, and the build would warn. No redirect is written for an unpublished draft: its address is simply gone.

### 2026-12-22: A nightly build, by choice, whatever is due

**`vesper deploy init --nightly` adds a second schedule to the workflow: a build every night at 00:07 in the site's `timeZone` (`vesper.config.ts`), whatever `schedule.json` says. A daily check (`--rebuild-every 1440`) runs at that time too, in the same zone; with `--nightly` it's left out, since the nightly build builds anyway. Shorter checks stay in UTC.** Jeremy's call (2026-12-22), from wcpl.net's gap 4: its pages show today's events and whether each branch is open today, which change at midnight with nothing scheduled, so it had edited the generated workflow by hand.
- **The time zone is GitHub's.** Since March 2026 an `on.schedule` entry takes an IANA `timezone` beside its `cron`, and GitHub keeps the time through daylight saving time (docs.github.com, "Workflow syntax", `on.schedule`, checked 2026-12-22). Rejected: two UTC schedules, one per offset, with a step that keeps the one that's midnight today, which a late run could get wrong.
- **The nightly run is told apart by `github.event.schedule`,** the cron that started it. The `due` job skips it, and the deploy builds on it as it does on a push. Its cron, `7 0 * * *`, is a daily check's, which is why the two never run side by side.
- **It needs `timeZone`, and refuses without it.** Midnight in UTC is the evening before in the Americas, which is the bug it fixes.
- **What it costs:** about 30 builds a month, more than some free plans' allowance (Netlify's was about 20 production deploys in 2026-10). It's off unless asked for, and "A free site rebuilds on a schedule only when something is due" still holds for the checks.
- A check that runs at 00:07 beside the nightly build (an hourly one, say) can build too, if something was due; two builds that night, at most.

## GitHub mode

### 2026-10-19: GitHub mode runs core's services in the browser

**In GitHub mode the studio runs the same `ContentService`, `PageService` and `MediaService` that local mode's dev API runs in Node, over `GitHubStorage` (`@vespercms/core`) in the browser (`packages/admin/src/github/api.ts`). Every screen, check and splice is the same code; only storage differs.** The dev API was already a thin shell over those services, and the storage interface was built for this from Phase 1: a file's version is its git blob SHA in every mode, a change set is applied whole or not at all, and a stale expected version is a conflict. The five inputs that lived only in Node reach the browser instead:
- the Zod schemas, as a separate bundle (below);
- the Markdoc config, as the manifest's (custom validators are the build's to check, 2026-10-19);
- MDX props and function-form URLs, from `vesper.config.ts`, which the studio already loads;
- the static routes, written into the studio at build.

`GitHubStorage` needs only `fetch`, so Phase 4's cloud can run it in a Worker with an installation token.

What GitHub's documentation and changelog said on 2026-10-19 (checked then; see the design in PLAN.md):
- `api.github.com` answers CORS from any origin (docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests);
- `github.com/login/oauth/access_token` doesn't, and needs `client_secret` even with PKCE (github.blog/changelog/2025-07-14-pkce-support-for-oauth-and-github-app-authentication; docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps);
- a GitHub App's user token reaches only repositories where the app is installed, intersected with the user's access, and lasts 8 hours (docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user);
- a ref update with `force: false` must be a fast-forward (docs.github.com/en/rest/git/refs).

### 2026-10-19: A GitHub App each site owner makes, through a relay that stores nothing

**Editors sign in through a GitHub App the site owner (or an agency, once) creates and installs on the repository, with Contents read and write and nothing else. The token exchange goes through `templates/oauth-relay`, a dependency-free Worker the owner deploys. Jeremy chose both on 2026-10-19 (calls 1 and 2).**
- **Why an app, not an OAuth App:** an OAuth App can't be narrowed to one repository; `repo` reaches every private repository the editor can, and new organizations block OAuth Apps until an owner approves them. Vesper's shared app, through the cloud's free relay, waits for the domain.
- **The flow** is a top-level redirect, as D14's cloud sign-in is: no popup and no third-party cookie.
  1. The studio keeps a random state and a PKCE verifier in `sessionStorage` and goes to the relay's `/authorize`.
  2. The relay checks the site's origin against `ALLOWED_ORIGINS` and sends the browser to GitHub with its callback.
  3. GitHub returns to the relay, which checks the site again and sends the code on to `/admin/?github=…&state=…`.
  4. The studio posts the code and verifier to `/token`, the only step that adds the secret.
- **Why it's safe without storage:** the verifier never leaves the tab, so a code seen in an address is useless to anyone else, and the relay needs no storage, signing key or session. It drops any refresh token GitHub sends.
- **Rejected:** the popup and `postMessage` hand-off Decap and Sveltia use (a second window, and a message channel to secure); a relay that keeps tokens; the device flow (it also needs a relay, and shows editors a code to type).

### 2026-10-19: GitHub mode keeps its token in sessionStorage

**Only the 8-hour access token is kept, in `sessionStorage`. It's gone when the tab closes, and signing in again is one redirect, since GitHub remembers the approval. Jeremy chose this on 2026-10-19 (call 4).** `/admin` shares its origin with the public site and whatever scripts it loads, so a long-lived refresh token in `localStorage` would sit where any of them could read it. Memory only was rejected because a reload would sign the editor out and break deep links. A token within five minutes of expiring counts as expired. When GitHub says it has expired, the editor's unsaved changes are kept in `sessionStorage` across the sign-in and put back, and the top bar's user menu becomes "Sign in again".

### 2026-10-19: GitHub mode validates with the real schemas

**At `astro build` with GitHub mode on, `content.config.ts` is built a second time, for the browser, into `_vesper/schemas.js`. Shims for `astro:content` and `astro/loaders` carry no Astro runtime, and `reference()` is Astro's own union without the lookup. The studio loads the file on first save, so saves are checked with the site's own Zod schemas, as spec §6.3.1 asks. Jeremy chose this on 2026-10-19 (call 3).**
- **When it can't be built:** a config that imports Node or another `astro:*` module fails that build alone. The site's own build is never affected, the log says why, and the studio falls back to `fieldModelIssues`.
- **The fallback** checks required values, choices, numbers and patterns from the manifest, never refusing what the schema accepts. The site's build is then the last check.
- **Measured** on the playground: 93 KB minified, and it catches the image field's own "Describe this image, or mark it decorative.", which the field model alone misses. The URL carries the manifest's hash, so a new build is fetched anew.
- **The schemas' code ships with `/admin`,** as `vesper.config.ts` already does; their shapes were already public in `_vesper/manifest.json`.

### 2026-10-19: Saves are one commit through the Git Data API, retried once over others' pushes

**`GitHubStorage.commit` makes one commit on the branch (spec §6.8): new bytes up as blobs, a tree on the head's tree, the commit, then the ref moved with `force: false`. If the ref won't fast-forward because someone else pushed, it reads the new head, and if none of its files changed there, builds the same changes on it once more; if they did, it's a conflict, reported as in local mode. Jeremy chose the Git Data API for every save on 2026-10-19 (call 8).** One path for text and a 20 MB upload alike. `createCommitOnBranch` would give Verified commits and a true compare-and-swap, but GraphQL requests stop at about 16 MB of base64, and two paths would need two sets of tests. A branch rule that refuses the push (pull requests or signed commits required) is said plainly; pull-request mode is Phase 9.
- **Reading.** The branch is read as one snapshot: the commit and its recursive tree, reused for 10 seconds and refreshed before every commit.
- **The cache.** Bytes are fetched by blob SHA and kept in IndexedDB, which never goes stale because a SHA always means the same bytes. Listing a folder prefetches its text files in GraphQL batches of 50, since the services read what they list one file at a time; every batch is checked against its SHA and refetched raw on a mismatch, so content stays byte-exact.
- **Truncated trees.** A tree GitHub truncates (over 100,000 entries) is read folder by folder.
- **Messages.** The editor is the commit's author. Messages are the change set's plain summary plus a `Vesper-Collection` trailer.

### 2026-10-19: An upload from a field waits for the publish

**Spec §6.8 makes an entry and its uploaded image one commit, but the studio uploads when a file is chosen. A change set can now be deferred (`ChangeSet.defer`). `GitHubStorage` holds its new files, shows them in `list` and `read` meanwhile (so previews and duplicate checks see them), and sends them with the next commit; one deleted first is simply forgotten.** The media picker, which fields and the body editor use, defers. The Media screen doesn't, since nothing else will be saved with it, and local mode writes every upload at once as before. A held file is lost if the tab closes before the publish; the unsaved-changes guard covers that, and no orphan file reaches the repository.

### 2026-12-29: A list of images adds several at once

**A list whose items are images has one button, "Add photos" (from the list's label), which opens a dialog that takes several files at once, or several ticked among the images already in the site. They join the end of the list in the order chosen. Jeremy asked for it on 2026-12-29, for Willow Tree's project galleries: adding one meant Add, Choose image, Upload and the file, for each photo.**
- **It replaces the empty row.** Add used to add an item with no picture, which couldn't be saved until one was chosen. One button that always asks which pictures is quieter than a second button beside it (spec §10.4), and cancelling now changes nothing.
- **New items open, with focus in the first one's alt text,** since each needs its own before the entry saves. Items with no alt text (a plain `image()`) stay closed, with focus on the first new row.
- **Everything is prepared before anything is uploaded.** What can't be used and what's over 5 MB is then one question for the whole batch, not one per file. Files are prepared one at a time, because decoding several large photos together can run a phone out of memory.
- **A duplicate uses the file already in the site, without asking.** One question per duplicate would undo the point, and reusing was already the first choice offered. The check now also compares the file as it was chosen, not only as cleaned: a photo a developer added keeps metadata an upload loses, so its hash never matched.
- **Closing the dialog during the uploads stops the rest and keeps what was already uploaded in the list.** Dropping those would leave files in the site that nothing uses; in GitHub mode they'd go out with the next publish.
- A list whose item has the site's own widget still adds an empty item, since only that widget knows what an item holds.
- **Captioned pictures too** (the same day, for wcpl.net's picture gallery). A list of objects adds this way when the object's first field is an image, it's required, and it's the only one. No such item can do without its picture, so asking for it first loses nothing. Its rows show the picture, since new ones have no words yet. Where the image is optional or comes later, as in a list of people, Add still makes an empty item.
- Rejected: dropping files onto the list (the rows' own drag and drop is there, and it needs a keyboard equivalent anyway, which this is); several uploads side by side (each names itself against the folder's files, so two with one name would race).

### 2026-10-19: Duplicate uploads are found by git blob SHA

**`MediaItem.hash` is the file's git blob SHA, which every storage mode already has, so listing Media reads no file. The studio hashes an upload the same way.** With SHA-256, listing Media in GitHub mode would have downloaded every image in the site.

### 2026-10-19: The studio asks for file URLs asynchronously

**`StudioApi.fileUrl` returns a promise. In local mode it's the dev API's `/file` URL; in GitHub mode an object URL for the blob, kept for the visit. A private repository's `src/assets` image has no address a browser can load without the token, and `raw.githubusercontent.com` refuses an `Authorization` header from a browser. `useFileUrl` and `FileImage` show a file once its URL is ready.**

### 2026-10-19: Publish, the user menu, and editors who can't push

**Jeremy chose these on 2026-10-19 (calls 5, 6 and 7):**
- **Publish.** In GitHub mode the editor's button reads Publish, because saving there commits to the default branch and the site rebuilds. After it, the status reads "Published just now" and a line says "Published. It will be live after the site is next built." (spec §6.16). Local mode keeps Save.
- **The user menu.** The signed-in editor's GitHub login is a quiet text button at the end of the top bar (`@login`), with "Sign out of GitHub" in it. It's the design system's user menu, where the cloud's account goes in Phase 4. The editor's own bar doesn't carry it.
- **Editors who can't push** see "Your GitHub account can't change this site", what to ask the owner, and Sign out of GitHub. There's no read-only studio; roles are a cloud feature (§4).

### 2026-10-28: GitHub mode tells a missing install apart from missing access

**The gate reads GitHub's answer for the repository three ways. A 404 is "GitHub can't find this site's repository": the site's GitHub App may not be installed on it, or the account may not see it, with how the owner installs the app, Try again and Sign out of GitHub. Any other failed answer is "GitHub couldn't be reached", with Try again. Only a repository GitHub shows without `permissions.push` is "Your GitHub account can't change this site".** Porting thosegeeks.com (gap 10), the app was created but not yet installed, and the repository's owner was told to ask the site's owner for write access: a GitHub App's sign-in sees only repositories the app is installed on, so GitHub answered 404, and the gate read every answer without `push` as the editor's access. A 404 can't say which of the two causes it is, since GitHub answers the same to an account that can't see a private repository, so the screen names both, the install first, as the likelier one while a site is set up. Try again keeps the sign-in: the owner installs the app in another tab and comes back. Rejected: asking GitHub for the app's installations (`/user/installations`) to tell the causes apart, since an editor who isn't a collaborator sees none either, and it's another call before every studio opens.

### 2026-10-19: GitHub mode is tested against a fake GitHub over real git

**`scripts/github-fake.mjs` answers the REST, GraphQL and OAuth calls GitHub mode makes, over a bare repository through the git CLI. Blob SHAs, trees, commits and fast-forward refusals are git's own. It signs any user in at once and answers CORS as GitHub does.**
- **Unit tests** run `GitHubStorage` through the shared storage contract on it, and the studio's GitHub mode in jsdom.
- **The relay's tests** sign in from end to end against it.
- **The e2e `github` project** builds a copy of the playground with `vesper({ github })` and serves the fake on 4403, the real relay on 4404 and the built site on the plain static server on 4405 (`scripts/github-site.mjs`).
- **Rejected:** recorded HTTP fixtures, which can't answer a commit with a real new SHA; and a hand-written model of git, which would only be as right as the model.

### 2026-10-19: Hosts that check commit authors

**In GitHub mode each editor is the author of their own commits. On private repositories, Vercel builds only commits by members of the team, and Netlify holds commits by unknown authors for approval (vercel.com/kb/guide/commits-not-triggering-deployments; docs.netlify.com/build/git-workflows/repo-permissions-linking).** No such rule was found for Cloudflare Pages or GitHub Actions. The relay's README and the integration's README say so. Committing as a bot would hide who changed what, so editors stay the authors.

## Studio design

### 2026-10-18: The design pass comes before 2.9, from Jeremy's own design system

**Jeremy moved the studio design pass ahead of Phase 2.9 (site search) and Phase 3 (GitHub mode), so GitHub mode and the Phase 4 dashboard build on its result instead of being restyled later. The direction is Vesper's design system, a claude.ai artifact Jeremy made (the Pine direction: warm sand neutrals, a pine-teal accent, Figtree, glass and glow). It stands in for the direction review the roadmap asked for.** It keeps the repo's fourteen colour token names and roles from `tokens.css`, so the pass changes values, not names. It's design input, not a spec: where it disagrees with the spec, the entries below record what Jeremy decided. Features it shows that the studio doesn't have (the ⌘K palette, a Preview toggle, history) aren't built in this pass; PLAN.md lists them.

### 2026-10-18: The accent is Pine, and fixed

(Amended 2026-12-30: a hosted studio can wear its organization's brand color, below, "A studio can wear its organization's brand". Pine stays the only accent everywhere else.)

**Every studio uses the Pine accent. The design system's eight accent presets and its hue formula may live in the token code for later, but nothing lets anyone choose one: no picker, no setting, no config key.** Choosing an accent is white-label, which spec §2 puts in the higher paid tier, and it belongs to Phase 9. Neutrals, `danger`, `focus` and `warning` don't move with the accent in any case.

### 2026-10-18: Four named glows, and glass on what floats (an exception to spec §10.2)

**Spec §10.2 allows shadows only on overlays. The studio also uses exactly four named effects, each only in its named place:**
- `glow-accent`: the primary button on hover and focus, and one pulse after a successful save, dropped under `prefers-reduced-motion`. Never at rest, never on two elements at once.
- `glow-selected`: the current item in the outline, a menu or a list, on top of `accent-subtle`. Since 2026-10-26 only in menus and choice lists: a pane's current row is a flat fill ("A pane's current row is a flat fill").
- `glow-focus`: a halo outside the solid 2px focus ring, never in its place. The ring carries the 3:1 contrast; the halo only adds warmth.
- `glass-edge`: the lit edge of the sticky top bar, and the rim of glass overlays beside `shadow-overlay`.

**Glass (a translucent fill over a blurred backdrop) is only for surfaces that float: the top bar, menus, popovers, the Details drawer, dialogs and the modal scrim.** (Since 2026-10-26, a pane's header too: "Panes scroll beneath glass".) The fill is at least 88% of the solid surface, which keeps every text pair at 4.5:1 even over a solid `content`-coloured backdrop; the contrast check computes those pairs. Without `backdrop-filter`, under `prefers-reduced-transparency` and in forced colours, the surfaces are solid. The glows are mixed from the accent with `color-mix(in oklch, var(--color-accent) N%, transparent)`, so they follow it, and raw hex and rgba stay out of class names. `packages/admin/src/budget.test.ts` allows these tokens and no other shadow.

Why: Jeremy chose glass and glow as part of the direction. Vesper is named for the evening star, so its depth is light. Each effect is a reward or a locator, never the only way something is shown, and the text carries every meaning.

### 2026-10-18: The studio self-hosts Figtree (a departure from spec §10.5)

**The studio is set in Figtree at 400 and 600, from the `@fontsource/figtree` npm package (OFL-1.1), latin subset, compiled into `@vespercms/admin`'s `dist/studio.css`. `/admin` never requests anything from Google or any CDN. Code, slugs and URLs use the system monospace stack, and the system UI stack stays the fallback.** Spec §10.5 says "the system UI stack by default". Jeremy chose Figtree for the direction's warmth. Self-hosting means no third-party request and a studio that works offline, and two weights keep to the §10.4 budget. The design system also names JetBrains Mono for code; it isn't added, because the system monospace stack does the job without another download. The first-load cost is measured in PLAN.md, "Studio design pass: outcome". (Narrowed 2026-10-25 to fonts, scripts and styles: "GitHub mode loads the editor's picture from GitHub", below.)

### 2026-10-18: Overlays are 93% glass; the check composites over black and white

**The top bar's glass is 88% of `surface`, the design system's floor. Menus, popovers, dialogs and drawers are 93% of `surface-raised`.** `npm run a11y:contrast` composites each text pair on glass the way a browser does (in gamma-encoded sRGB) over pure black and pure white, the extremes of anything that can sit beneath, and the pair must pass over both. At 88% the dark theme's error text on an overlay is 4.18:1 and an input's boundary 2.57:1 over a white backdrop; at 93% they're 4.93:1 and 3.03:1. The top bar's pairs pass at 88%. Both fills are read from `tokens.css`, so the check follows the CSS. The afterglow is checked at its brightest point: `accent-subtle` in light, 22% of the accent over `surface` in dark. Confirmed by Jeremy, 2026-10-19.

### 2026-10-18: One type scale replaces Tailwind's sizes, and the budget test holds it

**`tokens.css` resets Tailwind's text sizes, radii and animations as it already reset colours, weights and shadows. The studio uses the design system's names: `text-title`, `text-heading-1` to `-3`, `text-body`, `text-label`, `text-small`, `text-caption`; radii `sm` (6px), `md` (10px), `lg` (16px) and `full`.** A size or radius outside the scale doesn't exist, so it can't creep back. `budget.test.ts` also rejects arbitrary sizes, radii and colours in class names, spacing off the 4px steps (1, 2, 3, 4, 6, 8, 12, 16, plus 0.5 to nudge inside a control and 10 to clear one), any ring but the focus halo, and each named glow outside its own file. Buttons are set in `label` (15px, 600), as the brand book says; the component sheet draws them at 16px. Code, slugs, URLs, entry ids and file facts are mono.

### 2026-10-18: Details is a drawer on wide screens

(Superseded 2026-10-25: Details is a tab. See "The entry editor has tabs".)

**At 1100px and wider (`(min-width: 68.75rem)`, the design system's breakpoint), a quiet "Details" button in the editor's top bar opens the secondary fields in the glass drawer. Narrower, including at 200% zoom on a laptop, Details stays the closing section of the column, as before.** Jeremy approved it at the checkpoint. Spec §10.3 allows either ("or a toggleable right drawer on wide screens"). One open state serves both, so resizing keeps it open or closed. The drawer is modal, so focus goes in and comes back to the button. A failed save doesn't open it, since it would take focus from the error summary. Instead the button counts its problems in words ("Details (1 problem)"), and the summary's links open the drawer before focusing a field in it. Go to field in the notes drawer opens it the same way.

### 2026-10-18: Transitions never touch focus

**Hover colours ease over 120ms. Focus rings, the focus halo and chevrons change at once, the primary's glow eases only on hover, and under `prefers-reduced-motion` there are no transitions at all (`transition-property: none`, not a near-zero duration).** When a click comes from a screen reader or from code (React Aria's "virtual" modality), React Aria moves focus only after every running CSS transition on the page has ended, and focus sits on the page meanwhile. Found by the outline's e2e tests: Shift+F10 clicks the row's "…" button in code, the outline colour of the row and the button and the chevron's rotation were transitioning, and the menu got focus about 100ms later, so the next arrow keys went nowhere. With reduced motion, the 0.01ms transitions left focus on the page for good. The design system's 180ms chevron rotation is dropped for this reason.

**A duration always names its properties in the same state (2026-10-26).** `transition-property` starts as `all`, so the primary button's bare `duration-180`, beside a property list set only on hover, animated every property whenever the button wasn't hovered: its focus ring, its focus glow, and the turn from disabled (50% opacity) to enabled. Redirects' Add redirect turns on as the list loads, and axe in the studio e2e test caught its label at 4.05:1 mid-fade, on about half the runs on macOS. Its colours now ease as on every other button (`colorTransition`), and the glow's 180ms belongs to the hovered state. `budget.test.ts` fails any `duration-*` whose line has no `transition` class in the same state.

### 2026-10-18: Body headings stay headings, inside a region named "Body"

**The body editor's headings are real `h1`–`h6` elements, so they join the studio page's heading outline (the Phase 2.8 follow-up). They stay that way, and the body is now a landmark named "Body", so a screen reader says where a heading belongs when heading navigation lands on one.** They're the body's own structure, and people editing it move through them. On a body that follows its collection's `headingStart` they sit under the entry's title, which is the page's `h1`, as they will on the site; a body that doesn't gets an accessibility note. Rejected: plain paragraphs styled as headings (editors would lose the structure they're writing), `role="heading"` with shifted levels (people would hear a level other than the one they chose), and a separate document such as an iframe, which takes them out of the outline but isn't cheap: the editor, its styles and focus handling would all have to cross the frame. Confirmed by Jeremy, 2026-10-19.

### 2026-10-18: Every focus outline is drawn solid

**Each `X:outline-2` in the studio sits beside `X:outline-solid`, and the budget test fails any that doesn't.** Tailwind 4's `outline-none` sets `--tw-outline-style: none`, and `outline-2` draws `outline-style: var(--tw-outline-style)`. The kit's shared focus ring and field style paired the two, so from Phase 2 until this pass the solid focus outline on buttons, inputs, selects, menus, tree rows and table rows had a width and no style, and wasn't drawn. Keyboard focus was visible only where a native style applied. Found by this pass's keyboard walkthrough, which logs each focused element's computed outline; axe doesn't check focus visibility. Menu items and list options now also draw the ring inside themselves, so focus there never rests on a faint fill alone.

### 2026-10-18: Vesper's mark is "Launch", as the favicon and before the site's name

**Jeremy chose the refined "Launch" mark from the design system's Logo card: one rounded V stroke, a long fall and a short rise, with the evening star to the right on the rise's line. Its earlier shortlist sketch, with a shorter rise, was the other candidate. At 24px and below it uses the small cut (a heavier stroke and a bigger star with no halo); larger, the star has a 20% halo. It appears in two places only: as `/admin`'s favicon, and at 20px before the site's name in the top bar, inside the home link.**
- Under 640px the top bar leaves the mark out, as the editor's bar leaves out the entry's title: at 360px it pushed Save onto a second row.
- In the top bar the mark is decorative (`aria-hidden`). The link's accessible name stays the site's name, which is the visible text (WCAG 2.5.3) and says where the link goes. Announcing "Vesper logo" on every screen would add nothing.
- It's drawn inline from the tokens (`VesperMark` in `@vespercms/ui`): the stroke is `currentColor` (`content`), the star `accent`, and both follow the theme. In forced colours the star takes `CanvasText`.
- The favicon is an inline `data:image/svg+xml` in the injected `/admin` page, so it costs no request and needs no file in the site. A favicon can't read CSS variables, so it carries Pine's `content` and `accent` values for each theme and switches with `prefers-color-scheme` inside the SVG.
- The site's own pages keep their own favicon; only `/admin` gets this one. (Vesper's own site, vespercms.com, uses the small cut as its logo and favicon too: "Vesper's own site" below.)
- White-label (the higher paid tier, Phase 9) replaces both. Keeping the mark in one component and one favicon makes that a single swap.

### 2026-10-18: Icons are Lucide's, beside words; the body's formatting tools are icons alone (an exception to spec §10.4)

**Jeremy chose, after the design pass: the body editor's formatting tools (and the compact Markdown field's) are icons alone, each with an accessible name, `aria-keyshortcuts` where it has a shortcut, and a tooltip with its name and shortcut. Insert keeps its word. Everywhere else an icon sits beside its words: action buttons, the "…" menus' items, back links, the warning mark on accessibility notes, the error mark on the error summary, search fields, and file types in Media and the picker.**
- Spec §10.4 allows icon-only buttons only for close, overflow ("…") and drag handles, and DECISIONS added the outline's expand toggle. The formatting tools are the fifth exception. Rich-text toolbars are where icons are the convention, the words wrapped the toolbar onto several rows, and the tooltip and accessible name carry the words. "The body editor's keyboard and toolbar" (2026-10-17) chose words; this replaces that part of it.
- The icons are Lucide's (ISC), drawn by the kit's one `Icon` component at the design system's weight: 1.75px strokes at any size, round caps and joins, `currentColor`. Close, "…", the drag handle, chevrons and the select's tick moved to Lucide too, so the studio has one drawing style. The kit imports only the icons it uses, and `@vespercms/admin` bundles them at publish, so sites install nothing for them.
- An accessibility note now starts with the warning mark instead of a warning hairline on its left, as the design system's InlineStatus shows a field warning. The words still say what it is.

### 2026-10-18: A collection's icon is named in vesper.config.ts and resolved at build

**`collections.<name>.icon` names a Lucide icon in kebab case, as lucide.dev lists them (`'newspaper'`, `'calendar-days'`). When the site's manifest is built, `vespercms` loads `lucide` from the site's own install, looks the name up and puts that one drawing into the manifest (`presentation.icon`). The studio shows it beside the collection's name on Home, in the Content menu and in the collection's heading. Collections without one get a default: a page for collections, an outline for tree collections, sliders for singletons.**
- Jeremy asked for icons per collection. Resolving at build means the studio never carries the whole icon set: `lucide-react` would have shipped every icon to `/admin`, or a separate file per icon.
- `lucide` is an optional peer dependency of `vespercms`, as `sharp` is. It's 22 MB installed, so a site that names no icon doesn't pay for it. A site that names one without `lucide` installed gets a plain warning saying to install it, and the default icon.
- An unknown name warns once ("collections.blog.icon: \"newspapr\" isn't a Lucide icon name…") and falls back to the default.
- The kit draws a manifest icon only from Lucide's shapes and geometry attributes (`path`, `circle`, `rect`, `line`, `polyline`, `polygon`, `ellipse`), so manifest data can't put anything else into the page.
- Free, like every other `vesper.config.ts` presentation setting: it isn't the studio's branding, which is white-label's.

### 2026-10-19: A site's name shows as written; only Vesper's own is lowercase

**The top bar shows the site's name exactly as the site writes it. Only Vesper's own name, shown when a site gives none, is set lowercase, as its wordmark.** The design pass lowercased every name with CSS, so screen readers still read it as written, but it showed "Highlands College" as "highlands college": a customer's own name, changed in their own studio. Jeremy chose this on 2026-10-19. The integration always passes a name (the site's host, its package name, or "Your site"), so in practice the lowercase wordmark appears only where the studio is mounted without one.

### 2026-10-25: The entry list sits beside the editor on wide screens (an exception to spec §10.3 and §10.2)

(Superseded the same day: "The studio is panes, full width".)

**At 80rem (1280px) and wider, the editor screen shows its collection's list in an 18rem pane on its left:**
- a search field and the entries;
- for a tree, the outline, read-only;
- no pane for a singleton.

**It's shown until someone hides it with the quiet "List" button beside the back link, and that choice is kept per viewer (calls L1 (b) and L2 (a)). Narrower, including at 200% zoom on a laptop, the editor is the single column, as before. Phase 7's preview takes the pane's place while it's on.**

Why: Jeremy found the studio stark, with a lot of clicking back and forth. Every move between entries was a full screen each way, and the editor's bar has no Content menu.

Spec §10.3 asks for "a single centered column" and "no permanent left sidebar", and §10.2 says everything but the document is "not permanently visible". This is the exception, and the spec's §10.2 and §10.3 now say so. What holds:
- The 720px writing column stays.
- The pane is the editor screen's only navigation, so §10.4's two levels hold.
- The current entry uses `glow-selected`, in that glow's named place.
- The pane is a `nav` landmark before `<main>`, and its entries are one Tab stop. Opening one moves focus to the editor's heading, as every navigation does.

Rejected:
- Sanity's columns (collections, entries, the entry, a nested item). They break the single column and the two-level rule, and the editor gets narrow by the third column. At 320px or 200% zoom they'd fall back to one column anyway.
- No pane, only the palette with previous and next, which doesn't change how the studio feels.

Built 2026-10-25. Every entry is a screen of its own, remounted, so the pane is too; its list, search, open folders and scroll are kept in module memory for the visit, and a save tells it to read the list again. A flat list uses the kit's `Tree` too, without chevrons, so both kinds are one Tab stop with the same keys. A row's name is its type-ahead text, so it carries the row's status and "open now" after the title.

### 2026-10-25: The studio is panes, full width (spec §10.2 and §10.3 rewritten for it)

**At 48rem (768px) and wider, the studio fills the window with panes side by side, Sanity-style:**
- a structure pane: every collection with its count, then Settings, then Site (Media, Redirects, View site);
- a collection's list, always a pane of its own (22rem), with or without an entry open beside it. A flat collection's has search, Show (Drafts, Needs a developer), Sort (title, last edited, each list field), the list fields under each title, and New entry. A tree collection's is the outline, with every action. The open entry is marked, and its folders are open;
- the entry, Media or Redirects, filling the rest. Until an entry is chosen, the space beside the list is empty.

A singleton has no list pane: its one entry opens beside the collections.

(Since 2026-12-30 a start page fills that space: "Home has a start page".)

**With nothing chosen (`#/`, and `#/changes` under its drawer), the structure pane is the only pane, so it's the deepest: `<main>`, with "Content" as the page's `h1` and focus target, and no collapse button. The rest of the row is empty, as beside a list. In the cloud, while drafts wait to be published, a pane beside the collections holds the line that opens Changes ("2 drafts are waiting to be published", See changes). It's a region with an `h2`, "Changes", and absent when none wait (spec §6.9). Narrower than 48rem, Home stays as it was: the one place there that lists the collections with their counts and last edits.** Recommended on 2026-10-25 and queued by Jeremy; built 2026-10-26. Why: Home beside the collections repeated them one pane over. Rejected:
- Recent edits across the site, which only local mode could show: GitHub storage sets no `modifiedAt`, and the cloud reads through it.
- The waiting drafts as the deepest pane, with the page's `h1`. Drafts arrive in the background, once a minute and whenever the tab comes back into view, so the `h1`, the page title and the focus target would move with them, and focus on the collections' heading would drop to the page as it became an `h2`.

**Each pane scrolls on its own, and the top bar spans the width, with Changes and the user menu. When the panes don't fit, the earlier ones fold into strips, the structure pane first; a strip opens with a click, folding the next one instead, until the next navigation. Narrower than 48rem, the deepest pane alone is the screen, with the top bar's menus, as before.** This supersedes "The entry list sits beside the editor on wide screens" on this branch.

**People can collapse any pane but the deepest with a button at the end of its header. It folds the pane into the same strip, and it stays collapsed until its strip is pressed. The choice is kept by kind (the collections, a collection's list) in this browser's `localStorage`, so it holds from one entry and one collection to the next.** Focus moves to the strip, since the pressed button goes with the pane, and back to the collapse button when the strip opens it. The collapse button is icon-only (`pane-collapse`), with its name ("Collapse Blog posts") and a tooltip. That's an exception to §10.4's icon-only rule, like the outline's expand toggle: it sits in every pane's header, where words would crowd the title.

Why: Jeremy found the single column stark, and wanted the site's collections one click away from anywhere, Sanity-style, all the way through. It was built on its own branch, `studio-panes`, and merged into main the same day once he'd tried it ("this is how I want it to work"). The spec's §10.2 to §10.4 now describe panes and tabs instead of carrying exceptions.

What holds:
- List items still open in place (Jeremy's call, 2026-10-25).
- The entry's writing column is still 720px, centred in its pane.
- Two levels of navigation (collections, then entries), so §10.4 holds.
- Landmarks follow the panes: the structure and list panes are `nav`s, and the deepest pane is `<main>`, whose heading is the page's only `h1`. It takes focus after a navigation and names the browser tab. The waiting drafts beside the collections are a region, with an `h2`.

Notes on how it's built:
- One component tree serves both widths, so crossing 48rem keeps the open entry, its tab and its unsaved changes.
- The list pane stays mounted while entries change beside it. Its rows get fresh objects when the open entry changes, since React Aria's tree reuses a row whose item is the same object.
- The row of panes is positioned and clips its overflow. Screen-reader-only text is positioned absolutely, and with no positioned ancestor, text deep in the editor's scrolling content lengthened the page itself by several hundred pixels (found by Jeremy, 2026-10-25).
- The outline pane has search too (2026-10-25): it narrows the outline to pages whose title or slug matches, under the pages above them, all open. Dragging is off while it does, since a drop would land among siblings out of sight, and the handles keep their place but aren't drawn. It's switched off through `useDragAndDrop`'s `isDisabled`: React Aria's tree calls the drag hooks only when it's given them, so leaving them out mid-render broke the order of its hooks and blanked the studio.

Rejected:
- Folding by hiding panes entirely, which loses the way back that strips keep.
- Opening list items as further panes, which would put the rest of the entry out of sight.
- A collection's whole list screen, a table with columns, as the deepest pane when no entry is open, and a narrower pane only beside an entry. That was built first, on the branch where panes were tried. Choosing an entry then swapped the list for another, and Jeremy wanted the list to be one consistent pane (2026-10-25). Among panes the table's columns became the list fields under each title, and its sort headers a Sort menu. One screen at a time, a flat collection's list is still the table.
- Remembering a collapsed pane per collection, which would make people collapse each list once.

### 2026-10-26: Panes scroll beneath glass

**Among panes, each pane scrolls from the window's top: its content passes beneath its own header, which stays put, and on up beneath the top bar, which floats over the row of panes. Both are `glass-bar`, the top bar's frosted surface at 88%, so what scrolls stays present beneath them. A list pane's search, Sort and Show sit in its header. A pane's scroll padding is the top bar's height plus its header's, both measured as they wrap, so a focused control lands clear of both (WCAG 2.2's 2.4.11, Focus Not Obscured). One screen at a time, nothing changes: the page scrolls beneath the sticky top bar, as before.**

Why: Jeremy noticed the studio had lost the glassy top bar he chose in the design pass. It hadn't changed, but since panes (2026-10-25) each pane scrolled in its own box below it, so nothing ever passed beneath the glass and it read as solid. Pane headers were never glass.

Notes on how it's built:
- `PaneFrame` is the pane's scroller, with the bar's height (`--studio-bar`, set by the pane shell) as its top padding. Its header is `sticky top-0`: a sticky offset counts from inside the scroller's padding, so a `top` of the bar's height put the header twice as low.
- The list pane remembers its scroll on the frame (`scrollRef`, `onScroll`), as it did on its own scroller.
- The strips start their content below the bar too.
- `prefers-reduced-transparency`, forced colours and browsers without `backdrop-filter` get solid surfaces, from `glass-bar` itself.

The studio e2e test checks that a pane's header stays at the bar's bottom as it scrolls, that the content passes beneath, that the header is frosted, and that a field focused from the bottom lands below the header.

### 2026-10-26: A pane's current row is a flat fill

**In every pane (the collections, a collection's list, the outline), the current row is square and flat: `accent-subtle`, with no `glow-selected` and no rounding, and rows run edge to edge with the pane's padding inside them. Hovered, the current row takes `accent-subtle-hover`, a step toward the accent (darker in light, brighter in dark). Other rows hover to `surface-sunken`, as before. Where a dragged page would land in the outline is the same flat fill.** The kit's `Tree` takes an `inset`, the room inside each row at either end, which is 4 in a pane, so every row's text stays where it was. The collections pane's links draw their focus outline with `focus-visible`, inside the row, where the pane's scrolling can't clip it: plain links get no `data-focus-visible`, which the kit's `focusRing` reads.

Why: Jeremy found the rounded, glowing current row didn't feel professional, and hovering it went dark: `surface-sunken` replaced the fill. He chose the flat full-width tint over the same tint with a 2px accent bar at the row's start.

`accent-subtle-hover` is a hover state of `accent-subtle`, as `accent-hover` is of the accent, so the five colour roles of §10.4 hold. `npm run a11y:contrast` checks it under content (13.03:1 light, 9.50:1 dark), content-muted (5.34:1, 5.11:1) and the focus ring (4.47:1, 4.97:1).

What holds: `glow-accent` on the primary button; `glow-selected` in menus and choice lists (the Content menu's open collection, a select's chosen option), which this didn't change.

### 2026-10-25: The entry editor has tabs (spec §10.3 and §10.4 rewritten for it)

**Below the title, the entry editor has tabs: Content (the main fields and the body), then any tabs the collection declares, then Details. A collection declares tabs in vesper.config.ts (`tabs: { seo: 'SEO' }`), and fields go on them through `placement`, from `.meta()` or vesper.config.ts, which wins. A placement naming an undeclared tab warns and stays on Content. With only Content there's no tab list. A tab with problems from the last save says so in its name ("Details (1 problem)"). Going to a field on another tab, from the error summary or Go to field, chooses that tab first.** Every panel stays mounted while another is chosen, `inert` and `hidden`, so fields keep their state. The chosen tab is underlined in the accent, 2px, with its words in content colour. The others are muted, with a strong-border underline on hover. The first styling, the current item's accent-subtle and halo, read as a button that stayed pressed, and Jeremy asked for another (2026-10-25). The Details drawer and the closing Details section are gone.

Why: Jeremy found Details too separate from the rest of the content, and wanted sites to be able to group fields, such as SEO, the way Sanity's field groups do.

Spec §10.4 says "No tabs inside the editor", a lesson from Taproot, whose editor had Content, SEO and Accessibility tabs alongside a sidebar and a preview. Here the tabs replace the Details drawer rather than adding to it, and they hold only the entry's own fields.

Rejected:
- Keeping Details as a drawer.
- Making Details a pane beside the entry.

### 2026-10-25: GitHub mode loads the editor's picture from GitHub (a narrowing of "The studio self-hosts Figtree")

**In GitHub mode the user menu's picture loads from GitHub's image host (`avatars.githubusercontent.com`), at 64px, with no referrer (call A2). The rule from "The studio self-hosts Figtree" becomes: `/admin` loads no font, script or style from Google or a CDN. CLAUDE.md's wording changes in the commit that adds the pictures.**

Why: in GitHub mode the studio already talks to GitHub for every read and save, so a picture tells GitHub nothing new. The rule was about the studio's own assets: a studio that loads with no third party in the way, and no font host seeing who opens it. The map's tiles (OpenFreeMap) and GitHub's API were already requests from `/admin` to other hosts.

Rejected: initials only in GitHub mode, which would keep the rule's wording for no gain in privacy. Built 2026-10-25, with CLAUDE.md's rule narrowed in the same change.

### 2026-10-27: The editor's bar keeps one row, and the status has a line of its own

(Since 2026-12-30, one screen at a time: "On a phone, the site's menus stay on one line, and the editor's bar is the line below".)

**The entry editor's bar never wraps and keeps one height whatever its status says. On its left, two lines: the way back to the list (one screen at a time) or the entry's title (among panes), and under it the status, cut short rather than wrapped. The status is never empty: with nothing else to say it reads "No changes", or "Read only" for an entry that can't be edited. On its right, the buttons, which never shrink or move. Where the bar has no room for the notes' count as a button (one screen at a time, or a bar under 36rem in a pane), the count is the first item of the "…" menu, with the accessibility icon. One screen at a time, the site's name leaves the top bar on a phone, since the way back takes its place; from 640px it's back.**

Why: Jeremy found the bar "all over the place" on a phone once "Saving draft…" and "Published" came and went. The status sat inline with the buttons in a row that wrapped, so a longer status pushed Save and "…" onto the next line, and the back link onto a line of its own, and the bar's height changed under the editor's thumb. The cloud's statuses are the longest ("Can't reach Vesper. Kept on this device"), and they change by themselves as drafts save.

Notes on how it's built:
- The bar measures its own width (`useMeasure` in `app/Screen.tsx`). It's drawn afresh when the window crosses the panes' width, from the top bar into a pane's header, and a ref object went on measuring the bar that left, so the hook takes a callback ref. A width of 0 is a bar with no layout (jsdom) and counts as roomy.
- The status is never empty, so the way back (or the title) and the status always sit as a pair, centred beside the buttons, and nothing moves when the first change comes. Jeremy chose this (2026-10-27) over a blank line kept for it, which left the way back sitting high on an untouched entry, and over centring the way back alone, which moved it as the first status appeared. "Read only" is the entry list's word for the same thing.
- The count stays outside the live status, as before ("Notes sit under their field; the count opens a drawer"). From the menu, the drawer gives focus back to "…".

Rejected:
- A status line as a second row of the top bar, always there: 32px more of a phone's height for a line that's often empty.
- Toasts for the status, which Jeremy asked about. Spec §10.2 ("Calm feedback") puts the save status in the top bar as text, with no toasts. Most of these words are states, not events ("Unsaved changes", "Can't reach Vesper. Kept on this device", "Waiting for review"), and must stay in view while they're true; a toast that fades takes away the only place they're shown, and on a phone it covers the text being typed.
- Shortening the status on a phone ("Saved"): the cloud's warnings would lose their meaning, and the bar would still wrap with a long count.
- Leaving the count in the bar with a shorter label ("3 notes"): the visible words would no longer be part of the button's name as screen readers hear it (WCAG 2.5.3) unless the name were rewritten too, and it still didn't fit beside Save draft, Publish and its menu.

### 2026-10-27: Headings are one Text style menu, from where the collection's headings start

**The body's toolbar has one menu, Text style, in place of the Heading and Subheading buttons: Paragraph, then Heading N to Heading 6, where N is the collection's `headingStart` (2 unless set). Its button names the style where the cursor is ("Text style: Heading 2" to a screen reader), at one width (`w-28`), so the tools after it don't move as the cursor does. Choosing a style applies it at once and sends focus back to the text, where the cursor was. In the writing view, `h4` is a step smaller than `h3`, `h5` and `h6` smaller again at the text's own size, and `h6` muted, so the levels can be told apart.** Ctrl+Alt+0 to 6 (⌘⌥ on a Mac) are Tiptap's own shortcuts and still work; they were in the two buttons' tooltips, and the menu doesn't show them.

Why: Jeremy asked for headings down to 6. Six toggles would crowd a toolbar that already wraps on a phone, and a menu that names the current style says what a toggle's pressed state only hinted at.

The kit's `Menu` gained `onClosed` on a choice: it runs once the menu has closed after an option was chosen, the current one included, with focus already back on the menu's button. A choice's `onChange` still runs at once, so Space can try an option while the menu stays open (the user menu's Appearance does). Moving focus to the text in `onChange` didn't hold: React Aria gives focus back to the menu's button as the menu closes.

### 2026-10-27: The formatting toolbar stays in view

**The body's toolbar, and a Markdown field's, stick to the top of what scrolls while their text does: below the top bar one screen at a time, below a pane's header among panes, and at a dialog's top inside one. The screen and the pane set `--sticky-top`, their header's measured height. The toolbar is opaque (`surface-raised`), not glass: it covers text being edited, and glass stays for what floats over the page. Before ProseMirror scrolls the cursor into view, `scrollClearOfToolbar` scrolls a cursor that's beneath the toolbar to 4px below it; ProseMirror can't see a sticky toolbar, and the cursor otherwise went up beneath it, and beneath the glass above it, out of sight.**

Why: Jeremy asked for it on long bodies, where reaching the tools meant scrolling back to the top.

The 4px is less than the text's own padding, so a toolbar in its place above the text never sets the scroll off. A cursor above the text's own top is scrolled away inside an editor someone resized; ProseMirror's own scrolling handles that.

### 2026-10-27: Sizes are measured through a callback ref

**The studio measures an element's width or height with `useMeasure`, which hands back a callback ref, and ignores a measurement of an element no longer in the page. `useHeight`, which took a ref object, is gone.** The pane shell measured the floating top bar through a ref object to set `--studio-bar`. Narrowing the window below 768px unmounts that bar, and its observer reported 0 on the way out; widening again draws a new bar, which a ref object's effect never sees, so `--studio-bar` stayed 0 and every pane's header, Save and Publish included, sat beneath the top bar where nothing could click it. Jeremy found it moving from a phone-sized window back to a wide one. The studio e2e test for panes now widens again at the end and checks that Save is below the bar and takes a click; with the old measuring, it fails.

### 2026-10-27: One screen at a time, the top bar is the site's line, then its menus

(Since 2026-12-30, one screen at a time: "On a phone, the site's menus stay on one line, and the editor's bar is the line below".)

**One screen at a time, on every screen but the editor, the top bar is two lines: the site's name with the user menu at the line's end, then Content, Site and the cloud's Changes, flush with the site's name ("Content" lines up under it). The site's name takes no room of its own in the wrap and grows into what's left, so a long one is cut short rather than pushing the user menu onto a line of its own.** Before, the row wrapped as it pleased: the site's name alone on the first line and every menu pushed right on the second. Jeremy asked for the user menu up beside the name and the site's menus flush left below it. Changes sits with Content and Site because "3 changes, 1 to review" doesn't fit beside a name on a phone. Among panes nothing changes: one line, with Changes and the user menu at its end.

### 2026-12-30: On a phone, the site's menus stay on one line, and the editor's bar is the line below

**One screen at a time, the top bar's first line is the same on every screen: the site's icon, Content, Site, Search and the person's menu. An entry, a form or a submission adds a second line, its own bar: the way back, the status and the buttons, side by side.** Jeremy asked for both, on his phone: Content, Site and Search sat a row below the logo and the user menu, and an entry's bar replaced all of them, so leaving one meant going back first.

- **On a phone the site's name is its icon alone** (the brand's, or Vesper's mark), which is what makes room. The name is still the link's name, and shows from 640px. Someone who only handles forms has no menus, so they keep the name.
- **Search keeps its word.** Under 375px it loses its icon, and under 360px everything sits closer, so the line holds at 320px. It wraps only when the text is made larger than that allows.
- **The cloud's changes are the Site menu's first item on a phone** ("3 changes, 1 to review"), because they don't fit on the line. Home still says how many wait, and from 640px it's the button it was.
- **On a phone the way back is an arrow with no words, an exception to spec §10.4's icon-only rule.** The arrow, the status and Publish fit one line only that way. Its name is still where it goes, and Content is right above it.
- **The status may take two lines on a phone, inside the bar's one height.** Cut to one, "Live with unpublished edits · Saved just now" lost its end beside Publish. The bar still never changes height, which is what "The editor's bar keeps one row" is for.

The cost is 48px more of a phone's height while editing. Rejected: a third line for the buttons (more height still), and the way back with its words above the status (what it was: two lines at the left of one row).

### 2026-12-30: On a phone, a list's search and its New button share a line

**One screen at a time, a list's search and its New button sit on one line, on a phone too: the search takes what the button leaves (`app/search-row.ts`). A button too long for that goes below, at the start of the line, never across from the search.** Jeremy asked: the search filled the line on a phone, and the button sat alone below it at the other side.

- The page tree's New page moved beside its search too, from beside the paragraph above it.
- On Media and Redirects, which have more tools than one line holds, Upload and Add redirect follow the others from the left on a phone. From 640px every such button is at the line's end, as before.

Rejected: "New" alone on a phone. It fits with the kind of entry too, at 320px, and the words say what the button makes.

### 2026-10-27: The user menu's button is the person's picture (an exception to spec §10.4)

**The user menu's button shows the person's picture (their avatar, or their initials) and a chevron, not their name. Their name, or "@login" in GitHub mode, still names the button, as text only screen readers get; the open menu shows it above Appearance.** Jeremy didn't think the name needed spelling out. It's an icon-only button outside spec §10.4's list, added to it here: a picture of the person signed in is the convention for an account menu, and the chevron says it opens. The kit's `Menu` takes `triggerPicture` as standing for `triggerText`, which then names the button without being shown.

### 2026-10-27: A closed list row answers the pointer

**A list item's row, while closed, hovers to `surface-sunken`, as a pane's rows do. An open row doesn't: it's a form.** Jeremy asked for a subtle hover in the collapsed state.

### 2026-10-27: No afterglow on Redirects

**Redirects never has the afterglow, even with no redirects yet.** Jeremy asked for it to go. The afterglow is for welcoming screens, and `tokens.css` keeps it from tables and forms; Redirects is a table with an Add redirect form, even when it's empty.

### 2026-10-29: Status words have colour (an exception to spec §10.4)

**Jeremy asked, dogfooding, for colour on the status: live in a green bubble, scheduled in a violet that suits Pine, drafts grey, and the save in the top bar animated. An entry's state is now its first status word on a pill of its colour (`StatusPill`): Live green, Scheduled violet, Draft and Unpublished neutral. The words are the ones the studio already said, and only the first is coloured, so "Scheduled · Sat, Oct 31, 8:00 AM" reads, and is heard, exactly as before. While a save or publish runs, the status dot takes the accent and pulses.** (Since 2026-12-29 lists no longer say Live, "Draft" is "Not published", and a published entry with a draft waiting is "Live with unpublished edits": "A list row says what tells entries apart".) (Since 2026-12-29 there is no dot, and the words pulse instead: "The status words pulse, and there is no dot".) Spec §10.4 says "No colored status badges. Status is text", and §10.1 counts "five status hues on colored badges" among what made Taproot's admin busy; this entry is the dated note that rule asks for.

How it's held to the rest of the budget:
- Two hues and their fills join the tokens, `live`/`live-subtle` and `scheduled`/`scheduled-subtle`, used only by `StatusPill` (`budget.test.ts` allows them in `data.tsx` alone, beside the pulse). Their words pass 6.2:1 to 8.6:1 on their fills in both themes, in `npm run a11y:contrast`. They're extra to the five colour roles a screen may show, inside pills only.
- The word always says it, so colour is never the only way to tell (SC 1.4.1), and nothing else changes colour: the save's words stay muted text after the pill ("Live · Saved just now"), and "Read only" and "Edit as YAML" stay words.
- Live is said only where an entry could be something else: a collection with a schedule or a `draft` field, or any collection in the cloud, where a new entry starts as a draft. A list of authors or locations in local or GitHub mode says nothing, as before, rather than "Live" on every row. In the cloud, an entry only in a draft (a file the draft would create) is Draft; a published one with a draft waiting is Live, and the bar goes on to say "Draft saved …". A page tree's rows know no schedule times, so a scheduled tree collection's rows don't say Live.
- The pill's edge is an outline, so it's one caption line tall and the bar's status line and the list's rows keep their heights; forced colours draw it, transparent or not, when they drop the fill.
- The pulse is 1.6 seconds, an opacity and size swell, well under three flashes a second (SC 2.3.1), and runs only while something is under way. Under reduced motion the dot holds still in the accent. It's an animation, not a transition, so React Aria's wait for transitions before moving focus isn't touched ("Transitions never touch focus").
- Where it shows: the editor's status line, the entry list's Status column, a list pane's rows and the page tree. The Scheduled view lists changes ("Goes live", "Comes down"), not states, and stays text.

Rejected: colouring the whole status line (the save's words would change colour as they change, and the muted text is what passes on glass); a coloured dot alone (too small to tell a hue apart, and colour would be the only signal); Live on every row of every collection; a pill for "Read only" and "Edit as YAML", which say what can be done, not where the entry stands.

### 2026-12-29: The status words pulse, and there is no dot

**While a save or publish runs, the words in the editor's status line pulse; the dot before them is gone.** Jeremy asked whether the dot still had a point, then for the words alone to pulse. At rest it was the same grey for every state, and since "Status words have colour" the pill says the state.

The pulse goes between the muted text's colour and the content's, never through opacity, so the words pass AA contrast at every moment of it. The pill has its own colour and holds still. Under reduced motion the words hold still too, and still say "Saving…".

Rejected: the dot only while busy, before the words (the pill would jump sideways at every save) or after them (one more thing to look at, for what the words can show themselves).

### 2026-10-29: Discard changes is in the entry's "…" menu

**While an entry has unsaved changes, its "…" menu has "Discard changes…" (the undo icon, in the danger colour like Delete), which asks first ("Keep editing" or "Discard changes"). It puts the saved values back and draws the fields and the body again, since the body and Markdown editors read their text only when they're made; in the cloud, a copy kept on the device goes too. Focus returns to "…", which stays where it was. With nothing unsaved, the item isn't there.** Jeremy asked for a way to throw changes away without leaving the entry (gap 18). The "…" menu already holds Delete and, in the cloud, Discard draft…, so it adds no button to the bar. Re-creating the whole form was rejected: reading the entry again shows the version it opened with until the new copy arrives, which after a save is the wrong one for a moment.

### 2026-10-29: The Link tool lights up inside a link, and rows point

**With the caret in a link, the Link tool is drawn as a chosen toggle is (`ToolButton`'s `isActive`), as Bullets is in a list; it isn't announced as pressed, since pressing it opens the link dialog, and its name already says "Edit link".** A tree's row that opens something shows the pointer over its words as well as between them, where the browser showed a text cursor; one that doesn't is the arrow (gaps 15 and 16).

### 2026-10-29: An empty date field is blank until it's used

**An empty `date` or `datetime-local` field in the studio (the Schedule dialog's times, and the date and date-time widgets) is drawn blank until it's clicked or a key is pressed in it, and blank again when it's left with nothing in it. `useBlankWhenEmpty` (`widgets/blank-date.ts`) sets `data-blank`, and `studio.css` hides `::-webkit-datetime-edit` under it. Tab, Shift, Escape, Enter and the modifier keys pass through without showing it, and a date typed partway (`validity.badInput`) stays in sight.**

Why: Jeremy saw a default time in Schedule's "Comes down" and asked for it to be blank. Nothing sets one: Safari on macOS draws today's date and time, greyed, in an empty date field, and it reads as a time already chosen (WebKit bug 233215). The dialog focuses that field as it opens, so focus alone mustn't show it. Chrome and Edge lose their "mm/dd/yyyy" with it; the label says what goes there, and the parts appear as soon as someone types. Firefox draws neither and is unchanged. Checked in Chromium, and by unit tests; not yet in Safari itself.

A date and time keeps the text as typed for as long as the value is the same instant (2026-12-29). Typing 2027 passes through the years 2, 20 and 202, and `Date.UTC` reads 2 as 1902, so the field was rewritten under the typist and ended on 1907.

Rejected: React Aria's own date field (a larger change that replaces the phone's native picker), and hiding the ghost in Safari only by its user agent.

---

### 2026-12-29: Focus is kept as the window crosses between panes and one screen

Panes and the single screen are different elements, so crossing 768px (or zooming in) draws the form again and removes the control in focus. The keyboard then started from the top of the page, and a key pressed just before the redraw was lost. `useKeepFocus` (`app/keep-focus.ts`) moves focus to the control's stand-in: by its id where a field has one, else by role and name where only one matches, else to the heading. It looks in a microtask, because React Aria draws tabs and lists in a second pass after the shell's own.

One tree for both layouts would avoid the redraw, but a pane scrolls inside itself and a screen scrolls the page, and the two have different landmarks and headers. That's a larger change than this fault needs.

### 2026-12-29: A linked item opens beside its entry (a prototype, for Jeremy to try)

**A relation field has a plus button, offers "Add “Jane Smith”" as an unlisted name is typed, and opens the item already picked. Each opens the item's whole form in a pane to the right of the entry, as Sanity does, at Jeremy's request. The new item is an entry of its own, with its own Save draft and Publish, and the field takes it once it's first saved.** wcpl.net's events need this for organizers, venues and series. The first proposal, a small dialog whose item joined the event's draft, was set aside: it could show only some of the item's fields, and one draft holding two entries is harder to follow in Changes.

- **Panes.** With an item open, the lists fold to strips and the two forms share the row from about 1,050 pixels. Narrower, the item takes the screen with "Back to the entry". Two forms show at most; going deeper folds the first to a strip named after its entry.
- **The pane says what it holds:** "New event place" until it's saved, or "New Venue entry", by the field's name, where the collection's own name can't say what one is, then "Venue · Barter Theatre" (Jeremy's request). The collection's name can be another word ("Event places"), so it's used only for a list field, whose label names many.
- **Folded forms stay mounted, hidden.** Nothing typed is lost, so every form's ids carry its depth (`formScope`), and Ctrl+S saves the form that has focus.
- **Open items aren't in the address.** A reload, or the browser's Back button, returns to the entry or leaves it, with the usual warning when work is unsaved. Putting them in the address would need a route that names two entries and their fields.
- **Abandoning the entry** leaves a saved item in Changes as a draft. One never saved leaves nothing.
- **Publish asks.** An entry whose item was never published went live without it, and nothing said so (this was so before the panes). Publish now names such items, and what they use in turn, and offers to publish them as one commit, or only the entry. A new item in a shared data file is found by reading the published file.
- **The plus is an icon-only button, an exception to spec §10.4.** It sits beside every relation field, where words would crowd the field out in half a pane. It has a name ("Add to Event organizers for Organizer") and a tooltip.
- **Not offered in a block's settings.** They're a dialog over the form, and a pane would open beneath it.
- Closing an item gives focus to the plus or Open button that opened it, never to the search box: focus alone would open its list.

### 2026-12-29: A new linked item has one button

**A new item opened from a relation field has one button, "Add this place": it publishes the item (or saves it, outside the cloud), picks it in the field and closes its pane. Until then the entry's own Publish isn't there. Jeremy approved this from the interface review of 2026-12-29.** The two forms side by side had two Save drafts and two Publishes, and a first-time editor couldn't tell which finished the job.
- The bar says what the item is for ("For Winter Reading Kickoff, Venue") until there's something else to say. Ctrl+S in the item presses the same button.
- Someone who may not publish the item saves it as a draft, which goes for review with the entry. The Publish dialog that names unpublished items stays, for items drafted elsewhere.
- Words typed while the item is being added keep the pane open, so nothing is closed over.
- An item already there, opened with Open, keeps its own Save draft and Publish.
- Where it lives: the item's bar, in place of the buttons that were there.

### 2027-01-01: Linked items are rows, like every other list

**A relation field that holds several items shows each as a row: a drag handle, its name, which opens it, and a "…" menu with Open, Move up, Move down and Remove. Jeremy called the old list ugly and approved the design the same day.** Each item had Open, Up, Down and Remove as four accent words, which left a phone half a row for the name.
- It moves as the other lists' rows do: by the handle, with Alt+↑ and Alt+↓ on its name, or from the menu. The drop is shared (`useRowDrop`, `widgets/row-drag.tsx`), and its drags carry a type of their own.
- **The chevron is at the row's end and never turns.** The other lists' rows open in place, and theirs leads the name; this one opens the item beside the entry.
- **A long name wraps** where the other lists cut it short, because nothing else in the row says which item it is.
- An item that's gone, and any item in a block's settings or an earlier version, has nothing to open: its name is plain text.
- After Remove, focus goes to the next row, not the search box, whose list opens on focus.

### 2027-01-01: Text can link to another collection's entries, in the site's own shorthand

**A Markdown field can declare `links`: a collection and how the site writes a link to one of its entries (`saveAs: '[[affiliate:{id}|{text}]]'`). The studio shows each by name, finds one from "@" or a button, and saves the site's own text. Jeremy approved the design the same day, for Jazzy Cabbages' affiliate products in recipe rows.** Its editors typed `[[affiliate:parchment-paper]]` by heart into plain text boxes, because the Markdown field escaped the brackets and broke the links.
- **The site's format, not one of Vesper's.** Jazzy Cabbages has 56 links in a shorthand its pages already read, and a glossary or a staff list would have another. Rejected: a Markdown link to a made-up address (`affiliate:whisk`), which every site would have to rewrite, and a separate picker beside a plain text box, which still shows the code.
- **Core finds, writes and renames them** (`inline-links.ts`), so renaming an entry, the check for drafts an entry needs, and the studio agree on what's a link. A format needs characters of its own on both sides of `{id}`, or ordinary words would read as links.
- **In the editor a link is the body's inline chip** (`vesperInline`), hidden from the Markdown parser as the body's chips are. It keeps that name on purpose: Tiptap's editors share one `marked`, and the tokenizer registered last reads every editor's placeholders.
- **Shorthand typed or pasted becomes a link as it's completed** (`appendTransaction`). Left as text, its brackets would be escaped. A link inside a code span is code, and that field is edited as plain text.
- **The list beside "@" is the kit's own `PickList`,** with focus left in the text and `aria-activedescendant` on it. React Aria's autocomplete needs an input.
- **When nothing matches, Enter never opens a new entry by itself:** an "@" may be just an "@". The arrow key reaches "Add “rolling pin” to affiliate links", which leaves the plain words in the text until the new entry is saved.
- **Names come from one list per collection** (`useEntryLists`), read once for all the rows that ask. An entry is called "not found" only when that list was read in full.
- Where it lives: a button after the formatting tools, named in words, and only in fields that declare links.

### 2027-01-01: A list of short texts is edited as lines

**A list whose items are inline Markdown is one frame with one toolbar and a hairline between lines. Enter starts the next line, as in any text. Approved with the design above.** Each row had a label, a box, a toolbar and a line of help, so 15 ingredients filled four screens.
- **The list keeps the lines, and each line is still a field of its own** (`Field`'s `item: 'line'`), with its own errors, notes and ID. What goes between them goes through `Lines` (`widgets/lines.ts`): the keys, the toolbar's line, and focus. Rejected: one editor for the whole list, whose problems and IDs would no longer be each item's.
- **An empty line at the end is on the screen only.** Enter after the last item is how people finish a list, and it would otherwise save an empty one.
- **Letters typed while the next line is being drawn are kept for it** (`Lines.hold`). A quick typist's first letters otherwise went into the line above.
- **A Markdown field takes a value changed from outside** (a split line, a renamed entry), and knows its own changes as they come back. It used to read its value once, and the next key would have put the old one back.
- **A list of strings whose items ask for a control gets that control, not a tag list.** A tag is a word or two; `z.array(fields.markdown())` was a tag list unless the site also asked for a repeater.
- Keyboard pass (2027-01-01, by Playwright): "@", the arrows and Enter, a link by Enter, Escape to the tools and the arrow keys along them, and focus back in the text after each. A screen reader pass stays Jeremy's.

### 2026-12-29: A list row says what tells entries apart

**An entry's row is its title, then when it happens, then `listFields` in words, and its state only when it isn't simply live. Jeremy approved this from the interface review of 2026-12-29, which found that 352 of wcpl.net's 393 events share a title with another and that nothing in the list told them apart.**
- **`listDate`** is a top-level date field, or a field and a function of the site's own that works its next date out. The function runs in the studio, from the bundle that already carries the site's widgets, because only the site knows its recurrence rules. Rejected: a recurrence format of Vesper's own (gap 5 is still Jeremy's call), and a path into the field (`schedule.date` is a weekly event's first date, usually long past).
- A list with dates opens on Upcoming, soonest first. A search that finds more elsewhere says so, with a button to look there.
- A reference shows its entry's title, never its file name, and search looks in everything the row says.
- **States are exceptions.** Live on every row says nothing. Edited (published, with a draft waiting), Not published and Scheduled do. Edited is accent text, not a pill, so no new colour joins the budget. A collection kept in one file never says Edited: its draft doesn't say which entries changed, and one of them may be new. The editor's bar keeps its pill, Live included.
- "Draft" had two meanings, an unpublished edit and the `draft` field, so the state is "Not published" and the bar says "Live with unpublished edits". The `draft` switch leaves Details wherever the "…" menu has Unpublish, unless the site places the field itself.
- **One list for every width.** The one-screen list was a table whose columns ran off a phone. It's now a plain list of links with the same rows as the pane, and Sort is a menu in both.
- **`singular`** names one entry ("New event"). Vesper derives it only from a plain plural and otherwise says "entry": a wrong guess ("New new") reads worse than a plain word.
- "Edit as Markdoc" moved into a "…" menu above the body. Few editors need it, and it was the first control they met there.

### 2026-12-30: A studio can wear its organization's brand

**Jeremy asked on 2026-12-30 for the hosted studio to feel branded to the organization using it, and approved the design the same day. A site's admins give one brand color (and, if they like, another for dark mode), a square picture, which backgrounds, and whether the top bar takes the color. Core's `brandingCss` works out everything else and writes it as the design tokens; no component knows a brand exists but `BrandIcon` and the header.** It's set in the cloud's dashboard and travels in `HostedStudioSettings.branding`, so a change needs no deploy of the site. A site with no branding looks exactly as before, and so does `/admin` in `astro dev`.

- One color is enough: the palette is worked out in OKLCH, which keeps the hue while lightness moves until each pair reads. The exact color is the button's fill wherever it stands out from the page (3:1); links and selected text take the nearest shade that reads at 4.5:1. The second color is for brands whose guidelines name one for dark backgrounds.
- `accent` did two jobs, link text and button fill, which no single yellow or navy can do in both modes. The fill is now `accent-fill`, with `accent-fill-hover`, and `danger`'s text is `on-danger` rather than `on-accent`. In Pine they hold the values they always had. A tick or thumb drawn on `accent` is `surface`.
- Every pair the contrast check reads (`checkTokens`) is tested for 216 brand colors on each of the three backgrounds, light and dark (`scripts/branding-contrast.test.mjs`).
- Errors, warnings, focus, Live and Scheduled never take the brand: a red brand would make every button look like a mistake, and a status must mean the same in every studio.
- Backgrounds are white and near-black unless the admin chooses a hint of the brand, or Vesper's sand: beside a stranger's color the warm sand looked like a second brand.
- The top bar in the brand color is off to start with. When it's on, the bar has its own words' color and is solid, an exception to its glass: what scrolled beneath would change the color, and what reads on it. What opens from the bar (menus) is the page's.
- Without a picture, the site's first letter stands on the brand color, in the header and in the browser's tab. A see-through picture that would vanish on the header stands on a tile; `icon.light` says how light the picture is, since only the browser that prepared it has looked at its pixels.
- The interface budget holds: the brand replaces the accent, so a screen has no more colors than before.
- It's on for every site for now. Spec §2 puts white-label in the higher tier; which part of this is paid waits for pricing, which is on hold.
- Rejected: a full theme editor (every choice is one that can make the studio unreadable); asking for a palette, or for light and dark colors as a rule (most organizations know one); correcting the brand color itself (its owner knows it by its number); branding in `vesper.config.ts` (a developer and a deploy to change a color).

### 2026-12-30: Home has a start page

**With nothing chosen, the space beside the collections is a start page, headed "Welcome back, Dana": a button for each everyday collection the person can add to (six at most), then in the cloud the drafts waiting (five) and what was published last (six). It replaces the empty space and the pane that only said how many drafts wait. Jeremy approved it from the interface review of 2026-12-29.**
- It's the deepest pane, so it's `<main>` with the `h1` and the focus target; its heading doesn't depend on what arrives in the background, which was the objection to a pane of drafts on 2026-10-25.
- **What was published comes from the cloud's own record** (`GET /published`), by file: who, when. Repository history would take a request per file. Outside the cloud the section is absent (spec §6.9).
- The buttons are outlined, not accent-filled: none is the one thing to do.
- On one screen the collections stay first, then the buttons and what was published last.
- **`group`** in `vesper.config.ts` lists a collection under a heading of its own, after the everyday ones, which is also what keeps it off the start page. wcpl.net's venues, organizers and series sat among the things its staff edit daily.

### 2026-12-30: One search for the whole site

**"Search" in the top bar opens a dialog that looks through every collection the person can see, and forms, by what their lists say: the same rows, words and matching as a list's own search (`useEntryRows`). Jeremy approved it from the interface review of 2026-12-29.**
- Six results a collection, with a line saying how many more there are. Arrow keys move through the results and Enter opens one.
- It doesn't look in bodies. The lists' data is already loaded and answers at once; bodies would mean fetching every file.
- No keyboard shortcut: browsers and screen readers already use the obvious ones.
- Where it lives: a quiet button with its word, before Changes. On a phone it's in the row of menus.

### 2026-12-30: Insert says what each block is

**The Insert menu shows each block's `description` under its name, under the `group` headings from `vesper.config.ts`, with a search box once the list is long. A block with `inside` is offered only in the block it's a part of. Jeremy approved it from the interface review of 2026-12-29.** wcpl.net has blocks named for what they draw, and a new editor had to insert one to find out.
- **What's typed finds names first,** and what blocks do only when no name has it. Enter takes the first, and "/you" chose Form ("your visitors") over YouTube video.
- **A described menu item's name is all it shows,** so speech control and axe's Label in Name check read it as sighted people do.

### 2026-12-30: A block shows its pictures

**A tag's or component's block in the writing view shows the pictures in its settings: the first setting that holds a picture, or a list of them. `preview` in `vesper.config.ts` names another setting, or is `false` for none. Asked for by Jeremy (2026-12-30), who saw "Sized picture" on wcpl.net's pages and had to open Settings to learn which picture it was.**
- **It works with nothing configured,** because a site already says which settings are pictures (`fields.image()`). The studio works it out, not the manifest, so a site on an older Vesper has it as soon as the hosted studio does.
- **A text setting is shown only when `preview` names it.** An address in a `String` could be anything, and guessing would ask for files that aren't pictures.
- **Pictures are whole and small** (160px high, or 80px in a list, six at most, then "and 3 more"), not at the tag's own width or position: the block says what's there, and Preview shows how the page looks.
- **A picture's name is its alt text; one without has none there.** The block is already named, and accessibility notes about alt text stay where they were.

Rejected: a site's own component drawn in the block. The studio would have to load and run each site's Astro components, which Preview already does.

### 2026-12-30: View it, and newest media first

**After one page is published, the line about the build offers "View it" once the build is live, and never before: the old page would look like a failed publish. Media lists the newest files first.** A file's date is its last publish where the cloud knows it, or its time on disk; otherwise the `YYYY/MM` folder it's in, then its name. Both from the interface review of 2026-12-29, approved by Jeremy.

### 2026-12-30: Every field has the same fill

**Everything an editor types in or chooses from is filled with `surface-raised`: inputs, text areas, lists, checkboxes, radio buttons and the text editors' frames. It's white in light, and a step lighter than the page in dark.** Inputs had been `surface-sunken` and the body's frame `surface-raised`, so one form showed two kinds of box, and Jeremy asked whether that was weird.
- Raised, not sunken: a grey box reads as one that's turned off, and `surface-sunken` is also what a hovered row, a table's header and a chip in the text use, so a sunken body would have hidden its own chips and its toolbar's hover.
- The boundary is still `border-strong`, at 3:1 or more on every surface, so nothing depends on seeing the fill. In a branded studio's light theme the page is white too, and the border alone marks a field.
- A switch's track stays sunken: it's a groove, not a box to fill in.

## Vesper's own site

### 2026-10-21: vespercms.com is a plain Astro site edited with Vesper, not Starlight

**Jeremy chose on 2026-10-21: the marketing site and the docs are one Astro site, `apps/site` in this repository, built on Vesper's own features rather than Starlight, for the apex of vespercms.com (the cloud is on `app.` and `api.`). This replaces spec §5's `apps/docs` "Starlight docs site" (Phase 9), and starts it ahead of the phase order because Jeremy asked for it now.**
- The docs menu is the `docs` collection's page tree (`tree: true`, `_order.yaml`, `maxDepth: 2`), read with `getTree`, so reordering or moving a page in the studio reorders the menu, and a move writes its redirects. Search is `<Search>`, callouts are a Markdoc tag with hints in `vesper.config.ts`, and the home page is a `pages` entry whose sections are fields. Every part is edited in `/admin`, so the site is also the product's demo and a real site to test it on.
- Rejected: Starlight. Its sidebar comes from `astro.config` or `sidebar` frontmatter, not the studio's tree; its own Pagefind index would have to be turned off for Vesper's; and `docsSchema()`'s unions (`hero`, `prev`, `next`, `sidebar`, `banner`, `head`) show as raw YAML fields in the studio. Starlight 0.42 does support Astro 7, so this was a choice, not a constraint.
- The schemas avoid unions, so every field gets a real control. At first the home page's inline Markdown fields avoided code formatting, which the studio's compact Markdown editor didn't offer (a code span vanished from the field, text and all; "The compact Markdown editor checks marked's tokens before the round trip"). It has code since 2026-10-21 ("One-line Markdown fields have code").
- The colours are the studio's Pine tokens, copied into `site.css` as plain custom properties so the site needs no Tailwind. Figtree comes from the same `@fontsource/figtree` the studio bundles, self-hosted. The mark's small cut is the site's logo and favicon.
- At first `/admin` wasn't deployed (`studio: { deploy: false }`), and the site was edited locally. Since 2026-10-21 the build names its cloud project (`site_3hfhzj0qma9p27ygk422`) and `/admin` deploys with it, so editing vespercms.com becomes a real-world use of the cloud, beside `vesper-github-test`. The site is hosted on Cloudflare Pages, built from this repository's root (`npm run build -w @vespercms/site`, output `apps/site/dist`).
- Connecting its repository found a cloud bug: Connect repository needed a first install of the GitHub App, so an account that already had it never came back from GitHub. The fix, a second way in for an installed app ("Choose a repository VesperCMS can reach"), went to production the same day (vesper-cloud 3606146), and the site connects through it, with the folder `apps/site`.
- e2e: the built site on the plain static host (port 4409; previews of the site use 4408), axe on every page in both colour schemes, the docs menu by keyboard at phone width, and every llms.txt link.

### 2026-10-21: `vesper agents` writes agent instructions from the manifest

**Jeremy chose generated instructions over a static block on 2026-10-21. `vesper agents` (in `vespercms`'s new `vesper` bin) turns the manifest into a Markdown guide for coding agents and writes it between `<!-- vesper:agents:start -->` and `<!-- vesper:agents:end -->` in the site's `AGENTS.md` (or `--file`), leaving the rest of the file alone. `--check` writes nothing and fails when the file is stale, for CI. Free, like the rest of the integration.**
- The guide is the rules that keep the studio and the build working (the schema is `content.config.ts`, splice don't reformat, raw values not parsed ones, check with `astro build`), then sections that appear only when the site has them (images, page trees, redirects, Markdoc tags, declared MDX components, `blockPublishOn`), then every collection: its files, URL pattern and each field's type, presence, default and help text. The same manifest builds the studio, so the agent and the editor see one schema.
- It's deterministic (no dates, the manifest's own order), so `--check` can compare bytes. A file's CRLF line endings are kept.
- `AGENTS.md` because most coding agents read it; Claude Code reads `CLAUDE.md`, which imports it with an `@AGENTS.md` line (`apps/site/CLAUDE.md` does exactly that), or `--file CLAUDE.md` writes there directly.
- Scheduling isn't described: build-time filtering arrives in Phase 4.5, and the guide must not promise it.
- This isn't the "AI writing" spec addendum §9 rejects: nothing changes in the studio or the cloud, and nothing writes content. It's documentation for a developer's own tools.
- Rejected: a copy-paste block in the docs only (the agent would still have to read the schema itself, and nothing keeps it current); writing the file automatically in `astro dev` (it would change a file in the site's repository without being asked); an MCP server (content is already files an agent can edit, and a server would be a new free-or-paid question).
- `check:dist` now runs each package's bin with `--help` from `dist/`.

### 2026-10-21: The docs are Markdown too

**Every docs page has a Markdown copy at its address with `.md` in place of the trailing slash (`/docs.md` for the root), `/llms.txt` lists them in menu order with each page's summary, and `/llms-full.txt` is all of them in one file.** They're static endpoints built from the same tree as the menu, so they follow every move. Each page links to its copy, and `<head>` names `llms.txt`. The copies are the Markdoc source with the title and summary on top: callouts read fine as tags, and no conversion can drift from the page.

### 2026-10-25: CI skips pushes that only change the site's content

**Jeremy chose on 2026-10-25: CI doesn't run for a push or pull request whose every changed file is under `apps/site/src/content/` (`paths-ignore` in `.github/workflows/ci.yml`). A push that changes anything else as well runs all of it.** Every publish from vespercms.com's studio is such a push, and since the repository moved to the organization, which is on GitHub's free plan, its private-repository minutes are 2,000 a month. One full run is about 22 Linux minutes and 12 Windows minutes, which count double: about 46 billed minutes, so roughly 40 runs a month, spent on one-line edits.
- What a content-only push still gets: Cloudflare Pages builds it, Astro checks every entry against its schema there, and a content error fails that build. The build also writes the accessibility report, which only reports.
- What it no longer gets: the site's e2e (axe on every page in both colour schemes) for that change alone. The next push that touches code runs it on the content as it then is.
- If the repository goes public with required status checks, a skipped run leaves its checks waiting on a content-only pull request. Required checks would then need a path-aware alternative, such as a job that always runs and passes for content.
- Rejected: skipping only the Windows job for content (still about 22 minutes a publish), and `[skip ci]` in the cloud's commit messages (the cloud serves every site, and a customer's CI is theirs to decide).

### 2026-10-26: The home page has a drawn hero, studio screenshots, icons and a theme toggle

**Jeremy asked on 2026-10-26 for a nicer marketing site: screenshots for the key points, an animated hero with the mark, a light and dark switch, icons and more motion. The home page's hero is now the mark drawn by a WebGL shader, its sections hold studio screenshots in both themes, every point has a Lucide icon, and every page has a theme toggle.**
- The hero (`src/lib/hero-art.ts`) draws the mark as a signed distance field in the SVG's own 64-unit box, so it's Mark.astro's drawing at any size: the V draws itself, the star ignites, then breathes, sends a beacon ring now and then, and a haze drifts around it toward the pointer. It's one fragment shader on raw WebGL, no library: three.js or similar would have been the site's largest download for one quad.
- The canvas spans the hero behind the words and is opaque: it paints the site's `--surface` wherever its art fades, and everything that glows stays faint away from the mark, so the words keep their contrast. The colours are the tokens, read through a hidden probe element (which resolves `light-dark()`) and a 1×1 2D canvas (which turns oklch into sRGB), and read again when the theme changes.
- Fallbacks: without WebGL, or when the context is lost, the slot's SVG mark stays (`data-art="static"`). Scripts hide that SVG at first so it doesn't flash before the drawing, and show it after 2.5 seconds if the art never starts. Reduced motion gets one still frame, the mark complete. Offscreen or in a background tab, nothing runs, and the pixel count is capped at about 3.2 million.
- The theme toggle sets `data-theme` on the root, which sets `color-scheme`, which switches every `light-dark()` pair: nothing else changes. An inline script applies a stored choice before first paint. Choosing the system's own theme forgets the choice, so there's no third "System" state to explain. Where the browser has view transitions and motion is welcome, the new theme spreads in a circle from the button. It's icon-only (sun or moon) with the accessible name "Dark theme" and `aria-pressed`; the studio's icon-only budget is the studio's, and a header at phone width has no room for words.
- (Since 2026-12-30 they're of its hosted studio, from the cloud tests' server: "The marketing site says what Vesper solves, by audience, and its pages are built from blocks".) Screenshots come from the playground's studio, taken by `npm run screens` in both colour schemes, so they can be retaken whenever the studio changes. It runs `astro dev` on port 4410 over its own copy of the playground (`e2e/.screens-site`, through `studio-site.mjs --site`), so it never wipes the copy a running `npm run e2e` saves into, and git's `user.name` is set to a neutral "Robin Park" for the top bar. Every shot is 1800×1200, framed so no edge cuts a line of text. The accessibility shot is named `notes`, because the site's e2e keeps any file named "a11y" out of `dist` to keep the report out. Each section and point has `image` (with alt text) and `imageDark` (a bare `image()`, sharing that alt text). Both pictures are in the page and CSS shows one: a `<picture>` source with `prefers-color-scheme` would ignore the toggle. The hidden one is lazy and `display: none`, so it isn't fetched.
- The layout follows the content: a section with a picture is a row beside it, alternating sides; points with pictures are cards with the picture on top; the rest are cards with an icon. The icon is a select of Lucide names in the schema, so editors pick from one family, and `Icon.astro` draws it at build from the `lucide` package the site already had.
- Motion is CSS: the hero's words rise once, and sections rise as they scroll into view with scroll-driven animations where supported, under `prefers-reduced-motion: no-preference`. The e2e checks every page with axe at rest (reduced motion), since a word mid-fade isn't a contrast failure.
- The header is sticky glass, as the studio's top bar, except at phone width, where it wraps to two rows.
- Rejected: a hero video or Lottie file (a download, and neither follows the theme); a `<picture>` per theme (ignores the toggle); icons by free-text name (one typo away from a failed build, and any of 2,000 styles).

### 2026-12-30: The marketing site says what Vesper solves, by audience, and its pages are built from blocks

**Jeremy asked on 2026-12-30 for a fuller marketing site: a headline for what Vesper is now, a section by audience like CloudCannon's, a page on static sites beside WordPress with a diagram of a request, and one on building with AI. The home page now leads with the hard parts of a static Astro site and Vesper's answer to each, and there are five new pages: Why static, Build with AI, Developers, Agencies and Content teams.**
- The old headline, "The editor your Astro site already describes", was about the schema. That's a developer's reason, so its two sections moved to the Developers page. Email sign-in, forms and scheduling had been six small cards near the end.
- A page's `sections` are blocks now (a discriminated union by `type`): features, problems and answers, cards with links, a journey, figures, a comparison and steps. Each has its own component in `src/components/blocks/`, so a new page needs no code. The "no unions" rule already allowed this one kind.
- The request diagram is ordered lists, not a picture: it reads in order without its lines, turns on its side on a phone, and every step is edited in the studio. Every lane has the longest lane's columns, so the shorter journey looks shorter.
- Every figure names its source beside it, and the WordPress page says what a page cache changes and when WordPress is the better choice. A one-sided comparison would be easy to doubt, and some visitors shouldn't choose a static site.
- What's paid, and that accounts aren't open for sign-ups, is said on each page that offers either. The preview isn't mentioned while it's a trial. (Since 2027-01-02 it is: "The marketing site shows the preview, and says where it's a trial".)
- The screenshots are of the hosted studio now, not local mode's, since most editors meet that one. `npm run screens` runs the cloud tests' server with `--screens` (a made-up college's name, people and one event to come, and no preview). It has those tests' ports, so it no longer runs beside `npm run e2e`.
- Rejected: a picture for the diagram (no themes, no phone layout, nothing for a screen reader but alt text); tabs for the audiences (two of the three would be hidden); a menu of audiences in the header (the footer and the home page's cards lead there, and the header has to fit a phone).

### 2027-01-02: The marketing site shows the preview, and says where it's a trial

**The home, Developers and Content teams pages each have a section on Preview and click to edit, and the docs page has two pictures of it. Each section says that it works on your own computer today, or that in the hosted studio it's a trial, and links to the docs for what to expect.** Jeremy asked on 2027-01-02, the day the docs page was written. Until then it was left out, because the hosted half is a trial; the local half isn't, and is free.
- Developers get the one-line change, `vesper:content` for `astro:content`, as a diff rather than a picture.
- The pictures come from `npm run screens` too. Its server now runs the site's preview, but only the shots that ask for it have the Preview button (the `test-preview` cookie), since few sites have hosted previews.
- In those shots the site is dressed as a college's (`scripts/screens-site.css`, added to the preview's copy alone). The playground is plain on purpose, and a picture of someone's own page beside its form has to look like a page.
- The docs show a picture with a `screenshot` tag, which swaps with the theme as the home page's do.
- Rejected: a recording of a click, which would need controls, a still for reduced motion and a much bigger download to say what one picture says.

### 2026-12-30: The Starlight page shows a real Starlight site, and says what doesn't work yet

**vespercms.com has a page for Starlight docs, which Jeremy asked for if setting Vesper up on one was easy. Its pictures come from `fixtures/starlight-docs`, installed with the packages as npm would pack them (`npm run screens:starlight`).** Setting it up is one command only since `docsLoader()` is recognised, so the page goes live after the release that has it.
- The page lists what's missing: components show as code, and a sidebar listed by hand needs its own line.
- The theme, sidebar and search are said to stay as they were: built with and without Vesper, a page's HTML differed only in the name of Starlight's own search script.
- It's linked from the footer, beside the audiences, not the header, which has to fit a phone.
- Rejected: Starlight in the workspace, which would put its dependencies in every install and CI job for eight pictures.

### 2026-12-30: SEO fields are one line in the schema, with a tab and a component

**`fields.seo(image)` is an object of `title`, `description`, `image` and `noindex`, all optional. It brings the SEO tab with it (`presentation.tabs` gains it, unless the site declares a `seo` tab of its own), and its widget draws the search result above the fields. `<Seo>` writes the tags. What's empty falls back to the page's own title, summary and picture.** Jeremy asked for an SEO tab, ready-made, on the collections and singletons a site chooses (2026-12-30).

Why:
- **A schema field, not a `vesper.config.ts` switch.** Astro drops keys a schema doesn't list, so the site would never see values Vesper added by itself (the same reason as "Hide from site search is a schema field").
- **Fallbacks, not required fields.** On wcpl.net, 24 of 67 pages had a description in Yoast, one had a title of its own, and one was hidden. Most entries need nothing, and the preview shows that.
- **The title's rule is core's `pageTitle`,** used by the preview and `<Seo>` alike, with the site's name from vesper.config.ts so the studio knows it. A title with the site's name already at one end stands alone: titles brought over from Yoast often have it. A name elsewhere in the title doesn't count, or "Install Vesper" would lose its ending.
- **The share image is a JPEG,** at most 1200 wide, on white: the safest format for whatever reads the link.
- **`noindex` also leaves site search,** which already skipped pages with that tag.

Left out: a score, keyword checks and character counters (Google publishes no length limit, and spec §10.4 keeps the editor quiet; the preview cuts long text instead), a canonical address field (no page on wcpl.net had set one by hand), and structured data.


### 2027-01-02: The open demo is the studio in the visitor's own browser

**`apps/demo` is the real studio on a made-up arts center, as plain files for demo.vespercms.com. Core's own draft, publish, history and review functions run over `MemoryStorage` in the page, `CloudClient.site()` is answered there, and what a visitor does stays in their browser until they start over.** Jeremy approved the working prototype (2027-01-02).

Why:
- **Nothing to run, clean up or moderate.** A shared demo on the cloud would show strangers each other's words and pictures, and need resetting. One site per visitor in the cloud would cost a Durable Object, a repository and a container each. This costs static hosting however many people come.
- **The studio is unchanged.** Every screen is the one customers use, built from the same commit, and the demo's tests fail when it asks for something the demo doesn't answer.
- **A content security policy on each page allows no address but the demo's own,** so the browser itself keeps the promise that only the visitor sees their changes. It's a `<meta>` tag, because no host's headers may be counted on (D16).

How it works:
- **The made-up site's pages are drawn in the browser (`app/render.ts`),** because Astro can't run there. They read files, addresses, crops, schedules and forms with core, and carry the same marks as a real preview, so Vesper's own overlay makes them clickable. They're the one part that isn't what a real site runs.
- **The site is under `/site/`,** and a copy of its one page is at each address the site starts with and is the host's 404 page, so a page a visitor makes has an address on any static host.
- **It's kept in IndexedDB and starts again after a week,** or when the demo itself has changed. "Start over" deletes every database there, since the studio keeps unsaved words in one of its own.
- **Event dates move on by whole weeks from the day they were written,** so a Tuesday class stays on a Tuesday and is never in the past.
- **What needs a real site is refused in plain words:** people's access, keys, addresses and branding can be looked at, not changed.
- **"Use it on your site" asks for an invitation** on vespercms.com until anyone can sign up.

The bar, the list of things to try and the published site's window are the demo's own page around the studio, so the §10.4 budget, which is the studio's, doesn't count them.

Checked by keyboard (Tab through the bar and the list, Enter and Escape in each dialog, focus back where it was) and with axe in both themes and at 320 pixels wide. Not yet with a screen reader.

Rejected: a video or a tour of screenshots (nobody learns what typing in it feels like), and a demo that signs everyone in to one shared account.

### 2027-01-02: The demo keeps up with the studio by itself

**The demo is built from `main` on every merge, and whatever is new in the studio fails its checks until someone decides what the demo does with it.** Jeremy asked for it to stay current with the hosted studio (2027-01-02).

- **It follows `main`, not the hosted studio's own commit.** The hosted studio runs the commit vespercms-cloud pins, which is always one `main` already has, so the demo is the same or a little ahead, never behind. Following the pin would need the private repository to trigger a public build, and a step someone could forget, to save visitors from a feature that's days from release.
- **The type check lists everything.** Each request `CloudClient` can make is answered or listed as switched off (`client.test.ts`, which also runs each one), each option `mountStudio` takes is given or named as not needed (`studio.tsx`), and each screen is opened by the browser test (`demo.spec.ts`), which fails on an error, a refusal or words that say something is missing.
- **It starts through `mountStudio`,** as a site's studio does, so what's put around the app reaches the demo too. It used to draw the app itself, and missed the notice that offers an update.
- **A demo left open offers the newer studio.** Its build ID is a hash of its files' names, so a merge that changes nothing in it asks nobody to refresh.
- **A failed build leaves the last good demo up,** and shows as a failed "Cloudflare Pages: vesper-demo" check on the commit.

Not caught: a feature that needs content the made-up site hasn't got, which is a rule in CLAUDE.md instead.

### 2027-01-02: vespercms.com has a form block

**A page's sections can hold one of the site's forms, and `/invitation/` uses it.** Its answers arrive in the site's own Forms, like any customer's; nobody is emailed until the site has its Resend key and the form an address to write to.
