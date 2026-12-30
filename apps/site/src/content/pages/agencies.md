---
title: Vesper for agencies
summary: Give each client a studio in their own colors, on a static site with no plugins to patch and nothing on the live site to break.
hero:
  heading: Client sites that stay finished
  lead: Build in Astro the way you like to work. Give each client a studio that looks like theirs, on a site that doesn't need you every time a plugin updates.
  actions:
    - label: See how it works
      href: /docs/getting-started/publishing/
    - label: Why static
      href: /why-static/
  image:
    src: ../../assets/home/client-one-light.png
    alt: A studio in a college's own purple, with its name and letter in the top bar
  imageDark: ../../assets/home/client-one-dark.png
  inset:
    src: ../../assets/home/client-two-light.png
    alt: A second studio in a library's own blue
  insetDark: ../../assets/home/client-two-dark.png
sections:
  - type: answers
    heading: Fewer calls you'd rather not get
    items:
      - problem: “An update took the site down.”
        answer: The live site is finished files. Nothing on it updates itself, so nothing breaks while everyone's asleep.
        icon: shield-check
      - problem: “I think I broke the layout.”
        answer: Clients fill in the fields and blocks you made. The design is in your code, where they can't reach it.
        icon: layout-template
      - problem: “Can you put the old version back?”
        answer: They can. Every page has its history, and restoring a version is a button.
        icon: history
      - problem: “Can you put this up on Saturday morning?”
        answer: They schedule it themselves, and you keep your Saturday.
        icon: calendar-clock
      - problem: “Which form plugin are we paying for?”
        answer: None. Forms are built in the studio, and their answers are read there too.
        icon: clipboard-list
  - type: features
    heading: Their studio, not yours or ours
    intro: Each site gets a studio at an address of its own. Add the client's logo and one brand color, and Vesper works out the rest.
    image:
      src: ../../assets/home/branding-light.png
      alt: The Branding page of a college's studio, with its picture, brand color and backgrounds
    imageDark: ../../assets/home/branding-dark.png
    points:
      - title: Readable in any color
        body: Vesper makes the shades for light and dark mode, and adjusts any that would be hard to read.
        icon: palette
      - title: The right access for each person
        body: Admins, editors, contributors who need approval, viewers, and people who only handle forms.
        icon: folder-lock
      - title: Clients never see GitHub
        body: They sign in with an email link. You keep your branches, reviews and builds.
        icon: mail
  - type: features
    heading: Easy to start, easy to hand over
    intro: Everything about the site is in one repository, so there's nothing to untangle later.
    points:
      - title: One repository to copy
        body: Your components, schemas and forms start the next project as they are.
        icon: blocks
      - title: Any host the client has
        body: Netlify, Cloudflare, Vercel, or the shared hosting they already pay for.
        icon: globe
      - title: Theirs to keep
        body: Hand over the repository and they have the whole site, content included, in plain files. There's nothing to export.
        icon: file-check
      - title: Accessibility, noted as they write
        body: Missing alt text, skipped headings and vague links are pointed out beside the field. Vesper reports, and never claims a site is compliant.
        icon: accessibility
      - title: Quick to begin with AI
        body: "Content is plain files with a schema, which coding agents handle well. [See how a build goes](/build-with-ai/)."
        icon: bot
closing:
  heading: Try it on your next Astro site
  lead: The studio runs on your computer today, free. Accounts for clients aren't open for sign-ups yet.
  command: npx astro add vespercms@next
  actions:
    - label: Get started
      href: /docs/getting-started/
    - label: Why static
      href: /why-static/
---
