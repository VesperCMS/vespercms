import { describe, expect, it } from 'vitest';
import { HOSTED_SITE_FILE, hostedImportMap, hostedStudioPage } from './hosted.ts';

describe('hostedStudioPage', () => {
  const settings = {
    siteName: 'College </title><script>',
    siteUrl: 'https://college.example/',
    files: '/_vesper/',
    cloud: { project: 'site_x', app: 'https://app.example', api: 'https://api.example' },
  };

  it('hands the studio its settings, which nothing can break out of', () => {
    const page = hostedStudioPage(settings);
    const json = /id="vesper-settings">(.*?)<\/script>/.exec(page)?.[1] ?? '';
    expect(JSON.parse(json)).toEqual(settings);
    expect(page).not.toContain('</title><script>');
    expect(page).toContain('<title>College &#60;/title&#62;&#60;script&#62; · Studio</title>');
  });

  it('maps React to the studio’s own files, for the site’s code', () => {
    expect(hostedImportMap().imports).toEqual({
      react: '/_studio/react.js',
      'react/jsx-runtime': '/_studio/react-jsx-runtime.js',
      'react-dom': '/_studio/react-dom.js',
      'react-dom/client': '/_studio/react-dom-client.js',
    });
    expect(hostedStudioPage(settings)).toContain('<script type="module" src="/_studio/main.js">');
  });

  it('names only the files a site publishes for its studio', () => {
    for (const path of [
      '/_vesper/manifest.json',
      '/_vesper/studio.js',
      '/_vesper/studio-Ab_1.js',
      '/_vesper/schemas.js',
      '/_vesper/routes.json',
    ]) {
      expect(HOSTED_SITE_FILE.test(path)).toBe(true);
    }
    for (const path of ['/_vesper/schedule.json', '/_vesper/../x', '/_vesper/x.js', '/admin/']) {
      expect(HOSTED_SITE_FILE.test(path)).toBe(false);
    }
  });
});
