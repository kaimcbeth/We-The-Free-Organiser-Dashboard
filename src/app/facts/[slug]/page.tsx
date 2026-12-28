import { redirect } from "next/navigation";

// See ../page.tsx: old fact card links go to the Outreach Companion menu.
export default function Page() {
  redirect("/outreach");
}
