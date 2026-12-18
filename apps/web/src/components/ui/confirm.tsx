import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './button';

/** Native <dialog>: focus trap + ESC for free. States the consequence (UI_UX §Patterns). */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  destructive,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(420px,calc(100%-32px))] rounded-lg border border-border bg-surface p-6 text-text shadow-pop backdrop:bg-text/30"
    >
      <h2 id="confirm-title" className="font-sans text-[18px] leading-[26px]">
        {title}
      </h2>
      <div className="mt-2 text-text-muted">{children}</div>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={destructive ? 'destructive' : 'primary'}
          loading={busy}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
