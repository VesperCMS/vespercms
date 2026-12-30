import type {
  AddressesRequest,
  BrandingRequest,
  CloudClient,
  PeopleChanged,
  ScheduleSettings,
  SiteSettings,
} from '@vespercms/core';

export type SettingsSnapshot = {
  /** As last read; null until then. */
  settings: SiteSettings | null;
  /** Why the last reading failed. */
  failed: string | null;
};

/**
 * The site's settings, as its admins see and change them in the studio's
 * Admin. One reading serves the list of settings and the one that's open,
 * so both say the same.
 */
export class SettingsStore {
  private snapshot: SettingsSnapshot = { settings: null, failed: null };
  private readonly listeners = new Set<() => void>();
  private readonly client: CloudClient;
  private readonly mapError: (error: unknown) => unknown;
  private asked = 0;

  constructor(client: CloudClient, mapError: (error: unknown) => unknown) {
    this.client = client;
    this.mapError = mapError;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get = (): SettingsSnapshot => this.snapshot;

  /** Reads them again. Only the last reading asked for counts: an earlier one may be out of date. */
  async refresh(): Promise<void> {
    const mine = ++this.asked;
    let next: SettingsSnapshot;
    try {
      next = { settings: await this.client.siteSettings(), failed: null };
    } catch (error) {
      const mapped = this.mapError(error);
      next = {
        settings: this.snapshot.settings,
        failed: mapped instanceof Error ? mapped.message : String(mapped),
      };
    }
    if (mine !== this.asked) return;
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }

  private async change<T>(work: Promise<T>): Promise<T> {
    let answer: T;
    try {
      answer = await work;
    } catch (error) {
      throw this.mapError(error);
    }
    await this.refresh();
    return answer;
  }

  /** Null: Vesper's own look. */
  async saveBranding(branding: BrandingRequest | null): Promise<void> {
    await this.change(
      branding === null ? this.client.removeBranding() : this.client.saveBranding(branding),
    );
  }
  async saveSchedule(schedule: ScheduleSettings): Promise<void> {
    await this.change(this.client.saveSchedule(schedule));
  }
  /** Asked for here, and made in Vesper's window. */
  changeAddresses(addresses: AddressesRequest): Promise<PeopleChanged> {
    return this.change(this.client.changeAddresses(addresses));
  }
}
