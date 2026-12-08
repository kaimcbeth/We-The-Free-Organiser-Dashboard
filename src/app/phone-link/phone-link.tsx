"use client";

import { useSyncExternalStore } from "react";
import { APK_URL, appLink } from "@/components/phone-photos";

const readCode = () =>
  window.location.hash.replace(/[^0-9a-f]/gi, "").toLowerCase();
const noop = () => () => {};

export function PhoneLink() {
  const code = useSyncExternalStore(noop, readCode, () => "");
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold tracking-tight">
        Connect Hub Photos
      </h1>
      <p className="text-stone-600">
        Photos you take during your events will go straight into the Hub.
      </p>
      {code.length === 32 ? (
        <a
          href={appLink(code)}
          className="block w-full rounded-xl bg-pink px-4 py-3 text-center font-semibold text-navy"
        >
          Open Hub Photos and connect
        </a>
      ) : (
        <p className="text-stone-600">
          This link is missing its code. Make a new one in the Hub: Photo Hub,
          then Photos from my phone.
        </p>
      )}
      <p className="text-sm text-stone-600">
        Don&apos;t have the app yet?{" "}
        <a href={APK_URL} className="font-semibold text-navy underline">
          Download it
        </a>
        , install it, then come back and tap the button above.
      </p>
    </div>
  );
}
