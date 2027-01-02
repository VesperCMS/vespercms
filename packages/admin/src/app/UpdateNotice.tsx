import { Button, cx, Dialog, glassOverlay } from '@vespercms/ui';
import { useState } from 'react';
import { refreshKeeping, refreshNow } from './refresh.ts';
import { useUpdate } from './update.ts';

/**
 * Says the studio was updated since this page was opened, with a button that
 * loads the new one. It floats at the bottom of the window, clear of every
 * screen's bar, and waits: nothing is ever loaded again by itself. Put off,
 * it comes back only if part of this studio can't be loaded.
 */
export function UpdateNotice() {
  const { ready, broken } = useUpdate();
  const [later, setLater] = useState<'ready' | 'broken' | null>(null);
  const [asking, setAsking] = useState(false);
  const shown = ready && later !== 'broken' && !(later === 'ready' && !broken);
  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4">
        <div
          {...(shown ? { role: 'region', 'aria-label': 'Studio update' } : {})}
          className={cx(
            shown &&
              cx(
                'pointer-events-auto flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 rounded-lg px-4 py-3',
                glassOverlay,
              ),
          )}
        >
          {/* Always here, so its words are announced as they arrive. */}
          <p role="status" className="min-w-0 flex-1 basis-64 text-content">
            {shown &&
              (broken
                ? 'The studio was updated, and part of this older one can’t be opened. Refresh to carry on.'
                : 'The studio was updated. Refresh to use the new version.')}
          </p>
          {shown && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="quiet"
                onPress={() => {
                  setLater(broken ? 'broken' : 'ready');
                }}
              >
                Not now
              </Button>
              <RefreshButton
                onRisk={() => {
                  setAsking(true);
                }}
              />
            </div>
          )}
        </div>
      </div>
      <RefreshDialog
        isOpen={asking}
        onClose={() => {
          setAsking(false);
        }}
      />
    </>
  );
}

function RefreshButton({ onRisk }: { onRisk: () => void }) {
  return (
    <Button
      onPress={() => {
        void refreshKeeping().then((kept) => {
          if (!kept) onRisk();
        });
      }}
    >
      Refresh
    </Button>
  );
}

function RefreshDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <Dialog
      title="Refresh without saving?"
      role="alertdialog"
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <p className="mb-6">
        Some of your changes haven’t been saved, and refreshing would lose them. Save them first,
        then refresh.
      </p>
      <div className="flex flex-wrap justify-end gap-3">
        <Button onPress={onClose}>Keep editing</Button>
        <Button
          variant="danger"
          onPress={() => {
            refreshNow();
          }}
        >
          Refresh without saving
        </Button>
      </div>
    </Dialog>
  );
}

/** What a part that failed to draw offers: a refresh where an update is why, else another try. */
export function FailedPart({
  words,
  button,
  again,
}: {
  words: string;
  button: string;
  again: () => void;
}) {
  const { broken } = useUpdate();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <p>
        {broken ? 'The studio was updated since you opened it. Refresh to open this part.' : words}
      </p>
      {broken ? (
        <RefreshButton
          onRisk={() => {
            setAsking(true);
          }}
        />
      ) : (
        <Button onPress={again}>{button}</Button>
      )}
      <RefreshDialog
        isOpen={asking}
        onClose={() => {
          setAsking(false);
        }}
      />
    </>
  );
}
