import Link from "next/link";

/** Compact legal access without a marketing footer inside daily workflows. */
export function AppFooter() {
  return (
    <footer className="mt-10 border-t border-white/10 pt-3 text-sm text-zinc-400">
      <nav aria-label="Legal and help" className="flex flex-wrap justify-center gap-x-4">
        <Link href="/privacy" className="inline-flex min-h-12 items-center">
          Privacy
        </Link>
        <Link href="/terms" className="inline-flex min-h-12 items-center">
          Terms
        </Link>
        <Link href="/sms-policy" className="inline-flex min-h-12 items-center">
          SMS policy
        </Link>
      </nav>
    </footer>
  );
}
