import { AttendeeShell } from "@/components/attendee-shell";
import { PhoneLink } from "./phone-link";

// Scanned from the QR code in "Photos from my phone" (0296): opens the Hub
// Photos app with the connect code (kept in the # part, so it never reaches
// the server).
export default function PhoneLinkPage() {
  return (
    <AttendeeShell>
      <PhoneLink />
    </AttendeeShell>
  );
}
