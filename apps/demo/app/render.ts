import {
  ContentService,
  PageService,
  cropForRatio,
  dateOf,
  imageValueOf,
  isDraft,
  isPlainObject,
  isPublished,
  objectPosition,
  resolveMediaPath,
  siteRatios,
  urlKey,
  type DataObject,
  type DataValue,
  type ImageSize,
  type Manifest,
  type PreviewField,
  type StorageAdapter,
} from '@vespercms/core';
import { escapeHtml, formHtml } from '@vespercms/core/forms';
import { micromark } from 'micromark';
import { gfm, gfmHtml } from 'micromark-extension-gfm';
import { markEdges } from '../../../packages/astro/src/runtime/mark-edges.ts';
import { inZone } from './dates.ts';

/*
 * The made-up site's pages, from its files. A real site's are Astro
 * templates, which need a server or a build; these stand in for them, and
 * read the files, addresses, crops and forms with core, as Vesper does
 * there. In the preview each field's text is marked the way Vesper's preview
 * marks it, so its own overlay makes the page clickable.
 */

export type Picture = ImageSize & { src: string };
export type Look = {
  storage: StorageAdapter;
  manifest: Manifest;
  /** Marks what can be edited, and shows what isn't published yet. */
  preview: boolean;
  /** The site's pictures, by path. */
  pictures: ReadonlyMap<string, Picture>;
  now: Date;
};
export type Drawn = { title: string; html: string; fields: PreviewField[] };

type Entry = { collection: string; id: string; path: string; data: DataObject; body: string };
type Path = (string | number)[];

const words = (value: DataValue | undefined): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const list = (value: DataValue | undefined): DataObject[] =>
  Array.isArray(value) ? value.filter(isPlainObject) : [];

export async function drawPage(look: Look, pathname: string): Promise<Drawn> {
  const { manifest, preview, now } = look;
  const zone = manifest.site.timeZone ?? 'UTC';
  const content: ContentService = new ContentService(look.storage, manifest, {
    tree: () => pages.hooks(),
  });
  const pages: PageService = new PageService(look.storage, manifest, content);
  const fields: PreviewField[] = [];

  const entriesOf = async (name: string): Promise<Entry[]> => {
    const collection = manifest.collections.find((one) => one.name === name);
    return (await content.entriesOf(name)).flatMap(({ id, path, data, body }) => {
      const shows =
        preview ||
        (!isDraft(collection ?? {}, data) &&
          isPublished(collection?.presentation.schedule, data, now));
      return shows && isPlainObject(data)
        ? [{ collection: name, id, path, data, body: body ?? '' }]
        : [];
    });
  };
  const [site, allPages, events, news, people, links, tree] = await Promise.all([
    entriesOf('settings').then(([first]) => first),
    entriesOf('pages'),
    entriesOf('events'),
    entriesOf('news'),
    entriesOf('people'),
    pages.pages(),
    pages.tree('pages'),
  ]);
  const when = (entry: Entry, field: string) => dateOf(entry.data[field])?.getTime() ?? 0;
  events.sort((a, b) => when(a, 'startsAt') - when(b, 'startsAt'));
  news.sort((a, b) => when(b, 'publishedAt') - when(a, 'publishedAt'));
  const urlOf = (collection: string, id: string) =>
    links.find((link) => link.collection === collection && link.id === id)?.url ?? '#';

  // --- Fields, clickable in the preview ---------------------------------------

  const mark = (entry: Entry, path: Path, label: string): number =>
    fields.push({ collection: entry.collection, id: entry.id, path, label }) - 1;

  const text = (entry: Entry, path: Path, label: string, value: DataValue | undefined): string => {
    const said = words(value);
    const edges = preview ? markEdges(said) : null;
    if (!edges) return escapeHtml(said);
    const n = String(mark(entry, path, label));
    const [before, inside, after] = [
      said.slice(0, edges.start),
      said.slice(edges.start, edges.end),
      said.slice(edges.end),
    ].map(escapeHtml);
    return `${before ?? ''}<!--vesper:${n}-->${inside ?? ''}<!--/vesper:${n}-->${after ?? ''}`;
  };

  /** Markdown, without the HTML or the scripts someone may have written in it. */
  const prose = (entry: Entry, path: Path, label: string, value: DataValue | undefined): string => {
    const html = micromark(words(value), { extensions: [gfm()], htmlExtensions: [gfmHtml()] });
    if (!preview || html === '') return html;
    const n = String(mark(entry, path, label));
    return `<div><!--vesper:${n}-->${html}<!--/vesper:${n}--></div>`;
  };

  /** A picture cut to one of the site's ratios, or filling its place around its focal point. */
  const picture = (
    entry: Entry,
    path: Path,
    label: string,
    value: DataValue | undefined,
    ratio: string | null,
  ): string => {
    if (!isPlainObject(value) || typeof value.src !== 'string') return '';
    const file = resolveMediaPath(value.src, entry.path);
    const found = file === null ? undefined : look.pictures.get(file);
    if (!found) return '';
    const image = imageValueOf(value);
    const shape = ratio === null ? undefined : siteRatios(manifest.site.images?.ratios)[ratio];
    let style = image.focus ? `object-position:${objectPosition(image.focus)}` : '';
    if (ratio !== null && shape !== undefined) {
      const { rect } = cropForRatio(image, ratio, shape, found);
      const percent = (part: number) => `${(part * 100).toFixed(3)}%`;
      style = `width:${percent(1 / rect.w)};height:${percent(1 / rect.h)};left:${percent(-rect.x / rect.w)};top:${percent(-rect.y / rect.h)}`;
    }
    const field = preview ? ` data-vesper-field="${String(mark(entry, path, label))}"` : '';
    return `<span class="picture"${shape === undefined ? '' : ` style="aspect-ratio:${String(shape)}"`}${field}><img src="${found.src}" alt="${escapeHtml(words(value.alt))}" style="${style}"></span>`;
  };

  // --- Parts of a page --------------------------------------------------------

  const day = (entry: Entry, field: string, options: Intl.DateTimeFormatOptions, at = zone) => {
    const date = dateOf(entry.data[field]);
    return date ? escapeHtml(inZone(date, at, options)) : '';
  };
  const cards = (shown: Entry[], heading: 'h2' | 'h3') =>
    shown.length === 0
      ? '<p>Nothing is planned just now.</p>'
      : `<ul class="cards">${shown
          .map(
            (entry) =>
              `<li class="card">${picture(entry, ['picture'], 'Picture', entry.data.picture, 'wide')}<p class="day">${day(entry, 'startsAt', { month: 'short', day: 'numeric' })}</p><${heading}><a href="${escapeHtml(urlOf('events', entry.id))}">${text(entry, ['title'], 'Title', entry.data.title)}</a></${heading}><p>${text(entry, ['summary'], 'Summary', entry.data.summary)}</p></li>`,
          )
          .join('')}</ul>`;

  let forms = 0;
  const form = (name: string): string => {
    const found = manifest.forms.find((one) => one.name === name);
    if (!found) return '<p>This form isn’t on the site any more.</p>';
    forms += 1;
    return formHtml(found, {
      action: `/forms/${name}`,
      sentMessage: true,
      config: JSON.stringify({ form: found, endpoint: null, strings: {} }),
      id: `vesper-form-${name}-${String(forms)}`,
    });
  };

  const section = (entry: Entry, block: DataObject, i: number): string => {
    const at = (...rest: Path): Path => ['sections', i, ...rest];
    const heading = words(block.heading)
      ? `<h2>${text(entry, at('heading'), 'Heading', block.heading)}</h2>`
      : '';
    switch (block.type) {
      case 'text':
        return `<section class="words">${heading}${prose(entry, at('body'), 'Body', block.body)}</section>`;
      case 'picture':
        return `<figure>${picture(entry, at('image'), 'Image', block.image, 'wide')}${words(block.caption) ? `<figcaption>${text(entry, at('caption'), 'Caption', block.caption)}</figcaption>` : ''}</figure>`;
      case 'events':
        return `<section>${heading}${cards(events.slice(0, 3), 'h3')}</section>`;
      case 'questions':
        return `<section class="words">${heading}<dl>${list(block.items)
          .map(
            (item, j) =>
              `<dt>${text(entry, at('items', j, 'question'), 'Question', item.question)}</dt><dd>${text(entry, at('items', j, 'answer'), 'Answer', item.answer)}</dd>`,
          )
          .join('')}</dl></section>`;
      case 'form':
        return `<section class="words">${heading}${form(words(block.form))}</section>`;
      default:
        return '';
    }
  };

  const top = (entry: Entry, lead: string, before = '', after = '', home = false): string => {
    const image = picture(
      entry,
      ['picture'],
      'Picture',
      entry.data.picture,
      home ? null : 'square',
    );
    return `<div class="${home ? 'hero' : 'split'}${image ? '' : ' plain'}"><div>${before}<h1>${text(entry, ['title'], 'Title', entry.data.title)}</h1>${words(entry.data.summary) ? `<p class="lead">${text(entry, ['summary'], lead, entry.data.summary)}</p>` : ''}${after}</div>${image}</div>${entry.body.trim() ? `<div class="words">${prose(entry, [], 'Body', entry.body)}</div>` : ''}`;
  };

  // --- The page itself ----------------------------------------------------------

  const key = urlKey(pathname, manifest.site.urls) ?? '/';
  const here = links.find((link) => urlKey(link.url, manifest.site.urls) === key);
  const entry = here
    ? [...allPages, ...events, ...news].find(
        (one) => one.collection === here.collection && one.id === here.id,
      )
    : undefined;
  let title = 'There’s no page here';
  let main = `<h1>${title}</h1><p>It may not be published yet.</p>`;
  if (key === '/events') {
    title = 'What’s on';
    main = `<h1>${title}</h1>${cards(events, 'h2')}`;
  } else if (key === '/news') {
    title = 'News';
    main = `<h1>${title}</h1><ul class="rows">${news
      .map(
        (one) =>
          `<li><h2><a href="${escapeHtml(urlOf('news', one.id))}">${text(one, ['title'], 'Title', one.data.title)}</a></h2><p>${text(one, ['summary'], 'Summary', one.data.summary)}</p></li>`,
      )
      .join('')}</ul>`;
  } else if (entry?.collection === 'pages') {
    title = words(entry.data.title);
    const home = key === '/';
    const book = `<p><a class="go" href="${urlOf('pages', 'classes')}">Book a class</a></p>`;
    main =
      top(entry, 'Introduction', '', home ? book : '', home) +
      list(entry.data.sections)
        .map((block, i) => section(entry, block, i))
        .join('');
  } else if (entry) {
    title = words(entry.data.title);
    const isEvent = entry.collection === 'events';
    const date = isEvent
      ? day(entry, 'startsAt', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : day(entry, 'publishedAt', { dateStyle: 'long' }, 'UTC');
    const price = PRICES[words(entry.data.price)];
    const who = people.find((one) => one.id === words(entry.data[isEvent ? 'host' : 'author']));
    const by = who
      ? `<p>${isEvent ? 'With' : 'By'} ${escapeHtml(words(who.data.name))}, ${escapeHtml(words(who.data.role).toLowerCase())}</p>`
      : '';
    main = top(
      entry,
      'Summary',
      `<p class="meta">${date}${isEvent && price ? ` · ${price}` : ''}</p>`,
      by,
    );
  }

  const base = manifest.site.urls?.base ?? '/';
  const shownIds = new Set(allPages.map((one) => one.id));
  const menu = tree.nodes
    .filter((node) => node.url !== null && node.id !== undefined && shownIds.has(node.id))
    .map((node) => ({ url: node.url ?? '', label: node.path === '' ? 'Home' : node.title }));
  menu.splice(1, 0, { url: `${base}events/`, label: 'What’s on' });
  menu.push({ url: `${base}news/`, label: 'News' });
  const nav = menu
    .map(
      ({ url, label }) =>
        `<li><a href="${escapeHtml(url)}"${urlKey(url, manifest.site.urls) === key ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a></li>`,
    )
    .join('');
  const said = (field: string, label: string) =>
    site ? text(site, [field], label, site.data[field]) : '';
  const html =
    (site && words(site.data.notice) ? `<p class="notice">${said('notice', 'Notice')}</p>` : '') +
    `<header><a class="logo" href="${base}">${said('siteName', 'Site name')}</a><nav aria-label="Main"><ul>${nav}</ul></nav></header>` +
    `<main>${main}</main>` +
    `<footer><p>${said('address', 'Address')}</p><p>${said('hours', 'Hours')}</p></footer>`;
  return { title: `${title} · ${words(site?.data.siteName)}`, html, fields };
}

const PRICES: Readonly<Record<string, string>> = {
  free: 'Free',
  members: 'Free for members',
  paid: 'Ticketed',
};
