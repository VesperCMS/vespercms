import { ButtonLink } from '@vespercms/ui';
import { Fact, Facts } from './parts.tsx';
import type { SettingProps } from './use-settings.ts';

/** Where the site is published to. GitHub signs its owner in on Vesper's page, so it's changed there. */
export function RepositorySetting({ settings: { repository, windows } }: SettingProps) {
  return (
    <>
      {repository ? (
        <Facts>
          <Fact term="Published to">
            {repository.owner}/{repository.repo}, on {repository.branch}
          </Fact>
          {repository.root && <Fact term="The site’s folder">{repository.root}</Fact>}
        </Facts>
      ) : (
        <p>No repository is connected, so nothing can be published yet.</p>
      )}
      {repository?.warning && (
        <p>
          <span className="font-semibold">Check this:</span> {repository.warning}
        </p>
      )}
      <div className="flex flex-col items-start gap-2">
        <ButtonLink href={windows.repository} target="_blank" rel="noopener">
          {repository ? 'Change it on Vesper’s page' : 'Connect it on Vesper’s page'}
        </ButtonLink>
        <p className="text-small text-content-muted">
          It opens in a new tab, where GitHub asks who you are.
        </p>
      </div>
    </>
  );
}
