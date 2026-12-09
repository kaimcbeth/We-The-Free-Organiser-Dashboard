import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PERSONAL } from "@/lib/desk";
import { Desk } from "@/app/(app)/desk/desk";
import { loadDesk } from "@/app/(app)/desk/load";
import { signOut } from "@/app/actions";

// The personal desk (Kai, 9 Dec 2026: "a version of the my desk messages and
// email for my personal accounts - no WTF branding"; 0309). Only on the
// kai-desk deployment (NEXT_PUBLIC_DESK_MODE=personal), where proxy.ts shows
// it at "/". Signed in as the personal account, so the email and calendar
// are that account's own; chats are the ones sorted as Personal.
export default async function PersonalDeskPage() {
  if (!PERSONAL) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: who } = await supabase.rpc("desk_who");
  if (!who?.allowed)
    return (
      <main className="flex flex-1 items-center justify-center bg-[var(--desk-bg,#f3f4f7)] px-4 py-12">
        <div className="max-w-sm space-y-3 text-navy">
          <h1 className="text-2xl font-semibold">My Desk</h1>
          <p className="text-sm text-stone-600">
            This desk isn&apos;t switched on for {user.email ?? "this account"}{" "}
            yet.
          </p>
          <form action={signOut}>
            <button
              type="submit"
              className="text-sm font-medium text-pink-ink underline"
            >
              Log out and use another account
            </button>
          </form>
        </div>
      </main>
    );

  // eslint-disable-next-line react-hooks/purity -- server render time
  const now = Date.now();
  const desk = await loadDesk(supabase, now);
  return (
    <main className="flex min-h-screen flex-1 flex-col bg-[var(--desk-bg,#fff)] px-0 pt-3">
      <Desk {...desk} now={now} tz="Australia/Sydney" actions={[]} />
    </main>
  );
}
