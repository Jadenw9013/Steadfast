"use client";

import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  pending?: boolean;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
};

export function AppButton({
  children,
  pending = false,
  pendingLabel = "Saving…",
  variant = "secondary",
  disabled,
  className = "",
  type = "button",
  ...props
}: Props) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={`sf-action sf-action-${variant} ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function IconButton({ className = "", ...props }: Props & { "aria-label": string }) {
  return <AppButton {...props} className={`sf-icon-action ${className}`} />;
}
