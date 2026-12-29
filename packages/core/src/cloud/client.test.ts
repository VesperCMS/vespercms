import { describe, expect, it } from 'vitest';
import { CloudClient, type CloudTokens } from './client.ts';
import { createDpopKey } from './dpop.ts';

/** A client whose access token has run out, before a cloud that answers `/token` with `status`. */
async function renewing(status: number, error: string) {
  const kept: (CloudTokens | null)[] = [];
  const client = new CloudClient({
    settings: { app: 'https://app.test', api: 'https://api.test', project: 'site_1' },
    key: await createDpopKey(),
    tokens: { access: 'a', refresh: 'r', expiresAt: 0 },
    fetch: () => Promise.resolve(Response.json({ error, message: 'No.' }, { status })),
    onTokens: (tokens) => kept.push(tokens),
  });
  return { client, kept };
}

describe('renewing a sign-in', () => {
  it('ends it when the cloud refuses the refresh token', async () => {
    const { client, kept } = await renewing(400, 'invalid_grant');
    await expect(client.drafts()).rejects.toMatchObject({ status: 400 });
    expect(client.signedIn).toBe(false);
    expect(kept).toEqual([null]);
  });

  it('keeps it when the cloud asks to wait, or has a problem of its own', async () => {
    for (const status of [429, 503]) {
      const { client, kept } = await renewing(status, 'rate_limited');
      await expect(client.drafts()).rejects.toMatchObject({ status });
      expect(client.signedIn).toBe(true);
      expect(kept).toEqual([]);
    }
  });
});
