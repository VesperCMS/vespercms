import { decodeData, type WidgetContent, type WidgetEntry } from '@vespercms/core';
import { ApiError, type StudioApi } from '../app/api.ts';

/**
 * The site's content for a custom widget, read through the studio's own back
 * end, so a widget sees what the editor sees in the lists and nothing more
 * (wcpl.net's recurrence editor marks the days a branch is closed). It has
 * no way to write: changes go through the field's `onChange` alone.
 */
export function widgetContent(api: Pick<StudioApi, 'listEntries' | 'readEntry'>): WidgetContent {
  const getEntry = async (collection: string, id: string): Promise<WidgetEntry | undefined> => {
    try {
      const doc = await api.readEntry(collection, id);
      // decodeData builds new objects, so a widget that changes what it's
      // handed changes only its own copy.
      return { id: doc.id, collection: doc.collection, data: decodeData(doc.data) };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  };
  return Object.freeze({
    getCollection: async (collection: string) => {
      const list = await api.listEntries(collection);
      const entries = await Promise.all(list.map((entry) => getEntry(collection, entry.id)));
      // An entry deleted between the list and its read is simply gone.
      return entries.filter((entry): entry is WidgetEntry => entry !== undefined);
    },
    getEntry,
  });
}
