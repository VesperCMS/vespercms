---
title: Why static, and how it differs from WordPress
summary: What happens when someone opens a page on a static site and on WordPress, and what that means for speed, security, upkeep and who owns the content.
hero:
  heading: The page is ready before anyone asks for it
  lead: WordPress puts a page together when a visitor arrives. A static site puts every page together when you publish, and then only hands it over. Most of what people like about static sites follows from that.
sections:
  - type: journey
    heading: What happens when someone opens a page
    intro: The same visit, twice. Every stop is something that takes time, needs updating or can fail.
    lanes:
      - title: WordPress
        summary: The page is made while the visitor waits.
        steps:
          - title: Visitor
            detail: Asks for a page.
            icon: monitor
          - title: Web server
            detail: Hands the request to PHP.
            icon: server
          - title: WordPress
            detail: Starts up, with its theme and every active plugin.
            icon: puzzle
          - title: Database
            detail: Looks up the page, its menus and its settings.
            icon: database
          - title: PHP
            detail: Puts the HTML together.
            icon: hammer
          - title: Visitor
            detail: The page arrives.
            icon: file-check
        note: A page cache skips the middle for many visitors, and a well-run WordPress site has one. It's one more part to set up and clear, and searches, carts and signed-in people still go the long way.
      - title: A static site with Vesper
        summary: The page was made when it was published.
        highlight: true
        steps:
          - title: Visitor
            detail: Asks for a page.
            icon: monitor
          - title: Your host
            detail: Sends the finished file, from a server nearby if it has them.
            icon: globe
          - title: Visitor
            detail: The page arrives.
            icon: file-check
  - type: journey
    heading: So where did the work go?
    intro: It happens once, when someone publishes, and away from your visitors.
    lanes:
      - title: Publishing with Vesper
        highlight: true
        steps:
          - title: Editor
            detail: Presses Publish in the studio.
            icon: text-cursor-input
          - title: Repository
            detail: Keeps the change, with who made it.
            icon: history
          - title: Build
            detail: Astro makes every page and checks the content.
            icon: hammer
          - title: Your host
            detail: Swaps in the new files.
            icon: globe
        note: If a build fails, the site that's up stays up. If Vesper itself were down, your visitors wouldn't notice, because no page waits for it. Only forms do.
  - type: figures
    heading: What that's worth
    intro: A careful WordPress site can be fast and safe, and a careless static one can be slow. What differs is where each one starts.
    items:
      - figure: 67%
        label: of Astro sites pass Core Web Vitals, Google's test of how fast and steady a page feels. About 49% of WordPress sites do.
        source:
          label: HTTP Archive data, in Search Engine Journal, 2026
          href: https://searchenginejournal.com/core-web-vitals-wordpress-and-astro/575818/
      - figure: 11,334
        label: new security holes were found in WordPress software in 2025. 91% were in plugins, and only six in WordPress itself.
        source:
          label: Patchstack, State of WordPress Security in 2026
          href: https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/
      - figure: 5 hours
        label: is the typical time before the most heavily attacked of those holes were being used against sites everywhere.
        source:
          label: Patchstack, State of WordPress Security in 2026
          href: https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/
  - type: features
    heading: Less to attack
    intro: Most attacks on a CMS go after the software that's running on the public site. Here there isn't any.
    points:
      - title: No sign-in page on your site
        body: The studio is at an address of its own. There's no `/wp-admin` on your domain for anyone to try passwords on.
        icon: folder-lock
      - title: No database to break into
        body: Pages are files, and the server only reads them out. There's no query to tamper with.
        icon: database
      - title: No plugins running
        body: Packages do their work while the site is built. None of their server code is on the live site.
        icon: puzzle
      - title: Still worth care
        body: Keep your packages current, and protect your GitHub and hosting accounts. Those are the keys to a static site.
        icon: shield-check
  - type: features
    heading: Your content is files
    intro: Each page is a text file you can open, read and move. The file is the content, not a copy exported from somewhere else.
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

         Gates open at nine. Families can park at the
         harbor center and walk over.
    points:
      - title: Every version, kept
        body: Git records who changed what and when, for words, pictures and design alike. Anything can be put back.
        icon: history
      - title: Backed up by being copied
        body: Everyone with a clone of the repository has the whole site, and all of its past.
        icon: file-check
      - title: Nothing to export
        body: Leaving a host, or leaving Vesper, means taking the folder with you.
        icon: globe
      - title: Readable by people and by AI
        body: "Plain text is what coding agents work with best. [See what that makes possible](/build-with-ai/)."
        icon: bot
  - type: comparison
    heading: Side by side
    them: WordPress
    us: Astro with Vesper
    rows:
      - topic: What answers a visitor
        them: PHP and a database, often with a cache in front
        us: A finished file
      - topic: What needs updating
        them: WordPress, the theme, each plugin and PHP, on the live site
        us: The site's packages, when you next build
      - topic: Where the content is
        them: Rows in a database
        us: Text files in your repository
      - topic: History
        them: Revisions of posts and pages
        us: Every file, from words to pictures to design
      - topic: Backups
        them: The files and the database, together
        us: Every copy of the repository
      - topic: Moving to another host
        them: Export the database, copy the files, change the settings
        us: Point the new host at the repository
      - topic: Where editors sign in
        them: On the public site
        us: In a studio at its own address
      - topic: How soon a change is live
        them: At once
        us: After the site is built, often in a minute or two
      - topic: Ready-made extensions
        them: Tens of thousands of plugins
        us: Fewer, and more is written for you or by you
  - type: features
    heading: When WordPress is the better choice
    intro: Static isn't right for everything, and it's better to know before you start.
    points:
      - title: Pages that differ for each person
        body: Member areas, courses and accounts need a server to know who's asking.
        icon: users
      - title: A large shop
        body: Stock, carts and orders change by the second. A static site can link to a shop, but shouldn't try to be one.
        icon: table
      - title: No developer at all
        body: Somebody has to set up an Astro site first, or work with an AI agent that does. If nobody will, a hosted site builder is the kinder answer.
        icon: hammer
closing:
  heading: Static, without giving up the editor
  lead: See what Vesper adds, or put it on an Astro site you already have.
  actions:
    - label: See what Vesper does
      href: /
    - label: Get started
      href: /docs/getting-started/
---
