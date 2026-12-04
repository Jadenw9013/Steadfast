import Link from "next/link";

/** Shared, always-visible plan action on desktop and mobile. */
export function ShoppingListLink() {
  return (
    <Link
      href="/client/shopping-list"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 text-sm font-semibold text-blue-300 hover:bg-blue-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      >
        <path
          d="M3 3h2l3 12h11l3-9H6M9 20h.01M18 20h.01"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Shopping list
    </Link>
  );
}
