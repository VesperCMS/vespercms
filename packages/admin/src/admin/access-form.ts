import {
  canNarrow,
  choiceOf,
  describeAccess,
  grantFromChoice,
  tidyAccess,
  type Manifest,
  type PersonAccess,
} from '@vespercms/core';

/*
 * Someone's access as the form holds it: everything ticked so far, kept as
 * the role changes back and forth, and only what the role uses is given.
 */

export type AccessDraft = {
  role: PersonAccess['role'];
  /** The ticked parts, as grant choices. None: the whole site. */
  parts: readonly string[];
  needsApproval: boolean;
  forms: 'none' | 'all' | 'some';
  someForms: readonly string[];
};

export function draftOf(access: PersonAccess): AccessDraft {
  return {
    role: access.role,
    parts: (access.grants ?? []).map(choiceOf),
    // One part that needs approval keeps needing it: a save must never drop it unseen.
    needsApproval: (access.grants ?? []).some((grant) => grant.publish === false),
    forms: access.forms === null ? 'none' : access.forms === 'all' ? 'all' : 'some',
    someForms: access.forms === null || access.forms === 'all' ? [] : access.forms,
  };
}

export function accessOf(draft: AccessDraft): PersonAccess {
  const grants = draft.parts.flatMap((part) => {
    const grant = grantFromChoice(part, draft.needsApproval && draft.role === 'editor');
    return grant ? [grant] : [];
  });
  return tidyAccess({
    role: draft.role,
    grants: grants.length > 0 ? grants : null,
    forms: draft.forms === 'none' ? null : draft.forms === 'all' ? 'all' : [...draft.someForms],
  });
}

/** What's missing before it can be given, or null. */
export function missingOf(draft: AccessDraft): string | null {
  const needsForms = draft.role === 'forms' && accessOf(draft).forms === null;
  const noneChosen =
    draft.role !== 'admin' && draft.forms === 'some' && draft.someForms.length === 0;
  return needsForms || noneChosen ? 'Choose at least one form.' : null;
}

/** Someone's access on one line of the list. */
export function summaryOf(access: PersonAccess, manifest: Manifest): string {
  const words = describeAccess(access, manifest);
  return [
    words.role,
    ...(canNarrow(access.role) ? [words.change.join(', ')] : []),
    ...(access.forms === null
      ? []
      : access.forms === 'all'
        ? ['every form']
        : [`${access.role === 'forms' ? '' : 'forms: '}${words.forms.join(', ')}`]),
  ].join(' · ');
}
