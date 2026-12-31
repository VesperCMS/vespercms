import { describe, expect, it } from 'vitest';
import { compareVersions, isVersion, readChangelog } from './versions.ts';

describe('compareVersions', () => {
  it('orders versions as semver does', () => {
    const sorted = [
      'nonsense',
      '0.1.0-next.2',
      '0.1.0-next.13',
      '0.1.0-next.13.1',
      '0.1.0-rc',
      '0.1.0',
      '0.2.0',
      '0.10.0',
      '1.0.0',
    ];
    expect(sorted.toReversed().sort(compareVersions)).toEqual(sorted);
    expect(compareVersions('0.1.0-next.13', '0.1.0-next.13')).toBe(0);
  });
});

describe('isVersion', () => {
  it('takes only what npm would, so it can go in a command', () => {
    expect(isVersion('0.1.0-next.13')).toBe(true);
    for (const text of ['next', '^1.0.0', '1.0', '1.0.0; rm -rf /', '1.0.0\n'])
      expect(isVersion(text), text).toBe(false);
  });
});

describe('readChangelog', () => {
  it('reads each release’s own notes, and leaves out packages that only moved', () => {
    expect(
      readChangelog(`# vespercms

## 0.1.0-next.13

### Minor Changes

- eef511a: A block goes after a list.
  It keeps its text.

### Patch Changes

- 1ae9688: \`<Search>\` works.
- Updated dependencies [eef511a]
  - @vespercms/core@0.1.0-next.13

## 0.1.0-next.12

### Patch Changes

- Updated dependencies
`),
    ).toEqual([
      {
        version: '0.1.0-next.13',
        notes: ['A block goes after a list. It keeps its text.', '`<Search>` works.'],
      },
      { version: '0.1.0-next.12', notes: [] },
    ]);
  });
});
