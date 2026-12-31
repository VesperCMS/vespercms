import { Button, Link } from '@vespercms/ui';
import type { ComponentType, ReactNode } from 'react';
import { usePane } from '../app/pane-context.ts';
import { hrefFor, type SettingName } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import { NotFound } from '../screens/NotFound.tsx';
import { AddressesSetting } from './Addresses.tsx';
import { BrandingSetting } from './Branding.tsx';
import { EmailSetting } from './Email.tsx';
import { RepositorySetting } from './Repository.tsx';
import { ScheduleSetting } from './Schedule.tsx';
import { UpdatesSetting } from './Updates.tsx';
import { SETTING_LABELS, useSettings, type SettingProps } from './use-settings.ts';

/* One of Admin's settings, open (DECISIONS.md, "Keys and addresses are set in Vesper's window"). */

const SCREENS: Record<SettingName, ComponentType<SettingProps>> = {
  email: EmailSetting,
  branding: BrandingSetting,
  addresses: AddressesSetting,
  schedule: ScheduleSetting,
  repository: RepositorySetting,
  updates: UpdatesSetting,
};

export function SettingScreen({ name }: { name: SettingName }) {
  const { store, settings, failed } = useSettings();
  if (!store) return <NotFound />;
  const Setting = SCREENS[name];
  let body: ReactNode;
  if (settings) body = <Setting store={store} settings={settings} />;
  else if (failed !== null)
    body = (
      <div role="alert" className="flex flex-col items-start gap-4">
        <p>{failed}</p>
        <Button onPress={() => void store.refresh()}>Try again</Button>
      </div>
    );
  else body = <p className="text-content-muted">Loading…</p>;
  return (
    <Screen title={SETTING_LABELS[name]}>
      <div className="flex max-w-2xl flex-col gap-8">
        <ToAdmin />
        {body}
      </div>
    </Screen>
  );
}

/** One screen at a time, the way back to what's in Admin: among panes it's beside this one. */
export function ToAdmin() {
  if (usePane()) return null;
  return (
    <div>
      <Link icon="back" href={hrefFor({ screen: 'admin' })}>
        Admin
      </Link>
    </div>
  );
}
