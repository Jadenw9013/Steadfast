"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Clearance tracks the actual wrapped action height, including error/confirmation content. */
export function MobileActionBar({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setHeight(Math.ceil(element.getBoundingClientRect().height))
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div aria-hidden="true" style={{ height: height + 16 }} className={className} />
      <div
        ref={ref}
        className={`sf-mobile-actions ${className}`}
        role="region"
        aria-label="Actions"
      >
        {children}
      </div>
    </>
  );
}
