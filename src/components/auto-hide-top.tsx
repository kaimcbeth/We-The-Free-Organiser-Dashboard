"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

// My Desk gets the whole screen (Kai, 7 Dec 2026: "have the top bar auto
// hide with hover to show when on the my desk thing"). On /desk the Hub's
// header and staff bar slide up out of the way and come back while the
// mouse is at the top edge or over them. Everywhere else: unchanged.
export function AutoHideTop({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  if (path !== "/desk") return <>{children}</>;
  return (
    <>
      <div
        aria-hidden
        onMouseEnter={() => setOpen(true)}
        className="fixed inset-x-0 top-0 z-40 h-2"
      />
      <div
        onMouseLeave={() => setOpen(false)}
        onFocusCapture={() => setOpen(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setOpen(false);
        }}
        className={`fixed inset-x-0 top-0 z-40 shadow-lg transition-transform duration-200 ${open ? "translate-y-0" : "-translate-y-full"}`}
      >
        {children}
      </div>
    </>
  );
}
