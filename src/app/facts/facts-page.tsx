import Link from "next/link";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { FactsBrowser } from "@/components/facts-browser";
import type { FactCard } from "@/lib/fact-cards";

// Shared by /facts and /facts/<slug> (which opens on that card).
export function FactsPage({
  facts,
  signedIn,
  openSlug = null,
}: {
  facts: FactCard[];
  signedIn: boolean;
  openSlug?: string | null;
}) {
  return (
    <AttendeeShell>
      <h1 className="text-3xl font-semibold tracking-tight">
        Facts for outreach
      </h1>
      <p className="mt-1 text-stone-600">
        Quick, sourced answers for conversations about animals and food. Once
        you&apos;ve opened this page, it works with no signal too.
      </p>
      <div className="mt-4">
        <FactsBrowser facts={facts} openSlug={openSlug} />
      </div>
      {signedIn ? (
        <p className="mt-8 text-center text-sm text-stone-500">
          <Link href="/" className="underline underline-offset-2">
            Back to the Hub
          </Link>
        </p>
      ) : (
        <div className="mt-8">
          <AccountPrompt href="/login" />
        </div>
      )}
    </AttendeeShell>
  );
}
