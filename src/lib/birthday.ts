import type { createClient } from "@/lib/supabase/server";
import { DAYS_IN } from "@/lib/birthday-dates";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Birthday (day + month) from a sign-up form's `birth_day`/`birth_month`, or
// null when missing or impossible (e.g. 31 April).
export function birthdayFrom(
  formData: FormData,
): { day: number; month: number } | null {
  const day = Number(formData.get("birth_day"));
  const month = Number(formData.get("birth_month"));
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > DAYS_IN[month - 1])
    return null;
  return { day, month };
}

export const BIRTHDAY_ERROR = "Please pick your birthday (day and month).";

// Saves the signed-in person's birthday on their own people row. Runs after
// sign-up, once the row is linked to the login. Best effort: sign-up has
// already worked, so a failure here doesn't stop them.
export async function saveMyBirthday(
  supabase: Supabase,
  bday: { day: number; month: number },
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { data: me } = await supabase
    .from("people")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) return;
  await supabase.rpc("set_birthday", {
    p_person_id: me.id,
    p_month: bday.month,
    p_day: bday.day,
  });
}
