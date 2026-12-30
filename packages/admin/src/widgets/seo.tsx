import {
  SEARCH_DESCRIPTION_LENGTH,
  SEARCH_TITLE_LENGTH,
  firstText,
  isPlainObject,
  pageTitle,
  shorten,
  type DataValue,
} from '@vespercms/core';
import { cx } from '@vespercms/ui';
import { useStudio } from '../app/context.tsx';
import { pageAddress, pageUrl, useFunctionUrl } from '../app/page-url.ts';
import { arrangeFields } from '../editor/arrange.ts';
import { useEditor, useEntryValues } from '../editor/context.tsx';
import { keyOf, type ValuePath } from '../editor/values.ts';
import type { WidgetProps } from '../types.ts';
import { GroupWidget } from './group.tsx';

/*
 * `fields.seo()`: a page's search title, description and share image, under
 * a drawing of the search result they make. Empty ones show the page's own
 * words, as `<Seo>` writes them, so an editor sees what's there already
 * before deciding to say it another way.
 */

/** The fields whose words stand in for an empty description, unless the schema names one. */
const SUMMARIES = ['summary', 'description', 'excerpt'];

export function SeoWidget(props: WidgetProps<DataValue> & { path: ValuePath }) {
  return (
    <div className="flex flex-col gap-6">
      <SearchPreview value={props.value} descriptionFrom={props.field.widgetOptions?.description} />
      <GroupWidget {...props} />
    </div>
  );
}

function SearchPreview({ value, descriptionFrom }: { value: DataValue; descriptionFrom: unknown }) {
  const { manifest, siteUrl } = useStudio();
  const { collection, entryId } = useEditor();
  const values = useEntryValues();
  const own = isPlainObject(value) ? value : {};
  const functionUrl = useFunctionUrl(collection, entryId, null);

  const titleField = arrangeFields(collection).title;
  const settings = manifest.site.seo ?? {};
  const title = pageTitle(
    firstText(own.title, titleField ? values[keyOf(titleField)] : undefined),
    settings,
  );
  const summaries = typeof descriptionFrom === 'string' ? [descriptionFrom] : SUMMARIES;
  const words = firstText(own.description, ...summaries.map((key) => values[key]));
  const path =
    entryId === null
      ? null
      : typeof collection.presentation.url === 'string'
        ? pageUrl(collection, entryId, values, manifest)
        : functionUrl;
  // As people read an address: no "https://", and no slash at its end.
  const address = pageAddress(path ?? '/', siteUrl, manifest)
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-small text-content-muted">
        About how it looks in search results
      </figcaption>
      {own.noindex === true ? (
        <p className="rounded-md border border-border p-4 text-body text-content-muted">
          Search engines are asked to leave this page out.
        </p>
      ) : (
        <div className="flex min-w-0 flex-col gap-1 rounded-md border border-border p-4">
          <p className="truncate text-small text-content-muted">{address}</p>
          <p className="text-heading-3 break-words text-accent">
            {title ? shorten(title, SEARCH_TITLE_LENGTH) : 'Untitled'}
          </p>
          <p
            className={cx('text-small break-words', words ? 'text-content' : 'text-content-muted')}
          >
            {words
              ? shorten(words, SEARCH_DESCRIPTION_LENGTH)
              : 'With no description, search engines pick words from the page.'}
          </p>
        </div>
      )}
    </figure>
  );
}
