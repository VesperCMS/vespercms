---
title: Vesper, the studio for static Astro sites
summary: "Vesper solves the hard parts of a static Astro site: an editor people like, sign-in without GitHub, forms, and publishing on a schedule. Your content stays files in your repository."
hero:
  heading: Static Astro sites, minus the hard parts
  lead: Vesper gives your site an editor people enjoy, sign-in without a GitHub account, forms, and publishing on a schedule. Your content stays as files in your repository, and your site stays static on any host.
  actions:
    - label: Try it
      href: https://demo.vespercms.com/
    - label: Get started
      href: /docs/getting-started/
sections:
  - type: answers
    heading: The hard parts, solved
    intro: Static sites are fast, cheap and safe. Then somebody has to edit one.
    items:
      - problem: “Our editors don't have GitHub accounts.”
        answer: They don't need one. They sign in with a link sent by email, and Vesper's GitHub App writes to your repository for them.
        icon: mail
      - problem: “Nobody here writes Markdown.”
        answer: They write in a form, with your own fields and blocks. Vesper writes the Markdown, and changes only the lines they changed.
        icon: text-cursor-input
      - problem: “There's no server to send a form to.”
        answer: Build the form in the studio and put it on a page. Vesper takes what people send, emails the right person and keeps the answers.
        icon: clipboard-list
      - problem: “It has to go live on Monday at 9.”
        answer: Choose when a page goes live and when it comes down. Vesper has the site built at that time.
        icon: calendar-clock
      - problem: “Someone moved a page and broke the links.”
        answer: Move it in the outline. Vesper moves the files, writes the redirects and fixes the links, all in one change.
        icon: signpost
      - problem: “Who changed this, and can we have it back?”
        answer: Every version of every page is kept, with who changed it and when, and any of them can be put back.
        icon: history
  - type: features
    heading: An editor people like using
    intro: Vesper reads your content collections and builds the studio from them. There's no second schema to write, and nothing to set up for each field.
    image:
      src: ../../assets/home/editor-light.png
      alt: Vesper's editor for the post “Harbor at dawn”, with its title, a summary, and a hero image with its alt text
    imageDark: ../../assets/home/editor-dark.png
    points:
      - title: Your fields, as a form
        body: Text, dates, lists, images and links to other entries each get a proper control, with your labels and help text.
        icon: text-cursor-input
      - title: Your components, as blocks
        body: Editors add a callout, a video or a whole page section from a menu, and fill in its settings.
        icon: blocks
      - title: Drafts that save themselves
        body: Signed in with Vesper, what people type is kept as a draft until someone publishes it.
        icon: file-check
  - type: features
    heading: Click the page to edit it
    intro: Press Preview, and your site's own page opens beside the form. Click what you want to change, and you're in the right field.
    image:
      src: ../../assets/home/preview-light.png
      alt: A college's blog post beside its form in Vesper, with the post's title outlined on the page and its Title field ready to type in
    imageDark: ../../assets/home/preview-dark.png
    points:
      - title: Your real page
        body: It's drawn by your own templates and styles, at full width or the size of a phone.
        icon: monitor
      - title: Words change as you type
        body: Titles and other plain text follow every key. The body and pictures catch up when they're saved.
        icon: text-cursor-input
      - title: Free on your own computer
        body: There's nothing to turn on. In the hosted studio it's a trial, for the sites Vesper has turned it on for. [How preview works](/docs/content/preview/).
        icon: laptop
  - type: features
    heading: Everyone can edit, without GitHub
    intro: Invite people by email and choose what each one may do. They never see a repository.
    image:
      src: ../../assets/home/together-light.png
      alt: An event in Vesper's editor, with “Cal is editing this” beside its Summary and “Cal is here too” at the top
    imageDark: ../../assets/home/together-dark.png
    points:
      - title: Together, without clashes
        body: See who else is in an entry, and on which field. If two people change the same field, the studio asks which to keep.
        icon: users
      - title: Review before it's live
        body: Contributors ask for a review, and an approver publishes, as one change.
        icon: file-check
      - title: Only their part of the site
        body: Give someone one section, and that's all they can change.
        icon: folder-lock
  - type: features
    heading: Forms, with nothing to run
    intro: A static site can't take a form by itself. Vesper's cloud does it for you, with no plugin, server or script to look after.
    image:
      src: ../../assets/home/forms-light.png
      alt: Vesper's form builder with five questions for booking a study room, and a preview of the form beside them
    imageDark: ../../assets/home/forms-dark.png
    points:
      - title: Build it by adding questions
        body: Ask a question only when it applies, check the answers, and let people send files.
        icon: clipboard-list
      - title: Read the answers in the same place
        body: Give someone the form's answers without giving them the website.
        icon: users
      - title: Email the right person
        body: Send each answer where it should go, and a confirmation to whoever wrote.
        icon: mail
  - type: features
    heading: Live at nine, gone by Friday
    intro: Plan a page as you write it, then stop thinking about it.
    image:
      src: ../../assets/home/schedule-light.png
      alt: Vesper's schedule for an event, with a time it goes live, a time it comes down, and where visitors go afterwards
    imageDark: ../../assets/home/schedule-dark.png
    points:
      - title: At the exact time
        body: Vesper starts your site's build at the time you chose, in your site's own time zone.
        icon: calendar-clock
      - title: Down again, tidily
        body: When an event is over its page comes down, and old links go where you say.
        icon: signpost
  - type: features
    heading: Editing that people can do
    intro: Made for the people who write the content, not only the people who built the site.
    points:
      - title: Pages in an outline
        body: Move a page and Vesper moves its files, updates the order, adds redirects and fixes links, all in one change.
        icon: list-tree
        image:
          src: ../../assets/home/outline-light.png
          alt: Vesper's Pages outline with Academics, Nursing and Clinical placements unfolded, and that page open in the editor beside it
        imageDark: ../../assets/home/outline-dark.png
      - title: Images with focal points
        body: Editors set the focal point, and a crop for each shape the site uses. The original file is never changed.
        icon: crop
        image:
          src: ../../assets/home/focal-light.png
          alt: An image field's focal point marker on a harbor sunset, with Across and Down values and Wide 16:9 and Square crop previews
        imageDark: ../../assets/home/focal-dark.png
      - title: Accessibility notes
        body: Missing alt text, skipped headings and vague links are noted beside the field, while there's still time to fix them.
        icon: accessibility
        image:
          src: ../../assets/home/notes-light.png
          alt: Accessibility notes under a page body in Vesper, such as alt text that looks like a file name, a skipped heading level and a “click here” link
        imageDark: ../../assets/home/notes-dark.png
      - title: Media in one place
        body: The Media screen lists everything in `src/assets` and `public`, with the pages that use each file.
        icon: images
        image:
          src: ../../assets/home/media-light.png
          alt: Vesper's Media screen with four files, each with its thumbnail, folder and size, and the page that uses it
        imageDark: ../../assets/home/media-dark.png
  - type: features
    heading: Content stays yours
    intro: Everything is a file in your repository, in the format you chose.
    points:
      - title: Saves change only what changed
        body: Vesper splices each edit into the file and keeps your formatting, comments and key order, so diffs stay small and readable.
        icon: file-diff
      - title: Any static host
        body: The built site is plain files. Netlify, Cloudflare, Vercel, S3 or a shared host over FTP all work, with no adapter.
        icon: globe
      - title: Open source
        body: The studio, local editing, GitHub editing, accessibility checks and search are free, under the MIT license.
        icon: code-xml
  - type: features
    heading: Free on your own, with a cloud for teams
    intro: Start on your computer today. Accounts for the hosted studio and the cloud aren't open for sign-ups yet.
    points:
      - title: Free and open source
        body: The studio on your computer, editing with GitHub accounts, history, search, redirects and accessibility checks.
        icon: code-xml
      - title: The hosted studio
        body: Once your site is deployed, people edit it at an address Vesper hosts. Your site needs no editor of its own, no server and no secrets.
        icon: globe
      - title: The paid cloud
        body: Sign-in by email, drafts and review, roles, editing together, forms, and publishing at the exact time.
        icon: users
  - type: features
    heading: And the rest
    intro: Smaller things that make a day of editing go well.
    points:
      - title: Search, built in
        body: Each build indexes the site with Pagefind. Search is static files, free, on any host.
        icon: search
      - title: Uploads cleaned first
        body: Add one photo or a whole gallery at once. Location and camera data come off in the browser, sideways photos turn upright, and huge ones are scaled down.
        icon: shield-check
      - title: Redirects that keep up
        body: Every move writes a redirect for each old address, and every build collapses the chains.
        icon: signpost
      - title: Keyboard all the way
        body: Blocks, tables and the page outline all move, open and reorder from the keyboard.
        icon: keyboard
      - title: Light or dark
        body: The studio follows your computer's setting, or keeps the one you choose.
        icon: sun-moon
      - title: Astro 6 and 7
        body: Vesper works with the content collections you already have, with no adapter and no server.
        icon: rocket
  - type: cards
    heading: Made for everyone who touches the site
    intro: One product, seen from three chairs.
    items:
      - title: Developers
        body: Write the schema you'd write anyway, and get the studio with it.
        link:
          label: Vesper for developers
          href: /developers/
        image:
          src: ../../assets/home/schema-light.png
          alt: The content schema of an events collection in src/content.config.ts
        imageDark: ../../assets/home/schema-dark.png
        inset:
          src: ../../assets/home/fields-light.png
          alt: The date fields Vesper makes from that schema, Starts at and Ends at
        insetDark: ../../assets/home/fields-dark.png
      - title: Agencies
        body: Give every client a studio in their own colors, on a site with little to maintain.
        link:
          label: Vesper for agencies
          href: /agencies/
        image:
          src: ../../assets/home/client-one-light.png
          alt: A studio in a college's own purple, with its name and letter in the top bar
        imageDark: ../../assets/home/client-one-dark.png
        inset:
          src: ../../assets/home/client-two-light.png
          alt: A second studio in a library's own blue
        insetDark: ../../assets/home/client-two-dark.png
      - title: Content teams
        body: Write, schedule and publish without opening a ticket or learning Git.
        link:
          label: Vesper for content teams
          href: /content-teams/
        image:
          src: ../../assets/home/start-light.png
          alt: Vesper's start page, with buttons to add something new and a draft waiting to be published
        imageDark: ../../assets/home/start-dark.png
        inset:
          src: ../../assets/home/messages-light.png
          alt: Messages people sent with a contact form, such as “Could I sit in on a nursing class before I apply?”
        insetDark: ../../assets/home/messages-dark.png
closing:
  heading: Add Vesper to your site
  lead: One command installs it. Then run `npm run dev`, open `/admin/` and make your first edit.
  command: npx astro add vespercms@next
  actions:
    - label: Get started
      href: /docs/getting-started/
    - label: Read the docs
      href: /docs/
---
