"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

// On My Desk the Hub's top bar hides and slides down when you hover the top
// edge or the little tab. The header is made static inside the fixed wrapper:
// Safari left a sticky header behind when the wrapper moved.
export function AutoHideTop({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  if (path !== "/desk") return <>{children}</>;
  return (
    <>
      <div
        aria-hidden
        onMouseEnter={() => setOpen(true)}
        className="fixed inset-x-0 top-0 z-40 h-3"
      />
      <div
        onMouseLeave={() => setOpen(false)}
        onFocusCapture={() => setOpen(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setOpen(false);
        }}
        className={`fixed inset-x-0 top-0 z-40 will-change-[translate] transition-transform duration-200 [&>header]:!static ${
          open ? "translate-y-0 shadow-lg" : "-translate-y-full"
        }`}
      >
        {children}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          onMouseEnter={() => setOpen(true)}
          aria-label={open ? "Hide the Labs menu" : "Show the Labs menu"}
          className="absolute left-1/2 top-full -translate-x-1/2 rounded-b-lg bg-navy px-3 pb-1 pt-0.5 text-[11px] font-medium text-white/80 shadow hover:text-white"
        >
          {open ? "▴ Hide" : "▾ Labs menu"}
        </button>
      </div>
    </>
  );
}
