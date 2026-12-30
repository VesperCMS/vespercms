---
title: Build a site with AI, then let people edit it
summary: How a site goes from a message to an AI coding agent, to Astro and Vesper, to Netlify or Cloudflare, to the people who'll look after it.
hero:
  heading: Build it with AI. Hand it to people.
  lead: An AI agent can make a good website in an afternoon. The trouble starts when someone needs to change the phone number. With Astro and Vesper, the agent makes the site and everyone else gets a proper editor.
  actions:
    - label: How it goes
      href: "#section-0"
    - label: Vesper and coding agents
      href: /docs/agents/
  image:
    src: ../../assets/home/schema-light.png
    alt: The content schema of an events collection in src/content.config.ts
  imageDark: ../../assets/home/schema-dark.png
  inset:
    src: ../../assets/home/fields-light.png
    alt: The date fields Vesper makes from that schema, Starts at and Ends at
  insetDark: ../../assets/home/fields-dark.png
sections:
  - type: steps
    heading: From a message to a live site
    intro: An example, using a small college. It works with any coding agent that can run commands, such as Claude Code.
    steps:
      - title: Describe the site
        body: Say who it's for and what's on it. Ask for content collections, Astro's way of describing content, because that's what Vesper turns into an editor.
        panel:
          kind: prompt
          text: "Build an Astro site for a small college, with news, events, and a page for each program. Keep all the content in content collections, so our staff can edit it. Make it warm, quick and accessible."
      - title: Add Vesper
        body: One command, which the agent can run too. There's nothing to configure, because the agent has already described the content.
        panel:
          kind: code
          text: |
            npx astro add vespercms@next
            npm run dev
      - title: Look at it like an editor would
        body: Open `/admin/` on your computer. Every collection the agent made has a list and a form. If a field's name makes no sense to you, tell the agent.
        image:
          src: ../../assets/home/editor-light.png
          alt: Vesper's editor for the post “Harbor at dawn”, with its title, a summary, and a hero image with its alt text
        imageDark: ../../assets/home/editor-dark.png
      - title: Teach the agent the house rules
        body: This writes your collections, fields and tags into `AGENTS.md`, so the agent's next edit follows the same rules the studio does.
        panel:
          kind: code
          text: npx vesper agents
      - title: Put it online
        body: "Push the site to GitHub and connect the repository to Netlify, Cloudflare or another host. It's a folder of plain files, so [any host will do](/docs/site/hosting/). These are the only settings it needs."
        panel:
          kind: code
          title: Your host's build settings
          text: |
            Build command:   npm run build
            Publish folder:  dist
      - title: Hand it over
        body: Invite the people who'll look after it. They write in forms, and never meet the agent, the code or GitHub. Accounts for the hosted studio aren't open for sign-ups yet.
        image:
          src: ../../assets/home/together-light.png
          alt: An event in Vesper's editor, with “Cal is editing this” beside its Summary and “Cal is here too” at the top
        imageDark: ../../assets/home/together-dark.png
      - title: Keep asking
        body: The agent adds one field to the schema and a few lines to the page. Once that's live, editors have a new control for it, and no content was touched.
        panel:
          kind: prompt
          text: "Let events have a photo gallery, and show it under the description."
  - type: features
    heading: Why agents do well here
    intro: AI is good at making things and less good at running them. A static site leaves very little to run.
    points:
      - title: Everything is text
        body: Pages, settings and design are files in one folder. The agent can read the whole site before it changes a word.
        icon: file-text
      - title: Mistakes stop the build
        body: Content is checked against its schema. A missing date is an error message for the agent to fix, not a broken page for a visitor to find.
        icon: shield-check
      - title: Every change can be read and undone
        body: An agent's work is a list of changed lines. Look it over, keep it or take it back.
        icon: file-diff
      - title: No server to get wrong
        body: Sign-in, forms and storage are where generated code can do real harm. Here the agent doesn't write any of them.
        icon: folder-lock
      - title: One set of rules for both
        body: People in the studio and agents in the code work on the same files, against the same schema.
        icon: users
      - title: Docs an agent can read
        body: "[llms.txt](/llms.txt) lists every page of the docs, and each one is also Markdown."
        icon: bot
  - type: features
    heading: What's still yours to do
    intro: An agent works fast, and that's a reason to look twice.
    points:
      - title: Check the facts
        body: Agents fill gaps with things that sound right. Read every name, date, price and claim before it's public.
        icon: search
      - title: Try it without a mouse
        body: Vesper points out missing alt text and skipped headings, but no tool finds everything. Use the site with a keyboard yourself.
        icon: accessibility
      - title: Keep the secrets out
        body: Don't paste passwords or keys into a chat. This kind of site doesn't need any to build.
        icon: folder-lock
closing:
  heading: Ask your agent to start
  lead: Give it this, along with what your site is for.
  command: Read https://vespercms.com/llms.txt, then add Vesper to this Astro site.
  actions:
    - label: Get started
      href: /docs/getting-started/
    - label: Why static
      href: /why-static/
---
