import { deskScriptBody } from "@/lib/desk-script";

// The desk script's working part, fetched by the loader Kai pasted into
// Apps Script (0306). No secrets: the loader supplies the link token.
export function GET() {
  return new Response(deskScriptBody(), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-cache",
    },
  });
}
