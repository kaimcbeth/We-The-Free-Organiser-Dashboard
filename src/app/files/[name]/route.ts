import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Files for signed-in people only (Kai, 7 Dec 2026: a pre-release handbook
// for outreach). They live in /files, not public/, so nobody can open them
// without a login. Add a file here and in src/lib/outreach-facts.ts.
const MEMBER_FILES: Record<string, { file: string; download: string }> = {
  "animal-advocates-handbook": {
    file: "animal-advocates-handbook-ch1-2.pdf",
    download: "The Animal Advocate's Handbook - Chapters 1-2 (pre-release).pdf",
  },
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const entry = MEMBER_FILES[name];
  if (!entry) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const body = await readFile(path.join(process.cwd(), "files", entry.file));
  const download = new URL(request.url).searchParams.has("download");
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${entry.file}"; filename*=UTF-8''${encodeURIComponent(entry.download)}`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
