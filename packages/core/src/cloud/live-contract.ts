import type { ContractHarness } from '../storage/contract.ts';
import type { CloudClient } from './client.ts';
import {
  LIVE_PING,
  LIVE_PONG,
  LIVE_PROTOCOL,
  readLiveMessage,
  type LivePlace,
  type LiveSocket,
} from './live.ts';
import { encodeChange } from './protocol.ts';

/*
 * The live connection's part of the cloud contract (`runCloudContract`):
 * who's here, and that drafts changed.
 */

export type LiveFixture = {
  /** Opens a WebSocket as a page at `origin` would, or null when it's refused. */
  connect: (url: string, protocols: string[], origin: string) => Promise<LiveSocket | null>;
  /** A site admin takes someone off the site. */
  remove: (person: 'editor' | 'contributor') => Promise<void>;
};

type Person = 'admin' | 'editor' | 'contributor' | 'viewer';
type Fixture = { origin: string; live: LiveFixture };

const APPLY = 'src/content/pages/admissions/apply.md';
const ABOUT = 'src/content/pages/about.md';

export function liveContract<F extends Fixture>(
  create: () => Promise<F>,
  signIn: (fixture: F, person: Person) => Promise<{ client: CloudClient; user: { id: string } }>,
  t: ContractHarness,
): void {
  const { it, equal } = t;

  /** A studio's end: where it says it is, and the last it heard. */
  async function open(fixture: F, client: CloudClient) {
    const { url, protocols } = await client.live();
    const socket = await fixture.live.connect(url, protocols, fixture.origin);
    if (!socket) throw new Error('The live connection was refused');
    const state = {
      people: [] as { user: string; place: LivePlace }[],
      versions: [] as string[],
      heard: 0,
      ponged: false,
      closed: false,
    };
    socket.onMessage((text) => {
      if (text === LIVE_PONG) state.ponged = true;
      const message = readLiveMessage(text);
      if (!message) return;
      state.heard += 1;
      if (message.type === 'changed') state.versions.push(message.version);
      else state.people = message.people.map(({ user, place }) => ({ user: user.id, place }));
    });
    socket.onClose(() => {
      state.closed = true;
    });
    const here = (place: LivePlace | null) => {
      socket.send(JSON.stringify({ type: 'here', place }));
    };
    return { state, socket, here };
  }

  /** Waits for something to come true: messages arrive on their own time. */
  async function until(check: () => boolean, message: string): Promise<void> {
    for (let tries = 0; tries < 300 && !check(); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    equal(check(), true, message);
  }

  it('says who else has an entry open, where they are in it, and when they leave', async () => {
    const fixture = await create();
    const admin = await signIn(fixture, 'admin');
    const editor = await signIn(fixture, 'editor');
    const ada = await open(fixture, admin.client);
    const eve = await open(fixture, editor.client);
    eve.here({ path: APPLY, field: 'title', editing: true });
    await until(() => ada.state.people.length === 1, 'the editor shows');
    equal(ada.state.people, [
      { user: editor.user.id, place: { path: APPLY, field: 'title', editing: true } },
    ]);
    eve.here({ path: APPLY, editing: true });
    await until(() => ada.state.people[0]?.place.field === undefined, 'they leave the field');
    ada.here({ path: ABOUT, field: '', editing: true });
    await until(() => eve.state.people.length === 1, 'the admin shows to the editor');
    equal(eve.state.people[0]?.user, admin.user.id, 'and nobody is told of themselves');

    // Someone who joins later is told at once.
    const { client } = await signIn(fixture, 'viewer');
    const vi = await open(fixture, client);
    await until(() => vi.state.people.length === 2, 'a newcomer hears of both');

    eve.here(null);
    await until(() => ada.state.people.length === 0, 'closing the entry takes them off');
    eve.here({ path: APPLY, editing: true });
    await until(() => ada.state.people.length === 1, 'and they’re back');
    eve.socket.close();
    await until(() => ada.state.people.length === 0, 'closing the studio takes them off');
  });

  it('says when drafts change, with the version they’re at', async () => {
    const fixture = await create();
    const { client: admin } = await signIn(fixture, 'admin');
    const { client: editor } = await signIn(fixture, 'editor');
    const ada = await open(fixture, admin);
    const saved = await editor.saveDraft({
      changes: [encodeChange({ op: 'put', path: APPLY, bytes: new TextEncoder().encode('Now\n') })],
      message: { summary: 'Update “Apply” in Pages' },
    });
    equal(saved.ok, true, 'the draft is saved');
    await until(() => ada.state.versions.length > 0, 'a saved draft is news');
    const { version, drafts } = await admin.drafts();
    equal(ada.state.versions.at(-1), version, 'at the version GET /drafts gives');
    await admin.publish(drafts.map((draft) => draft.id));
    await until(() => ada.state.versions.length > 1, 'and so is a publish');
  });

  it('opens once per ticket, for the site’s own studio alone', async () => {
    const fixture = await create();
    const { client } = await signIn(fixture, 'admin');
    const { connect } = fixture.live;
    const { url, protocols } = await client.live();
    equal(
      await connect(url, protocols, 'https://elsewhere.example'),
      null,
      'another site’s page is refused',
    );
    const second = await client.live();
    const socket = await connect(second.url, second.protocols, fixture.origin);
    equal(socket !== null, true, 'the studio is let in');
    equal(
      await connect(second.url, second.protocols, fixture.origin),
      null,
      'a ticket used again is refused',
    );
    equal(
      await connect(url, [LIVE_PROTOCOL, 'made-up'], fixture.origin),
      null,
      'a ticket nobody was given is refused',
    );
    equal(await connect(url, [LIVE_PROTOCOL], fixture.origin), null, 'and so is none at all');
    socket?.close();
  });

  it('answers a ping, and ignores what it can’t read', async () => {
    const fixture = await create();
    const { client } = await signIn(fixture, 'admin');
    const ada = await open(fixture, client);
    ada.socket.send('{"type":"here","place":{"path":7}}');
    ada.socket.send('nonsense');
    ada.socket.send(LIVE_PING);
    await until(() => ada.state.ponged, 'the ping is answered');
    equal(ada.state.closed, false, 'and the connection is still open');
  });

  it('tells someone taken off the site nothing more, and others that they’re gone', async () => {
    const fixture = await create();
    const { client: admin } = await signIn(fixture, 'admin');
    const { client: editor } = await signIn(fixture, 'editor');
    const ada = await open(fixture, admin);
    const eve = await open(fixture, editor);
    eve.here({ path: APPLY, editing: true });
    await until(() => ada.state.people.length === 1, 'the editor shows');
    await fixture.live.remove('editor');
    const heard = eve.state.heard;
    ada.here({ path: ABOUT, editing: true });
    await until(() => ada.state.people.length === 0, 'the editor is gone');
    await until(() => eve.state.closed, 'their connection is closed');
    equal(eve.state.heard, heard, 'and they heard nothing first');
  });

  it('closes with the sign-in it was opened from', async () => {
    const fixture = await create();
    const { client: admin } = await signIn(fixture, 'admin');
    const { client: editor } = await signIn(fixture, 'editor');
    const ada = await open(fixture, admin);
    const eve = await open(fixture, editor);
    eve.here({ path: APPLY, editing: true });
    await until(() => ada.state.people.length === 1, 'the editor shows');
    await editor.signOut();
    await until(() => eve.state.closed, 'signing out closes it');
    await until(() => ada.state.people.length === 0, 'and the others are told');
  });
}
