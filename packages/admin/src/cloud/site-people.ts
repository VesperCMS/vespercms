import type {
  CloudClient,
  ConfirmStatus,
  PeopleChanged,
  PeopleResponse,
  PersonAccess,
} from '@vespercms/core';

/*
 * The site's people, as its admins see and change them in the studio. Absent
 * from the connection for everyone else. What gives access comes back as a
 * link to Vesper's own window instead of being done (DECISIONS.md, "What
 * gives access is confirmed in Vesper's window").
 */
export class SitePeople {
  private readonly client: CloudClient;
  private readonly mapError: (error: unknown) => unknown;
  /** What was just done, for the list to say once it's back on screen. */
  private notice: string | null = null;

  private readonly onChanged: () => void;

  /** `onChanged`: Admin's list says how many people there are. */
  constructor(
    client: CloudClient,
    mapError: (error: unknown) => unknown,
    onChanged: () => void = () => undefined,
  ) {
    this.onChanged = onChanged;
    this.client = client;
    this.mapError = mapError;
  }

  private async ask<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      throw this.mapError(error);
    }
  }

  read(): Promise<PeopleResponse> {
    return this.ask(this.client.people());
  }
  change(id: string, access: PersonAccess): Promise<PeopleChanged> {
    return this.ask(this.client.changePerson(id, access));
  }
  remove(id: string): Promise<PeopleChanged> {
    return this.ask(this.client.removePerson(id));
  }
  invite(email: string, access: PersonAccess): Promise<PeopleChanged> {
    return this.ask(this.client.invite(email, access));
  }
  withdraw(id: string): Promise<PeopleChanged> {
    return this.ask(this.client.withdrawInvite(id)).finally(this.onChanged);
  }
  confirmStatus(id: string): Promise<ConfirmStatus> {
    return this.ask(this.client.confirmStatus(id));
  }
  cancel(id: string): Promise<ConfirmStatus> {
    return this.ask(this.client.cancelChange(id));
  }

  say(notice: string): void {
    this.onChanged();
    this.notice = notice;
  }
  takeNotice(): string | null {
    const notice = this.notice;
    this.notice = null;
    return notice;
  }
}
