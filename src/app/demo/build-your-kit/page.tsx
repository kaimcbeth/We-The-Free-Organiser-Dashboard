import type { Metadata } from "next";
import { Equipment } from "@/components/equipment-guide";
import { DemoHeader } from "../demo-header";

export const metadata: Metadata = {
  title: "Build Your Kit (demo) · We The Free Movement Hub",
  description: "Try the Movement Hub's Build Your Kit tool for new organisers.",
};

// Public demo of Build Your Kit (Kai, 11 Nov 2026: a link for his operations
// director to try it). No login; the guide runs as a new organiser with no
// community. Lock in kit emails the kit to WTF with the sender's details
// (Kai, 3 Dec 2026).
export default function BuildYourKitDemo() {
  return (
    <div className="flex flex-1 flex-col">
      <DemoHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 pt-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Build Your Kit
        </h1>
        <p className="mt-1 text-stone-600">
          This is what a new organiser sees when setting up their Movie
          Challenge kit. Switch between Budget, DIY and Best, change the
          numbers, and watch the total and the $450 equipment grant update. When
          you&apos;re happy with it, Lock in kit sends it to We The Free.
        </p>
        <div className="mt-5">
          <Equipment teamId={null} newOrganiser demo />
        </div>
      </main>
    </div>
  );
}
