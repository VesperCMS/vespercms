import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { SHARED_MODULES, buildStudioBundle } from './studio-bundle.ts';

const playground = fileURLToPath(new URL('../../../../apps/playground/', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'vesper-studio-bundle-'));
afterAll(() => {
  rmSync(out, { recursive: true, force: true });
});

describe('buildStudioBundle', () => {
  it("builds the playground's widgets and url functions, leaving React to the hosted studio", async () => {
    const result = await buildStudioBundle({
      root: playground,
      vesperConfig: join(playground, 'vesper.config.ts'),
      widgetNames: ['store-hours'],
      outFile: join(out, 'studio.js'),
    });
    expect(result.ok).toBe(true);
    const files = readdirSync(out);
    expect(files).toContain('studio.js');
    const code = files.map((file) => readFileSync(join(out, file), 'utf8')).join('\n');
    expect(code).toMatch(/export\s*\{[^}]*loadWidgets/);
    expect(code).toMatch(/widgetNames/);
    expect(code).toContain('store-hours');
    // React stays a bare import, so a widget shares the studio's one copy.
    expect(code).toMatch(/from"react\/jsx-runtime"/);
    expect(code).not.toMatch(/__SECRET_INTERNALS|react\.production/);
  }, 60_000);

  it('reports a config it cannot build, rather than throwing', async () => {
    const result = await buildStudioBundle({
      root: playground,
      vesperConfig: join(playground, 'no-such-config.ts'),
      widgetNames: [],
      outFile: join(out, 'missing', 'studio.js'),
    });
    expect(result.ok).toBe(false);
  }, 60_000);

  it('shares React and React DOM, and nothing else', () => {
    for (const id of ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']) {
      expect(SHARED_MODULES.test(id)).toBe(true);
    }
    for (const id of ['react-aria-components', 'preact', 'astro/zod']) {
      expect(SHARED_MODULES.test(id)).toBe(false);
    }
  });
});
