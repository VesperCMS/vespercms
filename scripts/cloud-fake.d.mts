// Types for cloud-fake.mjs, so tests import it with checking.
import type { FormSettings } from '@vespercms/core/forms';
import type { Server } from 'node:http';
import type {
  CloudStudioSettings,
  CloudSubmission,
  DeployStatus,
  DraftState,
  Grant,
  FormsAccess,
  GitHubStorage,
  LiveSocket,
  Manifest,
  Review,
  SiteAddresses,
  StudioBranding,
  ScheduledEventState,
  ScheduleTrigger,
  SiteInvite,
  SiteRole,
  SubmissionResponse,
} from '@vespercms/core';
import type { FormsFixture } from '@vespercms/core/cloud-testing';
import type { GitHubFake } from './github-fake.mjs';

export type CloudPerson = {
  id: string;
  name: string;
  email: string;
  /** Absent: they're not on the site, and may only have `forms`. */
  role?: SiteRole;
  grants?: Grant[] | null;
  /** The forms whose submissions they may read. A site admin reads them all. */
  forms?: FormsAccess | null;
  /** Serve a picture for them, as the cloud does for someone who has one. */
  picture?: boolean;
};

export type CloudFakeState = {
  signedIn: string | null;
  down: boolean;
  skew: number;
  drafts: DraftState;
  reviews: Review[];
  deploys: Map<string, DeployStatus>;
  preview: boolean;
  invites: SiteInvite[];
  emails: { to: string; subject: string; url: string }[];
  log: string[];
  branding: StudioBranding | null;
  addresses: SiteAddresses;
  schedule: {
    trigger: ScheduleTrigger;
    hookHost: string | null;
    holdScheduledDrafts: boolean;
    publicRepository: boolean;
    ahead: number;
    ranTo: number;
    holds: {
      id: string;
      drafts: string[];
      at: string;
      by: { id: string; name: string };
      path: string;
      state: ScheduledEventState;
      message?: string;
    }[];
    results: Map<
      string,
      { at: string; change: 'publish' | 'unpublish'; path: string; state: ScheduledEventState }
    >;
    rebuilds: { at: string; via: 'hook' | 'dispatch' }[];
  };
  forms: {
    settings: Record<string, FormSettings>;
    /** Which save each form's emails are, once the studio has saved them. */
    versions: Map<string, string>;
    /** Files people sent, by ID. */
    files: Map<string, { name: string; type: string; bytes: Uint8Array }>;
    submissions: (CloudSubmission & Pick<SubmissionResponse, 'deliveries'> & { fired: string[] })[];
  };
};

export type CloudFake = {
  state: CloudFakeState;
  people: CloudPerson[];
  site: { id: string; name: string; origins: string[]; root?: string };
  settings: CloudStudioSettings;
  published: GitHubStorage;
  handle: (request: Request) => Promise<Response>;
  fetch: typeof fetch;
  setDeploy: (commit: string, status: DeployStatus) => void;
  setMember: (
    id: string,
    member: { role?: SiteRole; grants?: Grant[] | null; forms?: string[] | null },
  ) => void;
  setSchedule: (settings: {
    trigger?: ScheduleTrigger;
    holdScheduledDrafts?: boolean;
    publicRepository?: boolean;
  }) => void;
  /** Opens the live connection without a server, or null when it's refused. */
  connect: (url: string, protocols: string[], origin: string) => Promise<LiveSocket | null>;
  /** Takes someone off the site. */
  remove: (id: string) => void;
  /** The site's forms, as `runCloudContract` sets them up. */
  forms: FormsFixture;
  dispatches: () => { event_type: string; client_payload: Record<string, unknown> }[];
  advance: (ms: number) => Promise<void>;
};

export function createCloudFake(options: {
  github: GitHubFake;
  manifest: Manifest;
  site: { id: string; name: string; origins: string[]; root?: string };
  people: CloudPerson[];
  base?: string;
}): CloudFake;

export function serveCloudFake(
  fake: CloudFake,
  port: number,
  host?: string,
  options?: { control?: boolean },
): Promise<Server>;
