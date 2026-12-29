import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// `Inbox.tsx` beside `inbox.ts` built on Linux and failed on Windows, where
// both declarations are one file (TS5056). CI runs on Linux, so it's checked by name.
it('no two source files in a package differ only by case or extension', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = execFileSync('git', ['ls-files', 'packages'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((file) => /\/src\/.*\.tsx?$/.test(file));
  expect(files.length).toBeGreaterThan(100);
  const seen = new Map();
  const clashes = [];
  for (const file of files) {
    const name = file.replace(/(\.d)?\.tsx?$/, '').toLowerCase();
    if (seen.has(name)) clashes.push([seen.get(name), file]);
    seen.set(name, file);
  }
  expect(clashes).toEqual([]);
});
