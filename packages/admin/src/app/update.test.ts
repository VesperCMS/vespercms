// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepUnsavedChanges, setLeaveGuard } from './router.ts';
import { UpdateCheck, isLoadError } from './update.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const passes = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe('an open studio', () => {
  it('says it was updated once the new build has been there a minute', async () => {
    let served = 'a';
    const check = new UpdateCheck('a', () => Promise.resolve(served));
    const stop = check.start();
    await passes(5 * 60_000);
    expect(check.get().ready).toBe(false);
    served = 'b';
    await passes(5 * 60_000);
    expect(check.get().ready).toBe(false);
    await passes(60_000);
    expect(check.get()).toEqual({ ready: true, broken: false });
    stop();
  });

  it('doesn’t believe one answer from a place the new build has or hasn’t reached', async () => {
    const answers = ['b', 'a', 'a'];
    const check = new UpdateCheck('a', () => Promise.resolve(answers.shift() ?? 'a'));
    check.check();
    await passes(60_000);
    expect(check.get().ready).toBe(false);
  });

  it('says so at once when a file of its own is gone', async () => {
    const check = new UpdateCheck('a', () => Promise.resolve('b'));
    check.loadFailed();
    await passes();
    expect(check.get()).toEqual({ ready: true, broken: true });
  });

  it('blames no update for a file that failed on its own, or when it can’t ask', async () => {
    for (const latest of [() => Promise.resolve('a'), () => Promise.reject(new Error('offline'))]) {
      const check = new UpdateCheck('a', latest);
      check.loadFailed();
      await passes(60_000);
      expect(check.get()).toEqual({ ready: false, broken: false });
    }
  });

  it('knows each browser’s words for a script that didn’t load', () => {
    for (const words of [
      'Failed to fetch dynamically imported module: https://x/_studio/chunks/a.js',
      'error loading dynamically imported module: https://x/_studio/chunks/a.js',
      'Importing a module script failed.',
    ])
      expect(isLoadError(new TypeError(words))).toBe(true);
    expect(isLoadError(new TypeError('Failed to fetch'))).toBe(false);
  });
});

describe('before a refresh', () => {
  it('keeps what every form holds, and says when one can’t', async () => {
    const keep = vi.fn(() => Promise.resolve(true));
    const untouched = vi.fn(() => Promise.resolve(false));
    const off = [setLeaveGuard(() => true, keep), setLeaveGuard(() => false, untouched)];
    expect(await keepUnsavedChanges()).toBe(true);
    expect(keep).toHaveBeenCalledOnce();
    expect(untouched).not.toHaveBeenCalled();
    off.push(setLeaveGuard(() => true));
    expect(await keepUnsavedChanges()).toBe(false);
    for (const stop of off) stop();
  });
});
