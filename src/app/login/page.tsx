import Link from "next/link";
import { EmailCodeLogin } from "@/components/email-code-login";
import { DEFAULT_TEAM_SLUG } from "@/lib/teams";
import { PERSONAL } from "@/lib/desk";

export default function LoginPage() {
  // The personal desk: no Hub name or logo (Kai, 9 Dec 2026: "no WTF
  // branding").
  if (PERSONAL)
    return (
      <main className="flex flex-1 items-center justify-center bg-[var(--desk-bg,#f3f4f7)] px-4 py-12">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-semibold tracking-tight text-navy">
            My Desk
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Your email and chats in one place.
          </p>
          <div className="mt-8">
            <EmailCodeLogin next="/" />
          </div>
        </div>
      </main>
    );
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element -- static logo */}
        <img
          src="/brand/wtf-logo-navy.png"
          alt="We The Free"
          className="h-16 w-auto"
        />
        <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-pink-ink">
          We The Free Labs
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Log in</h1>
        <div className="mt-8">
          <EmailCodeLogin next="/" />
        </div>
        <p className="mt-8 text-sm text-stone-500">
          New here?{" "}
          <Link
            href={`/join/${DEFAULT_TEAM_SLUG}`}
            className="font-medium text-pink-ink"
          >
            Join We The Free Sydney
          </Link>
        </p>
      </div>
    </main>
  );
}
