import { isAbsolute, resolve } from 'node:path';
import type { Alias, Plugin } from 'vite';

/*
 * What astro.config gives a site's own code, and so its content.config.ts:
 * import aliases (`vite.resolve.alias`), `import.meta.env` from the site's
 * .env files, and `astro:env`. Vesper reads those configs in a Vite of its
 * own, which knows none of it, and a site that used any built fine while its
 * studio had no collections (DECISIONS.md, "A content config gets what Astro
 * gives it").
 *
 * Values stay on this machine. What's built for the browser gets only the
 * aliases and what the site already makes public (`publicEnv`).
 */

/** An `envField` from astro.config's `env.schema`. */
type EnvField = {
  context?: string;
  access?: string;
  type?: string;
  default?: unknown;
};
export type EnvFields = Record<string, EnvField>;

export type AstroSetup = {
  alias?: Alias[];
  env?: EnvFields;
  /** Vite's `envDir`, or the site's root. `false` reads no files. */
  envDir?: string | false;
  /** Which `.env.<mode>` is read. */
  mode?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The setup, from Astro's resolved config or from what astro.config exports. */
export function configOf(config: unknown, mode: string): AstroSetup {
  if (!isRecord(config)) return { mode };
  const vite = isRecord(config.vite) ? config.vite : {};
  const env = isRecord(config.env) && isRecord(config.env.schema) ? config.env.schema : {};
  const alias = aliasesOf(isRecord(vite.resolve) ? vite.resolve.alias : undefined);
  return {
    mode,
    ...(alias.length > 0 ? { alias } : {}),
    env: env as EnvFields,
    ...(typeof vite.envDir === 'string' || vite.envDir === false ? { envDir: vite.envDir } : {}),
  };
}

function aliasesOf(alias: unknown): Alias[] {
  if (Array.isArray(alias)) return alias as Alias[];
  if (!isRecord(alias)) return [];
  return Object.entries(alias).map(([find, replacement]) => ({
    find,
    replacement: String(replacement),
  }));
}

type ViteEnv = Pick<typeof import('vite'), 'loadEnv'>;

const loadedEnv = (vite: ViteEnv, root: string, setup: AstroSetup, prefix: string) => {
  const dir = setup.envDir ?? root;
  if (dir === false) return {};
  return vite.loadEnv(
    setup.mode ?? 'production',
    isAbsolute(dir) ? dir : resolve(root, dir),
    prefix,
  );
};

/** Every value in the site's .env files and its environment, private ones too, as Astro's server code sees them. */
export const envValues = (vite: ViteEnv, root: string, setup: AstroSetup) =>
  loadedEnv(vite, root, setup, '');

/** Only what the site's own pages could show: `PUBLIC_` names. */
export const publicEnv = (vite: ViteEnv, root: string, setup: AstroSetup) =>
  loadedEnv(vite, root, setup, 'PUBLIC_');

/** Puts values on `import.meta.env`, beside Vite's own (`MODE`, `DEV`…), which win. */
export function envPlugin(values: Record<string, string>): Plugin {
  return {
    name: 'vesper:env',
    configResolved(config) {
      for (const [name, value] of Object.entries(values))
        if (!(name in config.env)) config.env[name] = value;
    },
  };
}

/** One value, as Astro reads it for its field's type. Undefined when it's missing or unreadable: Astro's own check says so. */
function readValue(field: EnvField, text: string | undefined): unknown {
  if (text === undefined || (text === '' && field.type !== 'string')) return field.default;
  if (field.type === 'number') {
    const number = Number(text);
    return Number.isNaN(number) ? undefined : number;
  }
  if (field.type === 'boolean')
    return text === 'true' ? true : text === 'false' ? false : undefined;
  return text;
}

/** `astro:env/server` or `astro:env/client`, with the site's values. */
export function envModule(
  env: { fields: EnvFields; values: Record<string, string> },
  context: 'server' | 'client',
): string {
  const lines = Object.entries(env.fields)
    .filter(([, field]) => (field.context ?? 'server') === context)
    .map(([name, field]) => {
      const value = readValue(field, env.values[name]);
      return `export const ${name} = ${value === undefined ? 'undefined' : JSON.stringify(value)};`;
    });
  if (context === 'server') {
    lines.push(
      `const values = ${JSON.stringify(env.values)};`,
      'export const getSecret = (name) => values[name];',
    );
  }
  // A module with no exports of its own is still a module.
  return [...lines, 'export {};'].join('\n');
}
