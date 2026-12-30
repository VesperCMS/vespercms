import type { A11yNote, CollectionManifest, DataObject, DataValue } from '@vespercms/core';
import { createContext, useContext } from 'react';
import type { ValuePath } from './values.ts';

/**
 * What every field in the open entry shares. Its values aren't here: they
 * change with every key, and whatever reads this context would be drawn
 * again each time (DECISIONS.md, "A key draws again only the field it's typed in").
 */
export type EditorState = {
  collection: CollectionManifest;
  setValue: (path: ValuePath, value: DataValue) => void;
  /** Validation messages by `pathKey`, from the last save. */
  issues: ReadonlyMap<string, readonly string[]>;
  /** Accessibility notes by `pathKey` of the field they're shown under (spec §6.18). */
  notes?: ReadonlyMap<string, readonly A11yNote[]>;
  /**
   * A control holds text it can't read as a value (`path`), or no longer does
   * (null). It isn't in the entry's values, so the editor counts it as unsaved
   * and refuses to save without it. `control` is the control's own ID.
   */
  unreadable?: (control: string, path: ValuePath | null) => void;
  disabled: boolean;
  /**
   * An earlier version, shown to be read: what the fields that differ hold
   * now, by `pathKey`. Nothing opens or is added from it, and nobody else is
   * said to be in its fields.
   */
  version?: { now: ReadonlyMap<string, DataValue> };
  /** The entry hasn't been saved yet. */
  isNew: boolean;
  /** The entry's file, site-relative; for a new entry, where it will most likely be saved. */
  entryPath: string;
  /** The open entry's ID (`null` until a new entry is saved). */
  entryId: string | null;
  /** Prefix for field ids in a form that isn't the entry's own (a block's settings). */
  idPrefix?: string;
  /** Starts the ids of a form open beside another (linked/place.ts), so the two never share one. */
  formId?: string;
};

export const EditorContext = createContext<EditorState | null>(null);

/** The entry's values. Only what depends on another field's value reads them; a widget has its own. */
export const ValuesContext = createContext<DataObject | null>(null);

export function useEntryValues(): DataObject {
  const values = useContext(ValuesContext);
  if (!values) throw new Error('useEntryValues() must be used inside an entry editor.');
  return values;
}

/** What this form's field ids start with. */
export function idScope(editor: EditorState): string | undefined {
  return editor.idPrefix ?? editor.formId;
}

export function useEditor(): EditorState {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error('useEditor() must be used inside an entry editor.');
  return editor;
}
