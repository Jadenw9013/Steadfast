"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { IconButton } from "./app-button";

let scrollLocks = 0;
let previousOverflow = "";

/** Native top-layer dialog: browser-owned focus containment and inert background. */
export function AccessibleDialog({
  open,
  onClose,
  title,
  children,
  description,
  footer,
  initialFocusRef,
  closeDisabled = false,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  closeDisabled?: boolean;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<{ element: HTMLElement; at: number } | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (open) return;
    // Safari does not focus a button on pointer activation. Remember the
    // activating control so closing the sheet can still restore focus to it.
    const rememberTrigger = (event: MouseEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('button, a[href], [role="button"]')
          : null;
      triggerRef.current = target ? { element: target, at: performance.now() } : null;
    };
    document.addEventListener("click", rememberTrigger, true);
    return () => document.removeEventListener("click", rememberTrigger, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const activated = triggerRef.current;
    triggerRef.current = null;
    const previousFocus =
      activated && performance.now() - activated.at < 1000
        ? activated.element
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    if (scrollLocks++ === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    dialog.showModal();
    (initialFocusRef?.current ?? headingRef.current)?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (--scrollLocks === 0) document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open, initialFocusRef]);

  const requestClose = () => {
    if (!closeDisabled) onClose();
  };
  return (
    <dialog
      ref={dialogRef}
      className={`sf-dialog ${className}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          ),
        ].filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
        const first = controls[0];
        const last = controls.at(-1);
        if (!first || !last) {
          event.preventDefault();
          headingRef.current?.focus();
        } else {
          // WebKit may omit buttons from its platform Tab order. Cycle the
          // available dialog controls consistently instead of escaping to chrome.
          event.preventDefault();
          const index = controls.indexOf(document.activeElement as HTMLElement);
          const next = event.shiftKey
            ? index <= 0
              ? controls.length - 1
              : index - 1
            : (index + 1) % controls.length;
          controls[next].focus();
        }
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          requestClose();
      }}
    >
      <div className="sf-dialog-header">
        <h2
          id={titleId}
          ref={headingRef}
          tabIndex={-1}
          className="min-w-0 text-lg font-semibold text-zinc-100"
        >
          {title}
        </h2>
        <IconButton aria-label="Close dialog" disabled={closeDisabled} onClick={requestClose}>
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </IconButton>
      </div>
      <div className="sf-dialog-body">
        {description && (
          <div id={descriptionId} className="mb-4 text-sm leading-relaxed text-zinc-300">
            {description}
          </div>
        )}
        {children}
      </div>
      {footer && <div className="sf-dialog-footer">{footer}</div>}
    </dialog>
  );
}
