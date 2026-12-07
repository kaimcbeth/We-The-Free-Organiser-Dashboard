"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { NEARBY_COOKIE, NEARBY_KM } from "@/lib/nearby";
import { createClient } from "@/lib/supabase/client";

function saveKm(v: number) {
  document.cookie = `${NEARBY_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
}

// Off / 25 / 50 / 100 km: include nearby communities' events in the
// Upcoming list (Kai, 12 Nov 2026). Saved on the community since 7 Dec 2026,
// so the public events link (/upcoming/<slug>) shows them too; the cookie
// stays for the month calendar maker.
export function NearbyToggle({ km, teamId }: { km: number; teamId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (v: number) => {
    saveKm(v);
    start(async () => {
      await createClient().rpc("set_team_nearby_km", {
        p_team_id: teamId,
        p_km: v,
      });
      router.refresh();
    });
  };
  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 text-xs ${pending ? "opacity-60" : ""}`}
    >
      <span className="text-stone-500">Nearby communities:</span>
      {[0, ...NEARBY_KM].map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => pick(v)}
          aria-pressed={km === v}
          className={`rounded-full px-2 py-0.5 font-medium ${
            km === v
              ? "bg-navy text-white"
              : "text-stone-500 ring-1 ring-black/10 hover:text-navy"
          }`}
        >
          {v === 0 ? "Off" : `${v} km`}
        </button>
      ))}
    </div>
  );
}
