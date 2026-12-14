import { redirect } from "next/navigation";

// The separate vote page is gone: voting lives in the Photo Hub (Kai, 14 Dec
// 2026: "Have just the general photo hub be able to do the voting").
export default function PhotoVotePage() {
  redirect("/resources/photos");
}
