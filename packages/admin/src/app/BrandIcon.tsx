import { brandLetter, type StudioBranding } from '@vespercms/core';
import { cx } from '@vespercms/ui';

/**
 * The organization's icon where Vesper's mark would be, or its name's first
 * letter on the brand colour. Always decorative: the name is beside it.
 */
export function BrandIcon({
  branding: { icon },
  siteName,
}: {
  branding: StudioBranding;
  siteName: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-brand-icon=""
      className={cx(
        'flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-sm',
        // A see-through picture that would vanish here stands on a tile (core's brandingCss).
        icon ? 'bg-(--brand-tile)' : 'bg-accent-fill text-small font-semibold text-on-accent',
      )}
    >
      {icon ? (
        <img src={icon.src} alt="" width={24} height={24} className="size-full object-contain" />
      ) : (
        brandLetter(siteName)
      )}
    </span>
  );
}
