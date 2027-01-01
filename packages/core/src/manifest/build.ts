import { isContrastUse, parseHexColor } from '../a11y/contrast.ts';
import { isA11yRuleId } from '../a11y/rules.ts';
import type { A11ySettings } from '../a11y/types.ts';
import { dataFormatOf } from '../files/data-file.ts';
import { entryKindOf, patternExtensions } from '../collections/entries.ts';
import type { Diagnostic, FieldModel } from '../field-model.ts';
import { fieldChildren } from '../schema/variants.ts';
import { linkFormatProblem, type InlineLink } from '../inline-links.ts';
import { extractMarkdocSchema, placeInMenu, type MarkdocConfigLike } from '../markdoc/extract.ts';
import { markdocFields } from '../markdoc/fields.ts';
import type {
  MarkdocManifest,
  MarkdocTagHint,
  MdxComponentConfig,
  MdxManifest,
} from '../markdoc/types.ts';
import { RATIO_NAME, isRatio, siteRatios } from '../images/ratios.ts';
import { humanize } from '../schema/humanize.ts';
import { globMatcher } from '../collections/entries.ts';
import type { SeoSettings } from '../seo/index.ts';
import type { NativeTarget } from '../urls/hosts.ts';
import { DEFAULT_URL_SETTINGS, type UrlEntry, type UrlSettings } from '../urls/pattern.ts';
import { formDiagnostics } from '../forms/diagnostics.ts';
import { formTitle } from '../forms/fields.ts';
import {
  FORM_FEATURES,
  formFileIssues,
  formOfFile,
  formShapeIssues,
  readFormFile,
} from '../forms/file.ts';
import type { DataValue } from '../files/equal.ts';
import { walkSchema } from '../schema/walk.ts';
import { searchHiddenField } from '../search/fields.ts';
import { resolveWidgets, type FormChoice, type WidgetDefinition } from '../widgets/resolve.ts';
import { manifestHash } from './hash.ts';
import type {
  IconNode,
  CollectionManifest,
  CollectionPresentation,
  CollectionSource,
  FormManifest,
  Manifest,
  SchedulePresentation,
} from './types.ts';

/**
 * Draws an icon by its Lucide name, as lucide.dev lists it ("calendar-days"),
 * or returns undefined for a name the icon set doesn't have.
 */
export type IconSet = (name: string) => IconNode | undefined;

/**
 * How a collection's entries are loaded, as Vesper's config loader observed
 * it. `defaults` is what's known of a framework's own loader (where each
 * entry's page is, which fields are secondary), for a site whose
 * vesper.config.ts doesn't say.
 */
export type LoaderInfo =
  | {
      kind: 'glob';
      base: string;
      pattern: string | string[];
      customId: boolean;
      defaults?: Pick<CollectionConfig, 'url' | 'placement'>;
      /** The framework draws `:::note` boxes in these entries' bodies. */
      asides?: boolean;
    }
  | { kind: 'file'; path: string; customParser: boolean }
  | { kind: 'other'; name?: string };

export type CollectionInput = {
  name: string;
  loader: LoaderInfo;
  /** The collection's Zod schema, already called with Vesper's `image()` if it was a function. */
  schema: unknown;
  /** Set when the config couldn't be evaluated for this collection. */
  error?: string;
};

/** A collection's scheduling (spec §6.17): on with its field names, or `true` for the defaults. */
export type ScheduleConfig = {
  unpublish?: boolean;
  publishAt?: string;
  unpublishAt?: string;
  unpublishRedirect?: string;
};

/** When an entry next happens, or last did: what a `listDate` function returns. */
export type ListDate = {
  /** The calendar date, "2027-01-05". */
  date: string;
  /** The time that day, "18:00", when it has one. */
  time?: string;
  /** A few words more, such as "Every Tuesday". */
  note?: string;
};

/**
 * Works out an entry's next date from one field's value, as it's stored: the
 * first on or after `today` ("2026-12-29", in the site's zone), or its last
 * one when they've all passed. Nothing for a value with no date. It runs in
 * the studio, in the browser.
 */
export type ListDateFunction = (
  // The site knows its own field's shape; Vesper hands over whatever the file holds.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any,
  context: { today: string },
) => ListDate | null | undefined;

/** The presentation part of `vesper.config.ts` for one collection. Never field definitions (D2). */
export type CollectionConfig = {
  label?: string;
  singleton?: boolean;
  tree?: boolean;
  /**
   * A pattern, or a function of the entry that returns its site path, or
   * nothing (`undefined` or `null`) for an entry with no page.
   */
  url?: string | ((entry: UrlEntry) => string | null | undefined);
  listFields?: string[];
  /**
   * How the studio first sorts the entry list: by `title` or one of
   * `listFields`, ascending (A to Z, oldest or soonest first) or descending.
   * Without it, the first date among `listFields` sorts newest first.
   */
  listSort?: { field: string; direction?: 'ascending' | 'descending' };
  /**
   * When each entry happens, for events and the like: a top-level date field,
   * or a field and a function that works its next date out (`ListDateFunction`).
   * The entry list shows the date, and opens on what's upcoming, soonest
   * first, with the past a choice away.
   */
  listDate?: string | { field: string; next: ListDateFunction };
  /** What the studio calls one entry, where `label` is the whole collection: "Person" for "People". */
  singular?: string;
  /**
   * A heading to list this collection under in the studio, such as "Event
   * lists", for what's edited now and then. Collections without one come
   * first, and only they have an "add" button on the start page. `main`
   * lists a singleton there too, instead of under Settings.
   */
  group?: string;
  newEntryPath?: string;
  schedule?: boolean | ScheduleConfig;
  search?: boolean;
  /**
   * Editor tab per top-level field key, overriding `.meta({ placement })`:
   * `main` (Content), `details`, or a tab from `tabs`.
   */
  placement?: Record<string, string>;
  /** Editor tabs beside Content and Details, by id with their labels, in order: `{ seo: 'SEO' }`. */
  tabs?: Record<string, string>;
  /** For tree collections: the deepest a page may be (spec §6.15.4). No default. */
  maxDepth?: number;
  /** The level the body's top headings should have (spec §6.18). 2 by default. */
  headingStart?: number;
  /** A Lucide icon name, in kebab case as lucide.dev lists them ("newspaper"). */
  icon?: string;
  /**
   * For flat collections: the top-level number field that puts entries in
   * order, lowest first. The studio lists them that way and writes the
   * numbers when an editor drags an entry to a new place.
   */
  orderBy?: string;
};

export type ManifestInput = {
  site: {
    srcDir: string;
    contentConfig?: string;
    /** Astro's URL settings, when the manifest is built inside Astro. */
    urls?: Partial<Omit<UrlSettings, 'timeZone'>>;
    /** Where forms made in the studio are kept, relative to the site root. */
    formsFolder?: string;
  };
  collections: CollectionInput[];
  config?: {
    collections?: Record<string, CollectionConfig>;
    widgets?: Record<string, WidgetDefinition>;
    timeZone?: string;
    /** How often the scheduled rebuild runs, in minutes (spec §6.17). */
    rebuildEvery?: number;
    /** Native redirect rules (spec §6.15.5). */
    redirects?: { native?: NativeTarget[] };
    /** UI hints for Markdoc tags (spec §6.5.1). */
    markdoc?: { tags?: Record<string, MarkdocTagHint> };
    /** Declared MDX components (spec §6.5.2). */
    mdx?: { components?: Record<string, MdxComponentConfig> };
    /** Aspect ratios and the upload size limit (spec §6.6.3, §6.6.6). */
    images?: { ratios?: Record<string, number>; maxUploadEdge?: number };
    /** Accessibility settings (spec §6.18): the publish gate and the declared backgrounds. */
    a11y?: { blockPublishOn?: string[]; backgrounds?: Record<string, string> };
    /** The site's name in every page's title. */
    seo?: SeoSettings;
  };
  /**
   * The site's Markdoc config, merged the way @astrojs/markdoc merges it, and
   * the integration's parse options. Absent when the site doesn't use Markdoc.
   */
  markdoc?: {
    config: MarkdocConfigLike;
    options: { allowHTML?: boolean; ignoreIndentation?: boolean };
  };
  /** The forms in the site's code (forms.config.ts). */
  forms?: { name: string; schema: unknown; options?: Record<string, unknown> }[];
  /** The forms made in the studio: each file's parsed values, or why it couldn't be read. */
  formFiles?: { name: string; path: string; value?: DataValue; problem?: string }[];
  /**
   * The site's icon set, which draws the icons the site names: a lookup, or
   * the drawings by name. Whoever loaded the config supplies it from the
   * site's own `lucide` (core imports no icon set). Without one, nothing has
   * a drawing, and the manifest warns where one was wanted.
   */
  icons?: IconSet | Readonly<Record<string, IconNode>>;
  /** Problems found while loading the site's configs. */
  diagnostics?: Diagnostic[];
  generator?: { name: string; version: string };
};

/** Builds the manifest from a site's evaluated configs. Never throws for content problems; it reports them. */
export async function buildManifest(input: ManifestInput): Promise<Manifest> {
  const diagnostics: Diagnostic[] = [...(input.diagnostics ?? [])];
  const widgets = input.config?.widgets ?? {};
  const configured = input.config?.collections ?? {};

  for (const name of Object.keys(configured)) {
    if (!input.collections.some((c) => c.name === name)) {
      diagnostics.push({
        level: 'warning',
        code: 'unknown-collection',
        message: `vesper.config.ts configures "${name}", but content.config.ts has no collection by that name.`,
        collection: name,
      });
    }
  }

  const formsFolder = formsFolderOf(input);
  const fileForms = formsFolder === undefined ? [] : formsFromFiles(input, diagnostics);
  // What a field that chooses a form offers (`fields.form()`).
  const formChoices = [
    ...(input.forms ?? []).map((form) => ({
      name: form.name,
      fields: null,
      options: form.options ?? {},
    })),
    ...fileForms,
  ].map((form) => ({ value: form.name, label: formTitle(form) }));
  const icons = iconSetOf(input.icons);
  if (!icons && Object.values(configured).some((c) => typeof c.icon === 'string')) {
    diagnostics.push({
      level: 'warning',
      code: 'vesper-config',
      message:
        'Collection icons need the lucide package: run "npm install lucide". Until then each collection shows its default icon.',
    });
  }
  const collections = input.collections.map((collection) =>
    buildCollection(
      collection,
      configured[collection.name] ?? {},
      widgets,
      diagnostics,
      icons,
      formChoices,
    ),
  );

  const forms: FormManifest[] = (input.forms ?? []).map((form) => {
    const walk = walkSchema(form.schema, { collection: `form:${form.name}` });
    diagnostics.push(...walk.diagnostics);
    return {
      name: form.name,
      fields: walk.fields
        ? resolveWidgets(walk.fields, diagnostics, {
            custom: widgets,
            collection: `form:${form.name}`,
            form: true,
          })
        : null,
      options: plainData(form.options ?? {}),
    };
  });
  for (const [i, form] of forms.entries())
    diagnostics.push(...formDiagnostics(form, input.forms?.[i]?.schema));
  for (const form of fileForms) diagnostics.push(...formDiagnostics(form, undefined));
  forms.push(...fileForms);

  const images = imagesOf(input.config?.images);
  diagnostics.push(...ratioDiagnostics(collections, images.ratios));
  const a11y = a11yOf(input.config?.a11y);
  const seo = seoOf(input.config?.seo);
  diagnostics.push(...contrastDiagnostics(collections, a11y));
  diagnostics.push(...placeLinkText(collections));

  const markdoc = input.markdoc ? markdocOf(input, widgets, diagnostics, formChoices) : undefined;
  const mdx = mdxOf(input.config?.mdx?.components, widgets, diagnostics, formChoices);
  const offered = fieldIcons(
    [
      ...collections.map((c) => ({ owner: c.name, fields: c.fields ?? [] })),
      ...forms.map((f) => ({ owner: `form:${f.name}`, fields: f.fields ?? [] })),
      ...(markdoc?.tags ?? []).map((t) => ({ owner: `markdoc:${t.name}`, fields: t.fields })),
      ...(mdx?.components ?? []).map((c) => ({ owner: `mdx:${c.name}`, fields: c.fields ?? [] })),
    ],
    icons,
    diagnostics,
  );

  const content = {
    manifestVersion: 1 as const,
    site: {
      srcDir: input.site.srcDir,
      ...(input.site.contentConfig ? { contentConfig: input.site.contentConfig } : {}),
      ...(input.config?.timeZone ? { timeZone: input.config.timeZone } : {}),
      ...(input.config?.rebuildEvery !== undefined
        ? { rebuildEvery: input.config.rebuildEvery }
        : {}),
      ...(input.site.urls ? { urls: urlSettingsOf(input.site.urls, input.config?.timeZone) } : {}),
      ...(input.config?.redirects?.native?.length
        ? { redirects: { native: [...input.config.redirects.native] } }
        : {}),
      images,
      ...(a11y ? { a11y } : {}),
      ...(seo ? { seo } : {}),
      ...(formsFolder !== undefined ? { formsFolder, formFeatures: [...FORM_FEATURES] } : {}),
    },
    collections,
    forms,
    ...(markdoc ? { markdoc } : {}),
    ...(mdx ? { mdx } : {}),
    ...(offered.size > 0 ? { icons: Object.fromEntries(offered) } : {}),
    diagnostics,
  };
  return {
    ...content,
    generator: input.generator ?? { name: '@vespercms/core', version: '0.0.0' },
    hash: await manifestHash(content),
  };
}

/** The folder forms are kept in, unless one of the site's collections already reads it. */
function formsFolderOf(input: ManifestInput): string | undefined {
  const folder = input.site.formsFolder;
  if (folder === undefined) return undefined;
  const owned = input.collections.some(({ loader }) => {
    if (loader.kind === 'file') return loader.path.startsWith(`${folder}/`);
    if (loader.kind !== 'glob') return false;
    const base = loader.base.replace(/\/+$/, '');
    if (base === folder || base.startsWith(`${folder}/`)) return true;
    const inside = base === '.' || base === '' ? folder : folder.slice(base.length + 1);
    return (
      (base === '.' || base === '' || folder.startsWith(`${base}/`)) &&
      globMatcher(loader.pattern)(`${inside}/form.yaml`)
    );
  });
  return owned ? undefined : folder;
}

/** The forms made in the studio, less the ones the site couldn't be built with, which are said. */
function formsFromFiles(input: ManifestInput, diagnostics: Diagnostic[]): FormManifest[] {
  const inCode = new Set((input.forms ?? []).map((form) => form.name));
  return (input.formFiles ?? []).flatMap(({ name, path, value, problem }) => {
    const say = (message: string) => {
      diagnostics.push({
        level: 'error',
        code: 'form-file',
        message: `${path}: ${message}`,
        collection: `form:${name}`,
      });
    };
    if (problem !== undefined) {
      say(problem);
      return [];
    }
    if (inCode.has(name)) {
      say(
        `forms.config.ts already has a form called "${name}", so this file is left out. Rename one of them.`,
      );
      return [];
    }
    const file = readFormFile(value);
    const shape = formShapeIssues(value);
    const issues = shape.length > 0 ? shape : formFileIssues(file);
    for (const issue of issues)
      say(`${issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''}${issue.message}`);
    return issues.length > 0 ? [] : [formOfFile(name, file)];
  });
}

function markdocOf(
  input: ManifestInput,
  widgets: Record<string, WidgetDefinition>,
  diagnostics: Diagnostic[],
  forms: readonly FormChoice[],
): MarkdocManifest {
  const { config, options } = input.markdoc ?? { config: {}, options: {} };
  return extractMarkdocSchema(config, {
    options,
    ...(input.config?.markdoc?.tags ? { hints: input.config.markdoc.tags } : {}),
    diagnostics,
    fields: (tag, hint) =>
      resolveWidgets(markdocFields(tag, hint), diagnostics, {
        custom: widgets,
        collection: `markdoc:${tag.name}`,
        forms,
      }),
    forms: forms.map((form) => form.value),
  });
}

/** Declared MDX components, with field models from their Zod props schemas. */
function mdxOf(
  components: Record<string, MdxComponentConfig> | undefined,
  widgets: Record<string, WidgetDefinition>,
  diagnostics: Diagnostic[],
  forms: readonly FormChoice[],
): MdxManifest | undefined {
  if (!components) return undefined;
  return {
    components: Object.entries(components).map(([name, component]) => {
      let fields: MdxManifest['components'][number]['fields'] = [];
      if (component.props !== undefined) {
        const walk = walkSchema(component.props, { collection: `mdx:${name}` });
        diagnostics.push(...walk.diagnostics);
        fields = walk.fields
          ? resolveWidgets(walk.fields, diagnostics, {
              custom: widgets,
              collection: `mdx:${name}`,
              forms,
            })
          : null;
      }
      return {
        name,
        // Component names are already written for people ("YouTube"); humanizing would mangle them.
        label: component.label ?? name,
        ...(component.description ? { description: component.description } : {}),
        ...placeInMenu(component),
        ...(component.summary ? { summary: component.summary } : {}),
        ...(component.preview !== undefined ? { preview: component.preview } : {}),
        children: component.children === true,
        inline: component.inline === true,
        fields,
      };
    }),
  };
}

/**
 * The site's aspect ratios (with the built-in `og`) and upload limit. Values
 * vesper.config.ts gets wrong are left out here; loading the config reports them.
 */
function imagesOf(
  config: { ratios?: Record<string, number>; maxUploadEdge?: number } | undefined,
): { ratios: Record<string, number>; maxUploadEdge?: number } {
  const declared = Object.fromEntries(
    Object.entries(config?.ratios ?? {}).filter(
      ([name, ratio]) => RATIO_NAME.test(name) && isRatio(ratio),
    ),
  );
  const edge = config?.maxUploadEdge;
  return {
    ratios: siteRatios(declared),
    ...(typeof edge === 'number' && Number.isInteger(edge) && edge > 0
      ? { maxUploadEdge: edge }
      : {}),
  };
}

/** Image fields that list a ratio the site doesn't declare (spec §6.6.3): their previews would be missing. */
function ratioDiagnostics(
  collections: CollectionManifest[],
  ratios: Record<string, number>,
): Diagnostic[] {
  const found: Diagnostic[] = [];
  const visit = (collection: string, fields: readonly FieldModel[]) => {
    for (const field of fields) {
      const listed = field.widget === 'image' ? field.widgetOptions?.ratios : undefined;
      if (Array.isArray(listed)) {
        for (const name of listed as unknown[]) {
          if (typeof name === 'string' && name in ratios) continue;
          found.push({
            level: 'warning',
            code: 'unknown-ratio',
            message: `${field.path.join('.')} lists the ratio ${JSON.stringify(name)}, which vesper.config.ts doesn't declare. Declared: ${Object.keys(ratios).join(', ')}.`,
            collection,
            path: field.path.map(String),
          });
        }
      }
      visit(collection, fieldChildren(field));
    }
  };
  for (const collection of collections) visit(collection.name, collection.fields ?? []);
  return found;
}

/**
 * The site's accessibility settings (spec §6.18). Unknown rule IDs and colours
 * that aren't hex are left out here; loading the config reports them.
 */
function a11yOf(
  config: { blockPublishOn?: string[]; backgrounds?: Record<string, string> } | undefined,
): A11ySettings | undefined {
  const blockPublishOn = [...new Set((config?.blockPublishOn ?? []).filter(isA11yRuleId))];
  const backgrounds = Object.entries(config?.backgrounds ?? {})
    .filter(([, color]) => typeof color === 'string' && parseHexColor(color) !== null)
    .map(([name, color]) => ({ name, color }));
  if (blockPublishOn.length === 0 && backgrounds.length === 0) return undefined;
  return {
    ...(blockPublishOn.length > 0 ? { blockPublishOn } : {}),
    ...(backgrounds.length > 0 ? { backgrounds } : {}),
  };
}

/** Colour fields that ask for a contrast check on a site with no declared backgrounds: nothing to check against. */
function contrastDiagnostics(
  collections: CollectionManifest[],
  a11y: A11ySettings | undefined,
): Diagnostic[] {
  if (a11y?.backgrounds?.length) return [];
  const found: Diagnostic[] = [];
  const visit = (collection: string, fields: readonly FieldModel[]) => {
    for (const field of fields) {
      if (field.widget === 'color' && isContrastUse(field.widgetOptions?.contrast)) {
        found.push({
          level: 'warning',
          code: 'contrast-no-backgrounds',
          message: `${field.path.join('.')} asks for a contrast check, but vesper.config.ts declares no a11y.backgrounds to check it against.`,
          collection,
          path: field.path.map(String),
        });
      }
      visit(collection, fieldChildren(field));
    }
  };
  for (const collection of collections) visit(collection.name, collection.fields ?? []);
  return found;
}

/**
 * Tells each collection which of its fields the links to it show, and warns
 * about links that lead nowhere or can't be written.
 */
function placeLinkText(collections: CollectionManifest[]): Diagnostic[] {
  const found: Diagnostic[] = [];
  for (const collection of collections) {
    for (const field of markdownFields(collection.fields ?? [])) {
      const links = field.widgetOptions?.links;
      if (links === undefined) continue;
      const warn = (message: string) => {
        found.push({
          level: 'warning',
          code: 'unknown-link',
          message: `${field.path.join('.')} ${message}`,
          collection: collection.name,
          path: field.path.map(String),
        });
      };
      for (const link of (Array.isArray(links) ? links : [links]) as (InlineLink | null)[]) {
        if (typeof link?.collection !== 'string' || typeof link.saveAs !== 'string') {
          warn('has a link without a collection and a saveAs, so it isn’t offered.');
          continue;
        }
        const problem = linkFormatProblem(link.saveAs);
        if (problem !== null) {
          warn(`can't write links as ${JSON.stringify(link.saveAs)}: ${problem}.`);
          continue;
        }
        const target = collections.find((c) => c.name === link.collection);
        if (!target) {
          warn(
            `links to ${JSON.stringify(link.collection)}, but content.config.ts has no collection by that name.`,
          );
          continue;
        }
        const { text } = link;
        if (text === undefined) continue;
        if (!target.fields?.some((f) => f.path.length === 1 && f.path[0] === text)) {
          warn(
            `shows ${JSON.stringify(text)} for its links, but ${link.collection} has no such field.`,
          );
          continue;
        }
        const shown = target.presentation.linkText ?? [];
        if (!shown.includes(text)) target.presentation.linkText = [...shown, text];
      }
    }
  }
  return found;
}

function markdownFields(fields: readonly FieldModel[]): FieldModel[] {
  return fields.flatMap((field) => [
    ...(field.widget === 'markdown' ? [field] : []),
    ...markdownFields(fieldChildren(field)),
  ]);
}

/**
 * The drawings of the icons icon fields offer (`fields.icon`), by name, for
 * the manifest's `icons`: only those names, so the studio shows each beside
 * its name without carrying an icon set. A name the set lacks is still
 * offered, by name alone, and its field warns.
 */
function fieldIcons(
  owners: { owner: string; fields: readonly FieldModel[] }[],
  icons: IconSet | null,
  diagnostics: Diagnostic[],
): Map<string, IconNode> {
  // A Map, so a name such as "__proto__" stays a name.
  const drawn = new Map<string, IconNode>();
  const iconFields = (fields: readonly FieldModel[]): FieldModel[] =>
    fields.flatMap((field) => [
      ...(field.widget === 'icon' ? [field] : []),
      ...iconFields(fieldChildren(field)),
    ]);
  const found = owners.flatMap(({ owner, fields }) =>
    iconFields(fields).map((field) => ({ owner, field })),
  );
  if (found.length === 0) return drawn;
  if (!icons) {
    diagnostics.push({
      level: 'warning',
      code: 'icons-unavailable',
      message:
        'Icon fields need the lucide package: run "npm install lucide". Until then the studio lists their icons by name, without pictures.',
    });
    return drawn;
  }
  for (const { owner, field } of found) {
    const missing: string[] = [];
    for (const { value } of field.constraints?.options ?? []) {
      if (drawn.has(value)) continue;
      const node = icons(value);
      if (node) drawn.set(value, copyIcon(node));
      else missing.push(value);
    }
    if (missing.length === 0) continue;
    const names = listed(missing.map((name) => `"${name}"`));
    diagnostics.push({
      level: 'warning',
      code: 'unknown-icon',
      message:
        missing.length === 1
          ? `${field.path.join('.')} offers ${names}, which isn't a Lucide icon name, so the studio lists it by name, without a picture. Names are as lucide.dev/icons lists them, such as "newspaper".`
          : `${field.path.join('.')} offers ${names}, which aren't Lucide icon names, so the studio lists them by name, without pictures. Names are as lucide.dev/icons lists them, such as "newspaper".`,
      collection: owner,
      path: field.path.map(String),
    });
  }
  return drawn;
}

/** "a", "a and b", "a, b and c". */
function listed(items: string[]): string {
  return items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;
}

function buildCollection(
  input: CollectionInput,
  configured: CollectionConfig,
  widgets: Record<string, WidgetDefinition>,
  diagnostics: Diagnostic[],
  icons: IconSet | null,
  forms: readonly FormChoice[],
): CollectionManifest {
  const defaults = input.loader.kind === 'glob' ? (input.loader.defaults ?? {}) : {};
  const config: CollectionConfig =
    configured.url === undefined && defaults.url !== undefined
      ? { ...configured, url: defaults.url }
      : configured;
  const source = sourceOf(input.loader);
  const formats =
    source.loader === 'glob' ? source.formats : source.loader === 'file' ? [source.format] : [];
  let readOnlyReason: CollectionManifest['readOnlyReason'];
  if (input.error) readOnlyReason = 'config-error';
  else if (source.loader === 'other') readOnlyReason = 'custom-loader';
  else if (
    source.loader === 'file' &&
    (source.customParser || source.format === 'toml' || source.format === 'unknown')
  ) {
    readOnlyReason = 'unsupported-format';
  } else if (source.loader === 'glob' && formats.length > 0 && formats.every((f) => f === 'toml')) {
    readOnlyReason = 'unsupported-format';
  }

  if (input.error) {
    diagnostics.push({
      level: 'error',
      code: 'config-error',
      message: input.error,
      collection: input.name,
    });
  } else if (source.loader === 'other') {
    diagnostics.push({
      level: 'info',
      code: 'custom-loader',
      message: `"${input.name}" uses a custom loader${source.name ? ` (${source.name})` : ''}. Only collections using glob() or file() can be edited, so it is listed read-only.`,
      collection: input.name,
    });
  }

  let fields: CollectionManifest['fields'] = null;
  let extraKeys: CollectionManifest['extraKeys'];
  if (input.schema !== undefined && input.schema !== null && !input.error) {
    const walk = walkSchema(input.schema, { collection: input.name });
    diagnostics.push(...walk.diagnostics);
    fields = walk.fields
      ? withPlacement(
          resolveWidgets(walk.fields, diagnostics, {
            custom: widgets,
            collection: input.name,
            forms,
          }),
          config,
          diagnostics,
          input.name,
          defaults.placement,
        )
      : null;
    extraKeys = walk.extraKeys;
  }

  diagnostics.push(...urlDiagnostics(input.name, source, config));
  const presentation = presentationOf(config, icons);
  // A field on the SEO tab brings the tab with it; a site that declares its own names and places it.
  if (
    fields?.some((field) => field.placement === SEO_TAB.id) &&
    !presentation.tabs?.some((tab) => tab.id === SEO_TAB.id)
  )
    presentation.tabs = [...(presentation.tabs ?? []), { ...SEO_TAB }];
  if (icons && typeof config.icon === 'string' && !presentation.icon) {
    diagnostics.push({
      level: 'warning',
      code: 'vesper-config',
      message: `collections.${input.name}.icon: "${config.icon}" isn't a Lucide icon name, so the collection shows its default icon. Names are as lucide.dev/icons lists them, such as "newspaper".`,
      collection: input.name,
    });
  }
  diagnostics.push(...scheduleDiagnostics(input.name, presentation.schedule, fields));
  const order = orderOf(input.name, config, presentation, fields);
  diagnostics.push(...order.diagnostics);
  if (order.field) presentation.orderBy = order.field;
  const sort = listSortOf(input.name, config, presentation, fields);
  diagnostics.push(...sort.diagnostics);
  if (sort.listSort) presentation.listSort = sort.listSort;
  const dated = listDateOf(input.name, config, presentation, fields);
  diagnostics.push(...dated.diagnostics);
  if (dated.listDate) presentation.listDate = dated.listDate;
  // A page that isn't searched, or an entry with no page, has nothing to hide.
  const searchHidden =
    presentation.url !== undefined && presentation.search !== false
      ? searchHiddenField(fields)
      : undefined;
  if (searchHidden) presentation.searchHidden = searchHidden;

  return {
    name: input.name,
    label: config.label ?? humanize(input.name),
    editable: readOnlyReason === undefined,
    ...(readOnlyReason ? { readOnlyReason } : {}),
    source,
    entryKind: source.loader === 'file' ? 'data' : entryKindOf(formats),
    fields,
    ...(extraKeys ? { extraKeys } : {}),
    presentation,
    ...(input.loader.kind === 'glob' && input.loader.asides ? { asides: true } : {}),
  };
}

function urlSettingsOf(
  urls: NonNullable<ManifestInput['site']['urls']>,
  timeZone: string | undefined,
): UrlSettings {
  const base = urls.base ?? DEFAULT_URL_SETTINGS.base;
  return {
    base: `/${base.replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/'),
    trailingSlash: urls.trailingSlash ?? DEFAULT_URL_SETTINGS.trailingSlash,
    buildFormat: urls.buildFormat ?? DEFAULT_URL_SETTINGS.buildFormat,
    ...(urls.site ? { site: urls.site } : {}),
    ...(timeZone ? { timeZone } : {}),
  };
}

/** Problems with a collection's URL and tree settings that Vesper can explain (spec §6.15). */
function urlDiagnostics(
  name: string,
  source: CollectionSource,
  config: CollectionConfig,
): Diagnostic[] {
  const found: Diagnostic[] = [];
  if (config.tree && source.loader !== 'glob') {
    found.push({
      level: 'warning',
      code: 'tree-not-glob',
      message: `"${name}" sets tree: true, but only collections loaded with glob() can be shown as a tree of folders.`,
      collection: name,
    });
  }
  // Order files sit among pages; a collection of data files has none to pick up.
  if (source.loader === 'glob' && (config.tree || entryKindOf(source.formats) === 'content')) {
    const matches = globMatcher(source.pattern);
    if (matches('_order.yaml') || matches('section/_order.yaml')) {
      found.push({
        level: 'warning',
        code: 'order-file-matched',
        message: `"${name}"'s glob pattern also picks up _order.yaml files, which hold page order, not entries. Use a pattern that skips files starting with _, such as '**/[^_]*.md'.`,
        collection: name,
      });
    }
  }
  return found;
}

/** The site's title settings, without what's empty or isn't text. */
function seoOf(seo: SeoSettings | undefined): SeoSettings | undefined {
  if (typeof seo?.siteName !== 'string' || !seo.siteName.trim()) return undefined;
  return {
    siteName: seo.siteName.trim(),
    ...(typeof seo.separator === 'string' && seo.separator ? { separator: seo.separator } : {}),
  };
}

/** The tab `fields.seo()` goes on, which a collection gets without declaring it. */
const SEO_TAB = { id: 'seo', label: 'SEO' };

/** The tab ids a collection's fields may name: Content, Details, SEO and the ones vesper.config.ts declares. */
function tabIds(config: CollectionConfig): Set<string> {
  return new Set(['main', 'details', SEO_TAB.id, ...Object.keys(config.tabs ?? {})]);
}

/**
 * Each top-level field's tab: vesper.config.ts's `placement` over the
 * schema's `.meta({ placement })`, over what's known of the loader. A tab
 * nobody declared is left out, with a warning, and the field stays on
 * Content.
 */
function withPlacement(
  fields: FieldModel[],
  config: CollectionConfig,
  diagnostics: Diagnostic[],
  collection: string,
  otherwise: Record<string, string> = {},
): FieldModel[] {
  const known = tabIds(config);
  return fields.map((field) => {
    const key = field.path[0] ?? '';
    const where = config.placement?.[key] ?? field.placement ?? otherwise[key];
    if (where === undefined) return field;
    if (known.has(where)) return { ...field, placement: where };
    diagnostics.push({
      level: 'warning',
      code: 'unknown-tab',
      message: `"${key}" in ${collection} is placed on a tab called "${where}", which vesper.config.ts doesn't declare in collections.${collection}.tabs. It stays on Content.`,
      collection,
    });
    const { placement: _dropped, ...rest } = field;
    return rest;
  });
}

function sourceOf(loader: LoaderInfo): CollectionSource {
  if (loader.kind === 'glob') {
    return {
      loader: 'glob',
      base: toPosix(loader.base),
      pattern: loader.pattern,
      generateId: loader.customId ? 'custom' : 'default',
      formats: patternExtensions(loader.pattern),
    };
  }
  if (loader.kind === 'file') {
    return {
      loader: 'file',
      path: toPosix(loader.path),
      format: dataFormatOf(loader.path) ?? 'unknown',
      customParser: loader.customParser,
    };
  }
  return loader.name ? { loader: 'other', name: loader.name } : { loader: 'other' };
}

function presentationOf(config: CollectionConfig, icons: IconSet | null): CollectionPresentation {
  const presentation: CollectionPresentation = {};
  if (config.singleton !== undefined) presentation.singleton = config.singleton;
  if (config.tree !== undefined) presentation.tree = config.tree;
  if (typeof config.url === 'string') presentation.url = config.url;
  else if (typeof config.url === 'function') presentation.url = { kind: 'function' };
  if (config.listFields) presentation.listFields = [...config.listFields];
  if (typeof config.singular === 'string' && config.singular.trim() !== '')
    presentation.singular = config.singular.trim();
  if (typeof config.group === 'string' && config.group.trim() !== '')
    presentation.group = config.group.trim();
  if (config.newEntryPath !== undefined) presentation.newEntryPath = config.newEntryPath;
  if (config.schedule) presentation.schedule = scheduleOf(config.schedule);
  if (config.search !== undefined) presentation.search = config.search;
  if (config.maxDepth !== undefined) presentation.maxDepth = config.maxDepth;
  const tabs = Object.entries(config.tabs ?? {}).filter(
    ([id, label]) => id !== 'main' && id !== 'details' && typeof label === 'string' && label !== '',
  );
  if (tabs.length > 0) presentation.tabs = tabs.map(([id, label]) => ({ id, label }));
  const start = config.headingStart;
  if (typeof start === 'number' && Number.isInteger(start) && start >= 1 && start <= 6)
    presentation.headingStart = start;
  const node = typeof config.icon === 'string' && config.icon ? icons?.(config.icon) : undefined;
  if (config.icon && node) presentation.icon = { name: config.icon, node: copyIcon(node) };
  return presentation;
}

/** The icon set as a lookup; null when there's none. */
function iconSetOf(icons: ManifestInput['icons']): IconSet | null {
  if (icons === undefined) return null;
  if (typeof icons === 'function') return icons;
  // Own keys only: a name such as "constructor" mustn't reach Object.prototype.
  return (name) => (Object.hasOwn(icons, name) ? icons[name] : undefined);
}

/** A drawing of the manifest's own, so nothing the icon set holds is shared with it. */
function copyIcon(node: IconNode): IconNode {
  return node.map(([tag, attributes]) => [tag, { ...attributes }]);
}

function scheduleOf(schedule: true | ScheduleConfig): SchedulePresentation {
  const options = schedule === true ? {} : schedule;
  return {
    unpublish: options.unpublish ?? true,
    publishAt: options.publishAt ?? 'publishAt',
    unpublishAt: options.unpublishAt ?? 'unpublishAt',
    unpublishRedirect: options.unpublishRedirect ?? 'unpublishRedirect',
  };
}

/**
 * A scheduled collection whose schema lacks a time field it names (spec
 * §6.17). Astro drops values the schema doesn't list before the site sees
 * them, so the build could never read that time. One warning, with the line
 * to add.
 */
function scheduleDiagnostics(
  collection: string,
  schedule: SchedulePresentation | undefined,
  fields: FieldModel[] | null,
): Diagnostic[] {
  if (!schedule || fields === null) return [];
  const keys = new Set(fields.map((field) => String(field.path[0])));
  const missing = [
    schedule.publishAt,
    ...(schedule.unpublish ? [schedule.unpublishAt] : []),
  ].filter((key) => !keys.has(key));
  if (missing.length === 0) return [];
  const lines = missing.map((key) => `\`${key}: fields.datetime().optional(),\``).join(' and ');
  return [
    {
      level: 'warning',
      code: 'schedule-fields-missing',
      message: `This collection is scheduled, but its schema has no ${missing.join(' or ')} field. Astro drops values the schema doesn't list, so the build can't read ${missing.length === 1 ? 'that time' : 'those times'}. Add ${lines} to its schema.`,
      collection,
    },
  ];
}

/**
 * The field `orderBy` names, if the studio can order by it: a top-level
 * number. Anything else would leave the list in one order and the site in
 * another, so it's dropped with a warning that says why.
 */
function orderOf(
  collection: string,
  config: CollectionConfig,
  presentation: CollectionPresentation,
  fields: FieldModel[] | null,
): { field?: string; diagnostics: Diagnostic[] } {
  const key = config.orderBy;
  if (typeof key !== 'string' || key === '') return { diagnostics: [] };
  const warn = (message: string) => ({
    diagnostics: [{ level: 'warning' as const, code: 'order-field', message, collection }],
  });
  if (presentation.tree) {
    return warn(
      `orderBy is for flat collections. A tree's pages are put in order by the _order.yaml in each folder, so "${key}" is ignored.`,
    );
  }
  if (presentation.singleton) return warn(`A singleton has one entry, so orderBy is ignored.`);
  if (fields === null) return { diagnostics: [] };
  const field = fields.find((f) => f.path.length === 1 && f.path[0] === key);
  if (!field) {
    return warn(
      `orderBy names "${key}", which isn't a top-level field in this collection's schema, so entries aren't put in order. Add \`${key}: z.number().optional(),\` to its schema.`,
    );
  }
  if (field.kind !== 'number') {
    return warn(
      `orderBy names "${key}", which isn't a number field, so entries aren't put in order. Make it \`z.number()\`.`,
    );
  }
  return { field: key, diagnostics: [] };
}

/**
 * The list's first sort, if the studio can show it: `title`, or a top-level
 * field among `listFields`, so the column it sorts by is on screen. A set
 * order (`orderBy`) wins, since the list must show the order the site uses.
 */
function listSortOf(
  collection: string,
  config: CollectionConfig,
  presentation: CollectionPresentation,
  fields: FieldModel[] | null,
): { listSort?: NonNullable<CollectionPresentation['listSort']>; diagnostics: Diagnostic[] } {
  const sort = config.listSort;
  if (sort === undefined) return { diagnostics: [] };
  const warn = (message: string) => ({
    diagnostics: [{ level: 'warning' as const, code: 'list-sort', message, collection }],
  });
  // vesper.config.ts isn't type-checked at run time, so the shape may be anything.
  const field = (sort as { field?: unknown } | null)?.field;
  if (typeof field !== 'string' || field === '')
    return warn('listSort needs a field: { field: "date", direction: "ascending" }.');
  const direction = sort.direction === 'descending' ? 'descending' : 'ascending';
  if (presentation.orderBy)
    return warn(
      `listSort is ignored: entries are in the set order orderBy gives ("${presentation.orderBy}").`,
    );
  if (presentation.tree) return warn('listSort is ignored: a tree is shown as an outline.');
  if (field === 'title') return { listSort: { field, direction }, diagnostics: [] };
  const listed = presentation.listFields?.includes(field) === true;
  const exists = fields === null || fields.some((f) => f.path.length === 1 && f.path[0] === field);
  if (!listed || !exists)
    return warn(
      `listSort names "${field}", which isn't one of this collection's listFields, so the list keeps its usual order. Add it to listFields, or sort by "title".`,
    );
  return { listSort: { field, direction }, diagnostics: [] };
}

/**
 * The field that dates a list's entries, if the studio can read it: a
 * top-level date, or any top-level field with a function to read it by.
 */
function listDateOf(
  collection: string,
  config: CollectionConfig,
  presentation: CollectionPresentation,
  fields: FieldModel[] | null,
): { listDate?: NonNullable<CollectionPresentation['listDate']>; diagnostics: Diagnostic[] } {
  const setting = config.listDate as unknown;
  if (setting === undefined) return { diagnostics: [] };
  const warn = (message: string) => ({
    diagnostics: [{ level: 'warning' as const, code: 'list-date', message, collection }],
  });
  const { field: named, next } =
    typeof setting === 'object' && setting !== null
      ? (setting as { field?: unknown; next?: unknown })
      : { field: setting, next: undefined };
  const computed = typeof next === 'function';
  if (typeof named !== 'string' || named === '' || (typeof setting === 'object' && !computed))
    return warn(
      'listDate names a date field, "startsAt", or a field and a function: { field: "schedule", next: (schedule, { today }) => ({ date: "2027-01-05" }) }.',
    );
  if (presentation.tree) return warn('listDate is ignored: a tree is shown as an outline.');
  if (presentation.orderBy)
    return warn(
      `listDate is ignored: entries are in the set order orderBy gives ("${presentation.orderBy}").`,
    );
  const field = fields?.find((f) => f.path.length === 1 && f.path[0] === named);
  if (fields !== null && !field)
    return warn(
      `listDate names "${named}", which isn't a top-level field in this collection's schema, so the list shows no dates.`,
    );
  if (field && !computed && field.kind !== 'date')
    return warn(
      `listDate names "${named}", which isn't a date. Give a function that reads one out of it: { field: "${named}", next: (value, { today }) => ({ date: "2027-01-05" }) }.`,
    );
  return { listDate: { field: named, ...(computed ? { computed } : {}) }, diagnostics: [] };
}

const toPosix = (path: string) => path.replaceAll('\\', '/').replace(/^\.\//, '');

/** Keeps only plain data (drops functions and class instances) so options can go into JSON. */
function plainData(value: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(
    JSON.stringify(value, (_key, v: unknown) => (typeof v === 'function' ? undefined : v)),
  ) as Record<string, unknown>;
}
