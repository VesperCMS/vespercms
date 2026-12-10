import { describe, expect, it } from 'vitest';
import { siteCodeOptions } from './hosted.ts';

describe('siteCodeOptions', () => {
  it('gives no widgets or functions to a site without vesper.config.ts', () => {
    expect(siteCodeOptions(null)).toEqual({ widgets: {} });
  });

  it('names each widget up front and loads vesper.config.ts only when one is drawn', async () => {
    let loads = 0;
    const Hours = () => null;
    const options = siteCodeOptions({
      widgetNames: ['store-hours'],
      loadWidgets: () => {
        loads += 1;
        return Promise.resolve({ 'store-hours': () => Promise.resolve({ default: Hours }) });
      },
    });
    expect(Object.keys(options.widgets)).toEqual(['store-hours']);
    expect(loads).toBe(0);
    const loader = options.widgets['store-hours'];
    expect(loader).toBeDefined();
    await expect(loader?.()).resolves.toEqual({ default: Hours });
    expect(loads).toBe(1);
  });

  it('says which widget is missing, so the field falls back with a note', async () => {
    const options = siteCodeOptions({
      widgetNames: ['gone'],
      loadWidgets: () => Promise.resolve({}),
    });
    await expect(options.widgets.gone?.()).rejects.toThrow('no widget named gone');
  });
});
