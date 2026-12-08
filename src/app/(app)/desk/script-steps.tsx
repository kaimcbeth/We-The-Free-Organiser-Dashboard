import type { ReactNode } from "react";

// Plain-English steps for Google's Apps Script page (Kai, 9 Dec 2026: "what
// does run start again mean???", "This needs to be in plainer language").
// Say exactly what to click and where it is on the screen; no "run start",
// "trigger" or "service".

export function PasteStep({ where }: { where: ReactNode }) {
  return (
    <>
      {where} You&apos;ll see a big white area with some code in it. Click
      inside it, press <b>Cmd+A</b> (Ctrl+A on Windows) to select it all, then{" "}
      <b>Cmd+V</b> (Ctrl+V) to paste over it. Click the <b>save icon</b> (a
      little floppy disk) just above the code.
    </>
  );
}

export function GmailStep() {
  return (
    <>
      On the left side of that page, find the word <b>Services</b> and click the{" "}
      <b>+</b> next to it. A list pops up: click <b>Gmail API</b>, then the blue{" "}
      <b>Add</b> button at the bottom. You only ever do this once.
    </>
  );
}

export function TurnOnStep() {
  return (
    <>
      Above the code there&apos;s a row of buttons: <b>▷ Run</b>, <b>Debug</b>,
      then a box with a word in it. Click that box and choose <b>start</b>. Then
      click <b>▷ Run</b>.
    </>
  );
}

export function AllowStep() {
  return (
    <>
      The first time, Google asks for permission. Click{" "}
      <b>Review permissions</b>, pick your Gmail account, click <b>Advanced</b>{" "}
      (small grey text), then <b>Go to … (unsafe)</b>, then <b>Allow</b>. It
      says &quot;unsafe&quot; only because it&apos;s your own script, not one
      Google has checked.
    </>
  );
}
