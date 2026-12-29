import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** A title, styled as the document's heading (spec §10.3): an entry's, or a form's. */
export function HeadingField({
  id,
  label,
  required = false,
  aside,
  value,
  onChange,
  errors,
  disabled = false,
  placeholder,
}: {
  id: string;
  label: string;
  required?: boolean;
  /** Beside the label: who else is in the field. */
  aside?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  errors: readonly string[];
  disabled?: boolean;
  placeholder: string;
}) {
  // A title wraps rather than being cut off mid-word with no sign there's
  // more: a one-line box at title size showed "…and who it'" of a 59-character
  // title in a 718px column. The box grows with its text and with the pane.
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const fit = () => {
      element.style.height = 'auto';
      element.style.height = `${String(element.scrollHeight)}px`;
    };
    fit();
    // The width it wraps at, never its own height, which fitting changes.
    const frame = element.parentElement;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    return () => {
      observer.disconnect();
    };
  }, [value]);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <label htmlFor={id} className="text-small font-semibold text-content-muted">
          {label}
          {!required && (
            <>
              {' '}
              <span className="font-normal">(optional)</span>
            </>
          )}
        </label>
        {aside}
      </div>
      <textarea
        ref={area}
        id={id}
        rows={1}
        value={value}
        onKeyDown={(event) => {
          // Still one line of text: Enter adds no line break.
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault();
        }}
        onChange={(event) => {
          // A pasted line break becomes a space, as a one-line box would have it.
          onChange(event.target.value.replace(/[^\S\r\n]*[\r\n]+[^\S\r\n]*/g, ' '));
        }}
        aria-invalid={errors.length > 0 || undefined}
        aria-required={required || undefined}
        aria-describedby={errors.length > 0 ? `${id}-error` : undefined}
        disabled={disabled}
        placeholder={placeholder}
        className="block w-full resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-0 py-1 text-title text-content outline-none placeholder:text-content-muted focus-visible:border-border-strong focus-visible:px-2 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus focus-visible:ring-6 focus-visible:ring-(color:--glow-focus) aria-[invalid=true]:border-danger aria-[invalid=true]:px-2"
      />
      {errors.length > 0 && (
        <p id={`${id}-error`} className="text-small text-danger">
          {errors.join(' ')}
        </p>
      )}
    </div>
  );
}
