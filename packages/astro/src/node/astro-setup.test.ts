import { describe, expect, it } from 'vitest';
import { configOf, envModule, publicEnv, type EnvFields } from './astro-setup.ts';

const fields: EnvFields = {
  SHOW: { context: 'server', access: 'public', type: 'boolean' },
  LIMIT: { context: 'server', access: 'public', type: 'number', default: 5 },
  KEY: { context: 'server', access: 'secret', type: 'string' },
  PUBLIC_NAME: { context: 'client', access: 'public', type: 'string' },
};

const load = (code: string) =>
  import(`data:text/javascript,${encodeURIComponent(code)}`) as Promise<Record<string, unknown>>;

describe('astro:env for a content config', () => {
  it('gives each value its field’s type, a default where it’s missing, and getSecret', async () => {
    const values = { SHOW: 'true', KEY: 's3', PUBLIC_NAME: 'Ada' };
    const server = await load(envModule({ fields, values }, 'server'));
    expect(server).toMatchObject({ SHOW: true, LIMIT: 5, KEY: 's3' });
    expect(server).not.toHaveProperty('PUBLIC_NAME');
    expect((server.getSecret as (name: string) => unknown)('KEY')).toBe('s3');
  });

  it('gives the browser its own values and nothing of the server’s', async () => {
    const code = envModule({ fields, values: { KEY: 's3', PUBLIC_NAME: 'Ada' } }, 'client');
    expect(code).not.toContain('s3');
    expect(code).not.toContain('KEY');
    expect({ ...(await load(code)) }).toEqual({ PUBLIC_NAME: 'Ada' });
  });

  it('reads only PUBLIC_ values for what anyone can read', () => {
    const asked: unknown[] = [];
    const loadEnv = (...args: unknown[]) => {
      asked.push(args);
      return {};
    };
    publicEnv({ loadEnv }, '/site', { mode: 'production' });
    expect(asked).toEqual([['production', '/site', 'PUBLIC_']]);
  });
});

describe('configOf', () => {
  it('takes aliases in either form, the env schema and envDir', () => {
    expect(
      configOf(
        {
          vite: { resolve: { alias: { '~lib': '/site/lib' } }, envDir: './env' },
          env: { schema: fields },
        },
        'production',
      ),
    ).toEqual({
      mode: 'production',
      alias: [{ find: '~lib', replacement: '/site/lib' }],
      env: fields,
      envDir: './env',
    });
    const alias = [{ find: /^~/, replacement: '/site/' }];
    expect(configOf({ vite: { resolve: { alias } } }, 'production').alias).toEqual(alias);
  });
});
