// @vitest-environment jsdom
import { CloudError, LIVE_PING, type CloudClient, type LivePerson } from '@vespercms/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHANGED_FOR, LivePeople } from './live.ts';
import { shortName } from './people.tsx';

const CAL: LivePerson = {
  id: 'c1',
  user: { id: 'u_cal', name: 'Cal Contributor' },
  place: { path: 'src/content/blog/welcome.md', field: 'title', editing: true },
};

/** A cloud's end of each connection a studio opens. */
function rig(live = () => Promise.resolve({ url: 'wss://cloud.test/live', protocols: ['t'] })) {
  const sockets: {
    sent: string[];
    closed: boolean;
    say: (message: unknown) => void;
    drop: () => void;
  }[] = [];
  const onChanged = vi.fn();
  const ask = vi.fn(live);
  const people = new LivePeople({
    client: { live: ask } as unknown as CloudClient,
    userId: 'u_ada',
    onChanged,
    open: () => {
      let listen: (text: string) => void = () => undefined;
      let gone: () => void = () => undefined;
      const end = {
        sent: [] as string[],
        closed: false,
        say: (message: unknown) => {
          listen(JSON.stringify(message));
        },
        drop: () => {
          gone();
        },
      };
      sockets.push(end);
      return Promise.resolve({
        send: (text) => end.sent.push(text),
        close: () => {
          end.closed = true;
        },
        onMessage: (listener) => {
          listen = listener;
        },
        onClose: (listener) => {
          gone = listener;
        },
      });
    },
  });
  return { people, sockets, onChanged, ask };
}

let hidden = false;
const show = (visible: boolean) => {
  hidden = !visible;
  document.dispatchEvent(new Event('visibilitychange'));
};
const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  hidden = false;
  vi.useFakeTimers();
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
    hidden ? 'hidden' : 'visible',
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the live connection', () => {
  it('says where the editor is once they settle, and only when it changes', async () => {
    const { people, sockets } = rig();
    const stop = people.start();
    await later(0);
    const at = (field: string) => ({ path: 'a.md', field, editing: true });
    people.at('one', at('title'));
    people.at('one', at('summary'));
    await later(300);
    people.at('one', at('summary'));
    await later(300);
    expect(sockets[0]?.sent).toEqual([JSON.stringify({ type: 'here', place: at('summary') })]);
    // A second pane's entry counts while it's open, then the first one's again.
    people.at('two', { path: 'b.md', editing: true });
    expect(people.here()?.path).toBe('b.md');
    // Leaving the first one's field, on the way to the second, isn't using it again.
    people.at('one', { path: 'a.md', editing: true }, false);
    expect(people.here()?.path).toBe('b.md');
    people.at('two', null);
    expect(people.here()).toEqual({ path: 'a.md', editing: true });
    stop();
    expect(sockets[0]?.closed).toBe(true);
  });

  it('keeps everyone but this person’s other windows, and the same list until it changes', async () => {
    const { people, sockets } = rig();
    const stop = people.start();
    await later(0);
    const mine = { ...CAL, id: 'c2', user: { id: 'u_ada', name: 'Ada' } };
    sockets[0]?.say({ type: 'people', people: [CAL, mine] });
    const before = people.people();
    expect(before).toEqual([CAL]);
    sockets[0]?.say({ type: 'people', people: [CAL] });
    expect(people.people()).toBe(before);
    stop();
  });

  it('comes back after a drop, says where the editor is again, and asks what it missed', async () => {
    const { people, sockets, onChanged } = rig();
    const stop = people.start();
    people.at('one', { path: 'a.md', editing: true });
    await later(300);
    sockets[0]?.say({ type: 'people', people: [CAL] });
    sockets[0]?.drop();
    expect(people.people()).toEqual([]);
    expect(onChanged).not.toHaveBeenCalled();
    await later(2_000);
    expect(sockets).toHaveLength(2);
    expect(onChanged).toHaveBeenCalledWith(null);
    expect(sockets[1]?.sent).toHaveLength(1);
    stop();
  });

  it('notices a connection that went quiet without closing', async () => {
    const { people, sockets } = rig();
    const stop = people.start();
    await later(31_000);
    expect(sockets[0]?.sent).toContain(LIVE_PING);
    await later(120_000);
    expect(sockets[0]?.closed).toBe(true);
    expect(sockets.length).toBeGreaterThan(1);
    stop();
  });

  it('leaves a tab out of sight after a minute, and is back when it’s seen', async () => {
    const { people, sockets } = rig();
    const stop = people.start();
    await later(0);
    show(false);
    await later(59_000);
    expect(sockets[0]?.closed).toBe(false);
    await later(2_000);
    expect(sockets[0]?.closed).toBe(true);
    await later(300_000);
    expect(sockets).toHaveLength(1);
    show(true);
    await later(0);
    expect(sockets).toHaveLength(2);
    stop();
  });

  it('stops saying someone is editing once they’ve touched nothing for ten minutes', async () => {
    const { people, sockets } = rig();
    const stop = people.start();
    people.at('one', { path: 'a.md', editing: true });
    const said = () =>
      sockets.flatMap((socket) => socket.sent).filter((text) => text !== LIVE_PING);
    const answer = setInterval(() => sockets.at(-1)?.say({ type: 'pong' }), 10_000);
    await later(10 * 60_000 + 1_000);
    expect(said().at(-1)).toBe(JSON.stringify({ type: 'here', place: null }));
    window.dispatchEvent(new Event('keydown'));
    await later(300);
    expect(said().at(-1)).toContain('a.md');
    clearInterval(answer);
    stop();
  });

  it('doesn’t keep asking a cloud that refuses it, and keeps trying one that’s down', async () => {
    const refused = rig(() => Promise.reject(new CloudError(404, 'not_found', 'No')));
    const stop = refused.people.start();
    await later(300_000);
    expect(refused.ask).toHaveBeenCalledTimes(1);
    stop();
    const down = rig(() => Promise.reject(new TypeError('Failed to fetch')));
    const stopDown = down.people.start();
    await later(300_000);
    expect(down.ask.mock.calls.length).toBeGreaterThan(5);
    expect(down.ask.mock.calls.length).toBeLessThan(20);
    stopDown();
  });

  it('says for a while who changed a field', async () => {
    const { people } = rig();
    people.changed('a.md', ['title'], { id: 'u_cal', name: 'Cal' });
    expect(people.changes()).toEqual([
      { path: 'a.md', field: 'title', by: { id: 'u_cal', name: 'Cal' } },
    ]);
    await later(CHANGED_FOR);
    expect(people.changes()).toEqual([]);
  });
});

it('uses first names, unless two people here share one', () => {
  expect(shortName('Cal Contributor', ['Cal Contributor', 'Nia Nurse'])).toBe('Cal');
  expect(shortName('Cal Contributor', ['Cal Contributor', 'Cal Other'])).toBe('Cal Contributor');
});
