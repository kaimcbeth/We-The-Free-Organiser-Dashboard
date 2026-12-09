"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PERSONAL } from "@/lib/desk";

// Email login links bring the login in the address's #fragment. Wherever they
// land, this signs them in (saving it like any login), tidies the address
// and sends them on to where they were heading.
export function AuthFromLink() {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash.includes("access_token") && !hash.includes("error_description"))
      return;
    const params = new URLSearchParams(hash);
    const clean = () =>
      history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token) {
      clean();
      router.replace("/login?error=link");
      return;
    }
    // A login link for a personal desk (0309) can land here on the Hub
    // (Supabase sends it to the Hub's address when the desk's own isn't on
    // its allowed list): pass the login on to that desk instead.
    const setSession = (access_token: string, refresh_token: string) => {
      createClient()
        .auth.setSession({ access_token, refresh_token })
        .then(({ error }) => {
          clean();
          if (error) return router.replace("/login?error=link");
          const saved = decodeURIComponent(
            document.cookie.match(/(?:^|; )after_login=([^;]*)/)?.[1] ?? "",
          );
          document.cookie = "after_login=; path=/; max-age=0";
          const next =
            saved.startsWith("/") && !saved.startsWith("//") ? saved : "/";
          router.replace(
            window.location.pathname === "/login" ||
              window.location.pathname.startsWith("/auth")
              ? next
              : saved && saved !== "/"
                ? next
                : window.location.pathname,
          );
          router.refresh();
        });
    };
    const signIn = () => setSession(access_token, refresh_token);
    if (PERSONAL) return signIn();
    fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/my_personal_desk_url`,
      {
        method: "POST",
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((url: unknown) => {
        if (
          typeof url === "string" &&
          /^https:\/\/[a-z0-9.-]+$/i.test(url) &&
          url !== window.location.origin
        ) {
          window.location.replace(`${url}/#${hash}`);
          return;
        }
        signIn();
      });
  }, [router]);
  return null;
}
