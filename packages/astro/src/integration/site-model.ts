import type { AstroIntegrationLogger } from 'astro';
import { loadSiteModel, type SiteModel } from '../node/manifest.ts';
import type { LoadSiteOptions } from '../node/load-site.ts';

/**
 * The site model, loaded once and shared by the studio page, the dev API and
 * the build. Loading starts the site's Vite in an isolated server, so it
 * happens on first use, not at startup, and again only after a config file
 * changes (`reset`).
 */
export class SiteModelCache {
  private pending: Promise<SiteModel> | null = null;
  /** The model before a form's file changed, for `beforeForms`. */
  private last: Promise<SiteModel> | null = null;
  private readonly options: LoadSiteOptions;
  private readonly logger: AstroIntegrationLogger;

  constructor(options: LoadSiteOptions, logger: AstroIntegrationLogger) {
    this.options = options;
    this.logger = logger;
  }

  get(): Promise<SiteModel> {
    this.pending ??= loadSiteModel(this.options).then((model) => {
      for (const diagnostic of model.manifest.diagnostics) {
        const where = diagnostic.collection ? `${diagnostic.collection}: ` : '';
        const line = `${where}${diagnostic.message}`;
        if (diagnostic.level === 'error') this.logger.error(line);
        else if (diagnostic.level === 'warning') this.logger.warn(line);
        else this.logger.debug(line);
      }
      return model;
    });
    return this.pending;
  }

  reset(): void {
    this.pending = null;
    this.last = null;
  }

  /** A form's file changed: the site's code didn't, so the last model still serves the Forms screen. */
  resetForms(): void {
    this.last = this.pending ?? this.last;
    this.pending = null;
  }

  /**
   * The model, without waiting for a form's change to be loaded into it. The
   * studio's forms are read from their files, so a save doesn't have to
   * start the site's Vite again (seconds) before the form shows.
   */
  beforeForms(): Promise<SiteModel> {
    return this.last ?? this.get();
  }

  /** Replaces the cached model with a changed copy (the build records routes in it). */
  update(change: (model: SiteModel) => Promise<SiteModel>): Promise<SiteModel> {
    this.pending = this.get().then(change);
    return this.pending;
  }
}
