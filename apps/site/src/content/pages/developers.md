---
title: Vesper for developers
summary: Vesper builds the editor from the Zod schema your Astro site already has. No second config, no adapter, and small, readable diffs.
hero:
  heading: You write the schema. Vesper brings the studio.
  lead: Every content collection you've described is already most of a CMS. Vesper reads it, builds the forms, and leaves your code, your files and your host as they are.
  actions:
    - label: Install Vesper
      href: /docs/getting-started/install/
    - label: Read the docs
      href: /docs/
  image:
    src: ../../assets/home/schema-light.png
    alt: The content schema of an events collection in src/content.config.ts
  imageDark: ../../assets/home/schema-dark.png
  inset:
    src: ../../assets/home/fields-light.png
    alt: The date fields Vesper makes from that schema, Starts at and Ends at
  insetDark: ../../assets/home/fields-dark.png
sections:
  - type: features
    heading: No second schema
    intro: Other git-based editors ask you to describe your content a second time, in their own config. Vesper reads `src/content.config.ts` instead.
    image:
      src: ../../assets/home/editor-light.png
      alt: Vesper's editor for the post “Harbor at dawn”, with its title, Content and Details tabs, a summary, and a hero image with its alt text
    imageDark: ../../assets/home/editor-dark.png
    points:
      - title: Fields from your Zod schema
        body: Text, numbers, dates, lists, objects, references and images each get a control. Add a field to the schema and it's in the studio.
        icon: text-cursor-input
      - title: Hints where you need them
        body: Labels, help text and widgets come from Zod's `meta()`, or from Vesper's field helpers, which are plain Zod underneath.
        icon: sliders-horizontal
      - title: Blocks for page builders
        body: A list of `z.discriminatedUnion` objects becomes blocks. Editors add a kind from a menu, and each kind gets its own fields.
        icon: layout-template
  - type: features
    heading: Your tags and components, as blocks
    intro: The body editor reads the tags in `markdoc.config.mjs`, and the MDX components you declare, and shows each one as a block with its own settings.
    image:
      src: ../../assets/home/blocks-light.png
      alt: A Markdoc body in Vesper's editor, with two callouts, a YouTube video and a partial shown as blocks, each with a Settings button
    imageDark: ../../assets/home/blocks-dark.png
    points:
      - title: Settings, not syntax
        body: A block's settings are its attributes, with the same controls as fields. Changing one rewrites only that attribute's bytes.
        icon: blocks
      - title: Checked like your build
        body: The studio reads the body with the parser and options your site builds with, and won't save one the build would refuse.
        icon: shield-check
      - title: Tables as a grid
        body: Pipe tables are edited cell by cell, with rows and columns that move, in Markdown, Markdoc and MDX alike.
        icon: table
  - type: features
    heading: Click to edit, for one changed import
    intro: Press Preview and the page opens beside its form, drawn by `astro dev`. Read entries from `vesper:content`, and its text can be clicked.
    panel:
      kind: diff
      title: src/pages/blog/[...slug].astro
      text: |2
         ---
        -import { getCollection, render } from 'astro:content';
        +import { getCollection, render } from 'vesper:content';

         const { post } = Astro.props;
         const { Content } = await render(post);
         ---
    points:
      - title: No attributes to add
        body: Vesper marks text as your template reads it, and only for the preview. Builds and plain visits never carry the marks.
        icon: code-xml
      - title: Works in local development
        body: It's part of the studio on your computer. In the hosted studio it's [a trial](/docs/content/preview/#in-the-hosted-studio), turned on one site at a time.
        icon: laptop
  - type: features
    heading: Diffs you'd approve
    intro: Vesper never rewrites a file to change one line. It splices the edit in and leaves the rest byte for byte.
    panel:
      kind: diff
      title: src/content/events/spring-commencement.md
      text: |2
         ---
         title: Spring commencement
        -summary: Graduation for the class of 2027.
        +summary: Graduation for the class of 2027, outdoors on the green.
         startsAt: 2027-05-15T10:00:00-04:00
         location: main-campus
         ---
    points:
      - title: Your formatting survives
        body: Comments, quotes and key order stay as you wrote them.
        icon: file-diff
      - title: Refuses rather than guesses
        body: Every save is read back and checked. If it wouldn't come out exactly right, Vesper says so and writes nothing.
        icon: shield-check
  - type: answers
    heading: What you don't have to build
    items:
      - problem: A form endpoint
        answer: "[Forms](/docs/site/forms/) are made in the studio or as a Zod schema in your code. The cloud checks each post, emails the right people and keeps the answers."
        icon: clipboard-list
      - problem: Site search
        answer: "[Search](/docs/site/search/) is one component. Each build makes the index with Pagefind, and it's served as static files."
        icon: search
      - problem: Redirects for every host
        answer: "Moves write their own [redirects](/docs/site/hosting/#redirects), in the format Netlify, Cloudflare, Vercel, Apache or nginx wants, with a plain HTML version for the rest."
        icon: signpost
      - problem: Focal points and crops
        answer: "Editors set them on [the image field](/docs/content/images/), and `<Img>` cuts the picture to match at build."
        icon: crop
      - problem: The SEO tab
        answer: "[One line in the schema](/docs/site/seo/) adds the fields, with a preview of the search result. One component writes the tags."
        icon: file-text
  - type: features
    heading: Works with coding agents
    intro: Your content is files, so a coding agent can already edit it. Vesper tells it how.
    points:
      - title: Instructions from your schema
        body: The vesper agents command writes a section of your AGENTS.md from your site's own collections, fields and tags, with the rules that keep the studio working.
        icon: bot
      - title: Docs as Markdown
        body: Every page of [the docs](/docs/) is also Markdown, and [llms.txt](/llms.txt) lists them all.
        icon: file-text
closing:
  heading: Add Vesper to your site
  lead: One command installs it. Then run `npm run dev`, open `/admin/` and make your first edit.
  command: npx astro add vespercms@next
  actions:
    - label: Get started
      href: /docs/getting-started/
---
