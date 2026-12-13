import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal dialog: moves focus inside on open, traps Tab, closes on Escape,
 * and returns focus to the element that opened it. When that element is gone or was disabled while the
 * dialog opened (focus would fall to <body>), focus goes to `returnFocusRef` instead.
 * Backdrop clicks only dismiss when `dismissOnBackdrop` is set (never for one-time secrets).
 */
export default function Modal({
  title,
  description,
  onClose,
  dismissOnBackdrop = false,
  closeOnEscape = true,
  children,
  icon = null,
  initialFocusRef = null,
  returnFocusRef = null,
}) {
  const cardRef = useRef(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const active = document.activeElement;
    const opener = active && active !== document.body ? active : null;
    // Read at close time on purpose: the fallback element is a long-lived page control.
    const focusFallback = () => returnFocusRef?.current?.focus();
    const card = cardRef.current;
    const target = initialFocusRef?.current || card?.querySelector(FOCUSABLE) || card;
    target?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape' && closeOnEscape) {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab' || !card) return;

      const focusable = [...card.querySelectorAll(FOCUSABLE)];
      if (focusable.length === 0) {
        event.preventDefault();
        card.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (
        opener &&
        typeof opener.focus === 'function' &&
        document.contains(opener) &&
        !opener.disabled
      ) {
        opener.focus();
      } else {
        focusFallback();
      }
    };
  }, [closeOnEscape, initialFocusRef, returnFocusRef]);

  // Portal to <body>: page containers use entrance animations that create their own stacking
  // context, which would otherwise trap the dialog underneath the sticky navbar.
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        ref={cardRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title" id={titleId}>
              {title}
            </h2>
            {description && (
              <p className="modal-desc" id={descId}>
                {description}
              </p>
            )}
          </div>
          {icon}
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
