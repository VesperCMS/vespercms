<!-- vesper:agents:start -->
<!-- Written by `vesper agents` from this site’s content config. Run it again after changing the schema or vesper.config.ts; anything between these markers is replaced. -->

## Content and the Vesper studio

People edit this site’s content in the Vesper studio, and every save is a change to a file in this repository. You can edit the same files. These rules keep the studio, the build and people’s history intact.

### Rules

- **The schema is `src/content.config.ts`.** The studio is built from it; there is no second schema. To add or change a field, edit the Zod schema there, with `z` imported from `astro/zod`, never `zod`. `vesper.config.ts` holds only presentation: labels, URLs, icons and widgets.
- **Change only what you mean to change.** Edit a value in place. Don’t reformat frontmatter or data files, reorder keys, change quoting or indentation, or run a formatter over content: the studio keeps every byte it didn’t edit, and people review content changes as diffs.
- **Write values as the file stores them, not as Zod parses them.** Leave out fields you aren’t setting, even ones with defaults, and keep dates in the form the file already uses.
- **Check your work with `npx astro build`.** It validates every entry against its schema and fails on a body that doesn’t parse. Afterwards `.vesper/a11y-report.json`, when present, lists accessibility issues on the built pages, with the entry each came from.

### Images

An image field stores an object: `{ src, alt, decorative?, focus?, crops? }`.

- `src` is the image file’s path relative to the entry’s file, as Astro’s `image()` expects. Put new images beside the collection’s existing ones, or in `src/assets/<collection>/`.
- `alt` is required. Say what the image shows that the text around it doesn’t. For a purely decorative image, write `alt: ""` and `decorative: true`.
- `focus: { x, y }` is the focal point, and `crops: { <ratio>: { x, y, w, h } }` holds crops for named ratios. Every number is from 0 to 1, measured from the top left. Editors set both in the studio; leave them as they are unless asked.
- Never edit the image file to crop or resize it. Crops are cut at build, and the original stays as uploaded.
- This site’s ratios (width ÷ height): `og` 1.91.

### Page trees

In `pages` and `docs`, the folder is the hierarchy:

- `folder/index.md` is the folder’s own page (any of the collection’s formats), and a top-level `index` file is the root page.
- An optional `_order.yaml` in each folder lists its pages’ slugs (file or folder names, without extensions) in menu order. Pages it doesn’t list follow, by title. When you add a page, add its slug where it belongs.
- Moving or renaming a page changes its URL and the URLs of every page under it. Prefer the studio’s Move: it moves the files, updates both `_order.yaml` files, adds a redirect for every old URL and rewrites internal links, as one change. By hand, do all four.
- `docs` pages go at most 2 levels deep: a top-level page is level 1, a page in its folder level 2.

### Redirects

`vesper.redirects.yaml`, beside `astro.config` (create it when there’s none), lists old addresses and where they went:

```yaml
- { from: /old-page, to: /new-page, status: 301, reason: manual, at: 2026-01-31 }
```

Add one whenever a published page’s URL changes. `from` and `to` are paths on the site without a trailing slash; `to` may also be a full URL elsewhere. Every build collapses chains and drops a redirect whose old address is a page again.

### Markdoc tags

Markdoc bodies (`.mdoc`) may use these tags from `markdoc.config.mjs`. The build fails on an unknown tag or a missing required attribute, and the studio refuses to save one.

- `{% callout %}…{% /callout %}` (Callout): a block holding paragraphs, lists, code blocks.
  - `type`: one of `note`, `tip`, `warning`. Default `"note"`.
  - `title`: text. Optional. Shown above the callout. Leave it empty to use the type.
- `{% screenshot /%}` (Screenshot): self-closing. A picture of the studio, in the light and the dark theme.
  - `image`: an object. Required. A screenshot or picture, shown in the light theme.
  - `dark` (Image, dark theme): text. Optional. The same picture in the dark theme, as a path from the site’s root. It shares the alt text above.

Variables, conditionals (`{% if %}`), functions, partials and annotations are kept exactly as written by the studio; change them by hand only when asked.

### Forms

A page draws one of this site’s forms with `<Form name="…" />` from `vespercms/components`. Submissions go to Vesper Cloud.

- **The fields are code; where submissions go is not.** Who’s notified, routing rules, the confirmation email and pausing are set in the site’s dashboard. Don’t add them to the form.
- **Renaming a field or a choice changes what the cloud receives.** Routing rules in the dashboard name fields and choices, so a rename can stop a rule from matching. Say so when you rename one.
- **The cloud checks only a field’s type, length, format and choices.** A `.refine()` never runs on a submission. Fields named `_vesper_page`, `_vesper_hp`, `_vesper_manifest` or `cf-turnstile-response` are refused.
- **Forms made in the studio:** `invitation`, each in `src/forms/<name>.yaml`. A site admin changes these on the studio’s Forms screen. Editing one by hand, never change a question’s `name`: people’s answers are stored under it.

### Collections

In URL patterns, `:id` is the entry’s ID (its path without the extension), `:path` is the ID without a trailing `/index`, `:slug` is its slug, and `:field` is that field’s value.

#### Pages (`pages`)

Markdown (`.md`) files in `src/content/pages/`, matching `**/[^_]*.md`. Fields go in the frontmatter; the rest of the file is the body. URL: `/:path`, as a page tree (see Page trees).

- `title`: text. Required.
- `summary`: text. Required. One or two sentences for search results and link previews.
- `hero`: an object with the fields below. Optional. The large statement at the top. Without one, the page starts with its title.
  - `heading`: text. Required.
  - `lead`: text. Required.
  - `actions`: a list of objects (at most 2 items) with the fields below. Default `[]`. The first is the main button; the second sits beside it.
    - `label`: text. Required.
    - `href`: text. Required. A path on this site, like /docs/, or a full address.
  - `image`: an image (see Images). Optional. A screenshot or picture, shown in the light theme.
  - `imageDark` (Image, dark theme): an image path, relative to the entry’s file. Optional. The same picture in the dark theme. It shares the alt text above.
  - `inset`: an image (see Images). Optional. A small picture, laid over the corner of the first.
  - `insetDark` (Inset, dark theme): an image path, relative to the entry’s file. Optional. The same small picture in the dark theme. It shares its alt text.
- `sections`: a list of objects of the kinds below, each named by its `type`. Default `[]`.
  - `type: features`: Points with icons, or a row beside a picture.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `image`: an image (see Images). Optional. A screenshot or picture, shown in the light theme.
    - `imageDark` (Image, dark theme): an image path, relative to the entry’s file. Optional. The same picture in the dark theme. It shares the alt text above.
    - `panel`: an object with the fields below. Optional. Code or a message, in place of a picture.
      - `kind`: one of `code`, `diff` (What changed (+ and −)), `prompt` (A message to an AI agent). Default `"code"`.
      - `title`: text. Optional. Shown above it, such as a file’s name.
      - `text`: text. Required.
    - `points`: a list of objects with the fields below. Default `[]`.
      - `title`: text. Required.
      - `body`: Markdown on one line (bold, italic, code and links). Required.
      - `icon`: the name of a Lucide icon (lucide.dev/icons), one of `accessibility`, `blocks`, `bot`, `calendar-clock` (Calendar with a clock), `clipboard-list` (Clipboard), `code-xml` (Code), `crop`, `database`, `file-check` (File with a check), `file-diff` (File with changes), `file-text` (Document), `folder-lock` (Locked folder), `globe`, `hammer`, `history`, `images`, `keyboard`, `laptop`, `layout-template` (Layout), `list-tree` (Outline), `mail`, `monitor` (Screen), `palette`, `puzzle` (Puzzle piece), `rocket`, `search`, `server`, `shield-check` (Shield), `signpost`, `sliders-horizontal` (Settings), `smartphone` (Phone), `sun-moon` (Sun and moon), `table`, `text-cursor-input` (Text field), `users` (People). Optional.
      - `image`: an image (see Images). Optional. A screenshot or picture, shown in the light theme.
      - `imageDark` (Image, dark theme): an image path, relative to the entry’s file. Optional. The same picture in the dark theme. It shares the alt text above.
  - `type: answers` (Problems and answers): What’s hard, and what Vesper does.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `items`: a list of objects with the fields below. Required.
      - `problem`: text. Required. As someone would say it.
      - `answer`: Markdown on one line (bold, italic, code and links). Required.
      - `icon`: the name of a Lucide icon (lucide.dev/icons), one of `accessibility`, `blocks`, `bot`, `calendar-clock` (Calendar with a clock), `clipboard-list` (Clipboard), `code-xml` (Code), `crop`, `database`, `file-check` (File with a check), `file-diff` (File with changes), `file-text` (Document), `folder-lock` (Locked folder), `globe`, `hammer`, `history`, `images`, `keyboard`, `laptop`, `layout-template` (Layout), `list-tree` (Outline), `mail`, `monitor` (Screen), `palette`, `puzzle` (Puzzle piece), `rocket`, `search`, `server`, `shield-check` (Shield), `signpost`, `sliders-horizontal` (Settings), `smartphone` (Phone), `sun-moon` (Sun and moon), `table`, `text-cursor-input` (Text field), `users` (People). Optional.
  - `type: cards` (Cards with links): Large pictures that lead to other pages.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `items`: a list of objects with the fields below. Required.
      - `title`: text. Required.
      - `body`: Markdown on one line (bold, italic, code and links). Required.
      - `link`: an object with the fields below. Required.
        - `label`: text. Required.
        - `href`: text. Required. A path on this site, like /docs/, or a full address.
      - `image`: an image (see Images). Optional. A screenshot or picture, shown in the light theme.
      - `imageDark` (Image, dark theme): an image path, relative to the entry’s file. Optional. The same picture in the dark theme. It shares the alt text above.
      - `inset`: an image (see Images). Optional. A small picture, laid over the corner of the first.
      - `insetDark` (Inset, dark theme): an image path, relative to the entry’s file. Optional. The same small picture in the dark theme. It shares its alt text.
  - `type: journey`: A diagram: steps from left to right, in lanes.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `lanes`: a list of objects with the fields below. Required.
      - `title`: text. Required.
      - `summary`: text. Optional.
      - `highlight`: `true` or `false`. Default `false`. Drawn in green.
      - `steps`: a list of objects with the fields below. Required.
        - `title`: text. Required.
        - `detail`: text. Required.
        - `icon`: the name of a Lucide icon (lucide.dev/icons), one of `accessibility`, `blocks`, `bot`, `calendar-clock` (Calendar with a clock), `clipboard-list` (Clipboard), `code-xml` (Code), `crop`, `database`, `file-check` (File with a check), `file-diff` (File with changes), `file-text` (Document), `folder-lock` (Locked folder), `globe`, `hammer`, `history`, `images`, `keyboard`, `laptop`, `layout-template` (Layout), `list-tree` (Outline), `mail`, `monitor` (Screen), `palette`, `puzzle` (Puzzle piece), `rocket`, `search`, `server`, `shield-check` (Shield), `signpost`, `sliders-horizontal` (Settings), `smartphone` (Phone), `sun-moon` (Sun and moon), `table`, `text-cursor-input` (Text field), `users` (People). Required.
      - `note`: Markdown on one line (bold, italic, code and links). Optional.
  - `type: figures`: Numbers, each with its source.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `items`: a list of objects with the fields below. Required.
      - `figure`: text. Required.
      - `label`: text. Required.
      - `source`: an object with the fields below. Required. Where the number comes from.
        - `label`: text. Required.
        - `href`: text. Required. A path on this site, like /docs/, or a full address.
  - `type: comparison`: A table with two columns.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `them` (First column): text. Required.
    - `us` (Second column): text. Required.
    - `rows`: a list of objects with the fields below. Required.
      - `topic`: text. Required.
      - `them`: text. Required.
      - `us`: text. Required.
  - `type: steps`: Numbered steps, each with code or a picture.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `steps`: a list of objects with the fields below. Required.
      - `title`: text. Required.
      - `body`: Markdown on one line (bold, italic, code and links). Required.
      - `panel`: an object with the fields below. Optional.
        - `kind`: one of `code`, `diff` (What changed (+ and −)), `prompt` (A message to an AI agent). Default `"code"`.
        - `title`: text. Optional. Shown above it, such as a file’s name.
        - `text`: text. Required.
      - `image`: an image (see Images). Optional. A screenshot or picture, shown in the light theme.
      - `imageDark` (Image, dark theme): an image path, relative to the entry’s file. Optional. The same picture in the dark theme. It shares the alt text above.
  - `type: form`: One of the site’s forms, under a heading.
    - `heading`: text. Required.
    - `intro`: Markdown on one line (bold, italic, code and links). Optional.
    - `form`: one of `invitation` (Ask for an invitation). Required.
- `closing`: an object with the fields below. Optional. The last word, after the sections.
  - `heading`: text. Required.
  - `lead`: Markdown on one line (bold, italic, code and links). Optional.
  - `command`: text. Optional. A shell command shown with a Copy button, like the install command.
  - `actions`: a list of objects (at most 2 items) with the fields below. Default `[]`.
    - `label`: text. Required.
    - `href`: text. Required. A path on this site, like /docs/, or a full address.
- `seo` (Search and sharing): an object with the fields below. Default `{}`.
  - `title` (Search title): text. Optional. Shown in search results and shared links. Without one, the page’s own title is used.
  - `description` (Search description): text. Optional. One or two sentences saying what the page is for. Without one, its summary is used, if it has one.
  - `image` (Share image): an image (see Images), with crops for `og`. Optional. Shown when someone shares a link to this page. Without one, the page’s own picture is used, if it has one.
  - `noindex` (Hide from search engines): `true` or `false`. Default `false`. Asks Google and others to leave this page out, and leaves it out of the site’s own search. Anyone with its address can still open it.
- `hideFromSearch` (Hide from site search): `true` or `false`. Default `false`. The page stays on the site. It just won’t show up in the site’s own search.

#### Docs (`docs`)

Markdoc (`.mdoc`) files in `src/content/docs/`, matching `**/[^_]*.mdoc`. Fields go in the frontmatter; the rest of the file is the body. URL: `/docs/:path`, as a page tree (see Page trees).

- `title`: text. Required.
- `summary`: text. Required. One sentence. It sits under the title, in search results and in llms.txt.
- `menuLabel`: text. Optional. A shorter title for the docs menu.
- `hideFromSearch` (Hide from site search): `true` or `false`. Default `false`. The page stays on the site. It just won’t show up in the site’s own search.

#### Site settings (`settings`)

One entry: a single YAML file in `src/content/settings/`, matching `site.yaml`. Fields are the file’s top-level keys.

- `tagline`: text. Required. Shown in the footer.
- `nav` (Header links): a list of objects with the fields below. Default `[]`.
  - `label`: text. Required.
  - `href`: text. Required. A path on this site, like /docs/, or a full address.
- `footer` (Footer links): a list of objects with the fields below. Default `[]`.
  - `heading`: text. Required.
  - `links`: a list of objects with the fields below. Required.
    - `label`: text. Required.
    - `href`: text. Required. A path on this site, like /docs/, or a full address.
- `repository`: a full URL. Optional. The source on GitHub, linked from the footer when set.
<!-- vesper:agents:end -->
