// @vitest-environment jsdom
import type { PreviewResponse } from '@vespercms/core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCopy } from './copy.ts';

const READY: PreviewResponse = { state: 'ready', origin: 'https://preview--a.example' };

/** A cloud that gives these answers in turn, then the last one again. */
function cloud(opened: (PreviewResponse | Error)[], looked: PreviewResponse[] = [READY]) {
  const next = <T,>(answers: T[]) => (answers.length > 1 ? answers.shift() : answers[0]) as T;
  return {
    openPreview: vi.fn(() => {
      const answer = next(opened);
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    }),
    preview: vi.fn(() => Promise.resolve(next(looked))),
  };
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('the running copy behind the preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is astro dev itself in local mode', () => {
    const { result } = renderHook(() => useCopy(null));
    expect(result.current.copy).toEqual({ state: 'ready', origin: window.location.origin });
  });

  it('asks again while the copy starts, and stops asking to once it’s there', async () => {
    const client = cloud([
      { state: 'starting', step: 'installing' },
      { state: 'starting', step: 'opening' },
      READY,
    ]);
    const { result } = renderHook(() => useCopy(client));
    await pass(0);
    expect(result.current.copy).toEqual({ state: 'starting', step: 'installing' });
    await pass(1000);
    expect(result.current.copy).toEqual({ state: 'starting', step: 'opening' });
    await pass(1000);
    expect(result.current.copy).toEqual(READY);
    await pass(20_000);
    expect(client.openPreview).toHaveBeenCalledTimes(3);
  });

  it('says when it has stopped, and starts it only when asked to', async () => {
    const client = cloud([READY], [READY, { state: 'off' }]);
    const { result } = renderHook(() => useCopy(client));
    await pass(30_000);
    expect(result.current.copy).toEqual(READY);
    await pass(30_000);
    expect(result.current.copy).toEqual({ state: 'off' });
    await pass(120_000);
    expect(client.openPreview).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.again();
    });
    await pass(0);
    expect(result.current.copy).toEqual(READY);
  });

  it('stops asking once the preview is closed', async () => {
    const client = cloud([{ state: 'starting', step: 'opening' }]);
    const { unmount } = renderHook(() => useCopy(client));
    await pass(0);
    unmount();
    await pass(10_000);
    expect(client.openPreview).toHaveBeenCalledTimes(1);
  });

  it('says so when the cloud can’t be reached', async () => {
    const client = cloud([new TypeError('Failed to fetch')]);
    const { result } = renderHook(() => useCopy(client));
    await pass(0);
    expect(result.current.copy.state).toBe('failed');
  });
});
