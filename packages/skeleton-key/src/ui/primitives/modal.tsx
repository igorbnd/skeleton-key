// Modal over Radix Dialog (Req 22.1, 22.9). Focus trap, Escape and focus return come from Radix.
// While any modal is open `html[data-modal-open]` is set, which tokens.css keys the scroll lock off.
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

let openCount = 0;
function lockScroll(): () => void {
  openCount += 1;
  document.documentElement.setAttribute('data-modal-open', '');
  return () => {
    openCount -= 1;
    if (openCount <= 0) {
      openCount = 0;
      document.documentElement.removeAttribute('data-modal-open');
    }
  };
}

export interface ModalProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Already translated. */
  title: string;
  description?: string;
  /** Accessible name of the close button, already translated. */
  closeLabel: string;
  /** False for a dialog that must be answered: no close button, Escape or outside click. Default true. */
  dismissible?: boolean;
  children: ReactNode;
}

export function Modal({ open, onOpenChange, title, description, closeLabel, dismissible = true, children }: ModalProps): ReactNode {
  useEffect(() => (open ? lockScroll() : undefined), [open]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sk-modal-overlay" />
        <Dialog.Content
          className="sk-modal"
          {...(dismissible
            ? {}
            : {
                onEscapeKeyDown: (e: Event) => e.preventDefault(),
                onInteractOutside: (e: Event) => e.preventDefault(),
              })}
          {...(description === undefined ? { 'aria-describedby': undefined } : {})}
        >
          <Dialog.Title className="sk-modal-title">{title}</Dialog.Title>
          {description === undefined ? null : (
            <Dialog.Description className="sk-modal-description">{description}</Dialog.Description>
          )}
          <div className="sk-modal-body">{children}</div>
          {dismissible ? (
            <Dialog.Close className="sk-icon-button sk-modal-close" aria-label={closeLabel}>
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </Dialog.Close>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
