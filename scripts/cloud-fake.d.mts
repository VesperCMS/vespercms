// Types for cloud-fake.mjs, so tests import it with checking.
import type { Server } from 'node:http';
import type {
  CloudStudioSettings,
  DeployStatus,
  DraftState,
  Grant,
  GitHubStorage,
  LiveSocket,
  Manifest,
  Review,
  ScheduledEventState,
  ScheduleTrigger,
  SiteRole,
} from '@vespercms/core';
import type { GitHubFake } from './github-fake.mjs';

export type CloudPerson = {
  id: string;
  name: string;
  email: string;
  role: SiteRole;
  grants?: Grant[] | null;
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
  emails: { to: string; subject: string; url: string }[];
  log: string[];
  schedule: {
    trigger: ScheduleTrigger;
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
  setMember: (id: string, member: { role?: SiteRole; grants?: Grant[] | null }) => void;
  setSchedule: (settings: {
    trigger?: ScheduleTrigger;
    holdScheduledDrafts?: boolean;
    publicRepository?: boolean;
  }) => void;
  /** Opens the live connection without a server, or null when it's refused. */
  connect: (url: string, protocols: string[], origin: string) => Promise<LiveSocket | null>;
  /** Takes someone off the site. */
  remove: (id: string) => void;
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
