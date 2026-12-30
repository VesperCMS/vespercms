---
title: Vesper for Starlight docs
summary: Add an editor to a Starlight docs site with one command. Your pages, sidebar and theme stay as they are, and anyone can fix a sentence.
hero:
  heading: Starlight docs, with an editor
  lead: Starlight makes good docs for people who can open a pull request. Vesper adds an editor for everyone else, over the same files, with nothing to configure.
  actions:
    - label: Add it to your docs
      href: "#section-0"
    - label: Read Vesper's docs
      href: /docs/
  image:
    src: ../../assets/starlight/editor-light.png
    alt: A Starlight page, “Sell tickets online”, in Vesper's editor, with its description and a tip box in the text
  imageDark: ../../assets/starlight/editor-dark.png
sections:
  - type: steps
    heading: One command, then edit
    steps:
      - title: Start with a Starlight site
        body: A new one or yours. Vesper reads the `docsLoader()` and `docsSchema()` it already has.
        panel:
          kind: code
          title: src/content.config.ts, as Starlight writes it
          text: |
            export const collections = {
              docs: defineCollection({
                loader: docsLoader(),
                schema: docsSchema(),
              }),
            };
      - title: Add Vesper
        body: This installs it and adds it to `astro.config.mjs`. Your pages and your content config aren't touched.
        panel:
          kind: code
          text: |
            npx astro add vespercms@next
            npm run dev
      - title: Open /admin/ and fix something
        body: Every docs page is in the list. Save one, and its Markdown file changes where you edited it and nowhere else.
        panel:
          kind: diff
          title: src/content/docs/guides/sell-tickets.md
          text: |2
             ## Set a price

            -:::caution
            +:::caution[Before you change a price]
             A price you change today applies to new bookings only.
             :::
  - type: features
    heading: It knows Starlight's Markdown
    intro: Starlight's note, tip, caution and danger boxes are blocks in the editor. Nobody has to count colons.
    image:
      src: ../../assets/starlight/box-light.png
      alt: The settings of a tip box, with a choice of note, tip, caution or danger, and a title, “Start with one ticket”
    imageDark: ../../assets/starlight/box-dark.png
    points:
      - title: Insert one, or change its kind
        body: Turn a note into a caution, or give it a title, in its settings. The words inside stay as they were.
        icon: blocks
      - title: Tables and pictures too
        body: Tables are edited as a grid, and pictures ask for their alt text.
        icon: table
      - title: Checked before it's saved
        body: A page is checked against Starlight's own schema, so a missing title is a note beside the field, not a failed build.
        icon: shield-check
  - type: features
    heading: Pages land where they belong
    intro: A new page asks which folder it goes in. Where your sidebar is made from folders, it's in the menu as soon as you save.
    image:
      src: ../../assets/starlight/new-page-light.png
      alt: A new page called “Welcome a school group” in Vesper, with guides chosen as its folder
    imageDark: ../../assets/starlight/new-page-dark.png
    points:
      - title: Starlight's settings have controls
        body: The table of contents, the edit link, previous and next links and the rest are on a Details tab, out of a writer's way.
        icon: sliders-horizontal
      - title: Translations as well
        body: Pages in other languages are listed like any others, and so are Starlight's interface translations, if your site has its `i18n` collection.
        icon: globe
  - type: features
    heading: Your readers won't notice
    intro: It's still a Starlight site. Its theme, sidebar and search are the ones you chose, and it builds to plain files for any host.
    image:
      src: ../../assets/starlight/site-light.png
      alt: The same page on the finished Starlight site, with its sidebar, a purple tip box and a yellow caution box
    imageDark: ../../assets/starlight/site-dark.png
  - type: features
    heading: What to know first
    intro: Starlight support is new, and it doesn't do everything yet.
    points:
      - title: Cards and tabs show as code
        body: "Starlight's components in MDX pages are kept exactly as written, but you edit them as code. A developer can [describe a component](/docs/content/markdoc-and-mdx/) to make it a block."
        icon: code-xml
      - title: A sidebar listed by hand stays by hand
        body: If `astro.config.mjs` names each page in a group, a new page needs a line there too.
        icon: list-tree
      - title: Editing without the code
        body: On your own computer, Vesper is free and open source. The hosted studio, where people sign in with an email address, isn't open for sign-ups yet.
        icon: users
closing:
  heading: Give your docs an editor
  lead: Run this in your Starlight site's folder.
  command: npx astro add vespercms@next
  actions:
    - label: Get started
      href: /docs/getting-started/
    - label: Why static
      href: /why-static/
---
