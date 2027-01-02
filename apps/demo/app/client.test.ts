import {
  CloudError,
  type CloudClient,
  type CloudStudioSettings,
  type Manifest,
} from '@vespercms/core';
import { describe, expect, it, vi } from 'vitest';
import { DemoClient, SWITCHED_OFF } from './client.ts';
import { Demo, HOME } from './store.ts';

/*
 * Everything the studio can ask the cloud, and whether the demo answers it.
 * When core's client gains a request, the type check fails until it's here:
 * answer it in client.ts, or list it under OFF, so that it's refused in words
 * by someone's choice and never because nobody noticed.
 */

/** The client's own state and its sign-in, which the demo has none of. */
type SignIn = 'settings' | 'signedIn' | 'site' | 'exchangeCode' | 'refresh' | 'signOut';
type Asks = Exclude<keyof CloudClient, SignIn>;

const ACCESS = { role: 'editor', grants: null, forms: null } as const;

/** What only makes sense on a real site, or costs something there. */
const OFF = {
  // Nobody else is here.
  live: (c) => c.live(),
  hold: (c) => c.hold(['d'], '2027-04-01T12:00:00Z'),
  release: (c) => c.release('d'),
  submissionFile: (c) => c.submissionFile('booking', 's_0', 'f'),
  saveFormEmails: (c) =>
    c
      .formEmails('booking')
      .then(({ emails }) => c.saveFormEmails('booking', { emails, version: null })),
  saveFormStorage: (c) =>
    c.formStorage('booking').then((storage) => c.saveFormStorage('booking', storage)),
  pauseForm: (c) => c.pauseForm('booking', true),
  changePerson: (c) => c.changePerson('u_ines', ACCESS),
  removePerson: (c) => c.removePerson('u_ines'),
  invite: (c) => c.invite('someone@example.com', ACCESS),
  withdrawInvite: (c) => c.withdrawInvite('i'),
  confirmStatus: (c) => c.confirmStatus('p'),
  cancelChange: (c) => c.cancelChange('p'),
  saveBranding: (c) => c.saveBranding({} as Parameters<CloudClient['saveBranding']>[0]),
  removeBranding: (c) => c.removeBranding(),
  saveSchedule: (c) => c.saveSchedule({} as Parameters<CloudClient['saveSchedule']>[0]),
  // A made-up site has no version, so there's no update to look at, start or answer.
  updates: (c) => c.updates(),
  startUpdate: (c) => c.startUpdate({ to: '1.0.0' }),
  answerUpdate: (c) => c.answerUpdate({ publish: true }),
  changeAddresses: (c) => c.changeAddresses({} as Parameters<CloudClient['changeAddresses']>[0]),
} satisfies Partial<Record<Asks, (client: DemoClient) => Promise<unknown>>>;

const ANSWERED = {
  tree: (c) => c.tree(),
  blobs: async (c) => c.blobs([(await c.tree()).entries[0]?.version ?? '']),
  history: (c) => c.history(HOME),
  version: async (c) => c.version(HOME, (await c.tree()).commit),
  removed: (c) => c.removed('src/content/pages'),
  drafts: (c) => c.drafts(),
  saveDraft: (c) =>
    c.saveDraft({
      changes: [{ op: 'put', path: HOME, baseVersion: null, bytes: '' }],
      message: 'Update the home page',
    } as unknown as Parameters<CloudClient['saveDraft']>[0]),
  discardDraft: async (c) => c.discardDraft((await c.drafts()).drafts[0]?.id ?? ''),
  rebaseDraft: async (c) => c.rebaseDraft((await c.drafts()).drafts[0]?.id ?? '', []),
  publish: async (c) => c.publish([(await c.drafts()).drafts[0]?.id ?? '']),
  reviews: (c) => c.reviews(),
  requestReview: (c) => c.requestReview({ drafts: [], note: 'Please look' }),
  answerReview: (c) => c.answerReview('r_wine', { action: 'comment', body: 'Yes' }),
  published: (c) => c.published(),
  status: (c) => c.status('none'),
  schedule: (c) => c.schedule(),
  forms: (c) => c.forms(),
  submissions: (c) => c.submissions('booking'),
  submission: (c) => c.submission('booking', 's_0'),
  markSubmissions: (c) => c.markSubmissions('booking', ['s_0'], 'handled'),
  formEmails: (c) => c.formEmails('booking'),
  formStorage: (c) => c.formStorage('booking'),
  deleteSubmissions: (c) => c.deleteSubmissions('booking', ['s_0']),
  exportSubmissions: (c) => c.exportSubmissions('booking'),
  people: (c) => c.people(),
  siteSettings: (c) => c.siteSettings(),
  openPreview: (c) => c.openPreview(),
  preview: (c) => c.preview(),
} satisfies Record<Exclude<Asks, keyof typeof OFF>, (client: DemoClient) => Promise<unknown>>;

/** A site of one page and no collections; people's answers to a form it doesn't have any more. */
async function client(): Promise<DemoClient> {
  vi.stubGlobal('window', { location: { origin: 'https://demo.invalid' } });
  const manifest = { hash: 'one', collections: [], forms: [], site: {} } as unknown as Manifest;
  const words = (text: string) => new TextEncoder().encode(text);
  const demo = await Demo.open(
    manifest,
    [
      [HOME, words('---\ntitle: Home\n---\n')],
      [
        'src/content/events/river-quartet.md',
        words('---\ntitle: Quartet\n---\nDoors open at seven.\n'),
      ],
    ],
    {
      read: () => Promise.resolve(undefined),
      write: () => Promise.resolve(),
      clear: () => Promise.resolve(),
    },
  );
  const settings: CloudStudioSettings = { project: 'site_demo', app: '', api: '' };
  return new DemoClient(demo, settings);
}

describe('what the studio asks the cloud', () => {
  it.each(Object.entries(ANSWERED))('answers %s', async (_name, ask) => {
    await expect(ask(await client())).resolves.toBeDefined();
  });

  it.each(Object.entries(OFF))('says %s is switched off', async (_name, ask) => {
    await expect(ask(await client())).rejects.toThrow(
      new CloudError(403, 'forbidden', SWITCHED_OFF),
    );
  });
});
